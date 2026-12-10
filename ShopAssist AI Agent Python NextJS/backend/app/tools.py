"""The agent's tools.

Each tool has a Pydantic argument model (which becomes the JSON schema the language
model sees), a handler, and a flag saying whether it changes data. Guardrails live
here, in code, rather than in the prompt:

* Every lookup is scoped to the signed-in customer, so the agent can never read or
  change another customer's orders, whatever the conversation says.
* Business rules (only processing orders can be cancelled, 30-day return window,
  one return per item) are checked by the handlers themselves.
* Tools that change data (`requires_confirmation=True`) are never run directly by
  the agent: the loop pauses and the customer has to approve the exact action.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any, Callable, Literal

from pydantic import BaseModel, Field, ValidationError

from .knowledge import search_articles
from .store import Store
from .text import tokenize

RETURN_WINDOW_DAYS = 30


class ToolError(Exception):
    """A problem the agent should explain to the customer (not a crash)."""


@dataclass
class ToolContext:
    store: Store
    customer_id: str


def money(cents: int) -> str:
    return f"${cents / 100:,.2f}"


# ---------------------------------------------------------------- argument models


class ListOrdersArgs(BaseModel):
    status: Literal["processing", "shipped", "delivered", "cancelled"] | None = Field(
        None, description="Only return orders with this status."
    )


class OrderArgs(BaseModel):
    order_id: str = Field(description="Order number, e.g. 1001.")


class SearchProductsArgs(BaseModel):
    query: str = Field(description="What the customer is looking for, e.g. 'wireless earbuds'.")
    max_price: float | None = Field(None, description="Maximum price in dollars.")
    in_stock_only: bool = Field(True, description="Exclude products that are out of stock.")


class SearchHelpArgs(BaseModel):
    query: str = Field(description="The policy question, e.g. 'how long do refunds take'.")


class CancelOrderArgs(BaseModel):
    order_id: str = Field(description="Order number to cancel.")
    reason: str = Field(description="Why the customer wants to cancel, in their words.", max_length=300)


class StartReturnArgs(BaseModel):
    order_id: str = Field(description="Order number the item came from.")
    sku: str = Field(description="SKU of the item to return (from get_order).")
    reason: str = Field(description="Why the customer is returning it.", max_length=300)


class TicketArgs(BaseModel):
    summary: str = Field(description="Short summary of the problem for a human agent.", max_length=500)
    priority: Literal["low", "normal", "high"] = Field("normal", description="How urgent the problem is.")


# ---------------------------------------------------------------- helpers


def _normalize_order_id(raw: str) -> str:
    return "".join(ch for ch in raw if ch.isdigit())


def _own_order(ctx: ToolContext, order_id: str) -> dict:
    oid = _normalize_order_id(order_id)
    order = ctx.store.one("SELECT * FROM orders WHERE id = ? AND customer_id = ?", (oid, ctx.customer_id))
    if not order:
        # Same message whether the order doesn't exist or belongs to someone else.
        raise ToolError(f"No order #{oid or order_id} was found on this account.")
    return order


def _items(ctx: ToolContext, order_id: str) -> list[dict]:
    return ctx.store.query(
        """SELECT i.sku, p.name, i.quantity, i.price_cents FROM order_items i
           JOIN products p ON p.sku = i.sku WHERE i.order_id = ?""",
        (order_id,),
    )


def _order_view(ctx: ToolContext, order: dict) -> dict:
    view = {
        "order_id": order["id"],
        "status": order["status"],
        "placed_on": order["placed_on"],
        "delivered_on": order["delivered_on"],
        "total": money(order["total_cents"]),
        "items": [
            {"sku": i["sku"], "name": i["name"], "quantity": i["quantity"], "price": money(i["price_cents"])}
            for i in _items(ctx, order["id"])
        ],
    }
    if order["status"] == "delivered" and order["delivered_on"]:
        last_day = date.fromisoformat(order["delivered_on"]) + timedelta(days=RETURN_WINDOW_DAYS)
        view["return_window_ends"] = last_day.isoformat()
        view["returnable"] = ctx.store.today <= last_day
    return view


# ---------------------------------------------------------------- handlers


def list_orders(ctx: ToolContext, args: ListOrdersArgs) -> dict:
    sql = "SELECT * FROM orders WHERE customer_id = ?"
    params: tuple = (ctx.customer_id,)
    if args.status:
        sql += " AND status = ?"
        params += (args.status,)
    orders = ctx.store.query(sql + " ORDER BY placed_on DESC", params)
    return {"orders": [_order_view(ctx, o) for o in orders]}


def get_order(ctx: ToolContext, args: OrderArgs) -> dict:
    order = _own_order(ctx, args.order_id)
    view = _order_view(ctx, order)
    view["returns"] = ctx.store.query("SELECT id, sku, status FROM returns WHERE order_id = ?", (order["id"],))
    return view


def track_shipment(ctx: ToolContext, args: OrderArgs) -> dict:
    order = _own_order(ctx, args.order_id)
    shipment = ctx.store.one("SELECT * FROM shipments WHERE order_id = ?", (order["id"],))
    if not shipment:
        return {"order_id": order["id"], "status": order["status"], "shipment": None,
                "note": "This order hasn't shipped yet." if order["status"] == "processing" else "There is no shipment for this order."}
    return {
        "order_id": order["id"],
        "carrier": shipment["carrier"],
        "tracking_number": shipment["tracking_number"],
        "status": shipment["status"],
        "last_update": shipment["last_update"],
        "estimated_delivery": shipment["eta"],
    }


def search_products(ctx: ToolContext, args: SearchProductsArgs) -> dict:
    terms = set(tokenize(args.query))
    rows = ctx.store.query("SELECT * FROM products")
    scored = []
    for p in rows:
        haystack = set(tokenize(f"{p['name']} {p['name']} {p['category']} {p['description']}"))
        score = len(terms & haystack)
        if not score:
            continue
        if args.max_price is not None and p["price_cents"] > args.max_price * 100:
            continue
        if args.in_stock_only and p["stock"] <= 0:
            continue
        scored.append((score, p["rating"], p))
    scored.sort(key=lambda s: (s[0], s[1]), reverse=True)
    if scored:  # keep close matches only, so "wireless earbuds" doesn't also return a wireless mouse
        best = scored[0][0]
        scored = [s for s in scored if s[0] >= best * 0.6]
    return {
        "products": [
            {
                "sku": p["sku"],
                "name": p["name"],
                "price": money(p["price_cents"]),
                "rating": p["rating"],
                "in_stock": p["stock"] > 0,
                "description": p["description"],
            }
            for _, _, p in scored[:5]
        ]
    }


def search_help_center(ctx: ToolContext, args: SearchHelpArgs) -> dict:
    return {"articles": [{"title": a["title"], "text": a["body"]} for a in search_articles(args.query)]}


def check_cancel(ctx: ToolContext, args: CancelOrderArgs) -> dict:
    order = _own_order(ctx, args.order_id)
    if order["status"] != "processing":
        raise ToolError(
            f"Order #{order['id']} is {order['status']} and can't be cancelled."
            + (" Once it arrives, it can be returned instead." if order["status"] == "shipped" else "")
        )
    return order


def cancel_order(ctx: ToolContext, args: CancelOrderArgs) -> dict:
    order = check_cancel(ctx, args)  # checked again: the order may have changed while waiting for approval
    ctx.store.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", (order["id"],))
    return {"order_id": order["id"], "status": "cancelled", "refund": money(order["total_cents"]),
            "note": "The full amount is refunded to the original payment method within 5 to 7 business days."}


def check_return(ctx: ToolContext, args: StartReturnArgs) -> tuple[dict, dict]:
    order = _own_order(ctx, args.order_id)
    if order["status"] != "delivered":
        raise ToolError(f"Order #{order['id']} hasn't been delivered yet, so it can't be returned.")
    last_day = date.fromisoformat(order["delivered_on"]) + timedelta(days=RETURN_WINDOW_DAYS)
    if ctx.store.today > last_day:
        raise ToolError(
            f"The 30-day return window for order #{order['id']} ended on {last_day.isoformat()}. "
            "If the item is faulty, it may be covered by the warranty instead."
        )
    item = next((i for i in _items(ctx, order["id"]) if i["sku"].upper() == args.sku.strip().upper()), None)
    if not item:
        raise ToolError(f"Item {args.sku} isn't part of order #{order['id']}.")
    if ctx.store.one("SELECT id FROM returns WHERE order_id = ? AND sku = ?", (order["id"], item["sku"])):
        raise ToolError(f"A return for {item['name']} from order #{order['id']} has already been started.")
    return order, item


def start_return(ctx: ToolContext, args: StartReturnArgs) -> dict:
    order, item = check_return(ctx, args)  # checked again: things may have changed while waiting for approval
    rid = ctx.store.next_id("returns", "RMA")
    refund = item["price_cents"] * item["quantity"]
    ctx.store.execute(
        "INSERT INTO returns VALUES (?, ?, ?, ?, 'label sent', ?, ?)",
        (rid, order["id"], item["sku"], args.reason, ctx.store.today.isoformat(), refund),
    )
    return {"return_id": rid, "order_id": order["id"], "item": item["name"], "refund": money(refund),
            "next_steps": "A prepaid return label has been emailed. The refund is issued once the item reaches the warehouse."}


def create_support_ticket(ctx: ToolContext, args: TicketArgs) -> dict:
    tid = ctx.store.next_id("tickets", "TCK")
    ctx.store.execute(
        "INSERT INTO tickets VALUES (?, ?, ?, ?, 'open', ?)",
        (tid, ctx.customer_id, args.summary, args.priority, ctx.store.today.isoformat()),
    )
    eta = "within 4 hours" if args.priority == "high" else "within 1 business day"
    return {"ticket_id": tid, "priority": args.priority, "response_time": eta}


# ---------------------------------------------------------------- registry


@dataclass
class Tool:
    name: str
    description: str
    args_model: type[BaseModel]
    handler: Callable[[ToolContext, Any], dict]
    requires_confirmation: bool = False
    describe_action: Callable[[ToolContext, Any], str] | None = None
    # Runs the business rules before the customer is asked to approve, so we never ask
    # them to approve something that would fail. Raises ToolError.
    precheck: Callable[[ToolContext, Any], Any] | None = None

    def schema(self) -> dict:
        params = self.args_model.model_json_schema()
        params.pop("title", None)
        for prop in params.get("properties", {}).values():
            prop.pop("title", None)
        return {"type": "function", "function": {"name": self.name, "description": self.description, "parameters": params}}

    def parse(self, raw_args: dict) -> BaseModel:
        try:
            return self.args_model.model_validate(raw_args or {})
        except ValidationError as exc:
            problems = "; ".join(f"{'.'.join(map(str, e['loc'])) or 'arguments'}: {e['msg']}" for e in exc.errors())
            raise ToolError(f"Invalid arguments for {self.name}: {problems}") from exc

    def run(self, ctx: ToolContext, raw_args: dict) -> dict:
        try:
            return self.handler(ctx, self.parse(raw_args))
        except ToolError as exc:
            return {"error": str(exc)}


def _describe_cancel(ctx: ToolContext, a: CancelOrderArgs) -> str:
    try:
        order = _own_order(ctx, a.order_id)
        items = ", ".join(i["name"] for i in _items(ctx, order["id"]))
        return f"Cancel order #{order['id']} ({items}) and refund {money(order['total_cents'])}"
    except ToolError:
        return f"Cancel order #{a.order_id}"


def _describe_return(ctx: ToolContext, a: StartReturnArgs) -> str:
    item = ctx.store.one("SELECT name FROM products WHERE sku = ?", (a.sku.strip().upper(),))
    return f"Start a return of {item['name'] if item else a.sku} from order #{_normalize_order_id(a.order_id)}"


TOOLS: dict[str, Tool] = {
    t.name: t
    for t in [
        Tool("list_orders", "List the customer's orders, newest first, optionally filtered by status.", ListOrdersArgs, list_orders),
        Tool("get_order", "Get one order's items, status, dates, total and return eligibility.", OrderArgs, get_order),
        Tool("track_shipment", "Get carrier tracking status and estimated delivery for an order.", OrderArgs, track_shipment),
        Tool("search_products", "Search the product catalogue. Use for recommendations and availability questions.", SearchProductsArgs, search_products),
        Tool("search_help_center", "Search store policies: returns, refunds, shipping, warranty, price match, payment, membership.", SearchHelpArgs, search_help_center),
        Tool(
            "cancel_order",
            "Cancel an order that is still processing. Requires the customer's approval, which the app asks for automatically.",
            CancelOrderArgs, cancel_order, requires_confirmation=True, describe_action=_describe_cancel, precheck=check_cancel,
        ),
        Tool(
            "start_return",
            "Start a return for one delivered item and email a return label. Requires the customer's approval, which the app asks for automatically.",
            StartReturnArgs, start_return, requires_confirmation=True, describe_action=_describe_return, precheck=check_return,
        ),
        Tool(
            "create_support_ticket",
            "Escalate to a human support agent when you can't solve the problem or the customer asks for a person.",
            TicketArgs, create_support_ticket,
        ),
    ]
}

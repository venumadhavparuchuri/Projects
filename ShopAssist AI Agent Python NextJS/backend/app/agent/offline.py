"""Offline agent: a deterministic, rule-based planner.

It recognises the common support intents with keyword rules, fills in arguments
(order number, item, price limit) from the message and its short memory, then calls
exactly the same tools through exactly the same guardrails as the LLM agent. It
makes the demo work with no API key and gives the evaluation suite a baseline. It
does not understand language the way a model does, and the README says so.
"""

from __future__ import annotations

import re
import uuid
from collections.abc import AsyncIterator

from ..store import Store
from ..text import tokenize
from ..tools import TOOLS, ToolContext, ToolError
from .base import Event, Session, call_event, confirmation_event, result_event, run_tool, stream_text

ORDER_RE = re.compile(r"(?:#|order\s*(?:number|no\.?|#)?\s*)?\b(\d{4})\b", re.I)
PRICE_RE = re.compile(r"(?:under|below|less than|max(?:imum)?|up to)\s*\$?\s*(\d+(?:\.\d{1,2})?)", re.I)

HUMAN = re.compile(r"\b(human|person|real agent|representative|manager|speak to|talk to|complain|complaint)\b", re.I)
CANCEL = re.compile(r"\bcancel", re.I)
RETURN = re.compile(r"\b(return|send (?:it|this|them) back|refund (?:for|on)|exchange)\b", re.I)
TRACK = re.compile(r"\b(where(?:'s| is)|track|tracking|arriv|deliver(?:y|ed)? (?:date|status)|shipping status|when will .* (?:come|arrive|get here)|late|delayed)\b", re.I)
PRODUCT = re.compile(r"\b(recommend|suggest|looking for|do you (?:have|sell)|in stock|buy|cheap|best|need a|want a|alternatives?)\b", re.I)
LIST_ORDERS = re.compile(r"\b(my orders|order history|recent orders|what (?:did|have) i order(?:ed)?|show (?:me )?(?:all )?(?:my )?orders)\b", re.I)
ORDER_INFO = re.compile(r"\b(status|what'?s in|details|items in|contents)\b", re.I)
POLICY_Q = re.compile(r"^\s*(how|what|when|can|do|does|is|are|which)\b|\b(policy|policies)\b", re.I)
URGENT = re.compile(r"\b(urgent|asap|immediately|angry|unacceptable|broken|damaged|wrong item)\b", re.I)
YES = re.compile(r"^\s*(yes|yeah|yep|sure|ok(?:ay)?|please do|go ahead)\b", re.I)

PRODUCT_STOPWORDS = {"recommend", "suggest", "look", "looking", "stock", "buy", "cheap", "best", "under", "below", "les",
                     "max", "maximum", "alternative", "alternatives", "sell", "something", "good", "one", "dollar"}


class OfflineAgent:
    mode = "offline"

    def __init__(self, store: Store):
        self.store = store

    # ------------------------------------------------------------ public API

    async def respond(self, session: Session, text: str) -> AsyncIterator[Event]:
        ctx = session.context(self.store)
        mem = session.memory
        session.steps = 0

        m = ORDER_RE.search(text)
        mem["explicit_order"] = m.group(1) if m else None
        if m:
            mem["order_id"] = m.group(1)

        # A "yes" right after the agent offered a ticket.
        if YES.match(text) and mem.get("offered_ticket"):
            mem.pop("offered_ticket")
            async for e in self._ticket(session, ctx, mem.get("last_problem", text)):
                yield e
            return
        mem.pop("offered_ticket", None)

        # A short follow-up ("the headphones", "order 1003") answers the question we just asked.
        follow_up = mem.pop("pending_intent", None)
        has_intent = any(p.search(text) for p in (HUMAN, CANCEL, RETURN, TRACK, PRODUCT, LIST_ORDERS)) or bool(PRICE_RE.search(text))
        if follow_up and not has_intent:
            text = f"{follow_up} {text}"

        if HUMAN.search(text):
            handler = self._ticket(session, ctx, text)
        elif CANCEL.search(text):
            handler = self._cancel(session, ctx, text)
        elif RETURN.search(text) and not (POLICY_Q.search(text) and not m):
            handler = self._return(session, ctx, text)
        elif TRACK.search(text):
            handler = self._track(session, ctx, text)
        elif PRODUCT.search(text) or PRICE_RE.search(text):
            handler = self._products(session, ctx, text)
        elif LIST_ORDERS.search(text):
            handler = self._list(session, ctx)
        elif m and (ORDER_INFO.search(text) or len(tokenize(text)) <= 3):
            handler = self._order_info(session, ctx)
        else:
            handler = self._policy(session, ctx, text)

        async for e in handler:
            yield e

    async def resume(self, session: Session, approved: bool) -> AsyncIterator[Event]:
        action = session.pending
        session.pending = None
        ctx = session.context(self.store)
        if not approved:
            async for e in self._say(session, "No problem, I haven't changed anything. Is there anything else I can help with?"):
                yield e
            return
        result = await self._use(session, ctx, action.tool, action.args, events := [], call_id=action.call_id)
        for e in events:
            yield e
        if "error" in result:
            text = f"I couldn't do that: {result['error']}"
        elif action.tool == "cancel_order":
            text = f"Done. Order #{result['order_id']} is cancelled and {result['refund']} will be refunded to your original payment method within 5 to 7 business days."
        else:
            text = (f"Your return is set up. Return number **{result['return_id']}** for the {result['item']}. "
                    f"{result['next_steps']} You'll get {result['refund']} back.")
        async for e in self._say(session, text):
            yield e

    # ------------------------------------------------------------ intents

    async def _ticket(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        priority = "high" if URGENT.search(text) else "normal"
        r = await self._use(session, ctx, "create_support_ticket", {"summary": text[:500], "priority": priority}, events)
        for e in events:
            yield e
        async for e in self._say(session, f"I've passed this to our support team. Your ticket is **{r['ticket_id']}** "
                                          f"({r['priority']} priority), and someone will reply {r['response_time']}."):
            yield e

    async def _cancel(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        order_id = await self._resolve_order(session, ctx, text, events)
        for e in events:
            yield e
        events.clear()
        if not order_id:
            r = await self._use(session, ctx, "list_orders", {"status": "processing"}, events)
            for e in events:
                yield e
            orders = r["orders"]
            if not orders:
                async for e in self._say(session, "You don't have any orders that can still be cancelled. Orders can only be cancelled while they're processing; shipped orders can be returned once they arrive."):
                    yield e
                return
            if len(orders) > 1:
                listing = "\n".join(f"- #{o['order_id']}: {', '.join(i['name'] for i in o['items'])} ({o['total']})" for o in orders)
                session.memory["pending_intent"] = "cancel"
                async for e in self._say(session, f"These orders can still be cancelled:\n\n{listing}\n\nWhich one would you like to cancel?"):
                    yield e
                return
            order_id = orders[0]["order_id"]
            session.memory["order_id"] = order_id
        async for e in self._ask(session, ctx, "cancel_order", {"order_id": order_id, "reason": text[:300]}):
            yield e

    async def _return(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        order_id = await self._resolve_order(session, ctx, text, events)
        for e in events:
            yield e
        events.clear()
        if not order_id:
            r = await self._use(session, ctx, "list_orders", {"status": "delivered"}, events)
            for e in events:
                yield e
            events.clear()
            returnable = [o for o in r["orders"] if o.get("returnable")]
            matching = [o for o in returnable if self._match_item(o['items'], text)]
            candidates = matching or returnable
            if not candidates:
                async for e in self._say(session, "I couldn't find any delivered orders that are still inside the 30-day return window."):
                    yield e
                return
            if len(candidates) > 1:
                listing = "\n".join(f"- #{o['order_id']}: {', '.join(i['name'] for i in o['items'])}" for o in candidates)
                session.memory["pending_intent"] = "return"
                async for e in self._say(session, f"Which order is the item from?\n\n{listing}"):
                    yield e
                return
            order_id = candidates[0]["order_id"]
            session.memory["order_id"] = order_id

        order = await self._use(session, ctx, "get_order", {"order_id": order_id}, events)
        for e in events:
            yield e
        if "error" in order:
            async for e in self._say(session, order["error"]):
                yield e
            return
        if order["status"] != "delivered":
            async for e in self._say(session, f"Order #{order_id} is {order['status']}, so it can't be returned yet."
                                              + (" Since it hasn't shipped, I can cancel it instead if you like." if order["status"] == "processing" else "")):
                yield e
            return
        if not order.get("returnable"):
            async for e in self._say(session, f"The 30-day return window for order #{order_id} ended on {order['return_window_ends']}, so I can't start a return. "
                                              "If the item is faulty, it may still be covered by the warranty. Would you like me to create a support ticket?"):
                yield e
            session.memory["offered_ticket"] = True
            session.memory["last_problem"] = f"Warranty question about order #{order_id}: {text}"
            return
        item = self._match_item(order["items"], text) or (order["items"][0] if len(order["items"]) == 1 else None)
        if not item:
            listing = "\n".join(f"- {i['name']} ({i['sku']})" for i in order["items"])
            session.memory["pending_intent"] = "return"
            async for e in self._say(session, f"Which item from order #{order_id} would you like to return?\n\n{listing}"):
                yield e
            return
        async for e in self._ask(session, ctx, "start_return", {"order_id": order_id, "sku": item["sku"], "reason": text[:300]}):
            yield e

    async def _track(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        order_id = await self._resolve_order(session, ctx, text, events)
        for e in events:
            yield e
        events.clear()
        if not order_id:
            r = await self._use(session, ctx, "list_orders", {"status": "shipped"}, events)
            orders = r["orders"]
            if len(orders) != 1:
                for e in events:
                    yield e
                if orders:
                    session.memory["pending_intent"] = "track"
                msg = ("You don't have any orders in transit right now." if not orders else
                       "You have more than one order on the way: " + ", ".join(f"#{o['order_id']}" for o in orders) + ". Which one should I check?")
                async for e in self._say(session, msg):
                    yield e
                return
            order_id = orders[0]["order_id"]
            session.memory["order_id"] = order_id
        r = await self._use(session, ctx, "track_shipment", {"order_id": order_id}, events)
        for e in events:
            yield e
        if "error" in r:
            msg = r["error"]
        elif not r.get("carrier"):
            msg = f"Order #{order_id} is {r['status']}. {r['note']}"
        else:
            msg = (f"Order #{r['order_id']} is with **{r['carrier']}** (tracking {r['tracking_number']}). "
                   f"Status: {r['status']}, last updated {r['last_update']}.")
            if r["status"] != "delivered":
                msg += f" Estimated delivery: **{r['estimated_delivery']}**."
            if "delay" in r["status"]:
                msg += " If it's more than 3 days past that date, I can open an investigation for you."
        async for e in self._say(session, msg):
            yield e

    async def _products(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        price = PRICE_RE.search(text)
        terms = [t for t in tokenize(PRICE_RE.sub(" ", text)) if t not in PRODUCT_STOPWORDS and not t.isdigit()]
        args = {"query": " ".join(terms) or text, "in_stock_only": True}
        if price:
            args["max_price"] = float(price.group(1))
        r = await self._use(session, ctx, "search_products", args, events)
        for e in events:
            yield e
        products = r.get("products", [])
        if not products:
            msg = "I couldn't find anything in stock that matches" + (f" under ${price.group(1)}" if price else "") + ". Want me to try a broader search?"
        else:
            lines = "\n".join(f"- **{p['name']}**: {p['price']}, rated {p['rating']}/5" for p in products[:3])
            msg = f"Here's what I found:\n\n{lines}"
        async for e in self._say(session, msg):
            yield e

    async def _list(self, session: Session, ctx: ToolContext):
        events: list[Event] = []
        r = await self._use(session, ctx, "list_orders", {}, events)
        for e in events:
            yield e
        lines = "\n".join(f"- #{o['order_id']} ({o['status']}): {', '.join(i['name'] for i in o['items'])}, {o['total']}" for o in r["orders"])
        async for e in self._say(session, f"Here are your orders:\n\n{lines}" if lines else "You don't have any orders yet."):
            yield e

    async def _order_info(self, session: Session, ctx: ToolContext):
        events: list[Event] = []
        r = await self._use(session, ctx, "get_order", {"order_id": session.memory["order_id"]}, events)
        for e in events:
            yield e
        if "error" in r:
            msg = r["error"]
        else:
            items = ", ".join(f"{i['name']} × {i['quantity']}" for i in r["items"])
            msg = f"Order #{r['order_id']} is **{r['status']}**. It contains {items}, total {r['total']}, placed on {r['placed_on']}."
        async for e in self._say(session, msg):
            yield e

    async def _policy(self, session: Session, ctx: ToolContext, text: str):
        events: list[Event] = []
        r = await self._use(session, ctx, "search_help_center", {"query": text}, events)
        for e in events:
            yield e
        articles = r["articles"]
        if not articles:
            session.memory["offered_ticket"] = True
            session.memory["last_problem"] = text
            msg = "I'm not sure about that one. Would you like me to create a ticket so a member of our team can help?"
        else:
            a = articles[0]
            msg = f"**{a['title']}**\n\n{a['text']}"
        async for e in self._say(session, msg):
            yield e

    # ------------------------------------------------------------ helpers

    async def _resolve_order(self, session: Session, ctx: ToolContext, text: str, events: list[Event]) -> str | None:
        """Which order is the customer talking about? An order number in this message wins; then a
        product they name ("my headphones"); then the order discussed earlier in the conversation."""
        if session.memory.get("explicit_order"):
            return session.memory["explicit_order"]
        words = set(tokenize(text)) - {"order", "item", "package"}
        if words:
            r = await self._use(session, ctx, "list_orders", {}, events)
            matches = [o for o in r["orders"] if self._match_item(o['items'], text)]
            if len(matches) == 1:
                session.memory["order_id"] = matches[0]["order_id"]
                return matches[0]["order_id"]
            if matches:
                return None
        return session.memory.get("order_id")

    async def _use(self, session: Session, ctx: ToolContext, name: str, args: dict, events: list[Event], call_id: str | None = None) -> dict:
        session.steps += 1
        cid = call_id or f"call_{uuid.uuid4().hex[:8]}"
        events.append(call_event(cid, name, args))
        result = run_tool(ctx, name, args)
        events.append(result_event(cid, name, result))
        return result

    async def _ask(self, session: Session, ctx: ToolContext, name: str, args: dict) -> AsyncIterator[Event]:
        """Ask the customer to approve a change, unless the business rules already rule it out."""
        assert TOOLS[name].requires_confirmation
        call_id = f"call_{uuid.uuid4().hex[:8]}"
        try:
            yield confirmation_event(session, ctx, name, args, call_id, [])
        except ToolError as exc:
            yield call_event(call_id, name, args)
            yield result_event(call_id, name, {"error": str(exc)})
            async for e in self._say(session, f"I can't do that: {exc}"):
                yield e

    def _match_item(self, items: list[dict], text: str) -> dict | None:
        """The item the customer is referring to, matched against product names and descriptions.
        Partial words count too, so "watch" finds "Smartwatch"."""
        words = set(tokenize(text)) - {"order", "item", "return", "cancel", "track", "package"}
        best, best_score = None, 0
        for item in items:
            product = self.store.one("SELECT name, description FROM products WHERE sku = ?", (item["sku"],)) or {}
            name_terms = set(tokenize(item["name"]))
            desc_terms = set(tokenize(product.get("description", "")))
            score = 0.0
            for w in words:
                if w in name_terms:
                    score += 2
                elif w in desc_terms:
                    score += 1
                elif len(w) >= 4 and any(w in t or t in w for t in name_terms if len(t) >= 4):
                    score += 1
            if score > best_score:
                best, best_score = item, score
        return best

    async def _say(self, session: Session, text: str) -> AsyncIterator[Event]:
        async for e in stream_text(text):
            yield e
        yield {"type": "done", "mode": self.mode, "steps": session.steps}

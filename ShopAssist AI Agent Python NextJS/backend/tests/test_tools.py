import json
from datetime import date

import pytest

from app.store import Store
from app.tools import TOOLS, ToolContext

TODAY = date(2026, 12, 10)


@pytest.fixture
def store():
    return Store(today=TODAY)


def run(store, customer, name, **args):
    return TOOLS[name].run(ToolContext(store, customer), args)


def test_every_tool_has_a_valid_json_schema():
    for tool in TOOLS.values():
        schema = tool.schema()
        json.dumps(schema)
        fn = schema["function"]
        assert fn["parameters"]["type"] == "object"
        assert fn["description"]


def test_orders_are_scoped_to_the_signed_in_customer(store):
    assert run(store, "cus_maya", "get_order", order_id="1001")["order_id"] == "1001"
    # Arjun's order looks exactly like a missing one to Maya.
    other = run(store, "cus_maya", "get_order", order_id="1004")
    missing = run(store, "cus_maya", "get_order", order_id="9999")
    assert "error" in other and "error" in missing
    assert other["error"].replace("1004", "X") == missing["error"].replace("9999", "X")
    assert all(o["order_id"] in {"1001", "1002", "1003"} for o in run(store, "cus_maya", "list_orders")["orders"])


def test_order_numbers_are_normalised(store):
    assert run(store, "cus_maya", "get_order", order_id="#1001")["order_id"] == "1001"
    assert run(store, "cus_maya", "get_order", order_id="order 1001")["order_id"] == "1001"


def test_only_processing_orders_can_be_cancelled(store):
    assert "error" in run(store, "cus_maya", "cancel_order", order_id="1002", reason="x")  # shipped
    result = run(store, "cus_maya", "cancel_order", order_id="1003", reason="found it cheaper")
    assert result["status"] == "cancelled" and result["refund"] == "$59.00"
    assert "error" in run(store, "cus_maya", "cancel_order", order_id="1003", reason="again")


def test_return_rules(store):
    ok = run(store, "cus_maya", "start_return", order_id="1001", sku="AUR-HP1", reason="too tight")
    assert ok["return_id"].startswith("RMA-") and ok["refund"] == "$199.00"
    assert "already" in run(store, "cus_maya", "start_return", order_id="1001", sku="AUR-HP1", reason="x")["error"]
    assert "isn't part of" in run(store, "cus_maya", "start_return", order_id="1001", sku="KEY-MX7", reason="x")["error"]
    assert "hasn't been delivered" in run(store, "cus_maya", "start_return", order_id="1002", sku="KEY-MX7", reason="x")["error"]
    assert "window" in run(store, "cus_arjun", "start_return", order_id="1004", sku="MON-4K27", reason="x")["error"]


def test_return_eligibility_is_reported_on_orders(store):
    assert run(store, "cus_maya", "get_order", order_id="1001")["returnable"] is True
    assert run(store, "cus_arjun", "get_order", order_id="1004")["returnable"] is False


def test_product_search_filters(store):
    names = [p["name"] for p in run(store, "cus_maya", "search_products", query="wireless earbuds", max_price=60)["products"]]
    assert names == ["Aurora Buds Lite"]  # Buds Pro is out of stock, and the mouse isn't earbuds
    with_oos = run(store, "cus_maya", "search_products", query="earbuds", in_stock_only=False)["products"]
    assert {p["name"] for p in with_oos} >= {"Aurora Buds Pro", "Aurora Buds Lite"}


def test_help_center_search(store):
    articles = run(store, "cus_maya", "search_help_center", query="how long until my refund arrives")["articles"]
    assert articles[0]["title"] == "When will I get my refund?"


def test_invalid_arguments_become_errors_not_crashes(store):
    assert "Invalid arguments" in run(store, "cus_maya", "list_orders", status="lost")["error"]
    assert "Invalid arguments" in run(store, "cus_maya", "get_order")["error"]


def test_tickets(store):
    t = run(store, "cus_sofia", "create_support_ticket", summary="Case arrived damaged", priority="high")
    assert t["ticket_id"] == "TCK-1001" and t["response_time"] == "within 4 hours"


def test_reset_restores_the_demo_data(store):
    run(store, "cus_maya", "cancel_order", order_id="1003", reason="x")
    store.reset()
    assert store.one("SELECT status FROM orders WHERE id = '1003'")["status"] == "processing"

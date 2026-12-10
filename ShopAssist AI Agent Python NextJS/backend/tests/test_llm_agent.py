"""The LLM agent loop, driven by a scripted fake of an OpenAI-compatible API."""

import json
from dataclasses import replace
from datetime import date

import httpx
import pytest

from app.agent import llm as llm_module
from app.agent.base import new_session
from app.agent.llm import LLMAgent
from app.config import settings
from app.store import Store


def tool_call(call_id, name, **args):
    return {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}


class FakeModel:
    """Returns the scripted replies in order and records every request it receives."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.requests = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(json.loads(request.content))
        message = self.replies.pop(0)
        return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", **message}}]})


@pytest.fixture
def make_agent(monkeypatch):
    def make(replies, **overrides):
        fake = FakeModel(replies)
        real = httpx.AsyncClient
        monkeypatch.setattr(llm_module.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(fake.handler)))
        cfg = replace(settings, llm_model="test-model", llm_api_key="sk-test", **overrides)
        store = Store(today=date(2026, 12, 10))
        return LLMAgent(cfg, store), store, fake

    return make


async def collect(gen):
    return [e async for e in gen]


def text_of(events):
    return "".join(e["text"] for e in events if e["type"] == "token")


async def test_reads_then_pauses_for_approval_then_acts(make_agent):
    agent, store, fake = make_agent([
        {"content": None, "tool_calls": [tool_call("c1", "get_order", order_id="1003")]},
        {"content": None, "tool_calls": [tool_call("c2", "cancel_order", order_id="1003", reason="found it cheaper")]},
        {"content": "Done! Order #1003 is cancelled and $59.00 will be refunded."},
    ])
    session = new_session("cus_maya", "Maya Chen")

    events = await collect(agent.respond(session, "Cancel my mouse order"))
    assert [e["type"] for e in events] == ["tool_call", "tool_result", "confirmation"]
    assert events[-1]["description"] == "Cancel order #1003 (Contour Ergonomic Mouse) and refund $59.00"
    assert store.one("SELECT status FROM orders WHERE id = '1003'")["status"] == "processing"  # not yet

    events = await collect(agent.resume(session, approved=True))
    assert store.one("SELECT status FROM orders WHERE id = '1003'")["status"] == "cancelled"
    assert "cancelled" in text_of(events)
    assert events[-1] == {"type": "done", "mode": "llm", "steps": 3}

    # The model saw the system prompt, the tools, and a tool result for every tool call.
    first = fake.requests[0]
    assert "Maya Chen" in first["messages"][0]["content"]
    assert {t["function"]["name"] for t in first["tools"]} >= {"get_order", "cancel_order", "start_return"}
    last = fake.requests[-1]["messages"]
    call_ids = [c["id"] for m in last if m.get("tool_calls") for c in m["tool_calls"]]
    result_ids = [m["tool_call_id"] for m in last if m["role"] == "tool"]
    assert call_ids == result_ids == ["c1", "c2"]


async def test_declining_tells_the_model_nothing_changed(make_agent):
    agent, store, fake = make_agent([
        {"content": None, "tool_calls": [tool_call("c1", "start_return", order_id="1001", sku="AUR-HP1", reason="tight")]},
        {"content": "No problem, I haven't started the return."},
    ])
    session = new_session("cus_maya", "Maya Chen")
    await collect(agent.respond(session, "Return my headphones"))
    events = await collect(agent.resume(session, approved=False))
    assert store.one("SELECT COUNT(*) AS n FROM returns")["n"] == 0
    tool_msg = next(m for m in fake.requests[-1]["messages"] if m["role"] == "tool")
    assert json.loads(tool_msg["content"])["declined"] is True
    assert "haven't" in text_of(events)


async def test_impossible_actions_are_refused_without_asking(make_agent):
    agent, store, fake = make_agent([
        {"content": None, "tool_calls": [tool_call("c1", "cancel_order", order_id="1002", reason="changed my mind")]},
        {"content": "Sorry, order #1002 has already shipped, so it can't be cancelled."},
    ])
    session = new_session("cus_maya", "Maya Chen")
    events = await collect(agent.respond(session, "Cancel order 1002"))
    assert not any(e["type"] == "confirmation" for e in events)
    assert session.pending is None
    result = next(e for e in events if e["type"] == "tool_result")
    assert result["ok"] is False and "shipped" in result["result"]["error"]


async def test_model_cannot_reach_other_customers(make_agent):
    agent, store, fake = make_agent([
        {"content": None, "tool_calls": [tool_call("c1", "get_order", order_id="1004")]},
        {"content": "I couldn't find order #1004 on your account."},
    ])
    events = await collect(agent.respond(new_session("cus_maya", "Maya Chen"), "Show order 1004"))
    result = next(e for e in events if e["type"] == "tool_result")
    assert "No order #1004" in result["result"]["error"]
    assert "Vista" not in json.dumps(events)


async def test_bad_tool_calls_are_reported_back_to_the_model(make_agent):
    agent, store, fake = make_agent([
        {"content": None, "tool_calls": [tool_call("c1", "delete_everything"), {"id": "c2", "type": "function", "function": {"name": "get_order", "arguments": "{not json"}}]},
        {"content": "Let me try that differently."},
    ])
    events = await collect(agent.respond(new_session("cus_maya", "Maya Chen"), "hi"))
    errors = [e["result"]["error"] for e in events if e["type"] == "tool_result"]
    assert "Unknown tool" in errors[0] and "not valid JSON" in errors[1]


async def test_step_limit_stops_runaway_loops(make_agent):
    looping = {"content": None, "tool_calls": [tool_call("c", "list_orders")]}
    agent, store, fake = make_agent([looping] * 3, max_steps=3)
    events = await collect(agent.respond(new_session("cus_maya", "Maya Chen"), "hi"))
    assert len(fake.requests) == 3
    assert "allowed number of steps" in text_of(events)

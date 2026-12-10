"""Shared pieces of both agents: sessions, events and tool execution.

Agents are async generators of events, which the API streams to the browser:

    {"type": "tool_call",    "id", "name", "args"}
    {"type": "tool_result",  "id", "name", "result", "ok"}
    {"type": "confirmation", "action_id", "tool", "args", "description"}   -> the turn pauses here
    {"type": "token",        "text"}                                        -> the final answer, in chunks
    {"type": "done",         "mode", "steps"}
"""

from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any

from ..store import Store
from ..tools import TOOLS, ToolContext, ToolError

Event = dict[str, Any]


@dataclass
class PendingAction:
    action_id: str
    tool: str
    args: dict
    call_id: str
    # Tool calls the model asked for in the same step, still to run after this one.
    remaining_calls: list[dict] = field(default_factory=list)


@dataclass
class Session:
    id: str
    customer_id: str
    customer_name: str
    # Conversation in OpenAI chat format (used by the LLM agent).
    messages: list[dict] = field(default_factory=list)
    # Small working memory for the offline planner.
    memory: dict = field(default_factory=dict)
    pending: PendingAction | None = None
    steps: int = 0

    def context(self, store: Store) -> ToolContext:
        return ToolContext(store=store, customer_id=self.customer_id)


def new_session(customer_id: str, customer_name: str) -> Session:
    return Session(id=uuid.uuid4().hex[:12], customer_id=customer_id, customer_name=customer_name)


def call_event(call_id: str, name: str, args: dict) -> Event:
    return {"type": "tool_call", "id": call_id, "name": name, "args": args}


def result_event(call_id: str, name: str, result: dict) -> Event:
    return {"type": "tool_result", "id": call_id, "name": name, "result": result, "ok": "error" not in result}


def confirmation_event(session: Session, ctx: ToolContext, name: str, args: dict, call_id: str, remaining: list[dict]) -> Event:
    """Pause the turn: store the action and ask the customer to approve it."""
    tool = TOOLS[name]
    parsed = tool.parse(args)  # raises ToolError for bad arguments, before asking the customer anything
    if tool.precheck:
        tool.precheck(ctx, parsed)  # raises ToolError if the action can't succeed
    action = PendingAction(uuid.uuid4().hex[:10], name, args, call_id, remaining)
    session.pending = action
    description = tool.describe_action(ctx, parsed) if tool.describe_action else name
    return {"type": "confirmation", "action_id": action.action_id, "tool": name, "args": args, "description": description}


def run_tool(ctx: ToolContext, name: str, args: dict) -> dict:
    tool = TOOLS.get(name)
    if not tool:
        return {"error": f"Unknown tool {name!r}."}
    return tool.run(ctx, args)


def parse_arguments(raw: str | dict | None) -> dict:
    if isinstance(raw, dict):
        return raw
    try:
        value = json.loads(raw or "{}")
        return value if isinstance(value, dict) else {}
    except json.JSONDecodeError as exc:
        raise ToolError(f"Arguments were not valid JSON: {exc.msg}") from exc


async def stream_text(text: str, delay: float = 0.01) -> AsyncIterator[Event]:
    """Send the final answer in small chunks so the UI can render it progressively."""
    words = text.split(" ")
    for i, word in enumerate(words):
        yield {"type": "token", "text": word if i == len(words) - 1 else word + " "}
        if delay:
            await asyncio.sleep(delay)

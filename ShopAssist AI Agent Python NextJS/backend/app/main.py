"""ShopAssist API: a customer-support agent that uses tools, asks before acting, and streams its work."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .agent.base import Event, Session, new_session
from .agent.llm import LLMAgent
from .agent.offline import OfflineAgent
from .config import Settings, settings as default_settings
from .store import Store
from .tools import TOOLS, ToolContext, list_orders, ListOrdersArgs

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("shopassist")

MAX_SESSIONS = 500


class NewSession(BaseModel):
    customer_id: str


class UserMessage(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class Decision(BaseModel):
    approve: bool


def _sse(event: Event) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"


def create_app(cfg: Settings = default_settings, store: Store | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.store = store or Store()
        app.state.sessions = {}
        log.info("Agent mode: %s", f"LLM ({cfg.llm_model})" if cfg.llm_enabled else "offline rule-based planner")
        yield

    app = FastAPI(title="ShopAssist API", version="1.0.0", lifespan=lifespan)

    def agent(request: Request):
        s = request.app.state.store
        return LLMAgent(cfg, s) if cfg.llm_enabled else OfflineAgent(s)

    def session(request: Request, session_id: str) -> Session:
        found = request.app.state.sessions.get(session_id)
        if not found:
            raise HTTPException(404, "Session not found. Start a new conversation.")
        return found

    async def stream(events: AsyncIterator[Event]) -> AsyncIterator[str]:
        try:
            async for event in events:
                yield _sse(event)
        except Exception as exc:  # keep the stream well-formed even if the model call fails
            log.warning("Agent turn failed: %s", exc)
            yield _sse({"type": "error", "message": "The assistant ran into a problem. Please try again."})
            yield _sse({"type": "done", "mode": "error", "steps": 0})

    def sse_response(events: AsyncIterator[Event]) -> StreamingResponse:
        return StreamingResponse(stream(events), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.get("/api/health")
    def health():
        return {
            "status": "ok",
            "mode": "llm" if cfg.llm_enabled else "offline",
            "model": cfg.llm_model or None,
            "tools": [{"name": t.name, "requires_confirmation": t.requires_confirmation} for t in TOOLS.values()],
        }

    @app.get("/api/customers")
    def customers(request: Request):
        s: Store = request.app.state.store
        return s.query(
            """SELECT c.id, c.name, c.email, c.tier, COUNT(o.id) AS orders FROM customers c
               LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY c.name"""
        )

    @app.post("/api/sessions", status_code=201)
    def create_session(body: NewSession, request: Request):
        s: Store = request.app.state.store
        customer = s.one("SELECT * FROM customers WHERE id = ?", (body.customer_id,))
        if not customer:
            raise HTTPException(404, "Unknown customer.")
        sessions: dict = request.app.state.sessions
        if len(sessions) >= MAX_SESSIONS:
            sessions.pop(next(iter(sessions)))  # drop the oldest
        sess = new_session(customer["id"], customer["name"])
        sessions[sess.id] = sess
        return {"session_id": sess.id, "customer": customer}

    @app.get("/api/sessions/{session_id}/account")
    def account(session_id: str, request: Request):
        sess = session(request, session_id)
        s: Store = request.app.state.store
        ctx = ToolContext(s, sess.customer_id)
        return {
            "orders": list_orders(ctx, ListOrdersArgs())["orders"],
            "returns": s.query(
                "SELECT r.* FROM returns r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = ? ORDER BY r.id DESC",
                (sess.customer_id,),
            ),
            "tickets": s.query("SELECT * FROM tickets WHERE customer_id = ? ORDER BY id DESC", (sess.customer_id,)),
        }

    @app.post("/api/sessions/{session_id}/messages")
    def send_message(session_id: str, body: UserMessage, request: Request):
        sess = session(request, session_id)
        if sess.pending:
            raise HTTPException(409, "Approve or decline the pending action first.")
        return sse_response(agent(request).respond(sess, body.text.strip()))

    @app.post("/api/sessions/{session_id}/actions/{action_id}")
    def decide(session_id: str, action_id: str, body: Decision, request: Request):
        sess = session(request, session_id)
        if not sess.pending or sess.pending.action_id != action_id:
            raise HTTPException(409, "That action is no longer waiting for approval.")
        return sse_response(agent(request).resume(sess, body.approve))

    @app.post("/api/reset", status_code=204)
    def reset(request: Request):
        request.app.state.store.reset()
        request.app.state.sessions.clear()

    return app


app = create_app()

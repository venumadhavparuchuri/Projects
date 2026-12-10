"""DocChat API: upload PDFs, then ask questions and get cited, streamed answers."""

from __future__ import annotations

import json
import logging
import re
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import answer
from .config import Settings, settings as default_settings
from .embeddings import create_embedder
from .ingest import IngestError, chunk_pages, extract_pages
from .retrieval import Hit, search
from .store import Store

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("docchat")


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20_000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    document_ids: list[str] | None = None


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=20)
    document_ids: list[str] | None = None
    mode: Literal["hybrid", "bm25", "vector"] = "hybrid"


def _hit_json(i: int, hit: Hit) -> dict:
    return {
        "n": i,
        "document_id": hit.chunk.document_id,
        "document_name": hit.chunk.document_name,
        "page": hit.chunk.page,
        "text": hit.chunk.text,
        "score": round(hit.score, 5),
        "bm25_rank": hit.bm25_rank,
        "vector_rank": hit.vector_rank,
    }


def _sse(event: str, data) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def ingest_pdf(store: Store, cfg: Settings, name: str, data: bytes, is_sample: bool = False) -> dict:
    pages = extract_pages(data)
    chunks = chunk_pages(pages, cfg.chunk_size, cfg.chunk_overlap)
    return store.add_document(name, data, chunks, len(pages), is_sample=is_sample)


def seed_samples(store: Store, cfg: Settings) -> None:
    if not cfg.sample_dir.exists():
        return
    for pdf in sorted(cfg.sample_dir.glob("*.pdf")):
        if store.find_by_name(pdf.name):
            continue
        try:
            ingest_pdf(store, cfg, pdf.name, pdf.read_bytes(), is_sample=True)
            log.info("Loaded sample document %s", pdf.name)
        except IngestError as exc:
            log.warning("Skipped sample %s: %s", pdf.name, exc)


def create_app(cfg: Settings = default_settings, embedder=None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        store = Store(cfg.data_dir, embedder or create_embedder(cfg))
        if cfg.seed_samples and not store.list_documents():
            seed_samples(store, cfg)
        app.state.store = store
        log.info("Embeddings: %s | LLM: %s", store.embedder.name, cfg.llm_model or "offline mode")
        yield
        store.db.close()

    app = FastAPI(title="DocChat API", version="1.0.0", lifespan=lifespan)

    def get_store(request: Request) -> Store:
        return request.app.state.store

    @app.get("/api/health")
    def health(request: Request):
        store = get_store(request)
        return {
            "status": "ok",
            "embeddings": store.embedder.name,
            "llm": {"enabled": cfg.llm_enabled, "model": cfg.llm_model or None},
            "documents": len(store.list_documents()),
        }

    @app.get("/api/documents")
    def list_documents(request: Request):
        return get_store(request).list_documents()

    @app.post("/api/documents", status_code=201)
    def upload_document(request: Request, file: UploadFile = File(...)):
        store = get_store(request)
        name = re.sub(r"[^\w.\- ()]", "_", file.filename or "document.pdf").strip() or "document.pdf"
        if not name.lower().endswith(".pdf"):
            raise HTTPException(400, "Only PDF files are supported.")
        data = file.file.read(cfg.max_upload_mb * 1024 * 1024 + 1)
        if len(data) > cfg.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"Files must be {cfg.max_upload_mb} MB or smaller.")
        if not data.startswith(b"%PDF"):
            raise HTTPException(400, "That file isn't a valid PDF.")

        base, n = name[:-4], 2
        while store.find_by_name(name):
            name = f"{base} ({n}).pdf"
            n += 1
        try:
            return ingest_pdf(store, cfg, name, data)
        except IngestError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.delete("/api/documents/{doc_id}", status_code=204)
    def delete_document(doc_id: str, request: Request):
        if not get_store(request).delete_document(doc_id):
            raise HTTPException(404, "Document not found.")

    @app.get("/api/documents/{doc_id}/file")
    def document_file(doc_id: str, request: Request):
        store = get_store(request)
        doc = store.get_document(doc_id)
        if not doc or not store.file_path(doc_id).exists():
            raise HTTPException(404, "Document not found.")
        return FileResponse(
            store.file_path(doc_id),
            media_type="application/pdf",
            headers={"Content-Disposition": f'inline; filename="{doc["name"]}"'},
        )

    @app.post("/api/search")
    def search_chunks(req: SearchRequest, request: Request):
        hits = search(get_store(request), req.query, req.top_k, req.document_ids, req.mode)
        return [_hit_json(i, h) for i, h in enumerate(hits, start=1)]

    @app.post("/api/chat")
    async def chat(req: ChatRequest, request: Request):
        store = get_store(request)
        question = req.question.strip()
        hits = await run_in_threadpool(search, store, question, cfg.top_k, req.document_ids)
        history = [t.model_dump() for t in req.history]

        async def events():
            if not hits:
                yield _sse("sources", [])
                async for token in answer.stream_text("There are no documents to search yet. Upload a PDF to get started."):
                    yield _sse("token", {"text": token})
                yield _sse("done", {"mode": "offline"})
                return

            if cfg.llm_enabled:
                yield _sse("sources", [_hit_json(i, h) for i, h in enumerate(hits, start=1)])
                started = False
                try:
                    async for token in answer.stream_llm(cfg, answer.build_messages(question, hits, history)):
                        started = True
                        yield _sse("token", {"text": token})
                    yield _sse("done", {"mode": "llm", "model": cfg.llm_model})
                    return
                except Exception as exc:
                    log.warning("LLM call failed: %s", exc)
                    if started:
                        yield _sse("error", {"message": "The answer was cut off because the model stopped responding."})
                        yield _sse("done", {"mode": "llm", "model": cfg.llm_model})
                        return
                    yield _sse("notice", {"message": "The language model is unavailable, so this answer quotes the documents directly."})

            text, used = answer.offline_answer(question, hits, store.bm25.idf)
            if not cfg.llm_enabled:
                # Offline mode only shows the passages the answer actually quotes.
                kept = [hits[i] for i in used]
                renumber = {old + 1: new for new, old in enumerate(used, start=1)}
                text = re.sub(r"\[(\d+)\]", lambda m: f"[{renumber.get(int(m.group(1)), m.group(1))}]", text)
                yield _sse("sources", [_hit_json(i, h) for i, h in enumerate(kept, start=1)])
            async for token in answer.stream_text(text):
                yield _sse("token", {"text": token})
            yield _sse("done", {"mode": "offline"})

        return StreamingResponse(
            events(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    return app


app = create_app()

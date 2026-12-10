"""SQLite storage for documents and chunks, plus an in-memory search index.

Chunk embeddings are stored as float32 blobs next to the text. On startup (and after
every change) the vectors are loaded into one numpy matrix, so vector search is a
single matrix-vector product. That comfortably handles tens of thousands of chunks;
past that, swap this module for pgvector or a dedicated vector database.
"""

from __future__ import annotations

import sqlite3
import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from .bm25 import BM25
from .ingest import Chunk

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    pages INTEGER NOT NULL,
    size_bytes INTEGER NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    embedding BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks(document_id);
"""


@dataclass
class StoredChunk:
    id: int
    document_id: str
    document_name: str
    page: int
    text: str


class Store:
    def __init__(self, data_dir: Path, embedder):
        self.data_dir = data_dir
        self.files_dir = data_dir / "files"
        self.files_dir.mkdir(parents=True, exist_ok=True)
        self.embedder = embedder
        self._lock = threading.RLock()
        self.db = sqlite3.connect(data_dir / "docchat.db", check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(SCHEMA)
        self._reembed_if_model_changed()
        self._rebuild_index()

    # ---- documents ----

    def add_document(self, name: str, data: bytes, chunks: list[Chunk], pages: int, is_sample: bool = False) -> dict:
        doc_id = uuid.uuid4().hex[:12]
        vectors = self.embedder.embed_documents([c.text for c in chunks])
        with self._lock:
            (self.files_dir / f"{doc_id}.pdf").write_bytes(data)
            self.db.execute(
                "INSERT INTO documents (id, name, pages, size_bytes, is_sample, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (doc_id, name, pages, len(data), int(is_sample), datetime.now(timezone.utc).isoformat()),
            )
            self.db.executemany(
                "INSERT INTO chunks (document_id, page, text, embedding) VALUES (?, ?, ?, ?)",
                [(doc_id, c.page, c.text, v.astype(np.float32).tobytes()) for c, v in zip(chunks, vectors)],
            )
            self.db.commit()
            self._rebuild_index()
        return self.get_document(doc_id)

    def list_documents(self) -> list[dict]:
        rows = self.db.execute(
            """SELECT d.*, COUNT(c.id) AS chunks FROM documents d
               LEFT JOIN chunks c ON c.document_id = d.id
               GROUP BY d.id ORDER BY d.is_sample, d.created_at DESC"""
        ).fetchall()
        return [self._doc(r) for r in rows]

    def get_document(self, doc_id: str) -> dict | None:
        row = self.db.execute(
            """SELECT d.*, COUNT(c.id) AS chunks FROM documents d
               LEFT JOIN chunks c ON c.document_id = d.id WHERE d.id = ? GROUP BY d.id""",
            (doc_id,),
        ).fetchone()
        return self._doc(row) if row else None

    def find_by_name(self, name: str) -> dict | None:
        row = self.db.execute("SELECT id FROM documents WHERE name = ?", (name,)).fetchone()
        return self.get_document(row["id"]) if row else None

    def delete_document(self, doc_id: str) -> bool:
        with self._lock:
            cur = self.db.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
            self.db.commit()
            (self.files_dir / f"{doc_id}.pdf").unlink(missing_ok=True)
            self._rebuild_index()
            return cur.rowcount > 0

    def file_path(self, doc_id: str) -> Path:
        return self.files_dir / f"{doc_id}.pdf"

    @staticmethod
    def _doc(row: sqlite3.Row) -> dict:
        return {
            "id": row["id"],
            "name": row["name"],
            "pages": row["pages"],
            "chunks": row["chunks"],
            "size_bytes": row["size_bytes"],
            "is_sample": bool(row["is_sample"]),
            "created_at": row["created_at"],
        }

    # ---- index ----

    def _rebuild_index(self) -> None:
        with self._lock:
            rows = self.db.execute(
                """SELECT c.id, c.document_id, d.name, c.page, c.text, c.embedding
                   FROM chunks c JOIN documents d ON d.id = c.document_id ORDER BY c.id"""
            ).fetchall()
            self.chunks = [StoredChunk(r["id"], r["document_id"], r["name"], r["page"], r["text"]) for r in rows]
            if rows:
                self.matrix = np.stack([np.frombuffer(r["embedding"], dtype=np.float32) for r in rows])
            else:
                self.matrix = np.zeros((0, 1), dtype=np.float32)
            self.bm25 = BM25([c.text for c in self.chunks])

    def _reembed_if_model_changed(self) -> None:
        """Stored vectors are only comparable with the model that made them."""
        row = self.db.execute("SELECT value FROM meta WHERE key = 'embedder'").fetchone()
        if row and row["value"] == self.embedder.name:
            return
        rows = self.db.execute("SELECT id, text FROM chunks ORDER BY id").fetchall()
        if rows:
            vectors = self.embedder.embed_documents([r["text"] for r in rows])
            self.db.executemany(
                "UPDATE chunks SET embedding = ? WHERE id = ?",
                [(v.astype(np.float32).tobytes(), r["id"]) for r, v in zip(rows, vectors)],
            )
        self.db.execute(
            "INSERT INTO meta (key, value) VALUES ('embedder', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (self.embedder.name,),
        )
        self.db.commit()

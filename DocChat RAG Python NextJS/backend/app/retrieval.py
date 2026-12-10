"""Hybrid retrieval: BM25 keyword search + vector search, merged with Reciprocal Rank Fusion.

Keyword search is strong on exact terms (error codes, product names, numbers); vector
search is strong on paraphrases. RRF combines the two rankings without needing their
scores to be on the same scale: each chunk gets sum(1 / (k + rank)) over both lists.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np

from .store import Store, StoredChunk

Mode = Literal["hybrid", "bm25", "vector"]
RRF_K = 60
CANDIDATES = 30


@dataclass
class Hit:
    chunk: StoredChunk
    score: float
    bm25_rank: int | None
    vector_rank: int | None


def _ranking(scores: np.ndarray, allowed: np.ndarray, require_positive: bool) -> list[int]:
    scores = np.where(allowed, scores, -np.inf)
    order = np.argsort(-scores)[:CANDIDATES]
    return [int(i) for i in order if np.isfinite(scores[i]) and (scores[i] > 0 or not require_positive)]


def search(
    store: Store,
    query: str,
    top_k: int = 5,
    document_ids: list[str] | None = None,
    mode: Mode = "hybrid",
) -> list[Hit]:
    chunks = store.chunks
    if not chunks or not query.strip():
        return []

    allowed = np.ones(len(chunks), dtype=bool)
    if document_ids:
        wanted = set(document_ids)
        allowed = np.array([c.document_id in wanted for c in chunks])

    bm25_order: list[int] = []
    vector_order: list[int] = []
    if mode in ("hybrid", "bm25"):
        bm25_order = _ranking(store.bm25.scores(query), allowed, require_positive=True)
    if mode in ("hybrid", "vector"):
        query_vec = store.embedder.embed_query(query)
        vector_order = _ranking(store.matrix @ query_vec, allowed, require_positive=False)

    fused: dict[int, float] = {}
    bm25_rank = {idx: rank for rank, idx in enumerate(bm25_order, start=1)}
    vector_rank = {idx: rank for rank, idx in enumerate(vector_order, start=1)}
    for ranks in (bm25_rank, vector_rank):
        for idx, rank in ranks.items():
            fused[idx] = fused.get(idx, 0.0) + 1.0 / (RRF_K + rank)

    best = sorted(fused, key=fused.get, reverse=True)[:top_k]
    return [Hit(chunks[i], fused[i], bm25_rank.get(i), vector_rank.get(i)) for i in best]

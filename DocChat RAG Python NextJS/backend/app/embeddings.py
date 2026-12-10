"""Embedding providers.

* ``fastembed``: a small local ONNX model (BAAI/bge-small-en-v1.5 by default). Downloaded
  once (~70 MB) on first use, then runs on CPU with no API key.
* ``openai``: any OpenAI-compatible ``/embeddings`` endpoint (OpenAI, Ollama, ...).
* ``hashing``: a dependency-free fallback that hashes words and character trigrams into a
  fixed-size vector. Not semantic, but fast, deterministic and good enough to make the
  demo work offline; combined with BM25 it still retrieves well.

``auto`` tries fastembed and falls back to hashing if the model can't be loaded.
"""

from __future__ import annotations

import hashlib
import logging
from typing import Protocol

import httpx
import numpy as np

from .config import Settings
from .text import tokenize

log = logging.getLogger(__name__)


class Embedder(Protocol):
    name: str

    def embed_documents(self, texts: list[str]) -> np.ndarray: ...

    def embed_query(self, text: str) -> np.ndarray: ...


def _normalize(matrix: np.ndarray) -> np.ndarray:
    matrix = np.asarray(matrix, dtype=np.float32)
    norms = np.linalg.norm(matrix, axis=-1, keepdims=True)
    return matrix / np.maximum(norms, 1e-12)


class HashingEmbedder:
    def __init__(self, dim: int = 1024):
        self.dim = dim
        self.name = f"hashing-{dim}"

    def _features(self, text: str) -> list[str]:
        words = tokenize(text)
        feats = list(words)
        feats += [f"{a}_{b}" for a, b in zip(words, words[1:])]  # word bigrams
        for w in words:  # character trigrams help with typos and word variants
            padded = f"#{w}#"
            feats += [padded[i : i + 3] for i in range(len(padded) - 2)]
        return feats

    def _vector(self, text: str) -> np.ndarray:
        vec = np.zeros(self.dim, dtype=np.float32)
        for feat in self._features(text):
            h = int.from_bytes(hashlib.blake2b(feat.encode(), digest_size=8).digest(), "little")
            vec[h % self.dim] += 1.0 if (h >> 63) & 1 else -1.0
        return np.sign(vec) * np.log1p(np.abs(vec))  # dampen frequent features

    def embed_documents(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dim), dtype=np.float32)
        return _normalize(np.stack([self._vector(t) for t in texts]))

    def embed_query(self, text: str) -> np.ndarray:
        return self.embed_documents([text])[0]


class FastEmbedEmbedder:
    def __init__(self, model_name: str, cache_dir: str | None = None):
        from fastembed import TextEmbedding  # imported lazily: optional dependency

        self.model = TextEmbedding(model_name=model_name, cache_dir=cache_dir)
        self.name = f"fastembed:{model_name}"

    def embed_documents(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 1), dtype=np.float32)
        return _normalize(np.stack(list(self.model.passage_embed(texts))))

    def embed_query(self, text: str) -> np.ndarray:
        return _normalize(np.stack(list(self.model.query_embed(text))))[0]


class OpenAIEmbedder:
    def __init__(self, base_url: str, api_key: str, model: str):
        self.url = f"{base_url}/embeddings"
        self.headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self.model = model
        self.name = f"openai:{model}"

    def _embed(self, texts: list[str]) -> np.ndarray:
        vectors: list[list[float]] = []
        with httpx.Client(timeout=60) as client:
            for start in range(0, len(texts), 64):
                resp = client.post(
                    self.url, headers=self.headers, json={"model": self.model, "input": texts[start : start + 64]}
                )
                resp.raise_for_status()
                data = sorted(resp.json()["data"], key=lambda d: d["index"])
                vectors += [d["embedding"] for d in data]
        return _normalize(np.array(vectors))

    def embed_documents(self, texts: list[str]) -> np.ndarray:
        return self._embed(texts) if texts else np.zeros((0, 1), dtype=np.float32)

    def embed_query(self, text: str) -> np.ndarray:
        return self._embed([text])[0]


def create_embedder(settings: Settings) -> Embedder:
    kind = settings.embeddings.lower()
    if kind == "hashing":
        return HashingEmbedder()
    if kind == "openai":
        return OpenAIEmbedder(settings.llm_base_url, settings.llm_api_key, settings.embedding_model)
    if kind in ("fastembed", "auto"):
        try:
            cache = str(settings.data_dir / "models")
            embedder = FastEmbedEmbedder(settings.embedding_model, cache_dir=cache)
            embedder.embed_query("warm up")
            log.info("Using local embedding model %s", settings.embedding_model)
            return embedder
        except Exception as exc:
            if kind == "fastembed":
                raise
            log.warning("Local embedding model unavailable (%s). Falling back to hashing embeddings.", exc)
            return HashingEmbedder()
    raise ValueError(f"Unknown EMBEDDINGS setting: {settings.embeddings}")

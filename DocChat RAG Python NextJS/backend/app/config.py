"""Settings, read from environment variables (or a .env file next to the backend)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader so the project has no extra dependency for it."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BACKEND_DIR / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("DATA_DIR", BACKEND_DIR / "data")))
    sample_dir: Path = BACKEND_DIR / "sample_docs"
    seed_samples: bool = os.environ.get("SEED_SAMPLES", "true").lower() != "false"

    # Embeddings: "auto" tries the local fastembed model and falls back to the
    # built-in hashing embedder if it can't be loaded. Also "fastembed", "hashing", "openai".
    embeddings: str = os.environ.get("EMBEDDINGS", "auto")
    embedding_model: str = os.environ.get("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")

    # Any OpenAI-compatible chat API: OpenAI, Groq, Together, or a local Ollama
    # (LLM_BASE_URL=http://localhost:11434/v1, LLM_MODEL=llama3.1). Leave LLM_MODEL
    # empty to run in offline mode, which answers by quoting the best passages.
    llm_base_url: str = os.environ.get("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    llm_api_key: str = os.environ.get("LLM_API_KEY", "")
    llm_model: str = os.environ.get("LLM_MODEL", "")

    chunk_size: int = _int("CHUNK_SIZE", 900)
    chunk_overlap: int = _int("CHUNK_OVERLAP", 150)
    top_k: int = _int("TOP_K", 5)
    max_upload_mb: int = _int("MAX_UPLOAD_MB", 20)

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_model)


settings = Settings()

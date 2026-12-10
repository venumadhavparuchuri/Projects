"""Settings, read from environment variables (or a .env file next to the backend)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BACKEND_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    # Any OpenAI-compatible chat API with tool calling: OpenAI, Groq, or Ollama
    # (LLM_BASE_URL=http://localhost:11434/v1, LLM_MODEL=llama3.1). Leave LLM_MODEL
    # empty to use the offline rule-based planner.
    llm_base_url: str = os.environ.get("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    llm_api_key: str = os.environ.get("LLM_API_KEY", "")
    llm_model: str = os.environ.get("LLM_MODEL", "")
    max_steps: int = int(os.environ.get("AGENT_MAX_STEPS", "6"))

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_model)


settings = Settings()

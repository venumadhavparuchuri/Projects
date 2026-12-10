from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.embeddings import HashingEmbedder
from app.main import create_app

SAMPLES = Path(__file__).resolve().parent.parent / "sample_docs"


@pytest.fixture
def cfg(tmp_path):
    return replace(settings, data_dir=tmp_path, llm_model="", seed_samples=True)


@pytest.fixture
def client(cfg):
    app = create_app(cfg, embedder=HashingEmbedder())
    with TestClient(app) as c:
        yield c


def read_sse(response) -> list[tuple[str, object]]:
    import json

    events = []
    for block in response.text.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events

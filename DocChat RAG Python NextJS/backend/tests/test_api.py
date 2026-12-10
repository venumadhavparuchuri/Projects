import httpx

from app import answer
from app.embeddings import HashingEmbedder
from app.main import create_app
from fastapi.testclient import TestClient

from .conftest import SAMPLES, read_sse


def test_samples_are_loaded_on_first_start(client):
    docs = client.get("/api/documents").json()
    assert {d["name"] for d in docs} == {p.name for p in SAMPLES.glob("*.pdf")}
    assert all(d["is_sample"] and d["chunks"] > 0 for d in docs)
    health = client.get("/api/health").json()
    assert health["llm"]["enabled"] is False and health["documents"] == 3


def test_search_finds_the_right_page(client):
    hits = client.post("/api/search", json={"query": "What does error E4 mean?"}).json()
    assert hits[0]["document_name"] == "Aurora T3 Thermostat Manual.pdf"
    assert hits[0]["page"] == 4


def test_search_can_be_limited_to_documents(client):
    docs = {d["name"]: d["id"] for d in client.get("/api/documents").json()}
    handbook = docs["Northwind Employee Handbook.pdf"]
    hits = client.post("/api/search", json={"query": "error code", "document_ids": [handbook]}).json()
    assert hits and all(h["document_id"] == handbook for h in hits)


def test_upload_view_and_delete(client):
    data = (SAMPLES / "Kafka Operations Runbook.pdf").read_bytes()
    res = client.post("/api/documents", files={"file": ("runbook.pdf", data, "application/pdf")})
    assert res.status_code == 201
    doc = res.json()
    assert doc["pages"] == 4 and not doc["is_sample"]

    again = client.post("/api/documents", files={"file": ("runbook.pdf", data, "application/pdf")}).json()
    assert again["name"] == "runbook (2).pdf"

    pdf = client.get(f"/api/documents/{doc['id']}/file")
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"

    assert client.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert client.get(f"/api/documents/{doc['id']}/file").status_code == 404


def test_upload_rejects_bad_files(client):
    assert client.post("/api/documents", files={"file": ("notes.txt", b"hi", "text/plain")}).status_code == 400
    assert client.post("/api/documents", files={"file": ("fake.pdf", b"hello", "application/pdf")}).status_code == 400


def test_offline_chat_answers_with_citations(client):
    res = client.post("/api/chat", json={"question": "How many vacation days do I get?"})
    events = read_sse(res)
    kinds = [e for e, _ in events]
    assert kinds[0] == "sources" and kinds[-1] == "done"
    sources = events[0][1]
    text = "".join(d["text"] for e, d in events if e == "token")
    assert "20 days of paid vacation" in text
    assert "[1]" in text
    assert sources[0]["document_name"] == "Northwind Employee Handbook.pdf" and sources[0]["page"] == 2


def test_offline_chat_says_when_it_cannot_answer(client):
    events = read_sse(client.post("/api/chat", json={"question": "What is the capital of Mongolia?"}))
    text = "".join(d["text"] for e, d in events if e == "token")
    assert "couldn't find" in text
    assert events[0] == ("sources", [])


def test_llm_mode_streams_model_output(cfg, monkeypatch):
    """Points the app at a fake OpenAI-compatible server and checks the streamed reply."""
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["body"] = request.read().decode()
        seen["auth"] = request.headers.get("authorization")
        chunks = ["You get ", "20 vacation days ", "per year [1]."]
        body = "".join(f'data: {{"choices":[{{"delta":{{"content":"{c}"}}}}]}}\n\n' for c in chunks) + "data: [DONE]\n\n"
        return httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(answer.httpx, "AsyncClient", lambda **kw: real_client(transport=httpx.MockTransport(handler)))

    llm_cfg = cfg.__class__(**{**cfg.__dict__, "llm_model": "test-model", "llm_api_key": "sk-test"})
    with TestClient(create_app(llm_cfg, embedder=HashingEmbedder())) as client:
        events = read_sse(client.post("/api/chat", json={"question": "How many vacation days do I get?"}))

    text = "".join(d["text"] for e, d in events if e == "token")
    assert text == "You get 20 vacation days per year [1]."
    assert events[-1] == ("done", {"mode": "llm", "model": "test-model"})
    assert seen["auth"] == "Bearer sk-test"
    assert "Northwind Employee Handbook.pdf, page 2" in seen["body"]


def test_llm_failure_falls_back_to_offline_answer(cfg, monkeypatch):
    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        answer.httpx,
        "AsyncClient",
        lambda **kw: real_client(transport=httpx.MockTransport(lambda r: httpx.Response(401, text="bad key"))),
    )
    llm_cfg = cfg.__class__(**{**cfg.__dict__, "llm_model": "test-model"})
    with TestClient(create_app(llm_cfg, embedder=HashingEmbedder())) as client:
        events = read_sse(client.post("/api/chat", json={"question": "What does error E4 mean?"}))

    assert any(e == "notice" for e, _ in events)
    text = "".join(d["text"] for e, d in events if e == "token")
    assert "short cycling" in text.lower()

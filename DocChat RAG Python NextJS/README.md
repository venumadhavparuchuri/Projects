# DocChat: Ask Your Documents (RAG)

Upload PDFs and ask questions in plain English. DocChat finds the most relevant passages with **hybrid search** (BM25 keywords + vector embeddings), streams an answer token by token, and cites the **exact page** each fact came from. Click a citation to open the PDF at that page.

**Stack:** Python · FastAPI · NumPy · SQLite · Next.js 16 · React 19 · TypeScript · Tailwind CSS · Docker

![DocChat answering a question with a page-level citation](docs/screenshot.png)

## Highlights

- **Retrieval-augmented generation, end to end:** PDF parsing, chunking, embeddings, hybrid retrieval, prompt building and streaming answers.
- **Hybrid search with Reciprocal Rank Fusion.** BM25 is implemented from scratch and catches exact terms (error codes, numbers, names). Vector search catches paraphrases. RRF merges the two rankings without having to calibrate their scores.
- **Citations you can check:** chunks never cross page boundaries, so every `[n]` in an answer maps to one page of one PDF.
- **Works with any OpenAI-compatible model:** OpenAI, Groq, Together, or **Ollama running locally for free**.
- **Runs with no API key at all.** Offline mode answers by quoting the best-matching sentences, so the demo works out of the box.
- **Measured, not guessed:** an evaluation script scores retrieval quality (Hit@k, MRR) on a labelled question set.
- **Streaming over Server-Sent Events** from FastAPI through the Next.js proxy to the UI, with a Stop button.
- **Sensible PDF cleanup:** running headers and footers are detected and removed, and headings are kept separate from body text.
- Narrow the search to selected documents, upload by drag and drop, and get clear errors for scanned, encrypted or invalid files.

## Quick start

### Option 1: Docker

```bash
docker compose up --build
```

Open http://localhost:3000. Three sample documents (an employee handbook, a thermostat manual and a Kafka runbook) are loaded on first start so you can try it right away.

### Option 2: run locally

**Backend** (Python 3.11+), on http://localhost:8000

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

**Frontend** (Node 20+), on http://localhost:3000

```bash
cd frontend
npm install
npm run dev
```

The first start downloads a small local embedding model (~70 MB). To skip that, set `EMBEDDINGS=hashing`.

### Use a real language model

Without a model, DocChat runs in **offline mode** and answers with quoted sentences. To get written answers, copy `backend/.env.example` to `backend/.env` and pick one:

```bash
# Free and local with Ollama (https://ollama.com): run `ollama pull llama3.1` first
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.1

# OpenAI
LLM_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
```

For Docker, put the same variables in a `.env` file next to `docker-compose.yml`.

## How it works

```mermaid
flowchart LR
    subgraph Ingest
        A[PDF upload] --> B[Extract text per page<br/>strip headers/footers]
        B --> C[Chunk ~900 chars<br/>sentence-aware, 150 overlap]
        C --> D[Embed chunks]
        D --> E[(SQLite<br/>text + vectors)]
    end
    subgraph Ask
        Q[Question] --> K[BM25 keyword search]
        Q --> V[Vector search]
        E --> K & V
        K --> F[Reciprocal Rank Fusion]
        V --> F
        F --> P[Top 5 passages<br/>numbered sources]
        P --> L{LLM configured?}
        L -- yes --> M[Prompt with sources<br/>stream tokens]
        L -- no --> O[Quote best sentences]
        M --> S[SSE stream to UI<br/>with citations]
        O --> S
    end
```

1. **Ingest.** `pypdf` extracts text page by page. Lines that repeat at the top or bottom of most pages (running headers, "Page 3") are removed, and lines are re-flowed into paragraphs. Each page is split into ~900-character chunks on sentence boundaries, with the last ~150 characters repeated at the start of the next chunk so facts on a boundary aren't lost. Chunks never span two pages.
2. **Embed.** Chunks are embedded with `BAAI/bge-small-en-v1.5` via [fastembed](https://github.com/qdrant/fastembed), a small ONNX model that runs on CPU. The vectors are stored in SQLite as float32 blobs and loaded into one NumPy matrix, so a search is a single matrix-vector product.
3. **Retrieve.** The question runs through BM25 and vector search in parallel. Each produces a ranked list, and RRF scores every chunk as `Σ 1 / (60 + rank)`. Chunks that rank well in both lists rise to the top.
4. **Answer.** The top 5 chunks become numbered sources in a prompt that requires `[n]` citations and tells the model to say so when the answer isn't there. The reply streams back as Server-Sent Events.

## Evaluation

`backend/eval/questions.json` has 24 questions about the sample documents, each labelled with the page that answers it. Several are deliberately worded differently from the text ("Is there money I can put toward a gym?" vs. "wellness allowance … gym memberships").

```bash
cd backend
python -m eval.run_eval                  # with the local embedding model
EMBEDDINGS=hashing python -m eval.run_eval   # fully offline embedder
```

Results with the offline hashing embedder:

| Retrieval | Hit@1 | Hit@3 | MRR |
| --- | --- | --- | --- |
| BM25 only | 83% | 92% | 0.87 |
| Vector only | 71% | 88% | 0.79 |
| **Hybrid (RRF)** | **88%** | **92%** | **0.90** |

Hybrid search beats either method alone. The remaining misses are pure paraphrases ("furnace keeps switching on and off" → "short cycling"), which is exactly what the semantic embedding model is for.

## API

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Status, embedding model and LLM in use |
| `GET` | `/api/documents` | List documents |
| `POST` | `/api/documents` | Upload a PDF (multipart `file`) |
| `DELETE` | `/api/documents/{id}` | Remove a document and its chunks |
| `GET` | `/api/documents/{id}/file` | The original PDF (append `#page=N`) |
| `POST` | `/api/search` | Raw retrieval results: `{ query, top_k, mode: hybrid \| bm25 \| vector, document_ids? }` |
| `POST` | `/api/chat` | Streamed answer (SSE events `sources`, `token`, `notice`, `done`): `{ question, history?, document_ids? }` |

Interactive docs are at http://localhost:8000/docs when the backend is running.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible API |
| `LLM_API_KEY` | | API key (not needed for Ollama) |
| `LLM_MODEL` | | Model name. Empty means offline mode |
| `EMBEDDINGS` | `auto` | `auto`, `fastembed`, `hashing` or `openai` |
| `EMBEDDING_MODEL` | `BAAI/bge-small-en-v1.5` | Model for `fastembed` or `openai` embeddings |
| `TOP_K` | `5` | Passages given to the model |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | `900` / `150` | Chunking, in characters |
| `DATA_DIR` | `backend/data` | Where the database and PDFs are stored |
| `SEED_SAMPLES` | `true` | Load the sample PDFs on first start |

If you switch embedding models, stored vectors are re-computed automatically on the next start.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

The tests cover chunking, header/footer removal, BM25, the upload/search/delete API, offline answers, LLM streaming against a mocked OpenAI-compatible server, and falling back to offline mode when the model is unavailable.

## Project structure

```
backend/
  app/
    main.py          FastAPI routes and SSE streaming
    ingest.py        PDF text extraction, cleanup and chunking
    embeddings.py    fastembed / OpenAI / hashing embedders
    bm25.py          BM25 keyword ranking
    retrieval.py     hybrid search with Reciprocal Rank Fusion
    store.py         SQLite storage + in-memory vector index
    answer.py        prompt building, LLM streaming, offline answers
  eval/              labelled questions + retrieval metrics
  sample_docs/       sample PDFs (generated by scripts/make_sample_docs.py)
  tests/
frontend/
  src/app/page.tsx         chat UI
  src/components/          document panel, answers and source cards
  src/lib/api.ts           API client and SSE stream parser
docker-compose.yml
```

## Design decisions

- **SQLite + NumPy instead of a vector database.** For a few thousand chunks, a brute-force matrix product takes well under a millisecond and keeps the project dependency-light. `store.py` is the only module that would change to move to pgvector or Qdrant.
- **BM25 written by hand** so the ranking is transparent and easy to tune, and because keyword search is what makes error codes and IDs work.
- **One page per chunk** trades a little context for citations that are always exact.
- **The model only sees retrieved text** and is told to admit when the answer isn't there, which keeps answers grounded.

## Ideas for next steps

- OCR for scanned PDFs
- Re-ranking the top 20 passages with a cross-encoder
- Rewriting follow-up questions into stand-alone queries before searching
- Multi-user workspaces with authentication

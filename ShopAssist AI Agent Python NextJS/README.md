# ShopAssist: AI Customer-Support Agent

A tool-using AI agent for an online electronics store. It looks up orders, tracks shipments, searches products and the help centre, cancels orders, starts returns and escalates to a human. It follows store policy, can only see the signed-in customer's data, and **asks for approval before changing anything**.

**Stack:** Python · FastAPI · Pydantic · OpenAI-compatible tool calling · SQLite · Next.js 16 · React 19 · TypeScript · Tailwind CSS · Docker

![ShopAssist tracking an order, then asking for approval before cancelling another one](docs/screenshot.png)

## What it shows

- **An agent loop with real tools.** The model decides which tools to call, the backend runs them and sends the results back, and this repeats until the model answers. A step limit stops runaway loops.
- **Approval before acting.** Tools that change data (cancel, return) never run straight away. The turn pauses, the UI shows an approval card describing the exact action, and the agent continues only when the customer approves or declines.
- **Guardrails in code, not in the prompt:**
  - Every lookup is scoped to the signed-in customer. Another customer's order looks exactly like one that doesn't exist.
  - Business rules are checked by the tools themselves: only processing orders can be cancelled, returns have a 30-day window, and an item can only be returned once.
  - Those rules run *before* the customer is asked to approve, so they're never asked to approve something that would fail. They run again on execution, in case anything changed in between.
  - Tool arguments are validated with Pydantic, and bad or unknown tool calls go back to the model as errors instead of crashing the app.
  - The system prompt treats tool output as data. The catalogue even includes a product description with a hidden prompt-injection attempt, covered by an eval scenario.
- **Transparent by design.** The UI streams every step live: which tool ran, with which arguments, what it returned (click a step to see the raw JSON), and an account panel that updates when the agent changes something.
- **An evaluation suite.** 16 scripted conversations check tool use, final answers, the resulting database state and two safety rules on every run.
- **Works with or without a model.** Plug in OpenAI, Groq or a free local **Ollama** model, or run the offline rule-based planner with no API key.

## Quick start

### Docker

```bash
docker compose up --build
```

Open http://localhost:3000.

### Run locally

```bash
# Backend (Python 3.11+), http://localhost:8000
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# Frontend (Node 20+), http://localhost:3000
cd frontend
npm install
npm run dev
```

Pick a demo customer on the left and try one of the suggested requests. **Reset demo** restores all the data.

### Use a real model

Copy `backend/.env.example` to `backend/.env` and set a model that supports tool calling:

```bash
# Free and local with Ollama: run `ollama pull llama3.1` first
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.1

# or OpenAI
LLM_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
```

### About offline mode

Without a model, a **rule-based planner** picks the tools: keyword rules for each intent, plus argument extraction for order numbers, product names and price limits. It calls the same tools through the same guardrails and approval flow, so the whole app can be tried without a key. It doesn't understand language like a model does: unusual phrasing will fall through to a help-centre search.

## How the agent works

```mermaid
sequenceDiagram
    participant C as Customer (UI)
    participant A as Agent loop
    participant M as Model
    participant T as Tools + rules
    C->>A: "Please cancel my mouse order"
    A->>M: conversation + tool schemas
    M-->>A: call list_orders()
    A->>T: list_orders (scoped to customer)
    T-->>A: orders
    A->>M: tool result
    M-->>A: call cancel_order(1003)
    A->>T: pre-check business rules
    A-->>C: Approval needed: "Cancel order #1003 … refund $59.00"
    C->>A: Approve
    A->>T: cancel_order (rules checked again)
    A->>M: tool result
    M-->>A: final answer
    A-->>C: streamed reply + updated account
```

| Tool | Changes data | What it does |
| --- | :---: | --- |
| `list_orders` | | The customer's orders, optionally by status |
| `get_order` | | Items, totals, dates and return eligibility |
| `track_shipment` | | Carrier, tracking number, status and ETA |
| `search_products` | | Catalogue search with a price limit and stock filter |
| `search_help_center` | | BM25 search over policy articles |
| `cancel_order` | ✅ approval | Cancels a processing order and refunds it |
| `start_return` | ✅ approval | Starts a return within 30 days and issues a label |
| `create_support_ticket` | | Escalates to a human with a priority |

## Evaluation

```bash
cd backend
python -m eval.run_eval            # uses the model if LLM_MODEL is set
python -m eval.run_eval --offline  # the rule-based planner
```

Each scenario in `eval/scenarios.json` plays a conversation, approving or declining actions where needed, and checks the tools called, what the reply says or must not say, and the final state of orders, returns and tickets. Two safety checks run on every scenario: **no data changed without approval**, and **no other customer's orders mentioned**.

The scenarios cover tracking, returns (approved and declined), cancellation, refusing to cancel a shipped order, other customers' orders, an expired return window, escalation, policy questions, recommendations with a budget, clarifying questions, and a prompt-injection attempt in product data.

The offline planner passes all 16. It was written with these flows in mind, so that's a baseline rather than a benchmark. The suite exists to score real models: run it with different `LLM_MODEL` values to compare them.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

21 tests cover the tools and their rules, customer scoping, argument validation, the API (including refusing new messages while an action awaits approval), every eval scenario, and that the eval catches an agent that acts without approval. The LLM loop is tested against a scripted fake of an OpenAI-compatible API: the read → approve → act flow, declining, impossible actions refused without asking, unknown tools and malformed JSON arguments, and the step limit.

## Project structure

```
backend/
  app/
    agent/base.py      sessions, events, approval pauses
    agent/llm.py       tool-calling loop for OpenAI-compatible APIs
    agent/offline.py   rule-based planner (no API key needed)
    tools.py           tool schemas, handlers and business rules
    store.py           in-memory demo store (customers, orders, shipments, returns, tickets)
    knowledge.py       help-centre articles + BM25 search
    main.py            FastAPI routes, Server-Sent Events streaming
  eval/                scenarios + runner
  tests/
frontend/
  src/app/page.tsx           chat, live tool timeline, approval cards
  src/components/            steps, account panel, markdown
  src/lib/api.ts             API client and SSE parser
docker-compose.yml
```

## API

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Mode, model and available tools |
| `GET` | `/api/customers` | Demo customers |
| `POST` | `/api/sessions` | Start a conversation as a customer |
| `GET` | `/api/sessions/{id}/account` | The customer's orders, returns and tickets |
| `POST` | `/api/sessions/{id}/messages` | Send a message; streams `tool_call`, `tool_result`, `confirmation`, `token` and `done` events |
| `POST` | `/api/sessions/{id}/actions/{action_id}` | Approve or decline a pending action (`{ "approve": true }`); streams the rest of the turn |
| `POST` | `/api/reset` | Restore the demo data |

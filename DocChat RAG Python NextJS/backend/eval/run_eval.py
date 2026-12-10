"""Measure retrieval quality on the sample documents.

For each question in questions.json we know which document and page contains the
answer. The script runs keyword-only, vector-only and hybrid search and reports:

* Hit@1 / Hit@3 / Hit@5: how often the right page is in the top 1, 3 or 5 results
* MRR: mean reciprocal rank of the first correct result (1.0 = always first)

Run from the backend folder:
    python -m eval.run_eval
    EMBEDDINGS=hashing python -m eval.run_eval   # force the offline embedder
"""

from __future__ import annotations

import json
import tempfile
from dataclasses import replace
from pathlib import Path

from app.config import settings
from app.embeddings import create_embedder
from app.main import seed_samples
from app.retrieval import search
from app.store import Store

QUESTIONS = Path(__file__).with_name("questions.json")


def evaluate(store: Store, questions: list[dict], mode: str, k: int = 5) -> dict:
    hits = {1: 0, 3: 0, 5: 0}
    rr_total = 0.0
    misses = []
    for q in questions:
        results = search(store, q["question"], top_k=k, mode=mode)
        rank = next(
            (i for i, h in enumerate(results, start=1)
             if h.chunk.document_name == q["document"] and h.chunk.page == q["page"]),
            None,
        )
        if rank:
            rr_total += 1 / rank
            for cutoff in hits:
                if rank <= cutoff:
                    hits[cutoff] += 1
        else:
            misses.append(q["question"])
    n = len(questions)
    return {
        "hit@1": hits[1] / n,
        "hit@3": hits[3] / n,
        "hit@5": hits[5] / n,
        "mrr": rr_total / n,
        "misses": misses,
    }


def main() -> None:
    questions = json.loads(QUESTIONS.read_text())
    with tempfile.TemporaryDirectory() as tmp:
        cfg = replace(settings, data_dir=Path(tmp))
        store = Store(cfg.data_dir, create_embedder(cfg))
        seed_samples(store, cfg)
        print(f"Embeddings: {store.embedder.name} | {len(store.chunks)} chunks | {len(questions)} questions\n")
        print(f"{'mode':<8} {'hit@1':>6} {'hit@3':>6} {'hit@5':>6} {'MRR':>6}")
        results = {}
        for mode in ("bm25", "vector", "hybrid"):
            r = results[mode] = evaluate(store, questions, mode)
            print(f"{mode:<8} {r['hit@1']:>6.0%} {r['hit@3']:>6.0%} {r['hit@5']:>6.0%} {r['mrr']:>6.2f}")
        if results["hybrid"]["misses"]:
            print("\nHybrid misses:")
            for q in results["hybrid"]["misses"]:
                print(f"  - {q}")
        store.db.close()


if __name__ == "__main__":
    main()

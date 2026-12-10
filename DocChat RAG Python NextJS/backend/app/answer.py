"""Turning retrieved passages into an answer.

With an LLM configured, the passages go into a prompt that requires numbered citations
and the model's reply is streamed back token by token. Without one (offline mode), the
answer is built from the sentences in the passages that best match the question, each
with its citation, so the app is fully usable without an API key.
"""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import AsyncIterator

import httpx

from .config import Settings
from .retrieval import Hit
from .text import is_heading, split_sentences, tokenize

SYSTEM_PROMPT = """You are DocChat, an assistant that answers questions using ONLY the numbered sources provided.

Rules:
- Cite every fact with the number of its source in square brackets, like [1] or [2][3].
- If the sources don't contain the answer, say you couldn't find it in the documents. Never guess.
- Be concise. Use short paragraphs or bullet points. Don't mention "the sources" or "the context"; just answer."""

NOT_FOUND = "I couldn't find anything about that in your documents. Try rephrasing, or upload a document that covers it."


def format_sources(hits: list[Hit]) -> str:
    return "\n\n".join(
        f"[{i}] ({h.chunk.document_name}, page {h.chunk.page})\n{h.chunk.text}" for i, h in enumerate(hits, start=1)
    )


def build_messages(question: str, hits: list[Hit], history: list[dict]) -> list[dict]:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for turn in history[-6:]:  # a few previous turns so follow-up questions make sense
        if turn.get("role") in ("user", "assistant") and isinstance(turn.get("content"), str):
            messages.append({"role": turn["role"], "content": turn["content"][:2000]})
    messages.append({"role": "user", "content": f"Sources:\n\n{format_sources(hits)}\n\nQuestion: {question}"})
    return messages


async def stream_llm(settings: Settings, messages: list[dict]) -> AsyncIterator[str]:
    """Stream tokens from an OpenAI-compatible /chat/completions endpoint."""
    headers = {"Authorization": f"Bearer {settings.llm_api_key}"} if settings.llm_api_key else {}
    body = {"model": settings.llm_model, "messages": messages, "stream": True, "temperature": 0.1}
    async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=10)) as client:
        async with client.stream("POST", f"{settings.llm_base_url}/chat/completions", headers=headers, json=body) as resp:
            if resp.status_code >= 400:
                detail = (await resp.aread()).decode(errors="replace")[:300]
                raise RuntimeError(f"LLM request failed ({resp.status_code}): {detail}")
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if payload == "[DONE]":
                    break
                try:
                    delta = json.loads(payload)["choices"][0].get("delta", {}).get("content")
                except (json.JSONDecodeError, KeyError, IndexError):
                    continue
                if delta:
                    yield delta


_QUANTITY_QUESTION = re.compile(r"^\s*(how (many|much|long|often|old|far|soon)|when|what (time|year|date))\b", re.I)


def offline_answer(question: str, hits: list[Hit], idf: dict[str, float], max_sentences: int = 3) -> tuple[str, list[int]]:
    """Pick the sentences that best cover the question. Returns (answer, indexes of sources used).

    Each sentence is scored by the IDF weight of the question terms it contains (rare words
    such as "E4" count far more than common ones), with a small penalty for long sentences
    and a bonus for sentences with numbers when the question asks for a quantity or date.
    """
    # Only terms that appear somewhere in the documents can be matched.
    query_terms = {t for t in tokenize(question) if t in idf}
    if not query_terms or not hits:
        return NOT_FOUND, []
    # Identifiers that mix letters and digits (error codes, model numbers) are decisive.
    weight = {t: idf[t] * (2.0 if re.search(r"\d", t) and re.search(r"[a-z]", t) else 1.0) for t in query_terms}
    total_weight = sum(weight.values())
    wants_number = bool(_QUANTITY_QUESTION.match(question))

    candidates: list[tuple[float, float, int, int, str]] = []
    for src, hit in enumerate(hits):
        for pos, sentence in enumerate(split_sentences(hit.chunk.text)):
            if is_heading(sentence):
                continue
            terms = set(tokenize(sentence))
            overlap = query_terms & terms
            if not overlap:
                continue
            coverage = sum(weight[t] for t in overlap) / total_weight
            score = coverage / (len(terms) ** 0.25)
            if wants_number and re.search(r"\d", sentence):
                score *= 1.6
            score *= 1.0 - 0.06 * src  # gently prefer higher-ranked passages
            candidates.append((score, coverage, src, pos, sentence))

    if not candidates:
        return NOT_FOUND, []

    candidates.sort(key=lambda c: c[0], reverse=True)
    best_score = candidates[0][0]
    best_coverage = max(c[1] for c in candidates)
    # The best sentence must cover a meaningful share of what was asked.
    if best_coverage < 0.35:
        return NOT_FOUND, []

    # Quote only from the document that holds the best sentence, so one answer
    # doesn't mix unrelated documents that happen to share a word.
    best_doc = hits[candidates[0][2]].chunk.document_id

    chosen: list[tuple[float, float, int, int, str]] = []
    seen: set[str] = set()
    for cand in candidates:
        key = cand[4].lower()
        if hits[cand[2]].chunk.document_id != best_doc:
            continue
        if key in seen or cand[0] < 0.6 * best_score or cand[1] < 0.6 * best_coverage:
            continue
        seen.add(key)
        chosen.append(cand)
        if len(chosen) == max_sentences:
            break

    # Present the quotes in the order they appear in the document, so they read naturally.
    chosen.sort(key=lambda c: (hits[c[2]].chunk.id, c[3]))
    used = sorted({c[2] for c in chosen})
    lines = [f"- {sentence} [{src + 1}]" for _, _, src, _, sentence in chosen]
    return "Here's what your documents say:\n\n" + "\n".join(lines), used


async def stream_text(text: str, delay: float = 0.012) -> AsyncIterator[str]:
    """Stream a finished answer word by word so offline mode feels like the LLM mode."""
    words = text.split(" ")
    for i, word in enumerate(words):
        yield word if i == len(words) - 1 else word + " "
        await asyncio.sleep(delay)

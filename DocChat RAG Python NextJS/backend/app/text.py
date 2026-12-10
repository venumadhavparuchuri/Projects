"""Text helpers shared by chunking, keyword search and the offline answerer."""

from __future__ import annotations

import re

STOPWORDS = frozenset(
    """a about above after again against all am an and any are as at be because been before being
    below between both but by can could did do does doing down during each few for from further had
    has have having he her here hers herself him himself his how i if in into is it its itself just
    me more most my myself no nor not now of off on once only or other our ours ourselves out over
    own same she should so some such than that the their theirs them themselves then there these
    they this those through to too under until up very was we were what when where which while who
    whom why will with would you your yours yourself yourselves get got also may might must shall
    please tell know like want need""".split()
)

_TOKEN_RE = re.compile(r"[a-z0-9]+(?:[-'][a-z0-9]+)*")
_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")


def stem(word: str) -> str:
    """Very light suffix stripping so 'refunds' matches 'refund' and 'charging' matches 'charge'."""
    for suffix, min_len in (("ies", 5), ("ing", 6), ("ed", 5), ("es", 5), ("s", 4)):
        if word.endswith(suffix) and len(word) >= min_len and not word.endswith("ss"):
            base = word[: -len(suffix)]
            return base + "y" if suffix == "ies" else base
    return word


def tokenize(text: str) -> list[str]:
    """Lowercase word tokens with stopwords removed and light stemming."""
    out = []
    for token in _TOKEN_RE.findall(text.lower()):
        if token in STOPWORDS or len(token) < 2:
            continue
        token = stem(token)
        if token not in STOPWORDS:  # e.g. "gets" -> "get"
            out.append(token)
    return out


def split_sentences(text: str) -> list[str]:
    """Split into sentences. Line breaks are kept as hard boundaries (they separate headings)."""
    out: list[str] = []
    for block in text.split("\n"):
        block = re.sub(r"\s+", " ", block).strip()
        out += [s.strip() for s in _SENTENCE_RE.split(block) if s.strip()]
    return out


def is_heading(sentence: str) -> bool:
    return len(sentence) < 70 and not re.search(r"[.!?:;,)]$", sentence)


def clean_page_text(text: str) -> str:
    """Re-flow PDF lines into paragraphs, keeping headings on their own line.

    PDF text comes back with a line break at the end of every printed line. Lines are joined
    into one paragraph unless a line looks like a heading (short, no closing punctuation,
    followed by a capitalised line), which stays on its own line.
    """
    text = text.replace("­", "")
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    lines = [re.sub(r"[ \t]+", " ", l).strip() for l in text.splitlines()]
    lines = [l for l in lines if l]

    out: list[str] = []
    paragraph: list[str] = []
    for i, line in enumerate(lines):
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        prev_done = not paragraph or re.search(r"[.!?:]$", paragraph[-1])
        if prev_done and is_heading(line) and (not nxt or nxt[0].isupper()):
            if paragraph:
                out.append(" ".join(paragraph))
                paragraph = []
            out.append(line)
        else:
            paragraph.append(line)
    if paragraph:
        out.append(" ".join(paragraph))
    return "\n".join(out)

"""PDF text extraction and chunking.

Chunks never cross page boundaries, so every chunk (and therefore every citation)
points at exactly one page. Within a page, text is packed sentence by sentence up
to ``chunk_size`` characters, and the last sentences of one chunk are repeated at
the start of the next (``overlap``) so an answer that straddles a boundary is
still retrievable.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass
from io import BytesIO

from pypdf import PdfReader

from .text import clean_page_text, is_heading, split_sentences


@dataclass
class Chunk:
    page: int  # 1-based
    text: str


EDGE_LINES = 2  # how many lines at the top and bottom of a page can be a header/footer


class IngestError(ValueError):
    pass


def join_units(units: list[str]) -> str:
    """Join sentences with spaces, but keep a line break after headings."""
    text = ""
    for prev, unit in zip([None, *units], units):
        if prev is not None:
            text += "\n" if is_heading(prev) else " "
        text += unit
    return text


def strip_repeated_lines(pages: list[str]) -> list[str]:
    """Remove running headers and footers: lines near the top or bottom of the page that
    repeat on most pages (ignoring numbers, so "Page 3" and "Page 4" count as the same)."""
    if len(pages) < 3:
        return pages

    def key(line: str) -> str:
        return re.sub(r"\d+", "#", line.strip().lower())

    def edges(lines: list[str]) -> list[str]:
        return lines[:EDGE_LINES] + lines[-EDGE_LINES:]

    split = [[l for l in page.splitlines() if l.strip()] for page in pages]
    counts: Counter[str] = Counter()
    for lines in split:
        counts.update({key(l) for l in edges(lines)})
    threshold = max(2, int(len(pages) * 0.6))
    repeated = {k for k, n in counts.items() if n >= threshold and len(k) < 120}

    cleaned = []
    for lines in split:
        top = [i for i in range(min(EDGE_LINES, len(lines))) if key(lines[i]) in repeated]
        bottom = [i for i in range(max(0, len(lines) - EDGE_LINES), len(lines)) if key(lines[i]) in repeated]
        drop = set(top + bottom)
        cleaned.append("\n".join(l for i, l in enumerate(lines) if i not in drop))
    return cleaned


def extract_pages(data: bytes) -> list[str]:
    try:
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted:
            raise IngestError("This PDF is password protected.")
        raw = strip_repeated_lines([page.extract_text() or "" for page in reader.pages])
        pages = [clean_page_text(text) for text in raw]
    except IngestError:
        raise
    except Exception as exc:  # pypdf raises many different error types for broken files
        raise IngestError("Could not read this file. Is it a valid PDF?") from exc
    if not any(pages):
        raise IngestError("No text found. Scanned PDFs need OCR before they can be searched.")
    return pages


def chunk_pages(pages: list[str], chunk_size: int = 900, overlap: int = 150) -> list[Chunk]:
    chunks: list[Chunk] = []
    for page_no, text in enumerate(pages, start=1):
        sentences = split_sentences(text)
        current: list[str] = []
        length = 0
        for sentence in sentences:
            # Hard-wrap a single sentence that is longer than a whole chunk.
            while len(sentence) > chunk_size:
                if current:
                    chunks.append(Chunk(page_no, join_units(current)))
                    current, length = [], 0
                cut = sentence.rfind(" ", 0, chunk_size)
                cut = cut if cut > chunk_size // 2 else chunk_size
                chunks.append(Chunk(page_no, sentence[:cut].strip()))
                sentence = sentence[cut:].strip()

            if current and length + len(sentence) + 1 > chunk_size:
                chunks.append(Chunk(page_no, join_units(current)))
                # Carry over trailing sentences as overlap.
                carry: list[str] = []
                carry_len = 0
                for prev in reversed(current):
                    if carry_len + len(prev) > overlap:
                        break
                    carry.insert(0, prev)
                    carry_len += len(prev) + 1
                current, length = carry, carry_len

            current.append(sentence)
            length += len(sentence) + 1

        if current:
            chunks.append(Chunk(page_no, join_units(current)))
    return chunks

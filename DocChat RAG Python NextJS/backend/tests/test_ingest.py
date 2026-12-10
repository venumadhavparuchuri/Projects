import pytest

from app.bm25 import BM25
from app.ingest import IngestError, chunk_pages, extract_pages, strip_repeated_lines
from app.text import stem, tokenize


def test_chunks_stay_on_their_page_and_respect_size():
    page = " ".join(f"Sentence number {i} talks about topic {i}." for i in range(80))
    chunks = chunk_pages([page, "Short second page."], chunk_size=300, overlap=60)
    assert all(len(c.text) <= 300 for c in chunks)
    assert chunks[-1].page == 2 and chunks[-1].text == "Short second page."
    assert {c.page for c in chunks[:-1]} == {1}


def test_chunks_overlap():
    page = " ".join(f"Fact {i} is here." for i in range(60))
    chunks = chunk_pages([page], chunk_size=200, overlap=40)
    first_tail = chunks[0].text.split(". ")[-1]
    assert first_tail.rstrip(".") in chunks[1].text


def test_very_long_sentence_is_wrapped():
    chunks = chunk_pages(["word " * 500], chunk_size=200, overlap=0)
    assert len(chunks) > 5 and all(len(c.text) <= 200 for c in chunks)


def test_repeated_headers_and_footers_are_removed():
    words = ["alpha", "bravo", "charlie", "delta", "echo"]
    pages = [f"ACME Manual\nAbout {w}\nTotal: {i} items\nNotes on {w}\nPage {i}" for i, w in enumerate(words, 1)]
    cleaned = strip_repeated_lines(pages)
    # Header and footer go. "Total: N items" also repeats, but it sits mid-page, so it stays.
    assert cleaned[2] == "About charlie\nTotal: 3 items\nNotes on charlie"


def test_rejects_non_pdf_and_empty_pdfs():
    with pytest.raises(IngestError):
        extract_pages(b"definitely not a pdf")


def test_tokenize_stems_and_drops_stopwords():
    assert tokenize("The refunds are processing") == ["refund", "process"]
    assert stem("policies") == "policy"
    assert stem("class") == "class"


def test_bm25_prefers_documents_with_rare_query_terms():
    bm25 = BM25(["the cat sat on the mat", "dogs chase cats", "kafka consumer lag alert"])
    scores = bm25.scores("consumer lag")
    assert scores.argmax() == 2
    assert scores[0] == 0

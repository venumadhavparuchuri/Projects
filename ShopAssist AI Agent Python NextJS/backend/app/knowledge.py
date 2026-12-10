"""Help-centre articles and keyword search over them (BM25)."""

from __future__ import annotations

from .bm25 import BM25

ARTICLES = [
    {
        "id": "returns",
        "title": "Returning an item",
        "body": "You can return most items within 30 days of delivery for a full refund. Items must be unused and in "
        "their original packaging. Start a return from your order page or ask the assistant; we email a prepaid "
        "return label. Opened headphones and earbuds can be returned if they are undamaged. Final-sale items "
        "cannot be returned.",
    },
    {
        "id": "refunds",
        "title": "When will I get my refund?",
        "body": "Refunds are issued to your original payment method once the returned item reaches our warehouse "
        "and passes inspection, usually 2 to 3 days after delivery to us. Banks then take 5 to 7 business days "
        "to show the refund on your statement. Shipping fees are refunded only if the item arrived damaged or wrong.",
    },
    {
        "id": "shipping",
        "title": "Shipping options and delivery times",
        "body": "Standard shipping takes 3 to 5 business days and is free on orders over $50. Express shipping takes "
        "1 to 2 business days and costs $12.99. Plus members get free express shipping on every order. Orders "
        "placed before 2 p.m. Eastern ship the same business day.",
    },
    {
        "id": "late-delivery",
        "title": "My package is late",
        "body": "Carriers sometimes delay packages because of weather or high volume. If your tracking hasn't "
        "updated in 5 business days, or the package is more than 3 days past its estimated delivery date, "
        "contact support and we will open an investigation and send a replacement or refund.",
    },
    {
        "id": "cancellations",
        "title": "Cancelling an order",
        "body": "You can cancel an order while it is still processing, for a full refund. Once an order has shipped "
        "it can no longer be cancelled; instead, refuse the delivery or return it after it arrives.",
    },
    {
        "id": "warranty",
        "title": "Warranty",
        "body": "All electronics come with a 1-year limited warranty against manufacturing defects. Plus members get "
        "a 2-year warranty. Accidental damage and normal wear are not covered. To make a claim, contact support "
        "with your order number and a description or photo of the problem.",
    },
    {
        "id": "price-match",
        "title": "Price match",
        "body": "If the price of an item drops within 14 days of your purchase, we refund the difference. We also "
        "match the advertised price of major retailers for identical in-stock items.",
    },
    {
        "id": "payment",
        "title": "Payment methods",
        "body": "We accept Visa, Mastercard, American Express, PayPal, Apple Pay and Google Pay. Your card is charged "
        "when the order ships, not when it is placed.",
    },
    {
        "id": "plus",
        "title": "Plus membership",
        "body": "Plus membership costs $49 per year and includes free express shipping, a 2-year warranty on "
        "electronics, and early access to sales.",
    },
]

_index = BM25([f"{a['title']} {a['title']} {a['body']}" for a in ARTICLES])


def search_articles(query: str, limit: int = 2) -> list[dict]:
    scores = _index.scores(query)
    ranked = sorted(range(len(ARTICLES)), key=lambda i: scores[i], reverse=True)
    return [{**ARTICLES[i], "score": round(float(scores[i]), 3)} for i in ranked[:limit] if scores[i] > 0]

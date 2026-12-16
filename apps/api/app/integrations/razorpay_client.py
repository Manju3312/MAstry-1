"""Razorpay live Orders API client."""
from __future__ import annotations

import httpx
from app.core.config import settings


def razorpay_configured() -> bool:
    return bool(settings.razorpay_key_id and settings.razorpay_key_secret)


def create_razorpay_order(amount_inr: int, receipt: str, notes: dict | None = None) -> dict:
    if not razorpay_configured():
        raise RuntimeError("Razorpay API keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured.")

    resp = httpx.post(
        "https://api.razorpay.com/v1/orders",
        auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
        json={
            "amount": int(amount_inr) * 100,
            "currency": "INR",
            "receipt": receipt[:40],
            "notes": notes or {},
        },
        timeout=10.0,
    )
    resp.raise_for_status()
    data = resp.json()
    return {
        "order_id": data["id"],
        "amount": data["amount"],
        "currency": data["currency"],
        "key_id": settings.razorpay_key_id,
    }

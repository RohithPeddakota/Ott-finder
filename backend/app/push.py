"""Web push (browser notifications). Messages are encrypted for each browser with its own keys and signed with our VAPID key."""

import base64
import os
import time
from typing import Any, Literal
from urllib.parse import urlparse

import http_ece
import httpx
from cryptography.hazmat.primitives.asymmetric import ec
from py_vapid import Vapid

from .config import Settings


def _b64d(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def build_request(settings: Settings, sub: dict[str, Any], payload: bytes) -> tuple[dict[str, str], bytes]:
    """Headers and encrypted body for one subscription (aes128gcm, RFC 8291)."""
    endpoint = sub["endpoint"]
    parts = urlparse(endpoint)
    vapid = Vapid.from_string(settings.vapid_private_key)
    claims = {"aud": f"{parts.scheme}://{parts.netloc}", "exp": int(time.time()) + 12 * 3600, "sub": settings.vapid_subject}
    headers = dict(vapid.sign(claims))
    server_key = ec.generate_private_key(ec.SECP256R1())
    body = http_ece.encrypt(
        payload,
        salt=os.urandom(16),
        private_key=server_key,
        dh=_b64d(sub["p256dh"]),
        auth_secret=_b64d(sub["auth"]),
        version="aes128gcm",
    )
    headers.update({"Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": "86400", "Urgency": "normal"})
    return headers, body


async def send_push(http: httpx.AsyncClient, settings: Settings, sub: dict[str, Any], payload: bytes) -> Literal["ok", "gone", "error"]:
    """'gone' means the browser has dropped the subscription and it should be removed."""
    try:
        headers, body = build_request(settings, sub, payload)
        r = await http.post(sub["endpoint"], content=body, headers=headers, timeout=10.0)
    except Exception:
        return "error"
    if r.status_code in (404, 410):
        return "gone"
    return "ok" if 200 <= r.status_code < 300 else "error"


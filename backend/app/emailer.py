"""Alert emails through Amazon SES. Only people who switched "Email me alerts" on get one, each carries a one-click unsubscribe link,
and nothing is sent unless EMAIL_ALERTS_ENABLED is true and a signing secret is set (so the code can ship before SES production access)."""

import base64
import hashlib
import hmac
import html
import logging
from typing import Any

from .config import Settings

log = logging.getLogger("emailer")


def _sig(secret: str, uid: str) -> str:
    return hmac.new(secret.encode(), uid.encode(), hashlib.sha256).hexdigest()[:32]


def make_token(secret: str, uid: str) -> str:
    return base64.urlsafe_b64encode(uid.encode()).decode().rstrip("=") + "." + _sig(secret, uid)


def read_token(secret: str, token: str) -> str | None:
    """The uid inside a valid token, else None."""
    if not secret or "." not in token:
        return None
    raw, sig = token.rsplit(".", 1)
    try:
        uid = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode()
    except Exception:
        return None
    return uid if hmac.compare_digest(sig, _sig(secret, uid)) else None


def enabled(settings: Settings) -> bool:
    return settings.email_alerts_enabled and bool(settings.email_signing_secret)


def unsubscribe_url(settings: Settings, uid: str) -> str:
    return f"{settings.api_public_url.rstrip('/')}/api/unsubscribe?t={make_token(settings.email_signing_secret, uid)}"


def build(settings: Settings, uid: str, title: str, platforms: list[str], path: str) -> dict[str, Any]:
    names = ", ".join(platforms[:4])
    link = f"{settings.site_url.rstrip('/')}{path}"
    unsub = unsubscribe_url(settings, uid)
    subject = f"{title} is now streaming on {names}"
    text = (
        f'"{title}" from your watch list is now streaming on {names} in India.\n\nOpen it on StreamScout: {link}\n\n'
        f"You get this because you turned on email alerts for your watch list. Unsubscribe: {unsub}\n\nStreamScout"
    )
    t, n = html.escape(title), html.escape(names)
    body = (
        f'<p>"{t}" from your watch list is now streaming on <b>{n}</b> in India.</p>'
        f'<p><a href="{html.escape(link)}">Open it on StreamScout</a></p>'
        f'<p style="color:#666;font-size:12px">You get this because you turned on email alerts for your watch list. '
        f'<a href="{html.escape(unsub)}">Unsubscribe</a></p>'
    )
    return {"subject": subject, "text": text, "html": body, "unsub": unsub}


def build_digest(settings: Settings, uid: str, items: list[dict[str, Any]], picks: list[dict[str, Any]] | None = None, picks_title: str = "Picks for you") -> dict[str, Any]:
    """items: new on OTT (title, platforms, path). picks: suggestions from TMDB for the person's saved titles (title, path); they make no claim about platforms."""
    site = settings.site_url.rstrip("/")
    unsub = unsubscribe_url(settings, uid)
    picks = picks or []
    if items:
        names = ", ".join(i["title"] for i in items[:2])
        subject = f"New on OTT today: {names}" + (" and more" if len(items) > 2 else "")
    else:
        subject = f"{picks_title} on StreamScout"
    text_parts, html_parts = [], []
    if items:
        text_parts.append("New on OTT in India today:\n" + "\n".join(f'{i["title"]} - {", ".join(i["platforms"][:3])}: {site}{i["path"]}' for i in items))
        rows = "".join(f'<li><a href="{html.escape(site + i["path"])}">{html.escape(i["title"])}</a> - {html.escape(", ".join(i["platforms"][:3]))}</li>' for i in items)
        html_parts.append(f"<p>New on OTT in India today:</p><ul>{rows}</ul>")
    if picks:
        text_parts.append(f"{picks_title} (open a title to see where it streams):\n" + "\n".join(f'{i["title"]}: {site}{i["path"]}' for i in picks))
        rows = "".join(f'<li><a href="{html.escape(site + i["path"])}">{html.escape(i["title"])}</a></li>' for i in picks)
        html_parts.append(f"<p>{html.escape(picks_title)} (open a title to see where it streams):</p><ul>{rows}</ul>")
    text = "\n\n".join(text_parts) + f"\n\nYou get this because you turned on email alerts. Unsubscribe: {unsub}\n\nStreamScout"
    body = "".join(html_parts) + f'<p style="color:#666;font-size:12px">You get this because you turned on email alerts. <a href="{html.escape(unsub)}">Unsubscribe</a></p>'
    return {"subject": subject, "text": text, "html": body, "unsub": unsub}


def _send(settings: Settings, to: str, m: dict[str, Any], client: Any = None) -> bool:
    import boto3

    ses = client or boto3.client("sesv2", region_name=settings.cognito_region)
    req: dict[str, Any] = {
        "FromEmailAddress": settings.email_from,
        "Destination": {"ToAddresses": [to]},
        "Content": {
            "Simple": {
                "Subject": {"Data": m["subject"], "Charset": "UTF-8"},
                "Body": {"Text": {"Data": m["text"], "Charset": "UTF-8"}, "Html": {"Data": m["html"], "Charset": "UTF-8"}},
                "Headers": [
                    {"Name": "List-Unsubscribe", "Value": f"<{m['unsub']}>"},
                    {"Name": "List-Unsubscribe-Post", "Value": "List-Unsubscribe=One-Click"},
                ],
            }
        },
        "ConfigurationSetName": settings.email_config_set,
    }
    if settings.email_reply_to:
        req["ReplyToAddresses"] = [settings.email_reply_to]
    try:
        ses.send_email(**req)
        return True
    except Exception:
        log.exception("alert email failed")
        return False


def send_digest(settings: Settings, to: str, items: list[dict[str, Any]], client: Any = None, picks: list[dict[str, Any]] | None = None, picks_title: str = "Picks for you") -> bool:
    if not enabled(settings) or not (items or picks):
        return False
    return _send(settings, to, build_digest(settings, to, items, picks, picks_title), client)


def send_alert(settings: Settings, to: str, title: str, platforms: list[str], path: str, client: Any = None) -> bool:
    """Send one "now streaming" email. Returns True when SES accepted it."""
    if not enabled(settings):
        return False
    return _send(settings, to, build(settings, to, title, platforms, path), client)

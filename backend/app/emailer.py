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


ACCENT = "#F5C518"  # the site's yellow
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def _poster(url: str | None) -> str | None:
    return url if isinstance(url, str) and url.startswith("https://image.tmdb.org/") else None


def _row(settings: Settings, item: dict[str, Any]) -> str:
    """One title: small poster (if TMDB gave one), linked title, and the platforms line when we have real ones."""
    href = html.escape(settings.site_url.rstrip("/") + item["path"])
    img = _poster(item.get("poster"))
    thumb = (
        f'<td width="64" valign="top" style="padding:0 14px 0 0"><a href="{href}"><img src="{html.escape(img)}" width="64" alt="" style="display:block;border-radius:6px;border:0"></a></td>'
        if img
        else ""
    )
    plats = item.get("platforms") or []
    sub = f'<div style="margin-top:4px;font-size:14px;color:#555">Streaming on {html.escape(", ".join(plats[:3]))}</div>' if plats else ""
    return (
        f'<tr><td style="padding:12px 0;border-top:1px solid #ececec"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>{thumb}'
        f'<td valign="middle"><a href="{href}" style="font-size:16px;font-weight:600;color:#111;text-decoration:none">{html.escape(item["title"])}</a>{sub}</td></tr></table></td></tr>'
    )


def _section(settings: Settings, heading: str, items: list[dict[str, Any]], note: str = "") -> str:
    rows = "".join(_row(settings, i) for i in items)
    hint = f'<p style="margin:0 0 6px;font-size:13px;color:#777">{html.escape(note)}</p>' if note else ""
    return f'<h2 style="margin:24px 0 4px;font-size:18px;color:#111">{html.escape(heading)}</h2>{hint}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>'


def _layout(settings: Settings, preheader: str, inner: str, unsub: str, button: tuple[str, str] | None = None) -> str:
    site = settings.site_url.rstrip("/")
    cta = (
        f'<p style="margin:24px 0 0"><a href="{html.escape(button[1])}" style="display:inline-block;background:{ACCENT};color:#111;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">{html.escape(button[0])}</a></p>'
        if button
        else ""
    )
    return (
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>'
        f'<body style="margin:0;padding:0;background:#f4f5f7;font-family:{FONT}">'
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{html.escape(preheader)}</div>'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden">'
        f'<tr><td style="background:#0e0f12;padding:16px 28px"><a href="{html.escape(site)}" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0"><tr>'
        f'<td style="padding-right:10px"><img src="{html.escape(site)}/email-logo.png" width="32" height="32" alt="" style="display:block;border:0"></td>'
        f'<td style="font-size:20px;font-weight:800;letter-spacing:.2px;color:#fff">Stream<span style="color:{ACCENT}">Scout</span></td></tr></table></a></td></tr>'
        f'<tr><td style="padding:8px 28px 28px;color:#222;font-size:15px;line-height:1.5">{inner}{cta}</td></tr>'
        '<tr><td style="padding:18px 28px;background:#fafafa;border-top:1px solid #ececec;font-size:12px;line-height:1.6;color:#777">'
        f'You get this email because you turned on email alerts on StreamScout. <a href="{html.escape(unsub)}" style="color:#777">Unsubscribe</a> at any time, or change this in Profile.<br>'
        f'<a href="{html.escape(site)}" style="color:#777">streamscout.app</a> &middot; <a href="{html.escape(site)}/privacy" style="color:#777">Privacy</a></td></tr>'
        "</table></td></tr></table></body></html>"
    )


def build(settings: Settings, uid: str, title: str, platforms: list[str], path: str, poster: str | None = None) -> dict[str, Any]:
    names = ", ".join(platforms[:4])
    link = f"{settings.site_url.rstrip('/')}{path}"
    unsub = unsubscribe_url(settings, uid)
    subject = f"{title} is now streaming on {names}"
    text = (
        f'"{title}" from your watch list is now streaming on {names} in India.\n\nOpen it on StreamScout: {link}\n\n'
        f"You get this because you turned on email alerts for your watch list. Unsubscribe: {unsub}\n\nStreamScout"
    )
    inner = (
        '<h1 style="margin:20px 0 4px;font-size:22px;line-height:1.3;color:#111">Now streaming in India</h1>'
        '<p style="margin:0 0 8px;color:#555">A title on your watchlist is now available on OTT.</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{_row(settings, {"title": title, "platforms": platforms, "path": path, "poster": poster})}</table>'
    )
    return {"subject": subject, "text": text, "html": _layout(settings, f"{title} is now on {names}", inner, unsub, ("See where to watch", link)), "unsub": unsub}


def build_digest(settings: Settings, uid: str, items: list[dict[str, Any]], picks: list[dict[str, Any]] | None = None, picks_title: str = "Picks for you") -> dict[str, Any]:
    """items: new on OTT (title, platforms, path, poster). picks: suggestions from TMDB for the person's saved titles (title, path, poster); they make no claim about platforms."""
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
        html_parts.append(_section(settings, "New on OTT in India today", items))
    if picks:
        text_parts.append(f"{picks_title} (open a title to see where it streams):\n" + "\n".join(f'{i["title"]}: {site}{i["path"]}' for i in picks))
        html_parts.append(_section(settings, picks_title, picks, "Open a title to see where it streams."))
    text = "\n\n".join(text_parts) + f"\n\nYou get this because you turned on email alerts. Unsubscribe: {unsub}\n\nStreamScout"
    first = (items or picks)[0]["title"]
    return {"subject": subject, "text": text, "html": _layout(settings, first + " and more", "".join(html_parts), unsub, ("Open StreamScout", site)), "unsub": unsub}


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


def send_alert(settings: Settings, to: str, title: str, platforms: list[str], path: str, client: Any = None, poster: str | None = None) -> bool:
    """Send one "now streaming" email. Returns True when SES accepted it."""
    if not enabled(settings):
        return False
    return _send(settings, to, build(settings, to, title, platforms, path, poster), client)

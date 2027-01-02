"""Hourly alert job. Everything it tells people comes from TMDB data and the user's own saved reminders. Nothing is guessed.

Stages, each isolated so one failure cannot stop the others:
1. Followed titles: "Now streaming on ..." when a platform lists the title after the person followed it (a title that already streams at the first check is closed silently); otherwise one notice the day before the release date
   and one on the release day (these state only the date, never a platform).
2. A nudge two days after "Now streaming", unless the person already opened or saved the title.
3. From 9:00 IST: a daily digest of titles that just reached a platform, and language alerts for the languages people picked.

The data steps live in jobs.py (DynamoDB); nothing here is reachable from the website."""

import asyncio
import json
import logging
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from .catalog import CatalogService
from .clients import MotnClient, OMDbClient, TMDBClient, WatchmodeClient
from .config import Settings, get_settings
from . import emailer
from .constants import HOME_LANGUAGES, LANGUAGE_NAMES
from .jobs import StoreJobs
from .push import send_push
from .store import Store
from .titles import TitleService

log = logging.getLogger("alerts")

IST = timezone(timedelta(hours=5, minutes=30))
DIGEST_FROM_HOUR = 0  # IST: digest and language alerts start from midnight
MAX_PUSH_PER_DEVICE = 5  # per run; the in-app bell still gets every notification
SUGGEST_EVERY_DAYS = 3  # a suggestion-only email (nothing new on OTT for the person) at most this often
FRESH_DAYS = 3  # "new on OTT" means it reached a platform in the last few days


def _rows(value: Any) -> list[dict[str, Any]]:
    return value if isinstance(value, list) else []


def _short(text: str, n: int = 200) -> str:
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


async def run_alert_check(settings: Settings, http: httpx.AsyncClient, titles: TitleService, limit: int = 60, now: datetime | None = None, jobs: Any = None) -> dict[str, Any]:
    if jobs is None:
        return {"skipped": "no data store given"}
    now = now or datetime.now(IST)
    today = now.date()

    async def rpc(name: str, body: dict[str, Any]) -> Any:
        return await jobs.call(name, body)

    summary: dict[str, Any] = {"checked": 0, "announced": 0, "released": 0, "reminded": 0, "after": 0, "digest": 0, "language": 0, "pushed": 0, "emailed": 0, "digest_emails": 0, "errors": 0}
    push_on = bool(settings.vapid_private_key)
    email_on = emailer.enabled(settings)
    sent_to: Counter[str] = Counter()

    async def push(targets: list[dict[str, Any]], title: str | None, body: str, url: str, icon: str | None = None) -> None:
        for t in targets:
            if sent_to[t["endpoint"]] >= MAX_PUSH_PER_DEVICE:
                continue
            payload = json.dumps({"title": title or t.get("title") or "StreamScout", "body": body, "url": url, "icon": icon or t.get("poster")}).encode()
            outcome = await send_push(http, settings, t, payload)
            sent_to[t["endpoint"]] += 1
            if outcome == "ok":
                summary["pushed"] += 1
            elif outcome == "gone":
                await rpc("push_drop", {"p_endpoint": t["endpoint"]})

    # ---- stage 1: followed titles ----
    due = _rows(await rpc("alerts_due", {}))[:limit]
    summary["checked"] = len(due)
    sem = asyncio.Semaphore(5)

    async def notice(item: dict[str, Any], key: dict[str, Any], kind: str, body: str) -> None:
        targets = _rows(await rpc("push_targets", {**key, "p_kind": kind})) if push_on else []
        await rpc("alerts_notice", {**key, "p_kind": kind, "p_body": body})
        summary["released" if kind == "released" else "reminded"] += 1
        await push(targets, None, body, f"/title/{item['media_type']}/{item['tmdb_id']}")

    async def one(item: dict[str, Any]) -> None:
        async with sem:
            try:
                key = {"p_media_type": item["media_type"], "p_tmdb_id": int(item["tmdb_id"]), "p_region": item["region"]}
                platforms = await titles.streaming_platforms(item["media_type"], int(item["tmdb_id"]), item["region"])
                await rpc("alerts_baseline", {**key, "p_has_platforms": bool(platforms)})  # a title that already streams when first checked gets no "now streaming" alert
                url = f"/title/{item['media_type']}/{item['tmdb_id']}"
                if platforms:
                    targets = _rows(await rpc("push_targets", key)) if push_on else []  # read before the alert is marked as sent
                    mail = _rows(await rpc("email_targets", key)) if email_on else []  # read before the alert is marked as sent
                    delivered = await rpc("alerts_deliver", {**key, "p_platforms": platforms})
                    if not delivered:  # every follower was closed silently above
                        return
                    summary["announced"] += 1
                    for m in mail:
                        if await asyncio.to_thread(emailer.send_alert, settings, m["uid"], m["title"], platforms, url, None, m.get("poster")):
                            summary["emailed"] += 1
                    await push(targets, None, "Now streaming on " + ", ".join(platforms[:4]), url)
                    return
                day = await titles.release_date(item["media_type"], int(item["tmdb_id"]), item["region"])
                if not day:
                    return
                movie = item["media_type"] == "movie"
                if day == (today + timedelta(days=1)).isoformat() and not item.get("reminded"):
                    lead = "Digital release is tomorrow" if movie else "Premieres tomorrow"
                    await notice(item, key, "before", f"{lead} ({day}). We'll tell you when a streaming platform lists it.")
                elif day <= today.isoformat() and not item.get("released"):
                    lead = "Digital release date reached" if movie else "Premiered"
                    await notice(item, key, "released", f"{lead} ({day}). No streaming platform is listed yet. We'll tell you when one is.")
            except Exception:  # one bad title must not stop the rest
                log.exception("alert check failed for %s", item)
                summary["errors"] += 1

    await asyncio.gather(*[one(i) for i in due])

    # ---- stage 2: nudge after "Now streaming" ----
    try:
        for r in _rows(await rpc("alerts_after_run", {})):
            summary["after"] += 1
            if push_on:
                await push([r], r["title"], r["body"], f"/title/{r['media_type']}/{r['tmdb_id']}")
    except Exception:
        log.exception("after-release stage failed")
        summary["errors"] += 1

    # ---- stage 3: digest and language alerts ----
    catalog = getattr(titles, "catalog", None)
    if catalog is not None and now.hour >= DIGEST_FROM_HOUR:
        region = settings.default_region.upper()
        fresh: list[Any] = []
        try:
            sched = await catalog.schedule(region)
            floor = (today - timedelta(days=FRESH_DAYS)).isoformat()
            fresh = sorted(
                (i for i in sched.recent if i.platforms and i.release_on and i.release_on >= floor and i.poster),
                key=lambda i: i.popularity,
                reverse=True,
            )

            def line(i: Any) -> str:
                return f"{i.title} ({i.platforms[0].name})"

            users = [u["user_id"] for u in _rows(await rpc("digest_users", {"p_region": region, "p_day": today.isoformat()}))]
            if fresh and users:
                top = fresh[:4]
                body = _short("New on OTT: " + ", ".join(line(i) for i in top))
                for n in range(0, len(users), 500):
                    targets = _rows(
                        await rpc(
                            "digest_send",
                            {"p_user_ids": users[n : n + 500], "p_day": today.isoformat(), "p_media_type": top[0].media_type, "p_tmdb_id": top[0].id, "p_title": "New on OTT today", "p_poster": top[0].poster, "p_body": body},
                        )
                    )
                    summary["digest"] += len(users[n : n + 500])
                    if push_on:
                        await push(targets, "New on OTT today", body, "/coming-soon", top[0].poster)

            lang_users = _rows(await rpc("lang_users", {"p_region": region}))
            for u in lang_users:
                wanted = [c for c in u.get("languages", []) if c in HOME_LANGUAGES]
                picks = [i for i in fresh if i.original_language in wanted][:3]
                for i in picks:
                    name = LANGUAGE_NAMES.get(i.original_language or "", i.language_name or "")
                    text = _short(f"New {name} title now streaming on {', '.join(p.name for p in i.platforms[:3])}")
                    sent = _rows(
                        await rpc(
                            "lang_send",
                            {"p_user_id": u["user_id"], "p_media_type": i.media_type, "p_tmdb_id": i.id, "p_title": i.title, "p_poster": i.poster, "p_body": text},
                        )
                    )
                    if sent:  # a row with no endpoint means the bell got it and the person has no saved device
                        summary["language"] += 1
                        if push_on:
                            await push([t for t in sent if t.get("endpoint")], i.title, text, f"/title/{i.media_type}/{i.id}", i.poster)
        except Exception:
            log.exception("digest stage failed")
            summary["errors"] += 1

        # One email a day at most, for people who switched on alert emails: new titles on OTT (if their daily switch is on) and the languages they picked.
        # With nothing new for them, a suggestion email goes out at most every third day: TMDB recommendations for the titles they saved, or this week's
        # trending titles if they saved none. Suggestions never claim a platform.
        if email_on:
            try:
                catalog = getattr(titles, "catalog", None)
                for u in _rows(await rpc("email_digest_users", {"p_region": region, "p_day": today.isoformat()}))[:500]:
                    wanted = [c for c in u.get("languages", []) if c in HOME_LANGUAGES]
                    picks = (fresh[:4] if u.get("digest") else []) + [i for i in fresh if i.original_language in wanted][:3]
                    seen_ids: set[tuple[str, int]] = set()
                    items = []
                    for i in picks:
                        if (i.media_type, i.id) in seen_ids:
                            continue
                        seen_ids.add((i.media_type, i.id))
                        items.append({"title": i.title, "platforms": [p.name for p in i.platforms], "path": f"/title/{i.media_type}/{i.id}", "poster": i.poster})
                    suggestions: list[dict[str, Any]] = []
                    label = "Picks for you"
                    last = u.get("last_email_on")
                    due = not last or last <= (today - timedelta(days=SUGGEST_EVERY_DAYS)).isoformat()
                    if not items and u.get("digest") and due and catalog is not None:
                        info = await rpc("email_seeds", {"p_uid": u["uid"]})
                        seeds = [(m, int(t)) for m, t in info.get("seeds", [])]
                        exclude = {(m, int(t)) for m, t in info.get("exclude", [])}
                        label = "Picks for you, based on titles you saved" if seeds else "Trending this week"
                        recs = await catalog.recommendations(seeds, exclude)
                        suggestions = [{"title": c.title, "path": f"/title/{c.media_type}/{c.id}", "poster": c.poster} for c in recs[:5]]
                    if (items or suggestions) and await asyncio.to_thread(emailer.send_digest, settings, u["uid"], items[:6], None, suggestions, label):
                        await rpc("email_digest_done", {"p_uid": u["uid"], "p_day": today.isoformat()})
                        summary["digest_emails"] += 1
            except Exception:
                log.exception("email digest stage failed")
                summary["errors"] += 1
    return summary


async def run_standalone() -> dict[str, Any]:
    """Entry point for the scheduled Lambda event (no web request involved)."""
    settings = get_settings()
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0), headers={"User-Agent": "OTT-Finder/1.0"}) as http:
        jobs = StoreJobs(Store(settings.cognito_region))
        tmdb, omdb, wm = TMDBClient(settings, http), OMDbClient(settings, http), WatchmodeClient(settings, http)
        catalog = CatalogService(tmdb, omdb, settings.default_region)
        titles = TitleService(tmdb, omdb, wm, catalog, MotnClient(settings, http))
        return await run_alert_check(settings, http, titles, jobs=jobs)

"""Daily alert check: for titles users follow, look up real availability and tell the database when a platform lists it.

The database functions are guarded by a shared secret (JOB_TOKEN, set only in the Lambda environment). A title is only
announced when TMDB (JustWatch data) actually lists a streaming platform for the user's region."""

import asyncio
import json
import logging
from typing import Any

import httpx

from .clients import MotnClient, OMDbClient, TMDBClient, WatchmodeClient
from .catalog import CatalogService
from .config import Settings, get_settings
from .push import send_push
from .titles import TitleService

log = logging.getLogger("alerts")


async def run_alert_check(settings: Settings, http: httpx.AsyncClient, titles: TitleService, limit: int = 60) -> dict[str, Any]:
    if not (settings.supabase_url and settings.supabase_key and settings.job_token):
        return {"skipped": "SUPABASE_URL, SUPABASE_KEY or JOB_TOKEN is not set"}
    base = f"{settings.supabase_url.rstrip('/')}/rest/v1/rpc"
    headers = {"apikey": settings.supabase_key, "Content-Type": "application/json"}

    async def rpc(name: str, body: dict[str, Any]) -> Any:
        r = await http.post(f"{base}/{name}", json={"p_token": settings.job_token, **body}, headers=headers)
        r.raise_for_status()
        return r.json()

    due: list[dict[str, Any]] = (await rpc("alerts_due", {}))[:limit]
    summary: dict[str, Any] = {"checked": len(due), "announced": 0, "released": 0, "pushed": 0, "errors": 0}
    push_on = bool(settings.vapid_private_key)
    sem = asyncio.Semaphore(5)

    async def ping(targets: list[dict[str, Any]], body: str, item: dict[str, Any]) -> None:
        for t in targets:
            payload = json.dumps({"title": t["title"], "body": body, "url": f"/title/{item['media_type']}/{item['tmdb_id']}", "icon": t.get("poster")}).encode()
            outcome = await send_push(http, settings, t, payload)
            if outcome == "ok":
                summary["pushed"] += 1
            elif outcome == "gone":
                await rpc("push_drop", {"p_endpoint": t["endpoint"]})

    async def one(item: dict[str, Any]) -> None:
        async with sem:
            try:
                key = {"p_media_type": item["media_type"], "p_tmdb_id": int(item["tmdb_id"]), "p_region": item["region"]}
                platforms = await titles.streaming_platforms(item["media_type"], int(item["tmdb_id"]), item["region"])
                if platforms:
                    targets: list[dict[str, Any]] = []
                    if push_on:  # who to ping, read before the alert is marked as sent
                        targets = await rpc("push_targets", key)
                    await rpc("alerts_deliver", {**key, "p_platforms": platforms})
                    summary["announced"] += 1
                    await ping(targets, "Now streaming on " + ", ".join(platforms[:4]), item)
                elif not item.get("released"):
                    # Release date reached but no platform lists it yet: say so once, without claiming a platform.
                    notice = await titles.release_notice(item["media_type"], int(item["tmdb_id"]), item["region"])
                    if notice:
                        targets = await rpc("push_targets", {**key, "p_only_unreleased": True}) if push_on else []
                        await rpc("alerts_release", {**key, "p_body": notice})
                        summary["released"] += 1
                        await ping(targets, notice, item)
            except Exception:  # one bad title must not stop the rest
                log.exception("alert check failed for %s", item)
                summary["errors"] += 1

    await asyncio.gather(*[one(i) for i in due])
    return summary


async def run_standalone() -> dict[str, Any]:
    """Entry point for the scheduled Lambda event (no web request involved)."""
    settings = get_settings()
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0), headers={"User-Agent": "OTT-Finder/1.0"}) as http:
        tmdb, omdb, wm = TMDBClient(settings, http), OMDbClient(settings, http), WatchmodeClient(settings, http)
        catalog = CatalogService(tmdb, omdb, settings.default_region)
        titles = TitleService(tmdb, omdb, wm, catalog, MotnClient(settings, http))
        return await run_alert_check(settings, http, titles)

"""Data steps for the hourly alert job, on top of the DynamoDB store. The method names and arguments mirror the steps the job takes
(find due reminders, write notices, pick digest recipients), so alerts.py reads the same as before the move to AWS."""

import asyncio
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

from boto3.dynamodb.conditions import Attr

from .store import Store, now_iso


class StoreJobs:
    def __init__(self, store: Store):
        self.s = store

    async def call(self, name: str, body: dict[str, Any]) -> Any:
        return await asyncio.to_thread(getattr(self, name), **body)

    # ---- helpers ----
    def _group_rows(self, media_type: str, tmdb_id: int, region: str) -> list[dict[str, Any]]:
        sk = f"{media_type}#{tmdb_id}"
        rows = self.s.scan_all("alerts", FilterExpression=Attr("sk").eq(sk) & Attr("region").eq(region) & Attr("notified_at").not_exists())
        return [r for r in rows if r.get("notified_at") is None]

    def _devices(self, uid: str) -> list[dict[str, Any]]:
        return self.s.push_list(uid)

    def email_targets(self, p_media_type: str, p_tmdb_id: int, p_region: str) -> list[dict[str, Any]]:
        """People who followed this title and opted in to alert emails. The uid is their verified email address."""
        out = []
        for a in self._group_rows(p_media_type, p_tmdb_id, p_region):
            if "@" in a["uid"] and self.s.prefs_get(a["uid"])["email_alerts"]:
                out.append({"uid": a["uid"], "title": a["title"], "poster": a.get("poster")})
        return out

    # ---- stage 1 ----
    def alerts_due(self) -> list[dict[str, Any]]:
        groups: dict[tuple[str, int, str], list[dict[str, Any]]] = defaultdict(list)
        for a in self.s.scan_all("alerts"):
            if a.get("notified_at") is None:
                groups[(a["media_type"], int(a["tmdb_id"]), a["region"])].append(a)
        out = []
        for (mt, tid, region), rows in groups.items():
            out.append({
                "media_type": mt, "tmdb_id": tid, "region": region,
                "released": all(r.get("released_at") for r in rows), "reminded": all(r.get("before_at") for r in rows),
                "_first": min(r["created_at"] for r in rows),
            })
        out.sort(key=lambda g: g["_first"])
        for g in out:
            g.pop("_first")
        return out

    def push_targets(self, p_media_type: str, p_tmdb_id: int, p_region: str, p_kind: str | None = None, p_only_unreleased: bool = False) -> list[dict[str, Any]]:
        out = []
        for a in self._group_rows(p_media_type, p_tmdb_id, p_region):
            if p_only_unreleased and a.get("released_at"):
                continue
            if p_kind == "released" and a.get("released_at"):
                continue
            if p_kind == "before" and (a.get("before_at") or not self.s.prefs_get(a["uid"])["day_before"]):
                continue
            for d in self._devices(a["uid"]):
                out.append({"endpoint": d["endpoint"], "p256dh": d["p256dh"], "auth": d["auth"], "title": a["title"], "poster": a.get("poster")})
        return out

    def alerts_baseline(self, p_media_type: str, p_tmdb_id: int, p_region: str, p_has_platforms: bool) -> int:
        """First look at a newly followed title. If it already streams, the person knew that when they added it, so the reminder is closed
        without a notice. If it does not stream yet, it is marked as seen and the alert fires when a platform lists it later."""
        now, n = now_iso(), 0
        for a in self._group_rows(p_media_type, p_tmdb_id, p_region):
            if a.get("seen_at"):
                continue
            if p_has_platforms:
                self.s.alert_update(a["uid"], a["sk"], seen_at=now, notified_at=now, already_streaming=True)
                n += 1
            else:
                self.s.alert_update(a["uid"], a["sk"], seen_at=now)
        return n

    def alerts_deliver(self, p_media_type: str, p_tmdb_id: int, p_region: str, p_platforms: list[str]) -> int:
        if not p_platforms:
            return 0
        now, n = now_iso(), 0
        for a in self._group_rows(p_media_type, p_tmdb_id, p_region):
            self.s.notify(a["uid"], a["media_type"], int(a["tmdb_id"]), a["title"], a.get("poster"), "Now streaming on " + ", ".join(p_platforms[:4]))
            self.s.alert_update(a["uid"], a["sk"], notified_at=now)
            n += 1
        return n

    def alerts_notice(self, p_media_type: str, p_tmdb_id: int, p_region: str, p_kind: str, p_body: str) -> int:
        if p_kind not in ("before", "released") or not p_body or len(p_body) > 200:
            return 0
        now, n = now_iso(), 0
        for a in self._group_rows(p_media_type, p_tmdb_id, p_region):
            if p_kind == "released":
                if a.get("released_at"):
                    continue
                self.s.notify(a["uid"], a["media_type"], int(a["tmdb_id"]), a["title"], a.get("poster"), p_body)
                self.s.alert_update(a["uid"], a["sk"], released_at=now)
                n += 1
            else:
                if a.get("before_at"):
                    continue
                if self.s.prefs_get(a["uid"])["day_before"]:  # people who turned this off get no notice but the row is still marked
                    self.s.notify(a["uid"], a["media_type"], int(a["tmdb_id"]), a["title"], a.get("poster"), p_body)
                    n += 1
                self.s.alert_update(a["uid"], a["sk"], before_at=now)
        return n

    # ---- stage 2 ----
    def alerts_after_run(self) -> list[dict[str, Any]]:
        cutoff = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        out: list[dict[str, Any]] = []
        rows = [a for a in self.s.scan_all("alerts") if a.get("notified_at") and not a.get("after_at") and a["notified_at"] < cutoff][:200]
        for a in rows:
            uid, mt, tid = a["uid"], a["media_type"], int(a["tmdb_id"])
            if self.s.prefs_get(uid)["after_release"] and not self.s.library_has(uid, ("recent", "favourite"), mt, tid):
                last = next((n for n in self.s._query_all("notifications", uid, ScanIndexForward=False) if n["media_type"] == mt and int(n["tmdb_id"]) == tid and n["body"].startswith("Now streaming")), None)
                msg = "Ready to watch? " + (last["body"] if last else "It is streaming now.")
                self.s.notify(uid, mt, tid, a["title"], a.get("poster"), msg)
                for d in self._devices(uid):
                    out.append({"endpoint": d["endpoint"], "p256dh": d["p256dh"], "auth": d["auth"], "title": a["title"], "poster": a.get("poster"), "body": msg, "media_type": mt, "tmdb_id": tid})
            self.s.alert_update(uid, a["sk"], after_at=now_iso())
        return out

    # ---- stage 3 ----
    def email_digest_users(self, p_region: str, p_day: str) -> list[dict[str, Any]]:
        """People who opted in to alert emails and have not had their one daily email today. Their own "New on OTT, daily" switch and language picks decide what goes in it."""
        out = []
        for r in self.s.scan_all("prefs"):
            uid = r["uid"]
            if "@" not in uid:
                continue
            p = self.s.prefs_get(uid)
            if p["email_alerts"] and p["region"] == p_region and (p["digest"] or p["languages"]) and (not p["last_email_on"] or p["last_email_on"] < p_day):
                out.append({"uid": uid, "digest": p["digest"], "languages": p["languages"], "last_email_on": p["last_email_on"]})
        return out

    def email_seeds(self, p_uid: str) -> dict[str, Any]:
        """Titles the person saved, for "picks for you": up to three seeds (favourites first) and everything they saved, to leave out."""
        rows = self.s.library_list(p_uid)
        key = lambda r: (r["media_type"], int(r["tmdb_id"]))
        order = {"favourite": 0, "watchlist": 1, "recent": 2}
        seeds = []
        for r in sorted(rows, key=lambda r: order.get(r.get("kind"), 3)):
            if key(r) not in seeds:
                seeds.append(key(r))
        return {"seeds": [list(k) for k in seeds[:3]], "exclude": [list(key(r)) for r in rows]}

    def email_digest_done(self, p_uid: str, p_day: str) -> int:
        self.s.prefs_mark_email(p_uid, p_day)
        return 1

    def digest_users(self, p_region: str, p_day: str) -> list[dict[str, Any]]:
        users = {d["uid"] for d in self.s.scan_all("push")}
        out = []
        for uid in sorted(users):
            p = self.s.prefs_get(uid)
            if p["region"] == p_region and p["digest"] and (not p["last_digest_on"] or p["last_digest_on"] < p_day):
                out.append({"user_id": uid})
        return out

    def digest_send(self, p_user_ids: list[str], p_day: str, p_media_type: str, p_tmdb_id: int, p_title: str, p_poster: str | None, p_body: str) -> list[dict[str, Any]]:
        if p_media_type not in ("movie", "tv") or not p_title or not p_body or len(p_body) > 200 or len(p_user_ids) > 500:
            return []
        out = []
        for uid in p_user_ids:
            self.s.notify(uid, p_media_type, p_tmdb_id, p_title, p_poster, p_body)
            self.s.prefs_mark_digest(uid, p_day)
            out += [{"endpoint": d["endpoint"], "p256dh": d["p256dh"], "auth": d["auth"]} for d in self._devices(uid)]
        return out

    def lang_users(self, p_region: str) -> list[dict[str, Any]]:
        out = []
        for r in self.s.scan_all("prefs"):
            p = self.s.prefs_get(r["uid"])
            if p["region"] == p_region and p["languages"] and "region" in r:  # only people who saved preferences
                out.append({"user_id": r["uid"], "languages": p["languages"]})
        return out

    def lang_send(self, p_user_id: str, p_media_type: str, p_tmdb_id: int, p_title: str, p_poster: str | None, p_body: str) -> list[dict[str, Any]]:
        if p_media_type not in ("movie", "tv") or not p_title or not p_body or len(p_body) > 200:
            return []
        if not self.s.auto_sent_claim(p_user_id, p_media_type, p_tmdb_id, "language"):
            return []  # already announced
        self.s.notify(p_user_id, p_media_type, p_tmdb_id, p_title, p_poster, p_body)
        devices = self._devices(p_user_id)
        if not devices:
            return [{"endpoint": None, "p256dh": None, "auth": None}]  # the bell got it; no phone saved
        return [{"endpoint": d["endpoint"], "p256dh": d["p256dh"], "auth": d["auth"]} for d in devices]

    def push_drop(self, p_endpoint: str) -> int:
        self.s.push_drop(p_endpoint)
        return 1

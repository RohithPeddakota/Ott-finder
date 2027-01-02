"""DynamoDB data layer for signed-in users. Every row is keyed by the user's verified, lower-cased e-mail address (`uid`), so the same
person reaches the same data through Google or through e-mail sign-in. The browser never talks to DynamoDB; it calls the API, which
checks the Cognito token first (see auth.py)."""

import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Iterable

import boto3
from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError

ALERT_CAP = 200
PUSH_CAP = 10
LANGS = {"te", "ta", "hi", "ml", "kn", "en", "bn", "mr", "pa", "ko", "ja"}
T = {n: f"ss_{n}" for n in ("library", "ratings", "rating_stats", "alerts", "notifications", "push", "prefs", "taste", "auto_sent", "searches", "rate")}


class CapReached(Exception):
    pass


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean(v: Any) -> Any:
    if isinstance(v, Decimal):
        return int(v) if v == v.to_integral_value() else float(v)
    if isinstance(v, dict):
        return {k: clean(x) for k, x in v.items()}
    if isinstance(v, (list, set)):
        return [clean(x) for x in v]
    return v


class Store:
    def __init__(self, region: str = "ap-south-1", resource: Any = None):
        self.db = resource or boto3.resource("dynamodb", region_name=region)
        self.t = {k: self.db.Table(v) for k, v in T.items()}

    # ---------- generic helpers ----------
    def _query_all(self, table: str, uid: str, **kw: Any) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        args: dict[str, Any] = {"KeyConditionExpression": Key("uid").eq(uid), **kw}
        while True:
            r = self.t[table].query(**args)
            out += r["Items"]
            if "LastEvaluatedKey" not in r:
                return [clean(i) for i in out]
            args["ExclusiveStartKey"] = r["LastEvaluatedKey"]

    def scan_all(self, table: str, **kw: Any) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        args: dict[str, Any] = dict(kw)
        while True:
            r = self.t[table].scan(**args)
            out += r["Items"]
            if "LastEvaluatedKey" not in r:
                return [clean(i) for i in out]
            args["ExclusiveStartKey"] = r["LastEvaluatedKey"]

    def _count(self, table: str, uid: str) -> int:
        return int(self.t[table].query(KeyConditionExpression=Key("uid").eq(uid), Select="COUNT")["Count"])

    # ---------- library ----------
    @staticmethod
    def _lib_sk(kind: str, media_type: str, tmdb_id: int) -> str:
        return f"{kind}#{media_type}#{tmdb_id}"

    def library_list(self, uid: str) -> list[dict[str, Any]]:
        rows = self._query_all("library", uid)
        rows.sort(key=lambda r: r.get("at", ""), reverse=True)
        return [{k: r.get(k) for k in ("kind", "media_type", "tmdb_id", "title", "poster", "year", "at")} for r in rows]

    def library_put(self, uid: str, items: Iterable[dict[str, Any]], keep_existing: bool = False) -> None:
        for i in items:
            row = {
                "uid": uid, "sk": self._lib_sk(i["kind"], i["media_type"], i["tmdb_id"]), "kind": i["kind"], "media_type": i["media_type"],
                "tmdb_id": i["tmdb_id"], "title": i["title"], "poster": i.get("poster"), "year": i.get("year"), "at": i["at"],
            }
            try:
                if keep_existing:
                    self.t["library"].put_item(Item=row, ConditionExpression="attribute_not_exists(uid)")
                else:
                    self.t["library"].put_item(Item=row)
            except ClientError as e:
                if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
                    raise

    def library_delete(self, uid: str, kind: str, media_type: str, tmdb_id: int) -> None:
        self.t["library"].delete_item(Key={"uid": uid, "sk": self._lib_sk(kind, media_type, tmdb_id)})

    def library_clear(self, uid: str, kind: str) -> None:
        rows = self._query_all("library", uid, FilterExpression=Attr("kind").eq(kind))
        with self.t["library"].batch_writer() as b:
            for r in rows:
                b.delete_item(Key={"uid": uid, "sk": r["sk"]})

    def library_has(self, uid: str, kinds: tuple[str, ...], media_type: str, tmdb_id: int) -> bool:
        return any("Item" in self.t["library"].get_item(Key={"uid": uid, "sk": self._lib_sk(k, media_type, tmdb_id)}) for k in kinds)

    # ---------- ratings ----------
    def rating_get(self, uid: str, media_type: str, tmdb_id: int) -> int | None:
        r = self.t["ratings"].get_item(Key={"uid": uid, "sk": f"{media_type}#{tmdb_id}"}).get("Item")
        return int(r["rating"]) if r else None

    def rating_put(self, uid: str, media_type: str, tmdb_id: int, rating: int | None) -> None:
        """Saves, changes or removes one person's rating and keeps the title's running total in step (atomic add)."""
        sk = f"{media_type}#{tmdb_id}"
        old = self.rating_get(uid, media_type, tmdb_id)
        if rating is None:
            if old is None:
                return
            self.t["ratings"].delete_item(Key={"uid": uid, "sk": sk})
            d_sum, d_count = -old, -1
        else:
            self.t["ratings"].put_item(Item={"uid": uid, "sk": sk, "media_type": media_type, "tmdb_id": tmdb_id, "rating": rating, "updated_at": now_iso()})
            d_sum, d_count = rating - (old or 0), 0 if old is not None else 1
        if d_sum or d_count:
            self.t["rating_stats"].update_item(
                Key={"title": sk}, UpdateExpression="ADD #s :s, #c :c", ExpressionAttributeNames={"#s": "sum", "#c": "count"},
                ExpressionAttributeValues={":s": d_sum, ":c": d_count},
            )

    def rating_stats(self, media_type: str, tmdb_id: int) -> dict[str, Any]:
        r = self.t["rating_stats"].get_item(Key={"title": f"{media_type}#{tmdb_id}"}).get("Item")
        count = int(r["count"]) if r else 0
        return {"average": round(float(r["sum"]) / count, 1) if count > 0 else None, "count": max(count, 0)}

    # ---------- alerts and notifications ----------
    def alerts_list(self, uid: str) -> list[dict[str, Any]]:
        return self._query_all("alerts", uid)

    def alert_add(self, uid: str, media_type: str, tmdb_id: int, region: str, title: str, poster: str | None, year: int | None) -> bool:
        """True when a new reminder was created. Raises CapReached at 200."""
        sk = f"{media_type}#{tmdb_id}"
        if "Item" in self.t["alerts"].get_item(Key={"uid": uid, "sk": sk}):
            return False
        if self._count("alerts", uid) >= ALERT_CAP:
            raise CapReached
        try:
            self.t["alerts"].put_item(
                Item={"uid": uid, "sk": sk, "media_type": media_type, "tmdb_id": tmdb_id, "region": region.upper(), "title": title[:200],
                      "poster": poster, "year": year, "created_at": now_iso()},
                ConditionExpression="attribute_not_exists(uid)",
            )
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def alert_remove(self, uid: str, media_type: str, tmdb_id: int) -> None:
        self.t["alerts"].delete_item(Key={"uid": uid, "sk": f"{media_type}#{tmdb_id}"})

    def alert_update(self, uid: str, sk: str, **fields: Any) -> None:
        names = {f"#{k}": k for k in fields}
        values = {f":{k}": v for k, v in fields.items()}
        self.t["alerts"].update_item(
            Key={"uid": uid, "sk": sk}, UpdateExpression="SET " + ", ".join(f"#{k} = :{k}" for k in fields),
            ExpressionAttributeNames=names, ExpressionAttributeValues=values,
        )

    def notify(self, uid: str, media_type: str, tmdb_id: int, title: str, poster: str | None, body: str) -> None:
        created = now_iso()
        self.t["notifications"].put_item(
            Item={"uid": uid, "sk": f"{created}#{uuid.uuid4().hex[:8]}", "media_type": media_type, "tmdb_id": tmdb_id,
                  "title": title[:200], "poster": poster, "body": body, "created_at": created, "read_at": None}
        )

    def notifications_list(self, uid: str, limit: int = 30) -> list[dict[str, Any]]:
        r = self.t["notifications"].query(KeyConditionExpression=Key("uid").eq(uid), ScanIndexForward=False, Limit=limit)
        return [{**{k: v for k, v in clean(i).items() if k not in ("uid", "sk")}, "id": i["sk"]} for i in r["Items"]]

    def notifications_read_all(self, uid: str) -> None:
        now = now_iso()
        for r in self._query_all("notifications", uid, FilterExpression=Attr("read_at").eq(None)):
            self.t["notifications"].update_item(Key={"uid": uid, "sk": r["sk"]}, UpdateExpression="SET read_at = :n", ExpressionAttributeValues={":n": now})

    def notification_delete(self, uid: str, nid: str) -> None:
        self.t["notifications"].delete_item(Key={"uid": uid, "sk": nid})

    # ---------- push devices ----------
    def push_list(self, uid: str) -> list[dict[str, Any]]:
        return self._query_all("push", uid)

    def push_add(self, uid: str, endpoint: str, p256dh: str, auth: str) -> None:
        if "Item" not in self.t["push"].get_item(Key={"uid": uid, "endpoint": endpoint}) and self._count("push", uid) >= PUSH_CAP:
            raise CapReached
        self.t["push"].put_item(Item={"uid": uid, "endpoint": endpoint, "p256dh": p256dh, "auth": auth, "created_at": now_iso()})

    def push_remove(self, uid: str, endpoint: str) -> None:
        self.t["push"].delete_item(Key={"uid": uid, "endpoint": endpoint})

    def push_drop(self, endpoint: str) -> None:
        """Removes a dead browser subscription wherever it is saved (the push service told us it is gone)."""
        for r in self.scan_all("push", FilterExpression=Attr("endpoint").eq(endpoint)):
            self.t["push"].delete_item(Key={"uid": r["uid"], "endpoint": endpoint})

    # ---------- preferences and taste ----------
    def prefs_get(self, uid: str) -> dict[str, Any]:
        r = clean(self.t["prefs"].get_item(Key={"uid": uid}).get("Item") or {})
        return {
            "region": r.get("region", "IN"), "digest": r.get("digest", True), "day_before": r.get("day_before", True),
            "after_release": r.get("after_release", True), "email_alerts": bool(r.get("email_alerts", False)), "languages": [x for x in r.get("languages", []) if x in LANGS],
            "last_digest_on": r.get("last_digest_on"), "last_email_on": r.get("last_email_on"),
        }

    def prefs_put(self, uid: str, region: str, digest: bool, day_before: bool, after_release: bool, languages: list[str], email_alerts: bool | None = None) -> None:
        expr = "SET #r = :r, digest = :d, day_before = :b, after_release = :a, languages = :l, updated_at = :u"
        values: dict[str, Any] = {":r": region.upper(), ":d": digest, ":b": day_before, ":a": after_release, ":l": [x for x in languages if x in LANGS], ":u": now_iso()}
        if email_alerts is not None:  # an older app version that does not send the field leaves the choice as it was
            expr += ", email_alerts = :e"
            values[":e"] = email_alerts
        self.t["prefs"].update_item(Key={"uid": uid}, UpdateExpression=expr, ExpressionAttributeNames={"#r": "region"}, ExpressionAttributeValues=values)

    def prefs_set_email_alerts(self, uid: str, on: bool) -> None:
        self.t["prefs"].update_item(Key={"uid": uid}, UpdateExpression="SET email_alerts = :e, updated_at = :u", ExpressionAttributeValues={":e": on, ":u": now_iso()})

    def prefs_mark_digest(self, uid: str, day: str) -> None:
        self.t["prefs"].update_item(Key={"uid": uid}, UpdateExpression="SET last_digest_on = :d", ExpressionAttributeValues={":d": day})

    def prefs_mark_email(self, uid: str, day: str) -> None:
        self.t["prefs"].update_item(Key={"uid": uid}, UpdateExpression="SET last_email_on = :d", ExpressionAttributeValues={":d": day})

    def taste_get(self, uid: str) -> dict[str, Any] | None:
        r = self.t["taste"].get_item(Key={"uid": uid}).get("Item")
        return {"languages": clean(r.get("languages", [])), "people": clean(r.get("people", []))} if r else None

    def taste_put(self, uid: str, languages: list[str], people: list[dict[str, Any]]) -> None:
        self.t["taste"].put_item(Item={"uid": uid, "languages": languages, "people": people, "updated_at": now_iso()})

    # ---------- the alert job ----------
    def auto_sent_claim(self, uid: str, media_type: str, tmdb_id: int, kind: str) -> bool:
        """True the first time this notice is claimed; False if it was already sent."""
        try:
            self.t["auto_sent"].put_item(Item={"uid": uid, "sk": f"{media_type}#{tmdb_id}#{kind}"}, ConditionExpression="attribute_not_exists(uid)")
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    # ---------- search terms ----------
    def _rate_hit(self, bucket: str, limit: int, ttl_s: int = 120) -> bool:
        r = self.t["rate"].update_item(
            Key={"bucket": bucket}, UpdateExpression="ADD #c :one SET #t = if_not_exists(#t, :t)",
            ExpressionAttributeNames={"#c": "count", "#t": "ttl"}, ExpressionAttributeValues={":one": 1, ":t": int(time.time()) + ttl_s},
            ReturnValues="UPDATED_NEW",
        )
        return int(r["Attributes"]["count"]) <= limit

    def search_log(self, term: str) -> bool:
        t = " ".join(term.lower().split())
        if not 2 <= len(t) <= 80:
            return False
        minute = int(time.time() // 60)
        if not self._rate_hit(f"all#{minute}", 300) or not self._rate_hit(f"term#{minute}#{t}", 5):
            return False
        day = datetime.now(timezone.utc).date().isoformat()
        self.t["searches"].update_item(
            Key={"day": day, "term": t}, UpdateExpression="ADD #c :one SET last_at = :n", ExpressionAttributeNames={"#c": "count"},
            ExpressionAttributeValues={":one": 1, ":n": now_iso()},
        )
        return True

    def trending(self, n: int = 8) -> list[str]:
        n = max(1, min(n, 20))
        totals: dict[str, list[Any]] = {}
        today = datetime.now(timezone.utc).date()
        for d in range(7):
            day = (today - timedelta(days=d)).isoformat()
            for r in clean(self.t["searches"].query(KeyConditionExpression=Key("day").eq(day))["Items"]):
                cur = totals.setdefault(r["term"], [0, ""])
                cur[0] += int(r["count"])
                cur[1] = max(cur[1], r.get("last_at", ""))
        ranked = sorted(((c, last, term) for term, (c, last) in totals.items() if c >= 2), reverse=True)
        return [term for _, _, term in ranked[:n]]

    # ---------- account deletion ----------
    def delete_account(self, uid: str) -> None:
        for table in ("library", "alerts", "notifications", "push", "auto_sent"):
            rows = self._query_all(table, uid)
            sk = "endpoint" if table == "push" else "sk"
            with self.t[table].batch_writer() as b:
                for r in rows:
                    b.delete_item(Key={"uid": uid, sk: r[sk]})
        for r in self._query_all("ratings", uid):
            self.rating_put(uid, r["media_type"], int(r["tmdb_id"]), None)
        self.t["prefs"].delete_item(Key={"uid": uid})
        self.t["taste"].delete_item(Key={"uid": uid})

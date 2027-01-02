import boto3
import httpx
import pytest
from fastapi.testclient import TestClient
from moto import mock_aws

from app.main import create_app
from app.store import T, Store

TOKENS = {
    "a": {"email": "Alice@Example.com", "email_verified": True, "name": "Alice"},
    "b": {"email": "bob@example.com", "email_verified": True},
    "g": {"email": "alice@example.com", "email_verified": False, "identities": '[{"providerName":"Google"}]'},
    "u": {"email": "eve@example.com", "email_verified": False},
}


def verify(token):
    import jwt

    if token not in TOKENS:
        raise jwt.InvalidTokenError("bad")
    return TOKENS[token]


WEB = {"fn": lambda r: httpx.Response(404)}


class FakeCognito:
    def __init__(self):
        self.deleted = []

    def list_users(self, UserPoolId, Filter):
        return {"Users": [{"Username": "u1"}, {"Username": "Google_123"}]}

    def admin_delete_user(self, UserPoolId, Username):
        self.deleted.append(Username)


@pytest.fixture
def env(monkeypatch):
    monkeypatch.setenv("COGNITO_POOL_ID", "pool")
    from app.config import get_settings

    get_settings.cache_clear()
    with mock_aws():
        db = boto3.resource("dynamodb", region_name="ap-south-1")
        keys = {"library": ("uid", "sk"), "ratings": ("uid", "sk"), "rating_stats": ("title", None), "alerts": ("uid", "sk"), "notifications": ("uid", "sk"),
                "push": ("uid", "endpoint"), "prefs": ("uid", None), "taste": ("uid", None), "auto_sent": ("uid", "sk"), "searches": ("day", "term"), "rate": ("bucket", None)}
        for k, (h, r) in keys.items():
            ks = [{"AttributeName": h, "KeyType": "HASH"}] + ([{"AttributeName": r, "KeyType": "RANGE"}] if r else [])
            at = [{"AttributeName": n, "AttributeType": "S"} for n in ([h] + ([r] if r else []))]
            db.create_table(TableName=T[k], KeySchema=ks, AttributeDefinitions=at, BillingMode="PAY_PER_REQUEST")
        cog = FakeCognito()
        store = Store(resource=db)
        with TestClient(create_app(httpx.MockTransport(lambda r: WEB["fn"](r)), store=store, verify=verify, cognito=cog)) as c:
            c.store, c.cog = store, cog
            yield c
    get_settings.cache_clear()


def h(t):
    return {"Authorization": f"Bearer {t}"}


def item(kind="watchlist", id=1, at="2026-01-01T00:00:00Z"):
    return {"kind": kind, "media_type": "movie", "tmdb_id": id, "title": "Salaar", "poster": "https://image.tmdb.org/t/p/w342/x.jpg", "year": 2023, "at": at}


def test_requires_valid_token(env):
    assert env.get("/api/me/library").status_code == 401
    assert env.get("/api/me/library", headers=h("zzz")).status_code == 401
    assert env.get("/api/me/library", headers=h("u")).status_code == 401  # e-mail not verified


def test_same_person_via_google_and_email_shares_data(env):
    assert env.put("/api/me/library", json={"items": [item("favourite")]}, headers=h("a")).status_code == 200
    rows = env.get("/api/me/library", headers=h("g")).json()
    assert [r["tmdb_id"] for r in rows] == [1]
    assert env.get("/api/me/library", headers=h("b")).json() == []


def test_library_roundtrip_and_watchlist_creates_reminder(env):
    env.put("/api/me/library", json={"items": [item("watchlist", 5), item("recent", 6)]}, headers=h("a"))
    assert len(env.get("/api/me/library", headers=h("a")).json()) == 2
    assert env.get("/api/me/alerts", headers=h("a")).json()["following"] == [{"media_type": "movie", "tmdb_id": 5}]
    env.put("/api/me/prefs", json={"region": "US"}, headers=h("a"))
    env.put("/api/me/library", json={"items": [item("watchlist", 7)]}, headers=h("a"))
    assert env.store.alerts_list("alice@example.com")[-1]["region"] in ("IN", "US")
    assert env.delete("/api/me/library?kind=watchlist&media_type=movie&tmdb_id=5", headers=h("a")).status_code == 200
    assert {r["tmdb_id"] for r in env.get("/api/me/library", headers=h("a")).json()} == {6, 7}
    env.delete("/api/me/library?kind=recent", headers=h("a"))
    assert {r["tmdb_id"] for r in env.get("/api/me/library", headers=h("a")).json()} == {7}


def test_guest_merge_keeps_existing(env):
    env.put("/api/me/library", json={"items": [{**item("favourite"), "title": "Kept"}]}, headers=h("a"))
    env.put("/api/me/library", json={"items": [{**item("favourite"), "title": "Guest"}], "keep_existing": True}, headers=h("a"))
    assert env.get("/api/me/library", headers=h("a")).json()[0]["title"] == "Kept"


def test_library_validation(env):
    bad = {**item(), "poster": "http://evil.example/x.jpg"}
    assert env.put("/api/me/library", json={"items": [bad]}, headers=h("a")).status_code == 422
    assert env.put("/api/me/library", json={"items": [{**item(), "kind": "x"}]}, headers=h("a")).status_code == 422


def test_ratings_average_and_changes(env):
    assert env.get("/api/titles/movie/9/member-rating").json() == {"average": None, "count": 0}
    env.put("/api/me/ratings/movie/9", json={"rating": 8}, headers=h("a"))
    env.put("/api/me/ratings/movie/9", json={"rating": 5}, headers=h("b"))
    assert env.get("/api/titles/movie/9/member-rating").json() == {"average": 6.5, "count": 2}
    env.put("/api/me/ratings/movie/9", json={"rating": 10}, headers=h("a"))  # change, not a new vote
    assert env.get("/api/titles/movie/9/member-rating").json() == {"average": 7.5, "count": 2}
    assert env.get("/api/me/ratings/movie/9", headers=h("a")).json() == {"rating": 10}
    env.delete("/api/me/ratings/movie/9", headers=h("b"))
    assert env.get("/api/titles/movie/9/member-rating").json() == {"average": 10.0, "count": 1}
    assert env.put("/api/me/ratings/movie/9", json={"rating": 11}, headers=h("a")).status_code == 422


def test_alert_cap_and_notifications(env):
    st = env.store
    for i in range(1, 201):
        st.alert_add("alice@example.com", "movie", i, "IN", "T", None, None)
    r = env.post("/api/me/alerts", json={"media_type": "movie", "tmdb_id": 999, "title": "X"}, headers=h("a"))
    assert r.status_code == 409 and "200" in r.json()["error"]["message"]
    st.notify("alice@example.com", "movie", 1, "T", None, "Now streaming on Netflix")
    n = env.get("/api/me/alerts", headers=h("a")).json()["notifications"]
    assert n[0]["read_at"] is None and n[0]["body"].startswith("Now")
    env.post("/api/me/notifications/read", headers=h("a"))
    n = env.get("/api/me/alerts", headers=h("a")).json()["notifications"]
    assert n[0]["read_at"]
    env.delete("/api/me/notifications", params={"id": n[0]["id"]}, headers=h("a"))
    assert env.get("/api/me/alerts", headers=h("a")).json()["notifications"] == []
    env.delete("/api/me/alerts/movie/1", headers=h("a"))
    assert len(env.get("/api/me/alerts", headers=h("a")).json()["following"]) == 199


def test_push_cap_and_prefs_taste(env):
    for i in range(10):
        assert env.put("/api/me/push", json={"endpoint": f"https://push.example/{i}", "p256dh": "k", "auth": "a"}, headers=h("a")).status_code == 200
    assert env.put("/api/me/push", json={"endpoint": "https://push.example/new", "p256dh": "k", "auth": "a"}, headers=h("a")).status_code == 409
    assert env.put("/api/me/push", json={"endpoint": "https://push.example/3", "p256dh": "k", "auth": "a"}, headers=h("a")).status_code == 200  # same device again
    assert env.get("/api/me/prefs", headers=h("a")).json()["digest"] is True
    env.put("/api/me/prefs", json={"region": "in", "digest": False, "languages": ["te", "zz"]}, headers=h("a"))
    p = env.get("/api/me/prefs", headers=h("a")).json()
    assert p["digest"] is False and p["languages"] == ["te"] and p["region"] == "IN"
    assert env.get("/api/me/taste", headers=h("a")).json() == {"taste": None}
    env.put("/api/me/taste", json={"languages": ["te"], "people": [{"id": 1, "name": "Prabhas"}]}, headers=h("a"))
    assert env.get("/api/me/taste", headers=h("a")).json()["taste"]["people"][0]["name"] == "Prabhas"


def test_trending_and_abuse_guard(env):
    for _ in range(3):
        env.post("/api/search/log", json={"term": "Salaar"})
    env.post("/api/search/log", json={"term": "single"})
    assert env.get("/api/search/trending").json() == ["salaar"]
    results = [env.post("/api/search/log", json={"term": "spam"}).json()["logged"] for _ in range(8)]
    assert results.count(True) == 5  # per-term limit per minute


def test_delete_account_removes_everything(env):
    env.put("/api/me/library", json={"items": [item("favourite")]}, headers=h("a"))
    env.put("/api/me/ratings/movie/9", json={"rating": 8}, headers=h("a"))
    env.put("/api/me/prefs", json={}, headers=h("a"))
    assert env.delete("/api/me", headers=h("a")).status_code == 200
    assert env.get("/api/me/library", headers=h("a")).json() == []
    assert env.get("/api/titles/movie/9/member-rating").json() == {"average": None, "count": 0}
    assert env.cog.deleted == ["u1", "Google_123"]


def test_push_test_sends_to_the_signed_in_users_devices_only(env, monkeypatch):
    import base64

    from cryptography.hazmat.primitives import serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    from py_vapid import Vapid

    from app import config

    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    v = Vapid()
    v.generate_keys()
    pub = b64(ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(ser.Encoding.X962, ser.PublicFormat.UncompressedPoint))
    seen = []
    WEB["fn"] = lambda r: (seen.append(r.headers.get("urgency")) or httpx.Response(201)) if r.url.host == "push.example" else httpx.Response(404)
    env.app.state.services.settings.vapid_private_key = b64(v.private_key.private_numbers().private_value.to_bytes(32, "big"))
    env.store.push_add("alice@example.com", "https://push.example/a", pub, b64(b"0123456789abcdef"))
    env.store.push_add("bob@example.com", "https://push.example/b", pub, b64(b"0123456789abcdef"))
    assert env.post("/api/push/test").status_code == 401
    r = env.post("/api/push/test", headers=h("a"))
    assert r.json() == {"devices": 1, "delivered": 1, "gone": 0, "failed": 0}
    assert seen == ["high"]
    WEB["fn"] = lambda r: httpx.Response(404)


def test_store_jobs_full_flow(env):
    import asyncio
    from datetime import datetime, timedelta, timezone

    from app.jobs import StoreJobs

    st = env.store
    A, B = "alice@example.com", "bob@example.com"
    jobs = StoreJobs(st)
    run = lambda name, **kw: asyncio.run(jobs.call(name, kw))
    st.alert_add(A, "movie", 1, "IN", "Film", None, 2026)
    st.alert_add(B, "movie", 1, "IN", "Film", None, 2026)
    st.prefs_put(B, "IN", True, False, True, ["te"])  # Bob turned off the day-before reminder
    st.push_add(A, "https://push.example/a", "k", "a")
    due = run("alerts_due")
    assert due == [{"media_type": "movie", "tmdb_id": 1, "region": "IN", "released": False, "reminded": False}]
    assert len(run("push_targets", p_media_type="movie", p_tmdb_id=1, p_region="IN", p_kind="before")) == 1
    assert run("alerts_notice", p_media_type="movie", p_tmdb_id=1, p_region="IN", p_kind="before", p_body="Digital release is tomorrow") == 1
    assert [n["body"] for n in st.notifications_list(A)] == ["Digital release is tomorrow"] and st.notifications_list(B) == []
    assert run("alerts_due")[0]["reminded"] is True
    assert run("alerts_notice", p_media_type="movie", p_tmdb_id=1, p_region="IN", p_kind="before", p_body="again") == 0  # once only
    assert run("alerts_deliver", p_media_type="movie", p_tmdb_id=1, p_region="IN", p_platforms=["Netflix", "Hotstar"]) == 2
    assert run("alerts_due") == []  # announced titles are done
    assert st.notifications_list(A)[0]["body"] == "Now streaming on Netflix, Hotstar"
    # nudge two days later, unless the person already opened or saved the title
    assert run("alerts_after_run") == []  # too early
    old = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    for uid in (A, B):
        st.alert_update(uid, "movie#1", notified_at=old)
    st.library_put(B, [item("favourite", 1)])
    nudges = run("alerts_after_run")
    assert len(nudges) == 1 and nudges[0]["body"].startswith("Ready to watch? Now streaming on Netflix") and nudges[0]["endpoint"] == "https://push.example/a"
    assert run("alerts_after_run") == []  # never twice
    assert st.notifications_list(B)[0]["body"].startswith("Now streaming")  # Bob had no nudge
    # digest: only people with a phone saved, region match, once a day
    assert run("digest_users", p_region="IN", p_day="2026-12-23") == [{"user_id": A}]
    sent = run("digest_send", p_user_ids=[A], p_day="2026-12-23", p_media_type="movie", p_tmdb_id=1, p_title="New on OTT today", p_poster=None, p_body="x")
    assert [d["endpoint"] for d in sent] == ["https://push.example/a"]
    assert run("digest_users", p_region="IN", p_day="2026-12-23") == []
    assert run("digest_users", p_region="IN", p_day="2026-12-24") == [{"user_id": A}]
    # language alerts: only people who saved languages; each title once per person
    assert run("lang_users", p_region="IN") == [{"user_id": B, "languages": ["te"]}]
    args = dict(p_user_id=B, p_media_type="movie", p_tmdb_id=77, p_title="Telugu Film", p_poster=None, p_body="New Telugu title")
    assert run("lang_send", **args) == [{"endpoint": None, "p256dh": None, "auth": None}]  # no phone: the bell only
    assert run("lang_send", **args) == []
    # dead subscriptions are removed
    run("push_drop", p_endpoint="https://push.example/a")
    assert st.push_list(A) == []


def test_email_alerts_opt_in_defaults_off_and_is_kept_by_older_app(env):
    assert env.get("/api/me/prefs", headers=h("a")).json()["email_alerts"] is False
    env.put("/api/me/prefs", json={"region": "IN", "email_alerts": True}, headers=h("a"))
    assert env.get("/api/me/prefs", headers=h("a")).json()["email_alerts"] is True
    env.put("/api/me/prefs", json={"region": "IN"}, headers=h("a"))  # a request without the field leaves the choice alone
    assert env.get("/api/me/prefs", headers=h("a")).json()["email_alerts"] is True


def test_unsubscribe_link_needs_a_valid_signature(env, monkeypatch):
    from app import emailer
    from app.config import get_settings

    monkeypatch.setenv("EMAIL_SIGNING_SECRET", "s3cret")
    get_settings.cache_clear()
    env.app.state.services.settings.email_signing_secret = "s3cret"
    env.put("/api/me/prefs", json={"region": "IN", "email_alerts": True}, headers=h("a"))
    uid = "alice@example.com"
    tok = emailer.make_token("s3cret", uid)
    assert "Unsubscribe" in env.get(f"/api/unsubscribe?t={tok}").text  # opening the link changes nothing
    assert env.store.prefs_get(uid)["email_alerts"] is True
    assert env.post(f"/api/unsubscribe?t={tok}x").status_code == 200
    assert env.store.prefs_get(uid)["email_alerts"] is True  # bad signature
    assert "unsubscribed" in env.post(f"/api/unsubscribe?t={tok}").text
    assert env.store.prefs_get(uid)["email_alerts"] is False


def test_alert_email_is_off_by_default_and_has_unsubscribe_headers():
    from app import emailer
    from app.config import Settings

    class Ses:
        def __init__(self):
            self.sent = []

        def send_email(self, **kw):
            self.sent.append(kw)

    off, ses = Settings(), Ses()
    assert emailer.send_alert(off, "a@x.com", "Salaar", ["Netflix"], "/title/movie/1", ses) is False and ses.sent == []
    on = Settings(email_alerts_enabled=True, email_signing_secret="k")
    assert emailer.send_alert(on, "a@x.com", "Salaar <b>", ["Netflix", "Hotstar"], "/title/movie/1", ses) is True
    kw = ses.sent[0]
    assert kw["Destination"] == {"ToAddresses": ["a@x.com"]} and kw["ConfigurationSetName"] == "streamscout-default"
    hdr = {x["Name"]: x["Value"] for x in kw["Content"]["Simple"]["Headers"]}
    assert hdr["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click" and "/api/unsubscribe?t=" in hdr["List-Unsubscribe"]
    assert "&lt;b&gt;" in kw["Content"]["Simple"]["Body"]["Html"]["Data"]


def test_alert_job_emails_only_people_who_opted_in(env, monkeypatch):
    import asyncio

    from app import alerts, emailer
    from app.config import Settings
    from app.jobs import StoreJobs

    st = env.store
    sent = []
    monkeypatch.setattr(emailer, "send_alert", lambda s, to, title, plats, path, client=None, poster=None: sent.append((to, title, plats, path)) or True)
    rows = [{"uid": "in@x.com", "title": "Salaar"}, {"uid": "out@x.com", "title": "Salaar"}]
    st.prefs_put("in@x.com", "IN", True, True, True, [], True)

    class Jobs(StoreJobs):
        def _group_rows(self, media_type, tmdb_id, region):
            return [{"uid": r["uid"], "title": r["title"], "sk": "movie#5", "media_type": "movie", "tmdb_id": 5} for r in rows]

        def alerts_due(self):
            return [{"media_type": "movie", "tmdb_id": 5, "region": "IN", "released": False, "reminded": False}]

        def alerts_deliver(self, **kw):
            return 2

    class Titles:
        async def streaming_platforms(self, *a):
            return ["Netflix"]

    s = Settings(email_alerts_enabled=True, email_signing_secret="k")

    async def go():
        async with httpx.AsyncClient() as http:
            return await alerts.run_alert_check(s, http, Titles(), jobs=Jobs(st))

    out = asyncio.run(go())
    assert out["emailed"] == 1 and sent == [("in@x.com", "Salaar", ["Netflix"], "/title/movie/5")]


def test_title_that_already_streams_when_followed_gets_no_alert_but_a_later_arrival_does(env):
    import asyncio

    from app import alerts
    from app.config import Settings
    from app.jobs import StoreJobs

    st = env.store
    st.alert_add("a@x.com", "movie", 1, "IN", "Already on OTT", None, 2024)
    st.alert_add("a@x.com", "movie", 2, "IN", "Coming soon", None, 2026)
    on = {1: ["Netflix"], 2: []}

    class Titles:
        async def streaming_platforms(self, media_type, tmdb_id, region):
            return on[tmdb_id]

        async def release_date(self, *a):
            return None

    async def run():
        async with httpx.AsyncClient() as http:
            return await alerts.run_alert_check(Settings(), http, Titles(), jobs=StoreJobs(st))

    first = asyncio.run(run())
    assert first["announced"] == 0
    rows = {r["tmdb_id"]: r for r in st.alerts_list("a@x.com")}
    assert rows[1].get("already_streaming") is True and rows[1].get("notified_at")
    assert rows[2].get("seen_at") and not rows[2].get("notified_at")
    on[2] = ["Hotstar"]  # it reaches a platform after the person followed it
    second = asyncio.run(run())
    assert second["announced"] == 1
    assert {r["tmdb_id"]: bool(r.get("notified_at")) for r in st.alerts_list("a@x.com")} == {1: True, 2: True}


def test_daily_email_goes_once_to_opted_in_people_with_real_fresh_titles(env, monkeypatch):
    import asyncio
    from datetime import datetime, timezone, timedelta

    from app import alerts, emailer
    from app.config import Settings
    from app.jobs import StoreJobs
    from app.schemas import Provider, ScheduleItem, ScheduleResponse

    st = env.store
    st.prefs_put("in@x.com", "IN", True, True, True, ["te"], True)  # opted in, daily on, Telugu picked
    st.prefs_put("off@x.com", "IN", True, True, True, [], False)  # did not opt in
    st.prefs_put("nodaily@x.com", "IN", False, True, True, [], True)  # opted in but no daily switch and no languages
    day = datetime.now(timezone.utc).date().isoformat()
    mk = lambda id, title, lang, pop: ScheduleItem(id=id, media_type="movie", title=title, poster="https://image.tmdb.org/t/p/w342/p.jpg", release_date=day, original_language=lang, popularity=pop, platforms=[Provider(id=1, name="Netflix")], release_on=day)
    sched = ScheduleResponse(region="IN", recent=[mk(1, "Big", "en", 9), mk(2, "Telugu One", "te", 1)])
    sent = []
    monkeypatch.setattr(emailer, "send_digest", lambda s, to, items, client=None, picks=None, picks_title="": sent.append((to, [i["title"] for i in items])) or True)

    class Catalog:
        async def schedule(self, region):
            return sched

    class Titles:
        catalog = Catalog()

        async def streaming_platforms(self, *a):
            return []

    s = Settings(email_alerts_enabled=True, email_signing_secret="k")
    now = datetime.now(timezone(timedelta(hours=5, minutes=30)))

    async def go():
        async with httpx.AsyncClient() as http:
            return await alerts.run_alert_check(s, http, Titles(), jobs=StoreJobs(st), now=now)

    first = asyncio.run(go())
    assert sent == [("in@x.com", ["Big", "Telugu One"])] and first["digest_emails"] == 1
    asyncio.run(go())
    assert len(sent) == 1  # a second hourly run the same day sends nothing more


def test_suggestion_email_when_nothing_new_and_not_more_often_than_every_third_day(env, monkeypatch):
    import asyncio
    from datetime import datetime, timedelta, timezone

    from app import alerts, emailer
    from app.config import Settings
    from app.jobs import StoreJobs
    from app.schemas import ScheduleResponse, TitleCard

    st = env.store
    st.prefs_put("in@x.com", "IN", True, True, True, [], True)
    st.library_put("in@x.com", [{"kind": "favourite", "media_type": "movie", "tmdb_id": 7, "title": "Loved", "poster": None, "year": 2020, "at": "2026-01-01T00:00:00Z"}])
    sent = []
    monkeypatch.setattr(emailer, "send_digest", lambda s, to, items, client=None, picks=None, picks_title="": sent.append((to, [i["title"] for i in items], [p["title"] for p in (picks or [])], picks_title)) or True)
    asked = []

    class Catalog:
        async def schedule(self, region):
            return ScheduleResponse(region="IN", recent=[])  # nothing new on OTT

        async def recommendations(self, seeds, exclude):
            asked.append((seeds, exclude))
            return [TitleCard(id=9, media_type="movie", title="Suggested")]

    class Titles:
        catalog = Catalog()

    s = Settings(email_alerts_enabled=True, email_signing_secret="k")
    ist = timezone(timedelta(hours=5, minutes=30))

    def run(now):
        async def go():
            async with httpx.AsyncClient() as http:
                return await alerts.run_alert_check(s, http, Titles(), jobs=StoreJobs(st), now=now)

        return asyncio.run(go())

    day0 = datetime(2027, 1, 2, 10, 0, tzinfo=ist)
    run(day0)
    assert sent == [("in@x.com", [], ["Suggested"], "Picks for you, based on titles you saved")]
    assert asked == [([("movie", 7)], {("movie", 7)})]  # seeded by what they saved, and leaves those out
    run(day0 + timedelta(days=1))
    run(day0 + timedelta(days=2))
    assert len(sent) == 1  # not again within three days
    run(day0 + timedelta(days=3))
    assert len(sent) == 2


def test_email_layout_is_escaped_and_only_uses_tmdb_images():
    from app import emailer
    from app.config import Settings

    s = Settings(email_signing_secret="k")
    m = emailer.build(s, "a@x.com", "Tom & <Jerry>", ["Netflix"], "/title/movie/1", "https://image.tmdb.org/t/p/w342/a.jpg")
    assert "Tom &amp; &lt;Jerry&gt;" in m["html"] and "<Jerry>" not in m["html"]
    assert 'src="https://image.tmdb.org/t/p/w342/a.jpg"' in m["html"] and "See where to watch" in m["html"] and "/api/unsubscribe?t=" in m["html"]
    bad = emailer.build(s, "a@x.com", "X", ["Netflix"], "/title/movie/1", "https://evil.example/a.jpg")
    assert "evil.example" not in bad["html"]
    d = emailer.build_digest(s, "a@x.com", [{"title": "New", "platforms": ["Hotstar"], "path": "/title/movie/2", "poster": None}], [{"title": "Pick", "path": "/title/movie/3", "poster": None}], "Trending this week")
    assert "Trending this week" in d["html"] and "Streaming on Hotstar" in d["html"] and d["subject"].startswith("New on OTT today")

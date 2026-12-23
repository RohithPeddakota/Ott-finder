"""Offline API tests: upstream providers are replaced with an httpx MockTransport."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import create_app

MOVIE = {
    "id": 550, "title": "Fight Club", "release_date": "1999-10-15", "vote_average": 8.4, "vote_count": 30000,
    "overview": "An insomniac...", "poster_path": "/p.jpg", "backdrop_path": "/b.jpg", "genre_ids": [18],
    "original_language": "en", "popularity": 50.0, "media_type": "movie",
}
DETAIL = {
    **MOVIE, "genres": [{"id": 18, "name": "Drama"}], "imdb_id": "tt0137523", "runtime": 139, "status": "Released",
    "production_countries": [{"iso_3166_1": "US", "name": "United States of America"}],
    "spoken_languages": [{"english_name": "English"}],
    "credits": {"cast": [{"id": 1, "name": "Brad Pitt", "character": "Tyler", "profile_path": "/x.jpg"}],
                "crew": [{"id": 2, "name": "David Fincher", "job": "Director"}]},
    "videos": {"results": [{"site": "YouTube", "key": "abc", "type": "Trailer", "official": True, "name": "Trailer"}]},
    "release_dates": {"results": [{"iso_3166_1": "IN", "release_dates": [{"certification": "A"}]}]},
    "similar": {"results": [MOVIE]}, "recommendations": {"results": []},
    "watch/providers": {"results": {"IN": {"link": "https://www.themoviedb.org/movie/550/watch?locale=IN",
        "flatrate": [{"provider_id": 8, "provider_name": "Netflix", "logo_path": "/n.jpg"}],
        "rent": [{"provider_id": 2, "provider_name": "Apple TV", "logo_path": "/a.jpg"}]}}},
}
OMDB = {"Response": "True", "imdbRating": "8.8", "imdbVotes": "2,300,000", "Metascore": "67",
        "Ratings": [{"Source": "Rotten Tomatoes", "Value": "81%"}, {"Source": "Metacritic", "Value": "67/100"}]}


def handler(request: httpx.Request) -> httpx.Response:
    url = request.url
    path = url.path
    if request.url.host == "www.googleapis.com":
        assert "key=yt-key" in str(request.url)
        return httpx.Response(200, json={"items": [
            {"id": {"videoId": "vid1"}, "snippet": {"title": "Salaar - Sooreede &amp; Song | Official", "channelTitle": "Hombale Films", "thumbnails": {"medium": {"url": "t1"}}}},
            {"id": {"videoId": "vid2"}, "snippet": {"title": "Totally Different Movie Jukebox", "channelTitle": "Other", "thumbnails": {}}},
            {"id": {}, "snippet": {"title": "No id"}}]})
    if request.url.host == "accounts.spotify.com":
        assert request.headers["authorization"].startswith("Basic ")
        return httpx.Response(200, json={"access_token": "tok", "expires_in": 3600})
    if request.url.host == "api.spotify.com":
        assert request.headers["authorization"] == "Bearer tok"
        album = lambda i, n, d: {"id": i, "name": n, "release_date": d, "artists": [{"name": "Composer"}], "images": [{"url": "big"}, {"url": "mid"}]}
        if path == "/v1/browse/new-releases":
            return httpx.Response(200, json={"albums": {"items": [album("A" * 22, "New One", "2026-12-01")]}})
        if request.url.params["type"] == "album":
            return httpx.Response(200, json={"albums": {"items": [
                album("B" * 22, "Salaar (Original Motion Picture Soundtrack)", "2023-12-01"),
                album("C" * 22, "Some Other Album", "2020-01-01"), album("bad", "Broken id", "2020")]}})
        return httpx.Response(200, json={"albums": {"items": [album("B" * 22, "Salaar OST", "2023")]},
            "tracks": {"items": [{"id": "D" * 22, "name": "Song", "artists": [{"name": "Singer"}], "album": {"images": [{"url": "i"}], "release_date": "2023"}}]}})
    if url.host == "api.themoviedb.org":
        if path.endswith("/genre/movie/list") or path.endswith("/genre/tv/list"):
            return httpx.Response(200, json={"genres": [{"id": 18, "name": "Drama"}]})
        if path == "/3/movie/550":
            return httpx.Response(200, json=DETAIL)
        if path == "/3/person/1":
            return httpx.Response(200, json={"id": 1, "name": "Brad Pitt", "biography": "Actor.", "profile_path": "/x.jpg",
                "birthday": "1963-12-18", "known_for_department": "Acting", "external_ids": {"imdb_id": "nm0000093"},
                "combined_credits": {"cast": [MOVIE, MOVIE, {**MOVIE, "id": 7, "media_type": "person"}], "crew": []}})
        if path.endswith("/watch/providers") and path.startswith("/3/movie/"):
            return httpx.Response(200, json={"results": {"IN": {"flatrate": [{"provider_id": 8, "provider_name": "Netflix", "logo_path": "/n.jpg"}]}}})
        if path.endswith("/release_dates") and path.startswith("/3/movie/"):
            return httpx.Response(200, json={"results": [{"iso_3166_1": "IN", "release_dates": [
                {"type": 3, "release_date": "2000-01-01T00:00:00.000Z"}, {"type": 4, "release_date": "2099-01-05T00:00:00.000Z"}]}]})
        if path == "/3/movie/999":
            return httpx.Response(404, json={})
        if path == "/3/search/company":
            return httpx.Response(200, json={"results": [
                {"id": 1, "name": "Sun TV Network", "logo_path": "/wrong.png"},
                {"id": 2, "name": "Sun TV", "logo_path": "/sun.png"}]})
        if path in ("/3/search/person", "/3/person/popular"):
            return httpx.Response(200, json={"results": [
                {"id": 5, "name": "Star One", "known_for_department": "Acting", "profile_path": "/s.jpg",
                 "known_for": [{"title": "Film A"}, {"name": "Show B"}]},
                {"id": 6, "name": "No Photo", "known_for_department": "Acting", "profile_path": None, "known_for": []},
                {"id": 7, "name": "Director Person", "known_for_department": "Directing", "profile_path": "/d.jpg", "known_for": []}]})
        if "/search/" in path:
            return httpx.Response(200, json={"results": [MOVIE], "total_pages": 1, "total_results": 1})
        if "/discover/" in path or "/trending/" in path or "/top_rated" in path or "/upcoming" in path:
            return httpx.Response(200, json={"results": [MOVIE], "total_pages": 3, "total_results": 55})
        if path.startswith("/3/watch/providers/"):
            return httpx.Response(200, json={"results": [{"provider_id": 8, "provider_name": "Netflix", "logo_path": "/n.jpg", "display_priority": 1}]})
    if url.host == "www.omdbapi.com":
        return httpx.Response(200, json=OMDB)
    if url.host == "api.watchmode.com":
        if path == "/v1/search/":
            return httpx.Response(200, json={"title_results": [{"id": 77}]})
        if path == "/v1/title/77/sources/":
            return httpx.Response(200, json=[
                {"source_id": 203, "name": "Netflix", "type": "sub", "region": "IN", "web_url": "https://www.netflix.com/title/1", "format": "HD"},
                {"source_id": 203, "name": "Netflix", "type": "sub", "region": "IN", "web_url": "https://www.netflix.com/title/1", "format": "4K"},
                {"source_id": 999, "name": "Hotstar", "type": "sub", "region": "IN", "web_url": "javascript:alert(1)"},
            ])
        if path == "/v1/sources/":
            return httpx.Response(200, json=[{"id": 203, "name": "Netflix", "logo_100px": "https://img/n.png"}])
    return httpx.Response(500, json={"unexpected": str(url.host) + path})


@pytest.fixture
def client(monkeypatch):
    for k in ("TMDB_API_KEY", "OMDB_API_KEY", "WATCHMODE_API_KEY"):
        monkeypatch.setenv(k, "test-key")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(handler))) as c:
        yield c
    config.get_settings.cache_clear()


def test_health_reports_integrations(client):
    body = client.get("/api/health").json()
    assert body["integrations"] == {"tmdb": True, "omdb": True, "watchmode": True}
    assert body["region"] == "IN"


def test_home_sections(client):
    body = client.get("/api/home").json()
    assert body["region"] == "IN"
    assert body["sections"]["trending_movies"]["items"][0]["title"] == "Fight Club"
    assert body["sections"]["popular_on_ott"]["items"]


def test_detail_has_trailer_cert_and_director(client):
    d = client.get("/api/titles/movie/550").json()
    assert d["trailer"]["embed_url"].startswith("https://www.youtube-nocookie.com/embed/")
    assert d["certification"] == {"region": "IN", "value": "A"}
    assert d["directors"][0]["name"] == "David Fincher"
    assert d["imdb_url"] == "https://www.imdb.com/title/tt0137523/"


def test_ratings_split_critics_and_audience(client):
    r = client.get("/api/titles/movie/550/ratings").json()
    assert r["imdb"]["display"] == "8.8/10" and r["imdb"]["kind"] == "audience"
    assert r["rotten_tomatoes"]["display"] == "81%" and r["rotten_tomatoes"]["kind"] == "critics"
    assert r["metacritic"]["display"] == "67/100"
    assert r["tmdb"]["kind"] == "audience"


def test_availability_merges_sources_and_blocks_unsafe_links(client):
    a = client.get("/api/titles/movie/550/availability").json()
    assert a["status"] == "available"
    netflix = [e for e in a["entries"] if e["provider"] == "Netflix"]
    assert len(netflix) == 1 and netflix[0]["url"] == "https://www.netflix.com/title/1"
    assert netflix[0]["formats"] == ["HD", "4K"]
    hotstar = [e for e in a["entries"] if "Hotstar" in e["provider"]][0]
    assert hotstar["url"] is None  # javascript: URL rejected
    assert any(e["type"] == "rent" for e in a["entries"])
    assert a["fetched_at"]


def test_not_found_is_uniform_error(client):
    r = client.get("/api/titles/movie/999")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


def test_browse_discover_imdb_filter(client):
    ok = client.get("/api/browse", params={"type": "movie", "language": "en", "min_imdb": 7.5}).json()
    assert ok["results"][0]["imdb_rating"] == 8.8
    none = client.get("/api/browse", params={"type": "movie", "min_imdb": 9.5}).json()
    assert none["results"] == []


def test_browse_search_with_provider_filter(client):
    r = client.get("/api/browse", params={"q": "fight", "provider": "8", "monetization": "flatrate"}).json()
    assert [c["title"] for c in r["results"]] == ["Fight Club"]
    r = client.get("/api/browse", params={"q": "fight", "provider": "119"}).json()
    assert r["results"] == []


def test_invalid_params_rejected(client):
    r = client.get("/api/browse", params={"genre": "abc"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_request"


def test_missing_tmdb_key_gives_clear_error(monkeypatch):
    for k in ("TMDB_API_KEY", "TMDB_READ_TOKEN", "OMDB_API_KEY", "WATCHMODE_API_KEY"):
        monkeypatch.setenv(k, "")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(handler))) as c:
        r = c.get("/api/home")
        assert r.status_code == 503 and r.json()["error"]["code"] == "tmdb_not_configured"
    config.get_settings.cache_clear()


def test_imdb_filter_without_omdb_key_is_explicit(monkeypatch):
    monkeypatch.setenv("TMDB_API_KEY", "k")
    monkeypatch.setenv("OMDB_API_KEY", "")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(handler))) as c:
        r = c.get("/api/browse", params={"min_imdb": 7})
        assert r.status_code == 400 and r.json()["error"]["code"] == "imdb_filter_unavailable"
    config.get_settings.cache_clear()


def test_keys_never_leak_into_errors(client):
    assert "test-key" not in json.dumps(client.get("/api/titles/movie/999").json())


def test_person_detail_dedupes_credits(client):
    r = client.get("/api/people/1")
    assert r.status_code == 200
    d = r.json()
    assert d["name"] == "Brad Pitt" and d["imdb_url"].endswith("nm0000093/")
    assert len(d["filmography"]) == 1 and d["known_for"][0]["id"] == 550


def test_channel_logos_exact_match_only(client):
    r = client.get("/api/channel-logos", params={"names": "Sun TV,Gemini TV"})
    assert r.status_code == 200
    d = r.json()
    assert d["Sun TV"].endswith("/w185/sun.png")
    assert d["Gemini TV"] is None  # no exact match, so no logo rather than a guess


def test_schedule_uses_tmdb_digital_dates_only(client):
    body = client.get("/api/schedule").json()
    assert body["region"] == "IN"
    assert [i["title"] for i in body["coming"]] == ["Fight Club"]
    assert body["coming"][0]["release_on"] == "2099-01-05" and body["coming"][0]["kind"] == "digital"
    assert body["recent"] == []  # the mocked digital date is in the future, so it is not "recent"


def test_alert_check_only_announces_real_platforms():
    import asyncio

    from app.alerts import run_alert_check
    from app.config import Settings

    calls: list[tuple[str, dict]] = []

    def supa(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        name = request.url.path.rsplit("/", 1)[-1]
        calls.append((name, body))
        if name == "alerts_due":
            return httpx.Response(200, json=[{"media_type": "movie", "tmdb_id": 550, "region": "IN"}, {"media_type": "movie", "tmdb_id": 551, "region": "IN"}])
        return httpx.Response(200, json=1)

    class Titles:
        async def streaming_platforms(self, media_type, tmdb_id, region):
            return ["Netflix"] if tmdb_id == 550 else []

        async def release_date(self, media_type, tmdb_id, region):
            return None  # 551 has no date yet, so it stays quiet

    s = Settings(supabase_url="https://x.supabase.co", supabase_key="pk", job_token="tok")
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(supa)) as http:
            return await run_alert_check(s, http, Titles())  # type: ignore[arg-type]
    out = asyncio.run(go())
    assert out == {"checked": 2, "announced": 1, "released": 0, "reminded": 0, "after": 0, "digest": 0, "language": 0, "pushed": 0, "errors": 0}
    delivered = [b for n, b in calls if n == "alerts_deliver"]
    assert len(delivered) == 1 and delivered[0]["p_tmdb_id"] == 550 and delivered[0]["p_platforms"] == ["Netflix"]
    assert all(b["p_token"] == "tok" for _, b in calls)


def test_push_message_is_encrypted_for_the_browser_and_signed():
    import base64

    import http_ece
    from cryptography.hazmat.primitives import serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    from py_vapid import Vapid

    from app.config import Settings
    from app.push import build_request

    def b64(b: bytes) -> str:
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

    v = Vapid()
    v.generate_keys()
    raw = v.private_key.private_numbers().private_value.to_bytes(32, "big")
    receiver = ec.generate_private_key(ec.SECP256R1())
    auth = b"0123456789abcdef"
    sub = {
        "endpoint": "https://fcm.googleapis.com/fcm/send/abc",
        "p256dh": b64(receiver.public_key().public_bytes(ser.Encoding.X962, ser.PublicFormat.UncompressedPoint)),
        "auth": b64(auth),
    }
    settings = Settings(vapid_private_key=b64(raw))
    headers, body = build_request(settings, sub, b'{"title":"Hi"}')
    assert headers["Content-Encoding"] == "aes128gcm" and headers["Authorization"].startswith("vapid t=")
    assert http_ece.decrypt(body, private_key=receiver, auth_secret=auth, version="aes128gcm") == b'{"title":"Hi"}'


def test_alert_check_pushes_and_drops_expired_subscriptions():
    import asyncio
    import base64

    from cryptography.hazmat.primitives import serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    from py_vapid import Vapid

    from app.alerts import run_alert_check
    from app.config import Settings

    def b64(b: bytes) -> str:
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

    v = Vapid()
    v.generate_keys()
    key = b64(v.private_key.private_numbers().private_value.to_bytes(32, "big"))
    pub = b64(ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(ser.Encoding.X962, ser.PublicFormat.UncompressedPoint))
    targets = [
        {"endpoint": "https://push.example/ok", "p256dh": pub, "auth": b64(b"0123456789abcdef"), "title": "Show", "poster": None},
        {"endpoint": "https://push.example/gone", "p256dh": pub, "auth": b64(b"0123456789abcdef"), "title": "Show", "poster": None},
    ]
    called: list[str] = []

    def web(request: httpx.Request) -> httpx.Response:
        if request.url.host == "push.example":
            called.append(request.url.path)
            return httpx.Response(410 if request.url.path == "/gone" else 201)
        name = request.url.path.rsplit("/", 1)[-1]
        body = json.loads(request.content)
        if name == "alerts_due":
            return httpx.Response(200, json=[{"media_type": "tv", "tmdb_id": 1, "region": "IN"}])
        if name == "push_targets":
            return httpx.Response(200, json=targets)
        if name == "push_drop":
            called.append("drop:" + body["p_endpoint"])
        return httpx.Response(200, json=1)

    class Titles:
        async def streaming_platforms(self, *a):
            return ["Netflix", "Prime Video"]

    s = Settings(supabase_url="https://x.supabase.co", supabase_key="pk", job_token="tok", vapid_private_key=key)

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(web)) as http:
            return await run_alert_check(s, http, Titles())  # type: ignore[arg-type]

    out = asyncio.run(go())
    assert out["announced"] == 1 and out["pushed"] == 1 and out["errors"] == 0
    assert "/ok" in called and "/gone" in called and "drop:https://push.example/gone" in called


def test_schedule_recent_items_carry_real_platforms(client):
    from datetime import date, timedelta

    catalog = client.app.state.services.catalog
    day = (date.today() - timedelta(days=1)).isoformat()

    async def recent_date(movie_id, region):
        return day

    catalog._digital_date = recent_date
    body = client.get("/api/schedule?region=IN").json()
    item = body["recent"][0]
    assert item["release_on"] == day
    assert [p["name"] for p in item["platforms"]] == ["Netflix"]


def test_latest_by_language_returns_real_cards(client):
    for lang in ("te", "hi", "ko"):
        rows = client.get(f"/api/latest/{lang}?region=IN").json()
        assert isinstance(rows, list)
        assert all(c["poster"] and c["media_type"] == "movie" for c in rows)


def test_latest_rejects_unknown_language(client):
    assert client.get("/api/latest/xx").status_code == 404


def test_release_day_notice_is_sent_once_and_claims_no_platform():
    import asyncio, json
    import httpx
    from app.alerts import run_alert_check
    from app.config import Settings

    calls: list[tuple[str, dict]] = []

    def supa(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        name = request.url.path.rsplit("/", 1)[-1]
        calls.append((name, body))
        if name == "alerts_due":
            return httpx.Response(200, json=[
                {"media_type": "tv", "tmdb_id": 1, "region": "IN", "released": False},
                {"media_type": "tv", "tmdb_id": 2, "region": "IN", "released": True},
            ])
        return httpx.Response(200, json=1)

    class Titles:
        async def streaming_platforms(self, media_type, tmdb_id, region):
            return []

        async def release_date(self, media_type, tmdb_id, region):
            from datetime import datetime

            from app.alerts import IST

            return datetime.now(IST).date().isoformat()

    s = Settings(supabase_url="https://x.supabase.co", supabase_key="pk", job_token="tok")

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(supa)) as http:
            return await run_alert_check(s, http, Titles())  # type: ignore[arg-type]

    out = asyncio.run(go())
    assert out["released"] == 1 and out["announced"] == 0 and out["errors"] == 0
    sent = [b for n, b in calls if n == "alerts_notice"]
    assert len(sent) == 1 and sent[0]["p_tmdb_id"] == 1  # title 2 was already told
    assert "No streaming platform is listed yet" in sent[0]["p_body"] and sent[0]["p_kind"] == "released"
    assert not [1 for n, _ in calls if n == "alerts_deliver"]


def test_push_test_sends_to_the_signed_in_users_devices_only(monkeypatch):
    import base64

    from cryptography.hazmat.primitives import serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    from fastapi.testclient import TestClient
    from py_vapid import Vapid

    def b64(b: bytes) -> str:
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

    v = Vapid()
    v.generate_keys()
    pub = b64(ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(ser.Encoding.X962, ser.PublicFormat.UncompressedPoint))
    subs = [{"endpoint": "https://push.example/a", "p256dh": pub, "auth": b64(b"0123456789abcdef")}]
    seen: dict = {}

    def web(request: httpx.Request) -> httpx.Response:
        if request.url.host == "x.supabase.co":
            seen["auth"] = request.headers.get("authorization")
            return httpx.Response(200, json=subs)
        if request.url.host == "push.example":
            seen["urgency"] = request.headers.get("urgency")
            return httpx.Response(201)
        return httpx.Response(404)

    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "pk")
    monkeypatch.setenv("VAPID_PRIVATE_KEY", b64(v.private_key.private_numbers().private_value.to_bytes(32, "big")))
    monkeypatch.setenv("TMDB_API_KEY", "k")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(web))) as c:
        assert c.post("/api/push/test").status_code == 401  # no login token
        r = c.post("/api/push/test", headers={"Authorization": "Bearer user-jwt"})
        assert r.json() == {"devices": 1, "delivered": 1, "gone": 0, "failed": 0}
        assert seen["auth"] == "Bearer user-jwt" and seen["urgency"] == "high"
    config.get_settings.cache_clear()


def test_cors_preflight_allows_the_post_used_by_the_test_notification_button(client):
    r = client.options(
        "/api/push/test",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization"},
    )
    assert r.status_code == 200
    assert "POST" in r.headers["access-control-allow-methods"]
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_day_before_after_release_digest_and_language_stages():
    import asyncio
    import json
    from datetime import datetime, timedelta

    import httpx
    from app.alerts import IST, run_alert_check
    from app.config import Settings
    from app.schemas import Provider, ScheduleItem, ScheduleResponse

    now = datetime(2026, 12, 21, 10, 0, tzinfo=IST)
    tomorrow = (now.date() + timedelta(days=1)).isoformat()
    calls: list[tuple[str, dict]] = []

    def supa(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        name = request.url.path.rsplit("/", 1)[-1]
        calls.append((name, body))
        if name == "alerts_due":
            return httpx.Response(200, json=[{"media_type": "movie", "tmdb_id": 7, "region": "IN", "released": False, "reminded": False}])
        if name == "alerts_after_run":
            return httpx.Response(200, json=[{"endpoint": "https://push.example/a", "p256dh": "x", "auth": "y", "title": "Show", "poster": None, "body": "Ready to watch? Now streaming on Netflix.", "media_type": "tv", "tmdb_id": 9}])
        if name == "digest_users":
            return httpx.Response(200, json=[{"user_id": "u1"}, {"user_id": "u2"}])
        if name == "lang_users":
            return httpx.Response(200, json=[{"user_id": "u1", "languages": ["te"]}])
        if name == "lang_send":
            return httpx.Response(200, json=[{"endpoint": None, "p256dh": None, "auth": None}])
        return httpx.Response(200, json=[])

    def item(i, lang, name, day):
        return ScheduleItem(id=i, media_type="movie", title=name, poster="https://image.tmdb.org/t/p/w342/a.jpg", original_language=lang, popularity=10 - i, release_on=day,
                            platforms=[Provider(id=8, name="Netflix", logo="")])

    fresh_day = (now.date() - timedelta(days=1)).isoformat()
    sched = ScheduleResponse(region="IN", recent=[item(1, "te", "Telugu Film", fresh_day), item(2, "hi", "Hindi Film", fresh_day), item(3, "en", "Old Film", "2020-01-01")])

    class Catalog:
        async def schedule(self, region):
            return sched

    class Titles:
        catalog = Catalog()

        async def streaming_platforms(self, *a):
            return []

        async def release_date(self, *a):
            return tomorrow

    s = Settings(supabase_url="https://x.supabase.co", supabase_key="pk", job_token="tok")

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(supa)) as http:
            return await run_alert_check(s, http, Titles(), now=now)  # type: ignore[arg-type]

    out = asyncio.run(go())
    assert out["reminded"] == 1 and out["after"] == 1 and out["digest"] == 2 and out["language"] == 1 and out["errors"] == 0
    before = [b for n, b in calls if n == "alerts_notice"]
    assert before[0]["p_kind"] == "before" and "tomorrow" in before[0]["p_body"] and tomorrow in before[0]["p_body"]
    digest = [b for n, b in calls if n == "digest_send"][0]
    assert "Telugu Film (Netflix)" in digest["p_body"] and "Old Film" not in digest["p_body"]  # only titles that reached a platform recently
    lang = [b for n, b in calls if n == "lang_send"]
    assert len(lang) == 1 and lang[0]["p_title"] == "Telugu Film" and "Telugu" in lang[0]["p_body"]


def test_digest_start_hour_gate_and_pushes_are_capped_per_device(monkeypatch):
    import asyncio
    import json
    from datetime import datetime

    import httpx
    import app.alerts as alerts_mod
    from app.alerts import IST, MAX_PUSH_PER_DEVICE, run_alert_check
    from app.config import Settings

    assert alerts_mod.DIGEST_FROM_HOUR == 0  # starts at midnight IST
    monkeypatch.setattr(alerts_mod, "DIGEST_FROM_HOUR", 9)  # the gate itself still works for any start hour
    early = datetime(2026, 12, 21, 6, 0, tzinfo=IST)
    calls: list[str] = []

    def supa(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path.rsplit("/", 1)[-1])
        return httpx.Response(200, json=[])

    class Titles:
        catalog = object()  # would fail if the digest stage ran

        async def streaming_platforms(self, *a):
            return []

        async def release_date(self, *a):
            return None

    s = Settings(supabase_url="https://x.supabase.co", supabase_key="pk", job_token="tok")

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(supa)) as http:
            return await run_alert_check(s, http, Titles(), now=early)  # type: ignore[arg-type]

    out = asyncio.run(go())
    assert out["errors"] == 0 and "digest_users" not in calls
    assert MAX_PUSH_PER_DEVICE == 5


def test_in_theatres_detection():
    from datetime import date

    from app.titles import in_theatres

    today = date(2026, 12, 21)

    def raw(rows, release="2026-12-12"):
        return {"release_date": release, "release_dates": {"results": [{"iso_3166_1": "IN", "release_dates": rows}]}}

    cinema = {"type": 3, "release_date": "2026-12-12T00:00:00.000Z"}
    assert in_theatres(raw([cinema]), "IN", today)
    # a digital release already happened: not in theatres any more
    assert not in_theatres(raw([cinema, {"type": 4, "release_date": "2026-12-19T00:00:00.000Z"}]), "IN", today)
    # a digital date still in the future does not stop it being in theatres
    assert in_theatres(raw([cinema, {"type": 4, "release_date": "2027-01-10T00:00:00.000Z"}]), "IN", today)
    # too old, or not out yet
    assert not in_theatres(raw([{"type": 3, "release_date": "2026-06-01T00:00:00.000Z"}], "2026-06-01"), "IN", today)
    assert not in_theatres(raw([{"type": 3, "release_date": "2027-01-01T00:00:00.000Z"}], "2027-01-01"), "IN", today)
    # no cinema row for the region: falls back to the main release date
    assert in_theatres(raw([]), "IN", today)


def test_people_search_and_popular(client):
    hits = client.get("/api/people/search", params={"q": "star"}).json()
    assert [h["id"] for h in hits] == [5, 7]  # people without a photo are left out
    assert hits[0]["known_for"] == ["Film A", "Show B"] and hits[0]["profile"]
    popular = client.get("/api/people/popular").json()
    assert [h["id"] for h in popular] == [5]  # actors only
    assert client.get("/api/people/search", params={"q": "s"}).status_code == 422


def test_music_needs_keys_and_never_leaks_them(client, monkeypatch):
    assert client.get("/api/music/search", params={"q": "salaar"}).status_code == 503  # keys not set
    assert client.get("/api/music/movie", params={"title": "Salaar"}).json() == []  # movie page just hides the section
    monkeypatch.setenv("SPOTIFY_CLIENT_ID", "id-123")
    monkeypatch.setenv("SPOTIFY_CLIENT_SECRET", "secret-456")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(handler))) as c:
        found = c.get("/api/music/search", params={"q": "salaar"})
        assert found.status_code == 200
        kinds = [x["kind"] for x in found.json()]
        assert kinds == ["album", "track"]
        assert found.json()[1]["embed_url"] == "https://open.spotify.com/embed/track/" + "D" * 22
        assert "secret-456" not in found.text and "id-123" not in found.text
        movie = c.get("/api/music/movie", params={"title": "Salaar", "year": 2023}).json()
        assert [m["name"] for m in movie] == ["Salaar (Original Motion Picture Soundtrack)"]  # unrelated and malformed albums dropped
        assert c.get("/api/music/movie", params={"title": "Unrelated Film"}).json() == []
        assert c.get("/api/music/new").json()[0]["name"] == "New One"
    config.get_settings.cache_clear()


def test_youtube_music_search_and_movie_filter(client, monkeypatch):
    assert client.get("/api/music/songs", params={"q": "salaar"}).status_code == 503  # key not set yet
    monkeypatch.setenv("YOUTUBE_API_KEY", "yt-key")
    config.get_settings.cache_clear()
    with TestClient(create_app(httpx.MockTransport(handler))) as c:
        songs = c.get("/api/music/songs", params={"q": "salaar"})
        assert songs.status_code == 200 and "yt-key" not in songs.text
        body = songs.json()
        assert [x["video_id"] for x in body] == ["vid1", "vid2"]  # entries without an id are dropped
        assert body[0]["title"] == "Salaar - Sooreede & Song | Official"
        assert body[0]["embed_url"] == "https://www.youtube-nocookie.com/embed/vid1"
        movie = c.get("/api/music/movie-songs", params={"title": "Salaar", "year": 2023}).json()
        assert [x["video_id"] for x in movie] == ["vid1"]  # unrelated video filtered out
    config.get_settings.cache_clear()

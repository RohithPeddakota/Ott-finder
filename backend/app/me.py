"""Routes for signed-in users: saved titles, ratings, reminders, notifications, phone alerts, preferences, taste and account deletion.
All of them need a valid Cognito ID token; the account is whoever the token proves, never anything sent in the request body."""

import asyncio
import json
from typing import Annotated, Any, Literal

import httpx
import jwt
from fastapi import APIRouter, Depends, FastAPI, Path, Query, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field, field_validator

from . import emailer
from .auth import User, user_from_claims
from .errors import ApiError
from .push import send_push
from .store import CapReached, Store

Media = Literal["movie", "tv"]
Kind = Literal["watchlist", "favourite", "recent"]
TmdbId = Annotated[int, Path(ge=1, le=100_000_000)]
Poster = Annotated[str | None, Field(default=None, max_length=300)]


def _poster(v: str | None) -> str | None:
    if v is not None and not v.startswith("https://image.tmdb.org/"):
        raise ValueError("poster must be a TMDB image")
    return v


class LibItem(BaseModel):
    kind: Kind
    media_type: Media
    tmdb_id: int = Field(ge=1, le=100_000_000)
    title: str = Field(min_length=1, max_length=300)
    poster: Poster = None
    year: int | None = Field(default=None, ge=1800, le=2200)
    at: str = Field(max_length=40)
    _p = field_validator("poster")(_poster)


class LibPut(BaseModel):
    items: list[LibItem] = Field(max_length=100)
    keep_existing: bool = False  # merging a guest list into the account must not overwrite saved items


class RatingBody(BaseModel):
    rating: int = Field(ge=1, le=10)


class AlertBody(BaseModel):
    media_type: Media
    tmdb_id: int = Field(ge=1, le=100_000_000)
    region: str = Field(default="IN", pattern=r"^[A-Za-z]{2}$")
    title: str = Field(min_length=1, max_length=200)
    poster: Poster = None
    year: int | None = Field(default=None, ge=1800, le=2200)
    _p = field_validator("poster")(_poster)


class PushBody(BaseModel):
    endpoint: str = Field(max_length=1000, pattern=r"^https://")
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class PrefsBody(BaseModel):
    region: str = Field(default="IN", pattern=r"^[A-Za-z]{2}$")
    digest: bool = True
    day_before: bool = True
    after_release: bool = True
    email_alerts: bool | None = None  # opt-in; None leaves the saved choice unchanged
    languages: list[str] = Field(default_factory=list, max_length=12)


class TasteBody(BaseModel):
    languages: list[str] = Field(default_factory=list, max_length=12)
    people: list[dict[str, Any]] = Field(default_factory=list, max_length=12)

    @field_validator("people")
    @classmethod
    def small_people(cls, v: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if len(json.dumps(v)) > 4000:
            raise ValueError("too large")
        return v


class SearchBody(BaseModel):
    term: str = Field(min_length=2, max_length=80)


def register(app: FastAPI) -> None:
    def store_of(request: Request) -> Store:
        return request.app.state.store

    def current_user(request: Request) -> User:
        auth = request.headers.get("authorization", "")
        if not auth.lower().startswith("bearer "):
            raise ApiError("unauthorized", "Sign in to continue.", 401)
        try:
            claims = request.app.state.verify(auth[7:].strip())
        except (jwt.PyJWTError, ValueError):
            raise ApiError("unauthorized", "Your sign-in has expired. Sign in again.", 401)
        except Exception:  # keys could not be fetched, etc.: do not let anyone in
            raise ApiError("unauthorized", "Could not check your sign-in. Try again.", 401)
        return user_from_claims(claims)

    Me = Annotated[User, Depends(current_user)]
    St = Annotated[Store, Depends(store_of)]
    r = APIRouter(prefix="/api")

    # ---- library ----
    @r.get("/me/library")
    def library(me: Me, st: St) -> list[dict[str, Any]]:
        return st.library_list(me.uid)

    @r.put("/me/library")
    def library_put(body: LibPut, me: Me, st: St) -> dict[str, int]:
        rows = [i.model_dump() for i in body.items]
        st.library_put(me.uid, rows, keep_existing=body.keep_existing)
        wl = [i for i in rows if i["kind"] == "watchlist"]
        if wl:  # saving to the watchlist also follows the title; a full reminder list never blocks saving
            region = st.prefs_get(me.uid)["region"]
            for i in wl:
                try:
                    st.alert_add(me.uid, i["media_type"], i["tmdb_id"], region, i["title"], i["poster"], i["year"])
                except Exception:
                    pass
        return {"saved": len(rows)}

    @r.delete("/me/library")
    def library_delete(me: Me, st: St, kind: Kind, media_type: Media | None = None, tmdb_id: Annotated[int | None, Query(ge=1)] = None) -> dict[str, bool]:
        if media_type and tmdb_id:
            st.library_delete(me.uid, kind, media_type, tmdb_id)
        else:
            st.library_clear(me.uid, kind)
        return {"ok": True}

    # ---- ratings ----
    @r.get("/titles/{media_type}/{tmdb_id}/member-rating")
    def member_rating(media_type: Media, tmdb_id: TmdbId, st: St) -> dict[str, Any]:
        return st.rating_stats(media_type, tmdb_id)

    @r.get("/me/ratings/{media_type}/{tmdb_id}")
    def my_rating(media_type: Media, tmdb_id: TmdbId, me: Me, st: St) -> dict[str, int | None]:
        return {"rating": st.rating_get(me.uid, media_type, tmdb_id)}

    @r.put("/me/ratings/{media_type}/{tmdb_id}")
    def rate(media_type: Media, tmdb_id: TmdbId, body: RatingBody, me: Me, st: St) -> dict[str, bool]:
        st.rating_put(me.uid, media_type, tmdb_id, body.rating)
        return {"ok": True}

    @r.delete("/me/ratings/{media_type}/{tmdb_id}")
    def unrate(media_type: Media, tmdb_id: TmdbId, me: Me, st: St) -> dict[str, bool]:
        st.rating_put(me.uid, media_type, tmdb_id, None)
        return {"ok": True}

    # ---- reminders and notifications ----
    @r.get("/me/alerts")
    def alerts(me: Me, st: St) -> dict[str, Any]:
        return {
            "following": [{"media_type": a["media_type"], "tmdb_id": a["tmdb_id"]} for a in st.alerts_list(me.uid)],
            "notifications": st.notifications_list(me.uid),
        }

    @r.post("/me/alerts")
    def alert_add(body: AlertBody, me: Me, st: St) -> dict[str, bool]:
        try:
            st.alert_add(me.uid, body.media_type, body.tmdb_id, body.region, body.title, body.poster, body.year)
        except CapReached:
            raise ApiError("alert_cap", "You can follow up to 200 titles.", 409)
        return {"ok": True}

    @r.delete("/me/alerts/{media_type}/{tmdb_id}")
    def alert_remove(media_type: Media, tmdb_id: TmdbId, me: Me, st: St) -> dict[str, bool]:
        st.alert_remove(me.uid, media_type, tmdb_id)
        return {"ok": True}

    @r.post("/me/notifications/read")
    def read_all(me: Me, st: St) -> dict[str, bool]:
        st.notifications_read_all(me.uid)
        return {"ok": True}

    @r.delete("/me/notifications")
    def dismiss(me: Me, st: St, id: Annotated[str, Query(min_length=1, max_length=80)]) -> dict[str, bool]:
        st.notification_delete(me.uid, id)
        return {"ok": True}

    # ---- phone alerts ----
    @r.put("/me/push")
    def push_add(body: PushBody, me: Me, st: St) -> dict[str, bool]:
        try:
            st.push_add(me.uid, body.endpoint, body.p256dh, body.auth)
        except CapReached:
            raise ApiError("push_cap", "You can use phone alerts on up to 10 devices.", 409)
        return {"ok": True}

    @r.delete("/me/push")
    def push_remove(me: Me, st: St, endpoint: Annotated[str, Query(max_length=1000)]) -> dict[str, bool]:
        st.push_remove(me.uid, endpoint)
        return {"ok": True}

    @r.post("/push/test")
    async def push_test(request: Request, me: Me, st: St, delay: Annotated[int, Query(ge=0, le=12)] = 0) -> dict[str, int]:
        """Sends a real test notification to the signed-in user's own saved devices."""
        s = request.app.state.services.settings
        if not s.vapid_private_key:
            raise ApiError("not_configured", "Phone alerts are not set up on the server.", 503)
        subs = await asyncio.to_thread(st.push_list, me.uid)
        if delay:
            await asyncio.sleep(delay)  # lets the person close the site first, which is the case that matters
        http: httpx.AsyncClient = request.app.state.http
        payload = json.dumps({"title": "StreamScout test", "body": "Phone alerts are working on this device.", "url": "/"}).encode()
        out = {"devices": len(subs), "delivered": 0, "gone": 0, "failed": 0}
        for sub in subs:
            outcome = await send_push(http, s, sub, payload)
            out["delivered" if outcome == "ok" else "gone" if outcome == "gone" else "failed"] += 1
        return out

    # ---- preferences and taste ----
    @r.get("/me/prefs")
    def prefs(me: Me, st: St) -> dict[str, Any]:
        p = st.prefs_get(me.uid)
        p.pop("last_digest_on", None)
        return p

    @r.put("/me/prefs")
    def prefs_put(body: PrefsBody, me: Me, st: St) -> dict[str, bool]:
        st.prefs_put(me.uid, body.region, body.digest, body.day_before, body.after_release, body.languages, body.email_alerts)
        return {"ok": True}

    @r.get("/me/taste")
    def taste(me: Me, st: St) -> dict[str, Any]:
        return {"taste": st.taste_get(me.uid)}

    @r.put("/me/taste")
    def taste_put(body: TasteBody, me: Me, st: St) -> dict[str, bool]:
        st.taste_put(me.uid, body.languages, body.people)
        return {"ok": True}

    # ---- search terms (public) ----
    @r.get("/search/trending")
    def trending(st: St, n: Annotated[int, Query(ge=1, le=20)] = 8) -> list[str]:
        return st.trending(n)

    @r.post("/search/log")
    def search_log(body: SearchBody, st: St) -> dict[str, bool]:
        return {"logged": st.search_log(body.term)}

    # ---- delete account ----
    @r.delete("/me")
    def delete_me(request: Request, me: Me, st: St) -> dict[str, bool]:
        st.delete_account(me.uid)
        cog = request.app.state.cognito
        s = request.app.state.services.settings
        if cog and s.cognito_pool_id:
            safe = me.email.replace('"', "")
            found = cog.list_users(UserPoolId=s.cognito_pool_id, Filter=f'email = "{safe}"')["Users"]
            for u in found:  # the e-mail login and any Google login for the same address
                cog.admin_delete_user(UserPoolId=s.cognito_pool_id, Username=u["Username"])
        return {"ok": True}

    # ---- unsubscribe from alert emails: no sign-in, the signed link in the email is the proof ----
    def _page(text: str, button: str | None = None, token: str = "") -> HTMLResponse:
        form = f'<form method="post" action="/api/unsubscribe?t={token}"><button type="submit">{button}</button></form>' if button else ""
        doc = (
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
            f'<title>StreamScout emails</title><body style="font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem"><h1 style="font-size:1.25rem">StreamScout</h1><p>{text}</p>{form}</body>'
        )
        return HTMLResponse(doc, headers={"cache-control": "no-store"})

    @app.get("/api/unsubscribe", response_class=HTMLResponse)
    def unsubscribe_page(request: Request, t: str = Query("", max_length=400)) -> HTMLResponse:
        secret = request.app.state.services.settings.email_signing_secret
        if not emailer.read_token(secret, t):
            return _page("This unsubscribe link is not valid. Open StreamScout, then Profile, and turn off Email me alerts.")
        return _page("Stop alert emails from StreamScout?", "Unsubscribe", t)

    @app.post("/api/unsubscribe", response_class=HTMLResponse)
    def unsubscribe(request: Request, t: str = Query("", max_length=400)) -> HTMLResponse:
        uid = emailer.read_token(request.app.state.services.settings.email_signing_secret, t)
        if not uid:
            return _page("This unsubscribe link is not valid. Open StreamScout, then Profile, and turn off Email me alerts.")
        request.app.state.store.prefs_set_email_alerts(uid, False)
        return _page("You are unsubscribed. StreamScout will not send you alert emails.")

    app.include_router(r)

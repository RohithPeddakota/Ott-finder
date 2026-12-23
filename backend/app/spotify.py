"""Spotify catalogue lookups for the Music page and each movie's "Songs" section.

Only metadata and ids come from Spotify's official Web API (client-credentials flow, no user data).
We never store or stream audio and never show lyrics: playback happens in Spotify's own embedded player.
The client id and secret live only in the Lambda environment and are never logged or returned.
"""

import asyncio
import base64
import re
import time
from typing import Any

import httpx
from pydantic import BaseModel

from .cache import AsyncTTL
from .config import Settings
from .errors import ApiError, NotConfigured

TOKEN_URL = "https://accounts.spotify.com/api/token"
API = "https://api.spotify.com/v1"
_ID = re.compile(r"^[0-9A-Za-z]{22}$")


class MusicItem(BaseModel):
    kind: str  # "album" or "track"
    id: str
    name: str
    artists: str
    image: str | None = None
    year: int | None = None
    url: str  # opens in Spotify
    embed_url: str  # Spotify's own player


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


class SpotifyClient:
    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._id, self._secret, self._http = settings.spotify_client_id, settings.spotify_client_secret, http
        self._cache = AsyncTTL(maxsize=512, ttl=6 * 3600)
        self._token = ""
        self._expires = 0.0
        self._lock = asyncio.Lock()

    @property
    def configured(self) -> bool:
        return bool(self._id and self._secret)

    async def _bearer(self) -> str:
        if not self.configured:
            raise NotConfigured("Spotify", "Music is not set up on the server yet.")
        async with self._lock:
            if self._token and time.time() < self._expires - 60:
                return self._token
            basic = base64.b64encode(f"{self._id}:{self._secret}".encode()).decode()
            try:
                r = await self._http.post(TOKEN_URL, data={"grant_type": "client_credentials"}, headers={"Authorization": f"Basic {basic}"})
            except httpx.TimeoutException as exc:
                raise ApiError("spotify_timeout", "Spotify took too long to respond.", 504, "Spotify") from exc
            except httpx.HTTPError as exc:
                raise ApiError("spotify_unreachable", "Could not reach Spotify.", 502, "Spotify") from exc
            if r.status_code != 200:
                raise ApiError("spotify_auth", "Spotify rejected the configured keys.", 502, "Spotify")
            body = r.json()
            self._token = str(body.get("access_token", ""))
            self._expires = time.time() + float(body.get("expires_in", 3600))
            return self._token

    async def _get(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        token = await self._bearer()
        try:
            r = await self._http.get(f"{API}{path}", params=params, headers={"Authorization": f"Bearer {token}"})
        except httpx.TimeoutException as exc:
            raise ApiError("spotify_timeout", "Spotify took too long to respond.", 504, "Spotify") from exc
        except httpx.HTTPError as exc:
            raise ApiError("spotify_unreachable", "Could not reach Spotify.", 502, "Spotify") from exc
        if r.status_code == 401:
            self._token = ""  # expired early; the next request fetches a fresh one
            raise ApiError("spotify_auth", "Spotify sign-in expired. Try again.", 502, "Spotify")
        if r.status_code == 429:
            raise ApiError("music_busy", "Music is busy right now. Try again in a minute.", 503, "Spotify")
        if r.status_code >= 400:
            raise ApiError("spotify_error", f"Spotify returned an error ({r.status_code}).", 502, "Spotify")
        return r.json()

    @staticmethod
    def _album(a: dict[str, Any]) -> MusicItem | None:
        aid = a.get("id") or ""
        if not _ID.match(aid) or not a.get("name"):
            return None
        imgs = a.get("images") or []
        year = str(a.get("release_date") or "")[:4]
        return MusicItem(
            kind="album", id=aid, name=a["name"], artists=", ".join(x.get("name", "") for x in a.get("artists", [])[:3]),
            image=(imgs[1] if len(imgs) > 1 else imgs[0]).get("url") if imgs else None,
            year=int(year) if year.isdigit() else None,
            url=f"https://open.spotify.com/album/{aid}", embed_url=f"https://open.spotify.com/embed/album/{aid}",
        )

    @staticmethod
    def _track(t: dict[str, Any]) -> MusicItem | None:
        tid = t.get("id") or ""
        if not _ID.match(tid) or not t.get("name"):
            return None
        imgs = (t.get("album") or {}).get("images") or []
        year = str((t.get("album") or {}).get("release_date") or "")[:4]
        return MusicItem(
            kind="track", id=tid, name=t["name"], artists=", ".join(x.get("name", "") for x in t.get("artists", [])[:3]),
            image=(imgs[1] if len(imgs) > 1 else imgs[0]).get("url") if imgs else None,
            year=int(year) if year.isdigit() else None,
            url=f"https://open.spotify.com/track/{tid}", embed_url=f"https://open.spotify.com/embed/track/{tid}",
        )

    async def search(self, q: str, limit: int = 8) -> list[MusicItem]:
        async def load() -> list[MusicItem]:
            data = await self._get("/search", {"q": q, "type": "album,track", "market": "IN", "limit": limit})
            albums = [x for a in (data.get("albums") or {}).get("items", []) if a and (x := self._album(a))]
            tracks = [x for t in (data.get("tracks") or {}).get("items", []) if t and (x := self._track(t))]
            return albums + tracks

        return await self._cache.get_or_set(("search", q.lower(), limit), load)

    async def new_releases(self, limit: int = 10) -> list[MusicItem]:
        async def load() -> list[MusicItem]:
            data = await self._get("/browse/new-releases", {"country": "IN", "limit": limit})
            return [x for a in (data.get("albums") or {}).get("items", []) if a and (x := self._album(a))]

        return await self._cache.get_or_set(("new", limit), load)

    async def for_movie(self, title: str, year: int | None) -> list[MusicItem]:
        """Soundtrack albums whose name contains the movie's title; never guesses when nothing matches."""

        async def load() -> list[MusicItem]:
            data = await self._get("/search", {"q": f"{title} soundtrack", "type": "album", "market": "IN", "limit": 10})
            want = _norm(title)
            found = [x for a in (data.get("albums") or {}).get("items", []) if a and (x := self._album(a))]
            matches = [x for x in found if want and want in _norm(x.name)]

            def rank(x: MusicItem) -> tuple[int, int]:
                near = abs((x.year or 0) - year) if year and x.year else 99
                ost = 0 if re.search(r"soundtrack|motion picture|ost|film", x.name.lower()) else 1
                return (ost, near)

            return sorted(matches, key=rank)[:3]

        return await self._cache.get_or_set(("movie", _norm(title), year), load)

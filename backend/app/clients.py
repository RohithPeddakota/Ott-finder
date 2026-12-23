"""Thin async clients for TMDB, OMDb and Watchmode.

API keys travel as query parameters (the providers require it), so we never log URLs and
never include them in error messages.
"""

import asyncio
import html
import logging
import time
from typing import Any
from urllib.parse import quote

import httpx

from .cache import AsyncTTL
from .config import Settings
from .errors import ApiError, NotConfigured, NotFound

logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)


def _clean(params: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, value in params.items():
        if value is None or value == "":
            continue
        out[key] = str(value).lower() if isinstance(value, bool) else value
    return out


class TMDBClient:
    BASE = "https://api.themoviedb.org/3"

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._key = settings.tmdb_api_key
        self._token = settings.tmdb_read_token
        self._http = http
        self._cache = AsyncTTL(maxsize=4096, ttl=900)  # lists, search, details
        self._static_cache = AsyncTTL(maxsize=256, ttl=24 * 3600)  # genres, providers, countries

    @property
    def configured(self) -> bool:
        return bool(self._key or self._token)

    async def get(self, path: str, static: bool = False, **params: Any) -> dict[str, Any]:
        """GET a TMDB path. `static=True` caches for 24h (genres, providers, countries)."""
        if not self.configured:
            raise NotConfigured("TMDB", "TMDB credentials are not configured. See backend/.env.example.")
        clean = _clean(params)
        key = (path, tuple(sorted(clean.items())))
        cache = self._static_cache if static else self._cache
        return await cache.get_or_set(key, lambda: self._fetch(path, clean))

    async def _fetch(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        headers: dict[str, str] = {}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        else:
            params = {**params, "api_key": self._key}
        response: httpx.Response | None = None
        for attempt in range(2):
            try:
                response = await self._http.get(f"{self.BASE}{path}", params=params, headers=headers)
            except httpx.TimeoutException as exc:
                raise ApiError("tmdb_timeout", "TMDB took too long to respond.", 504, "TMDB") from exc
            except httpx.HTTPError as exc:
                raise ApiError("tmdb_unreachable", "Could not reach TMDB.", 502, "TMDB") from exc
            if response.status_code == 429 and attempt == 0:
                await asyncio.sleep(min(float(response.headers.get("Retry-After", "1")), 3.0))
                continue
            break
        assert response is not None
        if response.status_code == 404:
            raise NotFound("That title was not found on TMDB.")
        if response.status_code == 401:
            raise ApiError("tmdb_auth", "TMDB rejected the configured credentials.", 502, "TMDB")
        if response.status_code == 429:
            raise ApiError("tmdb_rate_limited", "TMDB rate limit reached. Try again shortly.", 429, "TMDB")
        if response.status_code >= 400:
            raise ApiError("tmdb_error", f"TMDB returned an error ({response.status_code}).", 502, "TMDB")
        return response.json()


class OMDbClient:
    BASE = "https://www.omdbapi.com/"

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._key = settings.omdb_api_key
        self._http = http
        self._cache = AsyncTTL(maxsize=8192, ttl=3 * 24 * 3600)

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def by_imdb_id(self, imdb_id: str) -> dict[str, Any] | None:
        """Returns the OMDb payload, or None if OMDb has no record for this id."""
        if not self.configured:
            raise NotConfigured("OMDb", "OMDb API key is not configured on the server.")
        return await self._cache.get_or_set(imdb_id, lambda: self._fetch(imdb_id))

    async def _fetch(self, imdb_id: str) -> dict[str, Any] | None:
        try:
            response = await self._http.get(self.BASE, params={"apikey": self._key, "i": imdb_id})
        except httpx.TimeoutException as exc:
            raise ApiError("omdb_timeout", "OMDb took too long to respond.", 504, "OMDb") from exc
        except httpx.HTTPError as exc:
            raise ApiError("omdb_unreachable", "Could not reach OMDb.", 502, "OMDb") from exc
        if response.status_code == 401:
            raise ApiError("omdb_auth", "OMDb rejected the configured API key (or its daily limit is used up).", 502, "OMDb")
        if response.status_code >= 400:
            raise ApiError("omdb_error", f"OMDb returned an error ({response.status_code}).", 502, "OMDb")
        data = response.json()
        if data.get("Response") == "True":
            return data
        error = str(data.get("Error", ""))
        if "limit" in error.lower():
            raise ApiError("omdb_quota", "OMDb daily request limit reached.", 503, "OMDb")
        if "invalid api key" in error.lower():
            raise ApiError("omdb_auth", "OMDb rejected the configured API key.", 502, "OMDb")
        return None  # "Incorrect IMDb ID." / "Error getting data."


class WatchmodeClient:
    BASE = "https://api.watchmode.com/v1"

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._key = settings.watchmode_api_key
        self._http = http
        self._cache = AsyncTTL(maxsize=4096, ttl=6 * 3600)
        self._catalog_cache = AsyncTTL(maxsize=16, ttl=24 * 3600)

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def _get(self, path: str, **params: Any) -> Any:
        try:
            response = await self._http.get(
                f"{self.BASE}{path}", params={**_clean(params), "apiKey": self._key}
            )
        except httpx.TimeoutException as exc:
            raise ApiError("watchmode_timeout", "Watchmode took too long to respond.", 504, "Watchmode") from exc
        except httpx.HTTPError as exc:
            raise ApiError("watchmode_unreachable", "Could not reach Watchmode.", 502, "Watchmode") from exc
        if response.status_code in (401, 403):
            raise ApiError("watchmode_auth", "Watchmode rejected the configured API key.", 502, "Watchmode")
        if response.status_code == 429:
            raise ApiError("watchmode_quota", "Watchmode request quota reached.", 503, "Watchmode")
        if response.status_code >= 400:
            raise ApiError("watchmode_error", f"Watchmode returned an error ({response.status_code}).", 502, "Watchmode")
        return response.json()

    async def source_catalog(self, region: str) -> dict[int, dict[str, Any]]:
        async def load() -> dict[int, dict[str, Any]]:
            rows = await self._get("/sources/", regions=region)
            return {int(r["id"]): r for r in rows if "id" in r}

        return await self._catalog_cache.get_or_set(region, load)

    async def find_title_id(self, media_type: str, tmdb_id: int) -> int | None:
        field = "tmdb_movie_id" if media_type == "movie" else "tmdb_tv_id"

        async def load() -> int | None:
            data = await self._get("/search/", search_field=field, search_value=tmdb_id)
            results = data.get("title_results") or []
            return int(results[0]["id"]) if results else None

        return await self._cache.get_or_set(("find", media_type, tmdb_id), load)

    async def title_sources(self, watchmode_id: int, region: str) -> list[dict[str, Any]]:
        async def load() -> list[dict[str, Any]]:
            data = await self._get(f"/title/{watchmode_id}/sources/", regions=region)
            return data if isinstance(data, list) else []

        return await self._cache.get_or_set(("sources", watchmode_id, region), load)


class MotnClient:
    """Movie of the Night (Streaming Availability API v4): direct links per platform, including rent and buy."""

    BASE = "https://api.movieofthenight.com/v4"

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._key = settings.motn_api_key
        self._http = http
        self._cache = AsyncTTL(maxsize=4096, ttl=6 * 3600)

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def streaming_options(self, media_type: str, tmdb_id: int, country: str) -> list[dict[str, Any]] | None:
        """Streaming options for one country, or None if the service has no record of the title."""
        if not self.configured:
            raise NotConfigured("Movie of the Night", "Movie of the Night API key is not configured on the server.")

        async def load() -> list[dict[str, Any]] | None:
            path = quote(f"{media_type}/{tmdb_id}", safe="")
            try:
                response = await self._http.get(
                    f"{self.BASE}/shows/{path}",
                    params={"country": country.lower()},
                    headers={"X-API-Key": self._key},
                )
            except httpx.TimeoutException as exc:
                raise ApiError("motn_timeout", "Movie of the Night took too long to respond.", 504, "Movie of the Night") from exc
            except httpx.HTTPError as exc:
                raise ApiError("motn_unreachable", "Could not reach Movie of the Night.", 502, "Movie of the Night") from exc
            if response.status_code == 404:
                return None
            if response.status_code in (401, 403):
                raise ApiError("motn_auth", "Movie of the Night rejected the configured API key.", 502, "Movie of the Night")
            if response.status_code == 429:
                raise ApiError("motn_quota", "Movie of the Night request quota reached.", 503, "Movie of the Night")
            if response.status_code >= 400:
                raise ApiError("motn_error", f"Movie of the Night returned an error ({response.status_code}).", 502, "Movie of the Night")
            options = (response.json().get("streamingOptions") or {}).get(country.lower())
            return options if isinstance(options, list) else []

        return await self._cache.get_or_set(("show", media_type, tmdb_id, country.lower()), load)


class YouTubeClient:
    """Searches embeddable music videos (official songs, jukeboxes) through the YouTube Data API.

    We only ever store links and ids, never audio. Playback happens in YouTube's own embedded player.
    A search costs 100 of the 10,000 daily quota units, so results are cached and each server instance
    stops asking YouTube after DAILY_CAP uncached searches in one UTC day.
    """

    BASE = "https://www.googleapis.com/youtube/v3/search"
    DAILY_CAP = 90

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._key = settings.youtube_api_key
        self._http = http
        self._cache = AsyncTTL(maxsize=512, ttl=12 * 3600)
        self._day = ""
        self._used = 0

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def songs(self, query: str, limit: int = 12) -> list[dict[str, Any]]:
        if not self.configured:
            raise NotConfigured("YouTube", "Music search is not set up on the server yet.")
        return await self._cache.get_or_set((query.lower(), limit), lambda: self._fetch(query, limit))

    def _spend(self) -> None:
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if today != self._day:
            self._day, self._used = today, 0
        if self._used >= self.DAILY_CAP:
            raise ApiError("music_busy", "Music search has reached its daily limit. Try again tomorrow.", 503, "YouTube")
        self._used += 1

    async def _fetch(self, query: str, limit: int) -> list[dict[str, Any]]:
        self._spend()
        params = {
            "part": "snippet", "type": "video", "videoCategoryId": "10", "videoEmbeddable": "true",
            "videoSyndicated": "true", "safeSearch": "moderate", "regionCode": "IN",
            "maxResults": limit, "q": query, "key": self._key,
        }
        try:
            response = await self._http.get(self.BASE, params=params)
        except httpx.TimeoutException as exc:
            raise ApiError("youtube_timeout", "YouTube took too long to respond.", 504, "YouTube") from exc
        except httpx.HTTPError as exc:
            raise ApiError("youtube_unreachable", "Could not reach YouTube.", 502, "YouTube") from exc
        if response.status_code == 403:
            reason = ""
            try:
                reason = response.json()["error"]["errors"][0]["reason"]
            except Exception:  # noqa: BLE001 - body shape is not guaranteed
                pass
            if reason in ("quotaExceeded", "rateLimitExceeded", "dailyLimitExceeded"):
                self._used = self.DAILY_CAP
                raise ApiError("music_busy", "Music search has reached its daily limit. Try again tomorrow.", 503, "YouTube")
            raise ApiError("youtube_auth", "YouTube rejected the configured API key.", 502, "YouTube")
        if response.status_code >= 400:
            raise ApiError("youtube_error", f"YouTube returned an error ({response.status_code}).", 502, "YouTube")
        out: list[dict[str, Any]] = []
        for item in response.json().get("items", []):
            vid = (item.get("id") or {}).get("videoId")
            sn = item.get("snippet") or {}
            if not vid or not sn.get("title"):
                continue
            thumbs = sn.get("thumbnails") or {}
            thumb = (thumbs.get("medium") or thumbs.get("high") or thumbs.get("default") or {}).get("url")
            out.append({
                "video_id": vid,
                "title": html.unescape(sn["title"]),
                "channel": html.unescape(sn.get("channelTitle") or ""),
                "thumbnail": thumb,
                "embed_url": f"https://www.youtube-nocookie.com/embed/{vid}",
            })
        return out

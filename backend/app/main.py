import asyncio
import json
import logging
import re
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, Path, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .catalog import BrowseQuery, CatalogService, parse_seeds
from .clients import MotnClient, OMDbClient, TMDBClient, WatchmodeClient, YouTubeClient
from .config import Settings, get_settings
from .constants import HOME_LANGUAGES, LANGUAGES
from .errors import ApiError
from .push import send_push
from .spotify import MusicItem, SpotifyClient
from .schemas import (
    Availability,
    BrowseResponse,
    Country,
    Genre,
    Health,
    HomeResponse,
    PersonDetail,
    PersonHit,
    Provider,
    Song,
    Ratings,
    ScheduleResponse,
    Suggestion,
    TitleCard,
    TitleDetail,
)
from .titles import TitleService


@dataclass
class Services:
    settings: Settings
    tmdb: TMDBClient
    omdb: OMDbClient
    watchmode: WatchmodeClient
    catalog: CatalogService
    titles: TitleService


def get_services(request: Request) -> Services:
    return request.app.state.services


Svc = Annotated[Services, Depends(get_services)]
MediaPath = Annotated[Literal["movie", "tv"], Path()]
RegionQ = Annotated[str | None, Query(pattern=r"^[A-Za-z]{2}$")]


def create_app(transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        http = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, connect=5.0),
            transport=transport,
            headers={"User-Agent": "OTT-Finder/1.0"},
        )
        app.state.http = http
        app.state.spotify = SpotifyClient(settings, http)
        app.state.youtube = YouTubeClient(settings, http)
        tmdb, omdb, wm = TMDBClient(settings, http), OMDbClient(settings, http), WatchmodeClient(settings, http)
        catalog = CatalogService(tmdb, omdb, settings.default_region)
        app.state.services = Services(settings, tmdb, omdb, wm, catalog, TitleService(tmdb, omdb, wm, catalog, MotnClient(settings, http)))
        yield
        await http.aclose()

    app = FastAPI(title="OTT Finder API", version="1.0.0", lifespan=lifespan)
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    @app.exception_handler(ApiError)
    async def api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status,
            content={"error": {"code": exc.code, "message": exc.message, "provider": exc.provider}},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields = ", ".join(".".join(str(p) for p in e["loc"][1:]) or "request" for e in exc.errors())
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "invalid_request", "message": f"Invalid parameter(s): {fields}", "provider": None}},
        )

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception) -> JSONResponse:
        logging.getLogger("streamscout").error("Unhandled error on %s", request.url.path, exc_info=exc)
        headers: dict[str, str] = {}
        origin = request.headers.get("origin")
        if origin and (origin in settings.cors_list or (settings.cors_origin_regex and re.fullmatch(settings.cors_origin_regex, origin))):  # errors raised outside CORSMiddleware must still be readable by the browser
            headers = {"access-control-allow-origin": origin, "vary": "Origin"}
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "internal_error", "message": "Something went wrong on our side.", "provider": None}},
            headers=headers,
        )

    def region_of(svc: Services, region: str | None) -> str:
        return (region or svc.settings.default_region).upper()

    @app.get("/api/health", response_model=Health)
    async def health(svc: Svc) -> Health:
        return Health(
            region=svc.settings.default_region.upper(),
            integrations={
                "tmdb": svc.tmdb.configured,
                "omdb": svc.omdb.configured,
                "watchmode": svc.watchmode.configured,
            },
        )

    @app.get("/api/home", response_model=HomeResponse)
    async def home(svc: Svc, region: RegionQ = None) -> HomeResponse:
        return await svc.catalog.home(region_of(svc, region))

    @app.get("/api/latest/{lang}", response_model=list[TitleCard])
    async def latest(svc: Svc, lang: str, region: RegionQ = None) -> list[TitleCard]:
        if lang not in HOME_LANGUAGES:
            raise ApiError("unknown_language", "That language is not available.", 404)
        return await svc.catalog.latest_in_language(lang, region_of(svc, region))

    @app.post("/api/push/test")
    async def push_test(request: Request, svc: Svc, delay: Annotated[int, Query(ge=0, le=12)] = 0) -> dict[str, int]:
        """Sends a real test notification to the signed-in user's own registered devices (through Google's or Apple's push
        service), so a person can check that alerts reach their phone. The user's own login token is passed to Supabase, whose
        row rules only return that user's devices."""
        s = svc.settings
        auth = request.headers.get("authorization", "")
        if not auth.lower().startswith("bearer ") or not (s.supabase_url and s.supabase_key and s.vapid_private_key):
            raise ApiError("unauthorized", "Sign in to send a test notification.", 401)
        http: httpx.AsyncClient = request.app.state.http
        r = await http.get(
            f"{s.supabase_url.rstrip('/')}/rest/v1/push_subscriptions",
            params={"select": "endpoint,p256dh,auth"},
            headers={"apikey": s.supabase_key, "Authorization": auth},
        )
        if r.status_code in (401, 403):
            raise ApiError("unauthorized", "Sign in again to send a test notification.", 401)
        r.raise_for_status()
        subs = r.json()
        if delay:
            await asyncio.sleep(delay)  # lets the person close the site first, which is the case that matters
        payload = json.dumps({"title": "StreamScout test", "body": "Phone alerts are working on this device.", "url": "/"}).encode()
        out = {"devices": len(subs), "delivered": 0, "gone": 0, "failed": 0}
        for sub in subs:
            outcome = await send_push(http, s, sub, payload)
            out["delivered" if outcome == "ok" else "gone" if outcome == "gone" else "failed"] += 1
        return out

    @app.get("/api/schedule", response_model=ScheduleResponse)
    async def schedule(svc: Svc, region: RegionQ = None) -> ScheduleResponse:
        return await svc.catalog.schedule(region_of(svc, region))

    @app.get("/api/genres", response_model=list[Genre])
    async def genres(svc: Svc, type: Literal["all", "movie", "tv"] = "all") -> list[Genre]:
        return await svc.catalog.genres(type)

    @app.get("/api/discover/genre", response_model=list[TitleCard])
    async def by_genre(
        svc: Svc, type: Literal["movie", "tv"], genre: Annotated[int, Query(ge=1)], region: RegionQ = None
    ) -> list[TitleCard]:
        return await svc.catalog.by_genre(type, genre, region_of(svc, region))

    @app.get("/api/providers", response_model=list[Provider])
    async def providers(svc: Svc, type: Literal["movie", "tv"] = "movie", region: RegionQ = None) -> list[Provider]:
        return await svc.catalog.providers(type, region_of(svc, region))

    @app.get("/api/countries", response_model=list[Country])
    async def countries(svc: Svc) -> list[Country]:
        return await svc.catalog.countries()

    @app.get("/api/languages")
    async def languages() -> list[dict[str, str]]:
        return LANGUAGES

    @app.get("/api/search/suggest", response_model=list[Suggestion])
    async def suggest(svc: Svc, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[Suggestion]:
        return await svc.catalog.suggest(q.strip())

    @app.get("/api/browse", response_model=BrowseResponse)
    async def browse(svc: Svc, params: Annotated[BrowseQuery, Query()]) -> BrowseResponse:
        return await svc.catalog.browse(params)

    @app.get("/api/recommendations", response_model=list[TitleCard])
    async def recommendations(
        svc: Svc,
        seeds: Annotated[str | None, Query(max_length=200, description="movie:123,tv:456")] = None,
        exclude: Annotated[str | None, Query(max_length=1500)] = None,
    ) -> list[TitleCard]:
        return await svc.catalog.recommendations(parse_seeds(seeds), set(parse_seeds_unbounded(exclude)))

    @app.get("/api/titles/{media_type}/{tmdb_id}", response_model=TitleDetail)
    async def title_detail(svc: Svc, media_type: MediaPath, tmdb_id: Annotated[int, Path(ge=1)]) -> TitleDetail:
        return await svc.titles.detail(media_type, tmdb_id)

    @app.get("/api/channel-logos")
    async def channel_logos(
        svc: Svc, names: Annotated[str, Query(min_length=1, max_length=600, description="Comma separated channel names")]
    ) -> dict[str, str | None]:
        wanted = list(dict.fromkeys(n.strip() for n in names.split(",") if 0 < len(n.strip()) <= 40))[:20]
        return await svc.titles.channel_logos(wanted)

    @app.get("/api/music/songs", response_model=list[Song])
    async def music_songs(request: Request, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[Song]:
        # Official song videos from YouTube, played in YouTube's own embedded player. Never audio files, never lyrics.
        return [Song(**x) for x in await request.app.state.youtube.songs(f"{q.strip()} official video song", 12)]

    @app.get("/api/music/movie-songs", response_model=list[Song])
    async def music_movie_songs(
        request: Request, title: Annotated[str, Query(min_length=1, max_length=150)], year: Annotated[int | None, Query(ge=1900, le=2100)] = None
    ) -> list[Song]:
        found = await request.app.state.youtube.songs(f"{title.strip()} {year or ''} movie songs jukebox".replace("  ", " "), 8)
        # Keep only videos whose title mentions the movie, so a loose match never shows unrelated songs.
        want = "".join(ch for ch in title.lower() if ch.isalnum())
        return [Song(**x) for x in found if want and want in "".join(ch for ch in x["title"].lower() if ch.isalnum())][:6]

    @app.get("/api/music/search", response_model=list[MusicItem])
    async def music_search(request: Request, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[MusicItem]:
        return await request.app.state.spotify.search(q.strip())

    @app.get("/api/music/new", response_model=list[MusicItem])
    async def music_new(request: Request) -> list[MusicItem]:
        return await request.app.state.spotify.new_releases()

    @app.get("/api/music/movie", response_model=list[MusicItem])
    async def music_movie(
        request: Request, title: Annotated[str, Query(min_length=1, max_length=150)], year: Annotated[int | None, Query(ge=1900, le=2100)] = None
    ) -> list[MusicItem]:
        # A movie page asks for its soundtrack; if Spotify is not set up yet the page just hides the section.
        sp = request.app.state.spotify
        return await sp.for_movie(title.strip(), year) if sp.configured else []

    @app.get("/api/people/search", response_model=list[PersonHit])
    async def people_search(svc: Svc, q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[PersonHit]:
        return await svc.catalog.search_people(q.strip())

    @app.get("/api/people/popular", response_model=list[PersonHit])
    async def people_popular(svc: Svc) -> list[PersonHit]:
        return await svc.catalog.popular_people()

    @app.get("/api/people/{person_id}", response_model=PersonDetail)
    async def person_detail(svc: Svc, person_id: Annotated[int, Path(ge=1)]) -> PersonDetail:
        return await svc.titles.person(person_id)

    @app.get("/api/titles/{media_type}/{tmdb_id}/ratings", response_model=Ratings)
    async def title_ratings(svc: Svc, media_type: MediaPath, tmdb_id: Annotated[int, Path(ge=1)]) -> Ratings:
        return await svc.titles.ratings(media_type, tmdb_id)

    @app.get("/api/titles/{media_type}/{tmdb_id}/availability", response_model=Availability)
    async def title_availability(
        svc: Svc, media_type: MediaPath, tmdb_id: Annotated[int, Path(ge=1)], region: RegionQ = None
    ) -> Availability:
        return await svc.titles.availability(media_type, tmdb_id, region_of(svc, region))

    return app


def parse_seeds_unbounded(raw: str | None) -> list[tuple[str, int]]:
    import re

    out: list[tuple[str, int]] = []
    for part in (raw or "").split(","):
        m = re.fullmatch(r"(movie|tv):(\d+)", part.strip())
        if m:
            out.append((m.group(1), int(m.group(2))))
    return out


app = create_app()

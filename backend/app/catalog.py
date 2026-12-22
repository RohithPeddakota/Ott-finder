"""Catalog logic: cards, home page, search/browse with filters, recommendations."""

import asyncio
import math
import re
from datetime import date, timedelta
from typing import Any, Literal

from pydantic import BaseModel, Field

from .clients import OMDbClient, TMDBClient
from .constants import HOME_MIN_VOTES, LANGUAGE_NAMES, TMDB_IMG, canonical_provider
from .errors import ApiError, NotConfigured
from .schemas import (
    BrowseResponse,
    Country,
    Genre,
    HomeResponse,
    PersonHit,
    Provider,
    ScheduleItem,
    ScheduleResponse,
    Section,
    Suggestion,
    TitleCard,
)

_IDS = r"^\d+(,\d+)*$"
_MONETIZATION = r"^(flatrate|free|ads|rent|buy)(,(flatrate|free|ads|rent|buy))*$"


def img(path: str | None, size: str) -> str | None:
    return f"{TMDB_IMG}/{size}{path}" if path else None


def parse_year(date_str: str | None) -> int | None:
    if date_str and len(date_str) >= 4 and date_str[:4].isdigit():
        return int(date_str[:4])
    return None


def ids_from(csv: str | None) -> list[int]:
    return [int(x) for x in csv.split(",")] if csv else []


class BrowseQuery(BaseModel):
    q: str | None = Field(None, max_length=100)
    type: Literal["all", "movie", "tv"] = "all"
    genre: str | None = Field(None, pattern=_IDS, description="Comma-separated TMDB genre ids")
    year_from: int | None = Field(None, ge=1900, le=2100)
    year_to: int | None = Field(None, ge=1900, le=2100)
    language: str | None = Field(None, pattern=r"^[a-z]{2,3}$")
    country: str | None = Field(None, pattern=r"^[A-Za-z]{2}$")
    min_imdb: float | None = Field(None, ge=0, le=10)
    min_tmdb: float | None = Field(None, ge=0, le=10)
    provider: str | None = Field(None, pattern=_IDS, description="Comma-separated TMDB provider ids")
    monetization: str | None = Field(None, pattern=_MONETIZATION)
    sort: Literal["relevance", "popularity", "rating", "newest", "votes"] = "relevance"
    page: int = Field(1, ge=1, le=250)
    region: str | None = Field(None, pattern=r"^[A-Za-z]{2}$")


_SORT = {
    "popularity": ("popularity.desc", "popularity.desc"),
    "relevance": ("popularity.desc", "popularity.desc"),
    "rating": ("vote_average.desc", "vote_average.desc"),
    "newest": ("primary_release_date.desc", "first_air_date.desc"),
    "votes": ("vote_count.desc", "vote_count.desc"),
}


def _sort_key(card: TitleCard, sort: str) -> Any:
    if sort == "rating":
        return card.tmdb_rating or 0
    if sort == "newest":
        return card.release_date or ""
    if sort == "votes":
        return card.tmdb_votes
    return card.popularity


class CatalogService:
    def __init__(self, tmdb: TMDBClient, omdb: OMDbClient, default_region: str) -> None:
        self.tmdb = tmdb
        self.omdb = omdb
        self.default_region = default_region.upper()

    # ---------- reference data ----------
    async def genre_map(self) -> dict[int, str]:
        movie, tv = await asyncio.gather(
            self.tmdb.get("/genre/movie/list", static=True),
            self.tmdb.get("/genre/tv/list", static=True),
        )
        return {g["id"]: g["name"] for g in movie["genres"] + tv["genres"]}

    async def genres(self, media_type: str) -> list[Genre]:
        if media_type == "all":
            movie, tv = await asyncio.gather(self.genres("movie"), self.genres("tv"))
            merged = {g.id: g for g in movie + tv}
            return sorted(merged.values(), key=lambda g: g.name)
        data = await self.tmdb.get(f"/genre/{media_type}/list", static=True)
        return [Genre(**g) for g in data["genres"]]

    async def providers(self, media_type: str, region: str) -> list[Provider]:
        data = await self.tmdb.get(f"/watch/providers/{media_type}", static=True, watch_region=region)
        rows = sorted(data.get("results", []), key=lambda r: r.get("display_priority", 999))
        return [
            Provider(id=r["provider_id"], name=r["provider_name"], logo=img(r.get("logo_path"), "w92"))
            for r in rows
        ]

    async def countries(self) -> list[Country]:
        data = await self.tmdb.get("/configuration/countries", static=True)
        rows = [Country(code=c["iso_3166_1"], name=c["english_name"]) for c in data]  # type: ignore[arg-type]
        return sorted(rows, key=lambda c: c.name)

    # ---------- cards ----------
    def to_card(
        self, raw: dict[str, Any], genres: dict[int, str], media_type: str | None = None
    ) -> TitleCard | None:
        mt = media_type or raw.get("media_type")
        if mt not in ("movie", "tv"):
            return None
        release = raw.get("release_date") or raw.get("first_air_date") or None
        votes = int(raw.get("vote_count") or 0)
        rating = raw.get("vote_average")
        genre_ids = raw.get("genre_ids") or [g["id"] for g in raw.get("genres", [])]
        lang = raw.get("original_language")
        return TitleCard(
            id=raw["id"],
            media_type=mt,
            title=raw.get("title") or raw.get("name") or "Untitled",
            year=parse_year(release),
            release_date=release,
            overview=(raw.get("overview") or "")[:400],
            poster=img(raw.get("poster_path"), "w342"),
            backdrop=img(raw.get("backdrop_path"), "w780"),
            tmdb_rating=round(float(rating), 1) if rating and votes > 0 else None,
            tmdb_votes=votes,
            popularity=float(raw.get("popularity") or 0),
            original_language=lang,
            language_name=LANGUAGE_NAMES.get(lang, lang.upper() if lang else None),
            genre_ids=genre_ids,
            genres=[genres[g] for g in genre_ids if g in genres][:3],
        )

    def cards(
        self, rows: list[dict[str, Any]], genres: dict[int, str], media_type: str | None = None
    ) -> list[TitleCard]:
        out = [self.to_card(r, genres, media_type) for r in rows]
        return [c for c in out if c]

    # ---------- schedule ----------
    async def _digital_date(self, movie_id: int, region: str) -> str | None:
        """The earliest TMDB 'digital' release date (type 4) for the region, or None when TMDB has none."""
        try:
            data = await self.tmdb.get(f"/movie/{movie_id}/release_dates", static=True)
        except ApiError:
            return None
        dates: list[str] = []
        for country in data.get("results") or []:
            if country.get("iso_3166_1") != region:
                continue
            for rd in country.get("release_dates") or []:
                if rd.get("type") == 4 and rd.get("release_date"):
                    dates.append(str(rd["release_date"])[:10])
        return min(dates) if dates else None

    async def _platforms(self, media_type: str, tmdb_id: int, region: str) -> list[Provider]:
        """Platforms that include the title with a subscription or for free in the region, per TMDB (JustWatch data)."""
        try:
            data = await self.tmdb.get(f"/{media_type}/{tmdb_id}/watch/providers")
        except ApiError:
            return []
        entry = (data.get("results") or {}).get(region) or {}
        out: list[Provider] = []
        for kind in ("flatrate", "free", "ads"):
            for pr in entry.get(kind) or []:
                if not any(p.id == pr["provider_id"] for p in out):
                    out.append(Provider(id=pr["provider_id"], name=canonical_provider(pr["provider_name"]), logo=img(pr.get("logo_path"), "w92")))
        return out[:6]

    async def schedule(self, region: str) -> ScheduleResponse:
        """Upcoming and just-arrived OTT titles. Dates come from TMDB; platforms are never guessed here."""
        today = date.today()
        horizon = (today + timedelta(days=75)).isoformat()
        back = (today - timedelta(days=14)).isoformat()
        now = today.isoformat()
        genres = await self.genre_map()
        movie_base = {"region": region, "with_release_type": "4", "sort_by": "popularity.desc"}
        tv_base = {"sort_by": "popularity.desc"}
        on_ott = {"watch_region": region, "with_watch_monetization_types": "flatrate"}
        jobs: dict[str, Any] = {
            "coming_movies": self.tmdb.get("/discover/movie", **movie_base, **{"release_date.gte": now, "release_date.lte": horizon}),
            "recent_movies": self.tmdb.get("/discover/movie", **movie_base, **on_ott, **{"release_date.gte": back, "release_date.lte": now}),
            "coming_series": self.tmdb.get("/discover/tv", **tv_base, **{"first_air_date.gte": now, "first_air_date.lte": horizon}),
            "recent_series": self.tmdb.get("/discover/tv", **tv_base, **on_ott, **{"first_air_date.gte": back, "first_air_date.lte": now}),
        }
        results = await asyncio.gather(*jobs.values(), return_exceptions=True)
        by_key = dict(zip(jobs.keys(), results, strict=True))
        if all(isinstance(r, Exception) for r in results):
            raise results[0]  # type: ignore[misc]
        errors = [k for k, r in by_key.items() if isinstance(r, Exception)]

        def rows(key: str, mt: str) -> list[Any]:
            res = by_key[key]
            return [] if isinstance(res, Exception) else self.cards(res.get("results", []), genres, mt)[:18]

        async def movies(cards: list[Any]) -> list[ScheduleItem]:
            dates = await asyncio.gather(*[self._digital_date(c.id, region) for c in cards])
            return [ScheduleItem(**c.model_dump(), release_on=d, kind="digital") for c, d in zip(cards, dates, strict=True) if d]

        def series(cards: list[Any]) -> list[ScheduleItem]:
            return [ScheduleItem(**c.model_dump(), release_on=c.release_date, kind="premiere") for c in cards if c.release_date]

        cm, rm = await asyncio.gather(movies(rows("coming_movies", "movie")), movies(rows("recent_movies", "movie")))
        coming = [i for i in [*cm, *series(rows("coming_series", "tv"))] if i.release_on and i.release_on >= now]
        recent = [i for i in [*rm, *series(rows("recent_series", "tv"))] if i.release_on and back <= i.release_on <= now]
        coming.sort(key=lambda i: (i.release_on or "", -i.popularity))
        found = await asyncio.gather(*[self._platforms(i.media_type, i.id, region) for i in recent])
        for item, plats in zip(recent, found, strict=True):
            item.platforms = plats
        recent.sort(key=lambda i: (i.release_on or "", i.popularity), reverse=True)
        return ScheduleResponse(region=region, coming=coming, recent=recent, errors=errors)

    # ---------- latest movies by language ----------
    async def latest_in_language(self, code: str, region: str) -> list[TitleCard]:
        """Movies in one original language released in the last 90 days, newest first. All from TMDB discover."""
        today = date.today()
        genres = await self.genre_map()
        data = await self.tmdb.get(
            "/discover/movie",
            region=region,
            with_original_language=code,
            sort_by="popularity.desc",
            **{
                "primary_release_date.gte": (today - timedelta(days=90)).isoformat(),
                "primary_release_date.lte": today.isoformat(),
                "vote_count.gte": HOME_MIN_VOTES.get(code, 2),
            },
        )
        cards = [c for c in self.cards(data.get("results", []), genres, "movie") if c.poster]
        return sorted(cards, key=lambda c: c.release_date or "", reverse=True)[:18]

    # ---------- home ----------
    async def home(self, region: str) -> HomeResponse:
        today = date.today()
        recent_from = (today - timedelta(days=60)).isoformat()
        genres = await self.genre_map()

        def ott(mt: str) -> Any:
            return self.tmdb.get(
                f"/discover/{mt}",
                watch_region=region,
                with_watch_monetization_types="flatrate",
                sort_by="popularity.desc",
                **({"vote_count.gte": 20} if mt == "movie" else {}),
            )

        jobs: dict[str, Any] = {
            "trending_movies": self.tmdb.get("/trending/movie/day"),
            "trending_series": self.tmdb.get("/trending/tv/day"),
            "top_rated_movies": self.tmdb.get("/movie/top_rated", region=region),
            "top_rated_series": self.tmdb.get("/tv/top_rated"),
            "ott_movies": ott("movie"),
            "ott_series": ott("tv"),
            "recent_movies": self.tmdb.get(
                "/discover/movie",
                region=region,
                sort_by="popularity.desc",
                **{
                    "primary_release_date.gte": recent_from,
                    "primary_release_date.lte": today.isoformat(),
                    "vote_count.gte": 3,
                },
            ),
            "upcoming_movies": self.tmdb.get("/movie/upcoming", region=region),
        }
        results = await asyncio.gather(*jobs.values(), return_exceptions=True)
        by_key = dict(zip(jobs.keys(), results, strict=True))

        errors = [r for r in results if isinstance(r, Exception)]
        if len(errors) == len(results):
            raise errors[0]  # everything failed (bad key / TMDB down): surface a real error

        def section(key: str, media_type: str | None) -> Section:
            res = by_key[key]
            if isinstance(res, Exception):
                msg = res.message if isinstance(res, ApiError) else "Could not load this section."
                return Section(error=msg)
            return Section(items=self.cards(res.get("results", []), genres, media_type)[:20])

        sections = {
            "trending_movies": section("trending_movies", "movie"),
            "trending_series": section("trending_series", "tv"),
            "top_rated_movies": section("top_rated_movies", "movie"),
            "top_rated_series": section("top_rated_series", "tv"),
            "recent_movies": section("recent_movies", "movie"),
            "upcoming_movies": section("upcoming_movies", "movie"),
        }
        movies, series = section("ott_movies", "movie"), section("ott_series", "tv")
        if movies.error and series.error:
            sections["popular_on_ott"] = Section(error=movies.error)
        else:
            merged = sorted(movies.items + series.items, key=lambda c: c.popularity, reverse=True)
            sections["popular_on_ott"] = Section(items=merged[:20])
        return HomeResponse(region=region, sections=sections)

    async def by_genre(self, media_type: str, genre_id: int, region: str) -> list[TitleCard]:
        genres = await self.genre_map()
        extra = {"vote_count.gte": 50} if media_type == "movie" else {"vote_count.gte": 20}
        data = await self.tmdb.get(
            f"/discover/{media_type}", with_genres=genre_id, sort_by="popularity.desc", region=region, **extra
        )
        return self.cards(data.get("results", []), genres, media_type)[:20]

    # ---------- suggestions ----------
    async def suggest(self, q: str) -> list[Suggestion]:
        data = await self.tmdb.get("/search/multi", query=q, include_adult=False, page=1)
        out: list[Suggestion] = []
        for r in data.get("results", []):
            if r.get("media_type") not in ("movie", "tv"):
                continue
            out.append(
                Suggestion(
                    id=r["id"],
                    media_type=r["media_type"],
                    title=r.get("title") or r.get("name") or "Untitled",
                    year=parse_year(r.get("release_date") or r.get("first_air_date")),
                    poster=img(r.get("poster_path"), "w92"),
                )
            )
            if len(out) == 8:
                break
        return out

    # ---------- people (for choosing favourite actors) ----------
    @staticmethod
    def _person_hit(r: dict[str, Any]) -> PersonHit | None:
        if not r.get("id") or not r.get("name"):
            return None
        known = [k.get("title") or k.get("name") for k in (r.get("known_for") or [])]
        return PersonHit(
            id=r["id"],
            name=r["name"],
            department=r.get("known_for_department"),
            profile=img(r.get("profile_path"), "w185"),
            known_for=[k for k in known if k][:3],
        )

    async def search_people(self, q: str) -> list[PersonHit]:
        data = await self.tmdb.get("/search/person", query=q, include_adult=False, page=1)
        hits = (self._person_hit(r) for r in data.get("results", []))
        return [h for h in hits if h and h.profile][:12]

    async def popular_people(self) -> list[PersonHit]:
        data = await self.tmdb.get("/person/popular", page=1)
        hits = (self._person_hit(r) for r in data.get("results", []))
        return [h for h in hits if h and h.profile and h.department == "Acting"][:18]

    # ---------- browse ----------
    async def browse(self, p: BrowseQuery) -> BrowseResponse:
        region = (p.region or self.default_region).upper()
        genre_ids = ids_from(p.genre)
        if p.min_imdb is not None and not self.omdb.configured:
            raise ApiError(
                "imdb_filter_unavailable",
                "The IMDb rating filter needs an OMDb API key, which is not configured on the server.",
                400,
                "OMDb",
            )
        searching = bool(p.q and p.q.strip())
        needs_enrich = p.min_imdb is not None or (searching and (p.provider or p.country))
        fan = 2 if needs_enrich else 1
        tmdb_pages = [(p.page - 1) * fan + i + 1 for i in range(fan)]
        genres = await self.genre_map()

        if searching:
            cards, total_pages, total_results = await self._search(p, tmdb_pages, genres)
            cards = [c for c in cards if self._passes_local(c, p, genre_ids)]
            if p.sort not in ("relevance",):
                cards.sort(key=lambda c: _sort_key(c, p.sort), reverse=True)
        else:
            cards, total_pages, total_results = await self._discover(p, tmdb_pages, genres, genre_ids, region)

        notes: list[str] = []
        if needs_enrich:
            cards = await self._enrich(cards, p, region, check_ott=searching)
            notes.append(
                "IMDb/OTT/country filters are applied to up to 40 candidates per page, so a page may show "
                "fewer results; use Next to scan further."
            )
        return BrowseResponse(
            results=cards,
            page=p.page,
            total_pages=max(1, min(math.ceil(total_pages / fan), 250)),
            total_results=total_results,
            exact_total=not needs_enrich and not (searching and self._has_local_filters(p, genre_ids)),
            notes=notes,
        )

    @staticmethod
    def _has_local_filters(p: BrowseQuery, genre_ids: list[int]) -> bool:
        return bool(
            genre_ids or p.year_from or p.year_to or p.language or p.min_tmdb is not None
        )

    @staticmethod
    def _passes_local(card: TitleCard, p: BrowseQuery, genre_ids: list[int]) -> bool:
        if genre_ids and not set(genre_ids) & set(card.genre_ids):
            return False
        if p.year_from and (card.year is None or card.year < p.year_from):
            return False
        if p.year_to and (card.year is None or card.year > p.year_to):
            return False
        if p.language and card.original_language != p.language:
            return False
        if p.min_tmdb is not None and (card.tmdb_rating or 0) < p.min_tmdb:
            return False
        return True

    async def _search(
        self, p: BrowseQuery, pages: list[int], genres: dict[int, str]
    ) -> tuple[list[TitleCard], int, int]:
        path = {"all": "/search/multi", "movie": "/search/movie", "tv": "/search/tv"}[p.type]
        forced = None if p.type == "all" else p.type
        responses = await asyncio.gather(
            *(
                self.tmdb.get(path, query=p.q, include_adult=False, page=pg)
                for pg in pages
            )
        )
        rows: list[dict[str, Any]] = []
        for r in responses:
            rows.extend(r.get("results", []))
        seen: set[tuple[str, int]] = set()
        cards: list[TitleCard] = []
        for c in self.cards(rows, genres, forced):
            key = (c.media_type, c.id)
            if key not in seen:
                seen.add(key)
                cards.append(c)
        first = responses[0]
        return cards, int(first.get("total_pages", 1)), int(first.get("total_results", 0))

    async def _discover(
        self,
        p: BrowseQuery,
        pages: list[int],
        genres: dict[int, str],
        genre_ids: list[int],
        region: str,
    ) -> tuple[list[TitleCard], int, int]:
        types = ["movie", "tv"] if p.type == "all" else [p.type]
        valid: dict[str, set[int]] = {}
        if genre_ids:
            for t in types:
                valid[t] = {g.id for g in await self.genres(t)}
        calls: list[tuple[str, Any]] = []
        for t in types:
            if genre_ids and not set(genre_ids) & valid[t]:
                continue  # none of the chosen genres exist for this media type
            params = self._discover_params(t, p, [g for g in genre_ids if g in valid.get(t, set())], region)
            for pg in pages:
                calls.append((t, self.tmdb.get(f"/discover/{t}", page=pg, **params)))
        if not calls:
            return [], 1, 0
        responses = await asyncio.gather(*(c for _, c in calls))
        cards: list[TitleCard] = []
        total_pages = total_results = 0
        seen_totals: set[str] = set()
        for (t, _), resp in zip(calls, responses, strict=True):
            cards.extend(self.cards(resp.get("results", []), genres, t))
            if t not in seen_totals:
                seen_totals.add(t)
                total_pages = max(total_pages, int(resp.get("total_pages", 1)))
                total_results += int(resp.get("total_results", 0))
        if len(types) > 1 or len(pages) > 1:
            cards.sort(key=lambda c: _sort_key(c, p.sort), reverse=True)
        return cards, total_pages, total_results

    @staticmethod
    def _discover_params(mt: str, p: BrowseQuery, genre_ids: list[int], region: str) -> dict[str, Any]:
        movie_sort, tv_sort = _SORT[p.sort]
        params: dict[str, Any] = {
            "sort_by": movie_sort if mt == "movie" else tv_sort,
            "include_adult": False,
            "with_genres": ",".join(map(str, genre_ids)) or None,
            "with_original_language": p.language,
            "with_origin_country": p.country.upper() if p.country else None,
            "vote_average.gte": p.min_tmdb,
        }
        if p.sort in ("rating",):
            params["vote_count.gte"] = 150 if mt == "movie" else 50
        if p.provider:
            params["with_watch_providers"] = p.provider.replace(",", "|")
            params["watch_region"] = region
            if p.monetization:
                params["with_watch_monetization_types"] = p.monetization.replace(",", "|")
        date_gte = "primary_release_date.gte" if mt == "movie" else "first_air_date.gte"
        date_lte = "primary_release_date.lte" if mt == "movie" else "first_air_date.lte"
        if p.year_from:
            params[date_gte] = f"{p.year_from}-01-01"
        if p.year_to:
            params[date_lte] = f"{p.year_to}-12-31"
        if p.sort == "newest":  # don't lead with unreleased titles
            today = date.today().isoformat()
            if not p.year_to or f"{p.year_to}-12-31" > today:
                params[date_lte] = today
        return params

    async def _enrich(
        self, cards: list[TitleCard], p: BrowseQuery, region: str, check_ott: bool
    ) -> list[TitleCard]:
        sem = asyncio.Semaphore(8)
        wanted_providers = set(ids_from(p.provider))
        wanted_kinds = set(p.monetization.split(",")) if p.monetization else {"flatrate", "free", "ads", "rent", "buy"}

        async def one(card: TitleCard) -> TitleCard | None:
            async with sem:
                raw = await self.tmdb.get(
                    f"/{card.media_type}/{card.id}", append_to_response="external_ids,watch/providers"
                )
                if check_ott and wanted_providers:
                    here = (raw.get("watch/providers", {}).get("results", {}) or {}).get(region, {})
                    have = {
                        pr["provider_id"]
                        for kind in wanted_kinds
                        for pr in here.get(kind, [])
                    }
                    if not wanted_providers & have:
                        return None
                if check_ott and p.country:
                    codes = {c["iso_3166_1"] for c in raw.get("production_countries", [])} | set(
                        raw.get("origin_country", [])
                    )
                    if p.country.upper() not in codes:
                        return None
                if p.min_imdb is not None:
                    imdb_id = (raw.get("external_ids") or {}).get("imdb_id") or raw.get("imdb_id")
                    if not imdb_id:
                        return None
                    omdb = await self.omdb.by_imdb_id(imdb_id)
                    try:
                        rating = float((omdb or {}).get("imdbRating", ""))
                    except ValueError:
                        return None
                    if rating < p.min_imdb:
                        return None
                    return card.model_copy(update={"imdb_rating": rating})
                return card

        results = await asyncio.gather(*(one(c) for c in cards), return_exceptions=True)
        for r in results:
            if isinstance(r, ApiError) and r.provider in ("OMDb",):
                raise r  # quota/auth problems must not look like "no matches"
        return [r for r in results if isinstance(r, TitleCard)]

    # ---------- recommendations ----------
    async def recommendations(self, seeds: list[tuple[str, int]], exclude: set[tuple[str, int]]) -> list[TitleCard]:
        genres = await self.genre_map()
        if not seeds:
            data = await asyncio.gather(
                self.tmdb.get("/trending/movie/week"), self.tmdb.get("/trending/tv/week")
            )
            cards = self.cards(data[0].get("results", []), genres, "movie") + self.cards(
                data[1].get("results", []), genres, "tv"
            )
            return [c for c in sorted(cards, key=lambda c: c.popularity, reverse=True) if (c.media_type, c.id) not in exclude][:20]
        responses = await asyncio.gather(
            *(self.tmdb.get(f"/{mt}/{i}/recommendations") for mt, i in seeds), return_exceptions=True
        )
        score: dict[tuple[str, int], float] = {}
        by_key: dict[tuple[str, int], TitleCard] = {}
        for (mt, _), resp in zip(seeds, responses, strict=True):
            if isinstance(resp, Exception):
                continue
            for card in self.cards(resp.get("results", []), genres, mt):
                key = (card.media_type, card.id)
                if key in exclude:
                    continue
                by_key[key] = card
                score[key] = score.get(key, 0) + 1 + card.popularity / 1000
        ranked = sorted(score, key=lambda k: score[k], reverse=True)
        return [by_key[k] for k in ranked[:20]]


def parse_seeds(raw: str | None) -> list[tuple[str, int]]:
    out: list[tuple[str, int]] = []
    for part in (raw or "").split(","):
        m = re.fullmatch(r"(movie|tv):(\d+)", part.strip())
        if m:
            out.append((m.group(1), int(m.group(2))))
    return out[:6]


__all__ = ["BrowseQuery", "CatalogService", "NotConfigured", "parse_seeds"]

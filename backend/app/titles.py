"""Title details, ratings and OTT availability."""

import asyncio
from datetime import date, datetime, timedelta, timezone
from typing import Any

from .catalog import CatalogService, img, parse_year
from .clients import MotnClient, OMDbClient, TMDBClient, WatchmodeClient
from .constants import LANGUAGE_NAMES, canonical_provider, language_name, provider_key
from .errors import ApiError, NotConfigured
from .schemas import (
    Availability,
    AvailabilityEntry,
    Certification,
    Genre,
    Person,
    PersonDetail,
    RatingValue,
    Ratings,
    TitleDetail,
    Video,
)

_PENDING_STATUSES = {"Planned", "In Production", "Post Production", "Rumored"}
THEATRE_WINDOW_DAYS = 90


def in_theatres(raw: dict[str, Any], region: str, today: date | None = None) -> bool:
    """True for a movie TMDB lists as released in cinemas (type 2 or 3) within the last 90 days, with no digital/physical/TV release (type 4 to 6) on or before today."""
    today = today or date.today()
    rows: list[dict[str, Any]] = []
    for entry in (raw.get("release_dates") or {}).get("results", []):
        if entry.get("iso_3166_1") == region:
            rows = entry.get("release_dates") or []
    def day(rd: dict[str, Any]) -> date | None:
        try:
            return date.fromisoformat(str(rd.get("release_date"))[:10])
        except ValueError:
            return None
    theatrical = [d for rd in rows if rd.get("type") in (2, 3) and (d := day(rd))]
    if not theatrical:
        # TMDB has no cinema date for this region: fall back to the film's main release date
        d = day({"release_date": raw.get("release_date") or ""})
        theatrical = [d] if d else []
    if not theatrical or min(theatrical) > today or min(theatrical) < today - timedelta(days=THEATRE_WINDOW_DAYS):
        return False
    return not any(rd.get("type") in (4, 5, 6) and (d := day(rd)) and d <= today for rd in rows)
_TMDB_KIND = {"flatrate": "stream", "free": "free", "ads": "free", "rent": "rent", "buy": "buy"}
_WATCHMODE_KIND = {"sub": "stream", "free": "free", "rent": "rent", "buy": "buy"}
_MOTN_KIND = {"subscription": "stream", "addon": "stream", "free": "free", "rent": "rent", "buy": "buy"}
_KEY_ORDER = {"stream": 0, "free": 1, "rent": 2, "buy": 3}
_CREW_JOBS = ("Director", "Writer", "Screenplay", "Story", "Producer", "Executive Producer", "Original Music Composer", "Director of Photography", "Editor")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _safe_url(url: str | None) -> str | None:
    return url if url and url.startswith(("https://", "http://")) else None


class TitleService:
    def __init__(
        self,
        tmdb: TMDBClient,
        omdb: OMDbClient,
        watchmode: WatchmodeClient,
        catalog: CatalogService,
        motn: MotnClient | None = None,
    ) -> None:
        self.tmdb, self.omdb, self.watchmode, self.catalog = tmdb, omdb, watchmode, catalog
        self.motn = motn

    async def raw(self, media_type: str, tmdb_id: int) -> dict[str, Any]:
        extra = "credits,videos,external_ids,similar,recommendations,watch/providers," + (
            "release_dates" if media_type == "movie" else "content_ratings"
        )
        return await self.tmdb.get(
            f"/{media_type}/{tmdb_id}",
            append_to_response=extra,
            include_video_language="en,hi,te,ta,ml,kn,null",
        )

    async def release_date(self, media_type: str, tmdb_id: int, region: str) -> str | None:
        """The date TMDB has for a title reaching OTT: a movie's digital release, or a series' first air date. None when TMDB has none."""
        if media_type == "movie":
            return await self.catalog._digital_date(tmdb_id, region)
        raw = await self.raw(media_type, tmdb_id)
        return (raw.get("first_air_date") or "")[:10] or None

    async def streaming_platforms(self, media_type: str, tmdb_id: int, region: str) -> list[str]:
        """Platforms where TMDB (JustWatch data) lists the title as included with a subscription or free. Nothing is guessed."""
        raw = await self.raw(media_type, tmdb_id)
        data = ((raw.get("watch/providers") or {}).get("results") or {}).get(region) or {}
        names: list[str] = []
        for kind in ("flatrate", "free", "ads"):
            for pr in data.get(kind, []):
                name = canonical_provider(pr["provider_name"])
                if name not in names:
                    names.append(name)
        return names

    # ---------- details ----------
    async def channel_logos(self, names: list[str]) -> dict[str, str | None]:
        """TMDB company logo per channel name. Only an exact (case-insensitive) name match is used, never a guess."""

        async def one(name: str) -> str | None:
            try:
                data = await self.tmdb.get("/search/company", static=True, query=name)
            except ApiError:
                return None
            want = name.strip().lower()
            for row in data.get("results") or []:
                if str(row.get("name", "")).strip().lower() == want and row.get("logo_path"):
                    return img(row["logo_path"], "w185")
            return None

        found = await asyncio.gather(*(one(n) for n in names))
        return dict(zip(names, found))

    async def person(self, person_id: int) -> PersonDetail:
        raw, genre_map = await asyncio.gather(
            self.tmdb.get(f"/person/{person_id}", append_to_response="combined_credits,external_ids"),
            self.catalog.genre_map(),
        )
        credits = raw.get("combined_credits") or {}
        rows = list(credits.get("cast", [])) + [c for c in credits.get("crew", []) if c.get("job") in ("Director", "Creator")]
        seen: set[tuple[str, int]] = set()
        unique: list[dict[str, Any]] = []
        for r in rows:
            key = (r.get("media_type"), r.get("id"))
            if r.get("media_type") in ("movie", "tv") and key not in seen:
                seen.add(key)
                unique.append(r)
        cards = []
        for r in unique:
            try:
                card = self.catalog.to_card(r, genre_map)
            except (KeyError, TypeError, ValueError):
                continue  # skip a malformed credit rather than failing the whole page
            if card:
                cards.append(card)
        by_votes = sorted(cards, key=lambda c: (c.tmdb_votes, c.popularity), reverse=True)
        known_for = [c for c in by_votes if c.poster][:12]
        filmography = sorted(cards, key=lambda c: c.release_date or "9999", reverse=True)[:80]
        imdb_id = raw.get("imdb_id") or (raw.get("external_ids") or {}).get("imdb_id") or None
        return PersonDetail(
            id=raw["id"],
            name=raw.get("name") or "Unknown",
            profile=img(raw.get("profile_path"), "h632"),
            biography=(raw.get("biography") or "").strip(),
            known_for_department=raw.get("known_for_department") or None,
            birthday=raw.get("birthday") or None,
            deathday=raw.get("deathday") or None,
            place_of_birth=raw.get("place_of_birth") or None,
            also_known_as=(raw.get("also_known_as") or [])[:5],
            imdb_url=f"https://www.imdb.com/name/{imdb_id}/" if imdb_id else None,
            tmdb_url=f"https://www.themoviedb.org/person/{person_id}",
            known_for=known_for,
            filmography=filmography,
        )

    async def detail(self, media_type: str, tmdb_id: int) -> TitleDetail:
        raw, genre_map = await asyncio.gather(self.raw(media_type, tmdb_id), self.catalog.genre_map())
        movie = media_type == "movie"
        release = raw.get("release_date") if movie else raw.get("first_air_date")
        votes = int(raw.get("vote_count") or 0)
        credits = raw.get("credits") or {}
        crew_raw = credits.get("crew", [])

        def person(p: dict[str, Any], role: str | None) -> Person:
            return Person(id=p["id"], name=p["name"], role=role, profile=img(p.get("profile_path"), "w185"))

        seen: set[tuple[int, str]] = set()
        crew: list[Person] = []
        for job in _CREW_JOBS:
            for c in crew_raw:
                if c.get("job") == job and (c["id"], job) not in seen:
                    seen.add((c["id"], job))
                    crew.append(person(c, job))
        directors = [person(c, "Director") for c in crew_raw if c.get("job") == "Director"]
        creators = [person(c, "Creator") for c in raw.get("created_by", [])]

        videos = self._videos(raw)
        imdb_id = raw.get("imdb_id") or (raw.get("external_ids") or {}).get("imdb_id") or None
        runtime = raw.get("runtime") if movie else next(iter(raw.get("episode_run_time") or []), None)
        lang = raw.get("original_language")

        def rel_cards(key: str) -> list[Any]:
            return self.catalog.cards((raw.get(key) or {}).get("results", []), genre_map, media_type)[:16]

        return TitleDetail(
            id=raw["id"],
            media_type=media_type,  # type: ignore[arg-type]
            title=raw.get("title") or raw.get("name") or "Untitled",
            original_title=raw.get("original_title") or raw.get("original_name"),
            tagline=raw.get("tagline") or None,
            year=parse_year(release),
            release_date=release or None,
            status=raw.get("status"),
            overview=raw.get("overview") or "",
            poster=img(raw.get("poster_path"), "w500"),
            backdrop=img(raw.get("backdrop_path"), "w1280"),
            genres=[Genre(**g) for g in raw.get("genres", [])],
            original_language=lang,
            language_name=LANGUAGE_NAMES.get(lang, lang.upper() if lang else None),
            spoken_languages=[s.get("english_name") or s.get("name", "") for s in raw.get("spoken_languages", [])],
            countries=[c["name"] for c in raw.get("production_countries", [])]
            or list(raw.get("origin_country", [])),
            runtime_minutes=runtime or None,
            seasons=raw.get("number_of_seasons"),
            episodes=raw.get("number_of_episodes"),
            certification=self._certification(raw, movie),
            directors=directors,
            creators=creators,
            cast=[person(c, c.get("character")) for c in credits.get("cast", [])[:14]],
            crew=crew[:10],
            trailer=videos[0] if videos else None,
            videos=videos[:6],
            imdb_id=imdb_id,
            imdb_url=f"https://www.imdb.com/title/{imdb_id}/" if imdb_id else None,
            tmdb_url=f"https://www.themoviedb.org/{media_type}/{tmdb_id}",
            homepage=_safe_url(raw.get("homepage")),
            tmdb_rating=round(float(raw["vote_average"]), 1) if votes and raw.get("vote_average") else None,
            tmdb_votes=votes,
            similar=rel_cards("similar"),
            recommendations=rel_cards("recommendations"),
        )

    @staticmethod
    def _videos(raw: dict[str, Any]) -> list[Video]:
        rows = [v for v in (raw.get("videos") or {}).get("results", []) if v.get("site") == "YouTube" and v.get("key")]

        def rank(v: dict[str, Any]) -> tuple[int, int]:
            kind = {"Trailer": 0, "Teaser": 1}.get(v.get("type", ""), 2)
            return (kind, 0 if v.get("official") else 1)

        rows.sort(key=rank)
        return [
            Video(
                key=v["key"],
                name=v.get("name", ""),
                type=v.get("type", ""),
                official=bool(v.get("official")),
                url=f"https://www.youtube.com/watch?v={v['key']}",
                embed_url=f"https://www.youtube-nocookie.com/embed/{v['key']}",
            )
            for v in rows
        ]

    @staticmethod
    def _certification(raw: dict[str, Any], movie: bool) -> Certification | None:
        for region in ("IN", "US"):
            if movie:
                for entry in (raw.get("release_dates") or {}).get("results", []):
                    if entry.get("iso_3166_1") == region:
                        for rd in entry.get("release_dates", []):
                            if rd.get("certification"):
                                return Certification(region=region, value=rd["certification"])
            else:
                for entry in (raw.get("content_ratings") or {}).get("results", []):
                    if entry.get("iso_3166_1") == region and entry.get("rating"):
                        return Certification(region=region, value=entry["rating"])
        return None

    # ---------- ratings ----------
    async def ratings(self, media_type: str, tmdb_id: int) -> Ratings:
        raw = await self.raw(media_type, tmdb_id)
        notes: list[str] = []
        votes = int(raw.get("vote_count") or 0)
        tmdb = None
        if votes and raw.get("vote_average"):
            avg = float(raw["vote_average"])
            tmdb = RatingValue(
                source="tmdb", label="TMDB", score=avg * 10, display=f"{avg:.1f}/10",
                votes=votes, kind="audience", url=f"https://www.themoviedb.org/{media_type}/{tmdb_id}",
            )
        result = Ratings(tmdb=tmdb, fetched_at=_now())
        imdb_id = raw.get("imdb_id") or (raw.get("external_ids") or {}).get("imdb_id")
        if not imdb_id:
            notes.append("TMDB has no IMDb id for this title, so IMDb, Rotten Tomatoes and Metacritic scores are unavailable.")
        elif not self.omdb.configured:
            notes.append("IMDb, Rotten Tomatoes and Metacritic scores need an OMDb API key, which is not configured.")
        else:
            try:
                data = await self.omdb.by_imdb_id(imdb_id)
            except ApiError as exc:
                data = None
                notes.append(f"{exc.message} IMDb, Rotten Tomatoes and Metacritic scores are temporarily unavailable.")
            else:
                if data is None:
                    notes.append("OMDb has no record for this title.")
            if data:
                self._apply_omdb(result, data, imdb_id)
        if not any([result.imdb, result.rotten_tomatoes, result.metacritic]) and not notes:
            notes.append("No critic or IMDb scores are published for this title yet.")
        result.notes = notes
        return result

    @staticmethod
    def _apply_omdb(result: Ratings, data: dict[str, Any], imdb_id: str) -> None:
        def num(value: Any) -> float | None:
            try:
                return float(str(value).replace(",", ""))
            except ValueError:
                return None

        imdb = num(data.get("imdbRating"))
        if imdb is not None:
            votes = num(data.get("imdbVotes"))
            result.imdb = RatingValue(
                source="imdb", label="IMDb", score=imdb * 10, display=f"{imdb:.1f}/10",
                votes=int(votes) if votes else None, kind="audience",
                url=f"https://www.imdb.com/title/{imdb_id}/",
            )
        for row in data.get("Ratings", []):
            src, value = row.get("Source"), str(row.get("Value", ""))
            if src == "Rotten Tomatoes" and value.endswith("%") and num(value[:-1]) is not None:
                result.rotten_tomatoes = RatingValue(
                    source="rotten_tomatoes", label="Rotten Tomatoes", score=num(value[:-1]),
                    display=value, kind="critics",
                )
            elif src == "Metacritic" and "/" in value and num(value.split("/")[0]) is not None:
                result.metacritic = RatingValue(
                    source="metacritic", label="Metacritic", score=num(value.split("/")[0]),
                    display=value, kind="critics",
                )
        if result.metacritic is None and num(data.get("Metascore")) is not None:
            score = num(data["Metascore"])
            result.metacritic = RatingValue(
                source="metacritic", label="Metacritic", score=score, display=f"{int(score or 0)}/100", kind="critics"
            )

    # ---------- availability ----------
    async def availability(self, media_type: str, tmdb_id: int, region: str) -> Availability:
        raw = await self.raw(media_type, tmdb_id)
        warnings: list[str] = []
        sources: list[str] = []
        entries: dict[tuple[str, str], AvailabilityEntry] = {}
        lookups_ok = False
        justwatch_link: str | None = None

        # 0) Movie of the Night: official links per platform, including rent and buy
        if self.motn is not None and self.motn.configured:
            try:
                motn_entries = await self._motn_entries(media_type, tmdb_id, region)
                lookups_ok = True
                if motn_entries is not None:
                    sources.append("Movie of the Night")
                    for e in motn_entries:
                        entries.setdefault((provider_key(e.provider), e.type), e)
            except (ApiError, NotConfigured) as exc:
                warnings.append(f"{exc.message} Some direct links may be missing.")

        # 1) Watchmode: official deep links
        if self.watchmode.configured:
            try:
                wm_entries = await self._watchmode_entries(media_type, tmdb_id, region)
                lookups_ok = True
                if wm_entries is None:
                    warnings.append("Watchmode has no record of this title; showing TMDB/JustWatch data only.")
                else:
                    sources.append("Watchmode")
                    for e in wm_entries:
                        have = entries.get((provider_key(e.provider), e.type))
                        if have is None:
                            entries[(provider_key(e.provider), e.type)] = e
                            continue
                        have.logo = have.logo or e.logo
                        have.url = have.url or e.url
                        have.formats = list(dict.fromkeys([*have.formats, *e.formats]))
            except (ApiError, NotConfigured) as exc:
                warnings.append(f"{exc.message} Direct links are unavailable right now.")
        else:
            warnings.append("Direct watch links are not available for this title; the services listed come from TMDB/JustWatch.")

        # 2) TMDB (JustWatch data)
        region_data = ((raw.get("watch/providers") or {}).get("results") or {}).get(region)
        if self.tmdb.configured:
            lookups_ok = True
            if region_data:
                justwatch_link = _safe_url(region_data.get("link"))
                sources.append("JustWatch (via TMDB)")
                for kind, label in _TMDB_KIND.items():
                    for pr in region_data.get(kind, []):
                        name = canonical_provider(pr["provider_name"])
                        key = (provider_key(name), label)
                        entry = entries.get(key)
                        if entry:
                            if not entry.logo:
                                entry.logo = img(pr.get("logo_path"), "w92")
                            entry.provider_id = entry.provider_id or pr["provider_id"]
                            continue
                        entries[key] = AvailabilityEntry(
                            provider=name,
                            provider_id=pr["provider_id"],
                            logo=img(pr.get("logo_path"), "w92"),
                            type=label,  # type: ignore[arg-type]
                            note="with ads" if kind == "ads" else None,
                            source="justwatch",
                        )

        # 3) Logos: fill any platform TMDB did not list for this title from TMDB's region-wide provider list
        if self.tmdb.configured and any(not e.logo for e in entries.values()):
            logos = await self._logo_map(region)
            for e in entries.values():
                if not e.logo:
                    e.logo = logos.get(provider_key(e.provider))

        ordered = sorted(entries.values(), key=lambda e: (_KEY_ORDER[e.type], e.provider))
        movie = media_type == "movie"
        release = raw.get("release_date") if movie else raw.get("first_air_date")
        upcoming = raw.get("status") in _PENDING_STATUSES or (
            bool(release) and release > date.today().isoformat()
        )
        if ordered:
            status = "available"
        elif not lookups_ok:
            status = "unknown"
        elif upcoming:
            status = "coming_soon"
        elif movie and in_theatres(raw, region):
            status = "in_theatres"
        else:
            status = "not_available"
        return Availability(
            region=region,
            status=status,
            entries=ordered,
            fetched_at=_now(),
            sources=sources,
            justwatch_link=justwatch_link,
            warnings=warnings,
        )

    async def _logo_map(self, region: str) -> dict[str, str]:
        """provider_key -> logo URL for every platform TMDB knows in this region (cached 24h by the TMDB client)."""
        movie, tv = await asyncio.gather(
            self.catalog.providers("movie", region), self.catalog.providers("tv", region), return_exceptions=True
        )
        out: dict[str, str] = {}
        for res in (movie, tv):
            if isinstance(res, BaseException):
                continue
            for p in res:
                if p.logo:
                    out.setdefault(provider_key(canonical_provider(p.name)), p.logo)
        return out

    @staticmethod
    def _motn_langs(rows: Any) -> list[str]:
        """Language names from a Movie of the Night audios/subtitles list. Unknown shapes or codes give nothing."""
        out: list[str] = []
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict):
                continue
            loc = row.get("locale") if isinstance(row.get("locale"), dict) else row
            name = language_name(loc.get("language"))
            if name and name not in out:
                out.append(name)
        return out

    async def _motn_entries(self, media_type: str, tmdb_id: int, region: str) -> list[AvailabilityEntry] | None:
        assert self.motn is not None
        options = await self.motn.streaming_options(media_type, tmdb_id, region)
        if options is None:
            return None
        merged: dict[tuple[str, str], AvailabilityEntry] = {}
        prices: dict[tuple[str, str], tuple[float, str]] = {}
        for opt in options:
            kind = _MOTN_KIND.get(opt.get("type", ""))
            service = opt.get("service") or {}
            if not kind or not service.get("name"):
                continue
            name = canonical_provider(service["name"])
            key = (provider_key(name), kind)
            quality = str(opt["quality"]).upper() if opt.get("quality") else None
            entry = merged.get(key)
            if entry is None:
                addon = (opt.get("addon") or {}).get("name") if opt.get("type") == "addon" else None
                entry = merged[key] = AvailabilityEntry(
                    provider=name,
                    type=kind,  # type: ignore[arg-type]
                    note=f"via {addon}" if addon else None,
                    url=_safe_url(opt.get("link")),
                    source="motn",
                )
            elif not entry.url:
                entry.url = _safe_url(opt.get("link"))
            if quality and quality not in entry.formats:
                entry.formats.append(quality)
            for lang in self._motn_langs(opt.get("audios")):
                if lang not in entry.audio_languages:
                    entry.audio_languages.append(lang)
            for lang in self._motn_langs(opt.get("subtitles")):
                if lang not in entry.subtitle_languages:
                    entry.subtitle_languages.append(lang)
            price = opt.get("price") or {}
            if kind in ("rent", "buy") and price.get("formatted"):
                try:
                    amount = float(price.get("amount", "inf"))
                except (TypeError, ValueError):
                    amount = float("inf")
                if key not in prices or amount < prices[key][0]:
                    prices[key] = (amount, str(price["formatted"]))
        for key, (_, label) in prices.items():
            merged[key].note = f"from {label}"
        return list(merged.values())

    async def _watchmode_entries(self, media_type: str, tmdb_id: int, region: str) -> list[AvailabilityEntry] | None:
        wm_id = await self.watchmode.find_title_id(media_type, tmdb_id)
        if wm_id is None:
            return None
        rows, catalog = await asyncio.gather(
            self.watchmode.title_sources(wm_id, region), self.watchmode.source_catalog(region)
        )
        merged: dict[tuple[str, str], AvailabilityEntry] = {}
        for row in rows:
            kind = _WATCHMODE_KIND.get(row.get("type", ""))
            if not kind or (row.get("region") and row["region"].upper() != region):
                continue
            meta = catalog.get(int(row.get("source_id", 0)), {})
            name = canonical_provider(row.get("name") or meta.get("name") or "Unknown")
            key = (provider_key(name), kind)
            fmt = row.get("format")
            existing = merged.get(key)
            if existing:
                if fmt and fmt not in existing.formats:
                    existing.formats.append(fmt)
                if not existing.url:
                    existing.url = _safe_url(row.get("web_url"))
                continue
            merged[key] = AvailabilityEntry(
                provider=name,
                logo=_safe_url(meta.get("logo_100px")),
                type=kind,  # type: ignore[arg-type]
                formats=[fmt] if fmt else [],
                url=_safe_url(row.get("web_url")),
                source="watchmode",
            )
        return list(merged.values())

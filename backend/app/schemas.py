from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

MediaType = Literal["movie", "tv"]


class Genre(BaseModel):
    id: int
    name: str


class TitleCard(BaseModel):
    id: int
    media_type: MediaType
    title: str
    year: int | None = None
    release_date: str | None = None
    overview: str = ""
    poster: str | None = None
    backdrop: str | None = None
    tmdb_rating: float | None = None
    tmdb_votes: int = 0
    popularity: float = 0
    original_language: str | None = None
    language_name: str | None = None
    genre_ids: list[int] = []
    genres: list[str] = []
    imdb_rating: float | None = None  # only set when the request enriched results with OMDb


class ScheduleItem(TitleCard):
    platforms: list["Provider"] = []  # where it streams now in the region, filled for the "recent" list only
    release_on: str | None = None  # date this title reaches OTT (movies: TMDB digital release) or premieres (series)
    kind: Literal["digital", "premiere"] = "digital"


class ScheduleResponse(BaseModel):
    region: str
    coming: list[ScheduleItem] = []
    recent: list[ScheduleItem] = []
    errors: list[str] = []


class Section(BaseModel):
    items: list[TitleCard] = []
    error: str | None = None


class HomeResponse(BaseModel):
    region: str
    sections: dict[str, Section]


class BrowseResponse(BaseModel):
    results: list[TitleCard]
    page: int
    total_pages: int
    total_results: int
    exact_total: bool = True
    notes: list[str] = []


class Suggestion(BaseModel):
    id: int
    media_type: MediaType
    title: str
    year: int | None = None
    poster: str | None = None


class Person(BaseModel):
    id: int
    name: str
    role: str | None = None
    profile: str | None = None


class PersonHit(BaseModel):
    id: int
    name: str
    department: str | None = None
    profile: str | None = None
    known_for: list[str] = []


class Song(BaseModel):
    video_id: str
    title: str
    channel: str
    thumbnail: str | None = None
    embed_url: str


class Video(BaseModel):
    key: str
    name: str
    type: str
    official: bool = False
    url: str
    embed_url: str


class Certification(BaseModel):
    region: str
    value: str


class TitleDetail(BaseModel):
    id: int
    media_type: MediaType
    title: str
    original_title: str | None = None
    tagline: str | None = None
    year: int | None = None
    release_date: str | None = None
    status: str | None = None
    overview: str = ""
    poster: str | None = None
    backdrop: str | None = None
    genres: list[Genre] = []
    original_language: str | None = None
    language_name: str | None = None
    spoken_languages: list[str] = []
    countries: list[str] = []
    runtime_minutes: int | None = None
    seasons: int | None = None
    episodes: int | None = None
    certification: Certification | None = None
    directors: list[Person] = []
    creators: list[Person] = []
    cast: list[Person] = []
    crew: list[Person] = []
    trailer: Video | None = None
    videos: list[Video] = []
    imdb_id: str | None = None
    imdb_url: str | None = None
    tmdb_url: str
    homepage: str | None = None
    tmdb_rating: float | None = None
    tmdb_votes: int = 0
    similar: list[TitleCard] = []
    recommendations: list[TitleCard] = []


class RatingValue(BaseModel):
    source: str
    label: str
    score: float | None = None  # normalised to 0-100 for display bars
    display: str  # e.g. "8.8/10", "87%", "74/100"
    votes: int | None = None
    kind: Literal["audience", "critics"]
    url: str | None = None


class Ratings(BaseModel):
    imdb: RatingValue | None = None
    rotten_tomatoes: RatingValue | None = None
    metacritic: RatingValue | None = None
    tmdb: RatingValue | None = None
    notes: list[str] = []
    fetched_at: datetime


class AvailabilityEntry(BaseModel):
    provider: str
    provider_id: int | None = None
    logo: str | None = None
    type: Literal["stream", "free", "rent", "buy"]
    note: str | None = None
    formats: list[str] = []
    audio_languages: list[str] = []  # only what the source reports
    subtitle_languages: list[str] = []
    url: str | None = None  # official deep link (Watchmode only)
    source: Literal["motn", "watchmode", "justwatch"]


class Availability(BaseModel):
    region: str
    status: Literal["available", "coming_soon", "in_theatres", "not_available", "unknown"]
    entries: list[AvailabilityEntry] = []
    fetched_at: datetime
    sources: list[str] = []
    justwatch_link: str | None = None
    warnings: list[str] = []


class Provider(BaseModel):
    id: int
    name: str
    logo: str | None = None


class Country(BaseModel):
    code: str
    name: str


class Health(BaseModel):
    status: str = "ok"
    region: str
    integrations: dict[str, bool] = Field(default_factory=dict)


class PersonDetail(BaseModel):
    id: int
    name: str
    profile: str | None = None
    biography: str = ""
    known_for_department: str | None = None
    birthday: str | None = None
    deathday: str | None = None
    place_of_birth: str | None = None
    also_known_as: list[str] = []
    imdb_url: str | None = None
    tmdb_url: str
    known_for: list[TitleCard] = []
    filmography: list[TitleCard] = []

ScheduleItem.model_rebuild()
ScheduleResponse.model_rebuild()

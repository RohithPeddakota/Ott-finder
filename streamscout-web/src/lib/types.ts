export type MediaType = 'movie' | 'tv'
export interface TitleCardData {
id: number
media_type: MediaType
title: string
year: number | null
release_date: string | null
overview: string
poster: string | null
backdrop: string | null
tmdb_rating: number | null
tmdb_votes: number
popularity: number
original_language: string | null
language_name: string | null
genre_ids: number[]
genres: string[]
imdb_rating: number | null
}
export interface Section {
items: TitleCardData[]
error: string | null
}
export interface HomeResponse {
region: string
sections: Record<string, Section>
}
export interface BrowseResponse {
results: TitleCardData[]
page: number
total_pages: number
total_results: number
exact_total: boolean
notes: string[]
}
export interface Suggestion {
id: number
media_type: MediaType
title: string
year: number | null
poster: string | null
}
export interface Genre {
id: number
name: string
}
export interface Provider {
id: number
name: string
logo: string | null
}
export interface Country {
code: string
name: string
}
export interface Language {
code: string
name: string
}
export interface Person {
id: number
name: string
role: string | null
profile: string | null
}
export interface Video {
key: string
name: string
type: string
official: boolean
url: string
embed_url: string
}
export interface TitleDetail {
id: number
media_type: MediaType
title: string
original_title: string | null
tagline: string | null
year: number | null
release_date: string | null
status: string | null
overview: string
poster: string | null
backdrop: string | null
genres: Genre[]
original_language: string | null
language_name: string | null
spoken_languages: string[]
countries: string[]
runtime_minutes: number | null
seasons: number | null
episodes: number | null
certification: { region: string; value: string } | null
directors: Person[]
creators: Person[]
cast: Person[]
crew: Person[]
trailer: Video | null
videos: Video[]
imdb_id: string | null
imdb_url: string | null
tmdb_url: string
homepage: string | null
tmdb_rating: number | null
tmdb_votes: number
similar: TitleCardData[]
recommendations: TitleCardData[]
}
export interface RatingValue {
source: string
label: string
score: number | null
display: string
votes: number | null
kind: 'audience' | 'critics'
url: string | null
}
export interface Ratings {
imdb: RatingValue | null
rotten_tomatoes: RatingValue | null
metacritic: RatingValue | null
tmdb: RatingValue | null
notes: string[]
fetched_at: string
}
export interface AvailabilityEntry {
provider: string
provider_id: number | null
logo: string | null
type: 'stream' | 'free' | 'rent' | 'buy'
note: string | null
formats: string[]
audio_languages?: string[]
subtitle_languages?: string[]
url: string | null
source: 'motn' | 'watchmode' | 'justwatch'
}
export interface Availability {
region: string
status: 'available' | 'coming_soon' | 'in_theatres' | 'not_available' | 'unknown'
entries: AvailabilityEntry[]
fetched_at: string
sources: string[]
justwatch_link: string | null
warnings: string[]
}
export interface Health {
status: string
region: string
integrations: { tmdb: boolean; omdb: boolean; watchmode: boolean }
}
/** Minimal shape needed to render a poster card (also used for saved library items). */
export interface CardLike {
id: number
media_type: MediaType
title: string
year: number | null
poster: string | null
tmdb_rating?: number | null
imdb_rating?: number | null
genres?: string[]
}
export interface BrowseFilters {
q: string
type: 'all' | MediaType
genre: string
language: string
country: string
provider: string
availability: '' | 'stream' | 'free' | 'rent' | 'buy'
year_from: string
year_to: string
min_imdb: string
sort: string
page: number
}

export interface PersonDetail {
id: number
name: string
profile: string | null
biography: string
known_for_department: string | null
birthday: string | null
deathday: string | null
place_of_birth: string | null
also_known_as: string[]
imdb_url: string | null
tmdb_url: string
known_for: TitleCardData[]
filmography: TitleCardData[]
}

export interface ScheduleItem extends TitleCardData {
platforms?: { id: number; name: string; logo: string | null }[]
release_on: string | null
kind: 'digital' | 'premiere'
}
export interface ScheduleResponse {
region: string
coming: ScheduleItem[]
recent: ScheduleItem[]
errors: string[]
}


export interface PersonHit {
id: number
name: string
department: string | null
profile: string | null
known_for: string[]
}

export interface MusicItem {
kind: 'album' | 'track' | 'video'
id: string
name: string
artists: string
image: string | null
year: number | null
url: string
embed_url: string
}

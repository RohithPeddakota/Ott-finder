import type {
  PersonDetail,
  PersonHit,
  MusicItem,
Availability, BrowseFilters, BrowseResponse, Country, Genre, Health, HomeResponse,
  ScheduleResponse, Language,
Provider, Ratings, Suggestion, TitleCardData, TitleDetail,
} from './types'
import { API_BASE } from '../config'
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? API_BASE
interface YtSong {
video_id: string
title: string
channel: string
thumbnail: string | null
embed_url: string
}
const fromSong = (s: YtSong): MusicItem => ({
kind: 'video',
id: s.video_id,
name: s.title,
artists: s.channel,
image: s.thumbnail,
year: null,
url: `https://www.youtube.com/watch?v=${s.video_id}`,
embed_url: `${s.embed_url}?autoplay=1&rel=0&playsinline=1`,
})

export class ApiError extends Error {
constructor(
message: string,
public code: string,
public status: number,
public provider: string | null = null,
) {
super(message)
}
get isSetupProblem() {
return this.code.endsWith('_not_configured') || this.code === 'tmdb_auth'
}
}
type Params = Record<string, string | number | boolean | null | undefined>
async function request<T>(path: string, params: Params = {}, signal?: AbortSignal): Promise<T> {
const qs = new URLSearchParams()
for (const [k, v] of Object.entries(params)) {
if (v !== undefined && v !== null && v !== '' && v !== false) qs.set(k, String(v))
}
const query = qs.toString()
const url = `${BASE}${path}${query ? `?${query}` : ''}`
let res: Response
try {
res = await fetch(url, { signal })
} catch (err) {
if ((err as Error).name === 'AbortError') throw err
throw new ApiError("Can't reach the StreamScout server. Check your connection and try again.", 'network', 0)
}
if (!res.ok) {
let body: { error?: { code?: string; message?: string; provider?: string | null } } = {}
try {
body = await res.json()
} catch {
/* non-JSON error body */
}
throw new ApiError(
body.error?.message ?? `Request failed (${res.status}).`,
body.error?.code ?? 'http_error',
res.status,
body.error?.provider ?? null,
)
}
return res.json() as Promise<T>
}
const AVAILABILITY_TO_MONETIZATION: Record<string, string> = {
stream: 'flatrate',
free: 'free,ads',
rent: 'rent',
buy: 'buy',
}
export const api = {
health: () => request<Health>('/health'),
home: (region: string) => request<HomeResponse>('/home', { region }),
latest: (lang: string, region: string) => request<TitleCardData[]>(`/latest/${lang}`, { region }),
schedule: (region: string) => request<ScheduleResponse>('/schedule', { region }),
genres: (type: string) => request<Genre[]>('/genres', { type }),
byGenre: (type: string, genre: number, region: string) =>
request<TitleCardData[]>('/discover/genre', { type, genre, region }),
providers: (type: string, region: string) => request<Provider[]>('/providers', { type, region }),
countries: () => request<Country[]>('/countries'),
languages: () => request<Language[]>('/languages'),
suggest: (q: string, signal?: AbortSignal) => request<Suggestion[]>('/search/suggest', { q }, signal),
browse: (f: BrowseFilters, region: string) =>
request<BrowseResponse>('/browse', {
q: f.q.trim(),
type: f.type,
genre: f.genre,
language: f.language,
country: f.country,
provider: f.provider,
monetization: f.provider && f.availability ? AVAILABILITY_TO_MONETIZATION[f.availability] : undefined,
year_from: f.year_from,
year_to: f.year_to,
min_imdb: f.min_imdb,
sort: f.sort,
page: f.page,
region,
}),
songSearch: async (q: string): Promise<MusicItem[]> => (await request<YtSong[]>(`/music/songs?q=${encodeURIComponent(q)}`)).map(fromSong),
movieSongs: async (title: string, year: number | null): Promise<MusicItem[]> =>
(await request<YtSong[]>(`/music/movie-songs?title=${encodeURIComponent(title)}${year ? `&year=${year}` : ''}`)).map(fromSong),
musicSearch: (q: string) => request<MusicItem[]>(`/music/search?q=${encodeURIComponent(q)}`),
musicNew: () => request<MusicItem[]>('/music/new'),
musicMovie: (title: string, year: number | null) => request<MusicItem[]>(`/music/movie?title=${encodeURIComponent(title)}${year ? `&year=${year}` : ''}`),
searchPeople: (q: string) => request<PersonHit[]>(`/people/search?q=${encodeURIComponent(q)}`),
popularPeople: () => request<PersonHit[]>('/people/popular'),
person: (id: number) => request<PersonDetail>(`/people/${id}`),
channelLogos: (names: string[]) => request<Record<string, string | null>>(`/channel-logos?names=${encodeURIComponent(names.join(','))}`),
title: (type: string, id: number) => request<TitleDetail>(`/titles/${type}/${id}`),
ratings: (type: string, id: number) => request<Ratings>(`/titles/${type}/${id}/ratings`),
availability: (type: string, id: number, region: string) =>
request<Availability>(`/titles/${type}/${id}/availability`, { region }),
recommendations: (seeds: string[], exclude: string[]) =>
request<TitleCardData[]>('/recommendations', { seeds: seeds.join(','), exclude: exclude.join(',') }),
}

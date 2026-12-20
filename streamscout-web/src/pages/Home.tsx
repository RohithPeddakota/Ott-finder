import { useQuery } from '@tanstack/react-query'
import { Info, Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { Row } from '../components/Row'
import { SearchBar } from '../components/SearchBar'
import { TasteRows } from '../components/TasteRows'
import { useLibrary } from '../context/LibraryContext'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import type { TitleCardData } from '../lib/types'
import { cn, titlePath } from '../lib/utils'
const GENRE_PICKS: Record<'movie' | 'tv', string[]> = {
movie: ['Action', 'Comedy', 'Drama', 'Thriller', 'Romance', 'Science Fiction', 'Horror', 'Animation', 'Crime', 'Family'],
tv: ['Action & Adventure', 'Comedy', 'Drama', 'Crime', 'Mystery', 'Sci-Fi & Fantasy', 'Animation', 'Family', 'Reality'],
}
function Hero({ items }: { items: TitleCardData[] }) {
const count = items.length
const [s, setS] = useState({ i: 0, prev: -1 })
useEffect(() => {
if (count < 2) return
const t = window.setInterval(() => setS((st) => ({ i: (st.i + 1) % count, prev: st.i })), 7000)
return () => window.clearInterval(t)
}, [count])
useEffect(() => {
const t = window.setTimeout(() => setS((st) => (st.prev === -1 ? st : { ...st, prev: -1 })), 1400)
return () => window.clearTimeout(t)
}, [s.i])
const item: TitleCardData | undefined = items[s.i]
const previous: TitleCardData | undefined = s.prev >= 0 ? items[s.prev] : undefined
return (
<section className="relative isolate overflow-hidden border-b border-line">
{previous?.backdrop && (
<img key={`p-${previous.id}`} src={previous.backdrop} alt="" className="absolute inset-0 -z-30 h-full w-full scale-[1.12] object-cover" />
)}
{item?.backdrop && (
<img key={`c-${item.id}`} src={item.backdrop} alt="" className="absolute inset-0 -z-20 h-full w-full animate-hero-in object-cover" fetchPriority="high" />
)}
<div className="absolute inset-0 -z-10 bg-bg/50" />
<div className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/80 to-bg/30" />
<div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/50 to-transparent" />
<div className="mx-auto max-w-7xl px-4 pb-10 pt-12 sm:px-6 sm:pb-14 sm:pt-20">
<h1 className="max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
Search it. Rate it. <span className="text-accent">Find where to watch it.</span>
</h1>
<p className="mt-3 max-w-xl text-sm text-muted sm:text-base">
Every movie and web series, with real IMDb, Rotten Tomatoes &amp; Metacritic scores and live OTT availability across Netflix, Prime Video, JioHotstar, ZEE5, SonyLIV, Aha and more.
</p>
<div className="mt-6 max-w-2xl">
<SearchBar large />
</div>
{item && (
<div key={item.id} className="glass mt-8 max-w-xl animate-fade-up rounded-2xl p-4">
<p className="text-xs font-semibold uppercase tracking-wide text-accent">Trending today</p>
<h2 className="mt-1 text-xl font-bold">
{item.title} {item.year && <span className="font-medium text-muted">({item.year})</span>}
</h2>
<p className="mt-1 line-clamp-2 text-sm text-muted">{item.overview}</p>
<div className="mt-3 flex flex-wrap items-center gap-2">
<Link to={titlePath(item.media_type, item.id)} className="btn-primary">
<Play className="h-4 w-4 fill-current" aria-hidden /> Where to watch
</Link>
<Link to={titlePath(item.media_type, item.id)} className="btn-ghost">
<Info className="h-4 w-4" aria-hidden /> Details
</Link>
{count > 1 && (
<div className="ml-auto flex items-center gap-1.5" role="group" aria-label="Featured titles">
{items.map((it, n) => (
<button
key={it.id}
type="button"
aria-label={`Show ${it.title}`}
aria-current={n === s.i}
onClick={() => setS((st) => ({ i: n, prev: st.i }))}
className={cn('h-2 rounded-full transition-all duration-500', n === s.i ? 'w-6 bg-accent' : 'w-2 bg-fg/30 hover:bg-fg/60')}
/>
))}
</div>
)}
</div>
</div>
)}
</div>
</section>
)
}
function Personalized() {
const lib = useLibrary()
const seeds = useMemo(() => {
const ordered = [...lib.list('favourite'), ...lib.list('watchlist'), ...lib.list('recent')]
const seen = new Set<string>()
const out: string[] = []
for (const i of ordered) {
const key = `${i.media_type}:${i.id}`
if (!seen.has(key)) {
seen.add(key)
out.push(key)
}
if (out.length === 5) break
}
return out
}, [lib])
const exclude = lib.items.slice(0, 100).map((i) => `${i.media_type}:${i.id}`)
const q = useQuery({
queryKey: ['recommendations', seeds],
queryFn: () => api.recommendations(seeds, exclude),
enabled: lib.ready && seeds.length > 0,
staleTime: 10 * 60_000,
})
if (!lib.ready || seeds.length === 0) return null
return (
<Row
title="Recommended for you"
subtitle="Based on titles you saved or viewed"
items={q.data}
loading={q.isPending}
error={q.isError ? q.error : undefined}
onRetry={() => void q.refetch()}
/>
)
}
function GenreRow({ region }: { region: string }) {
const [type, setType] = useState<'movie' | 'tv'>('movie')
const [selected, setSelected] = useState<number | null>(null)
const genres = useQuery({ queryKey: ['genres', type], queryFn: () => api.genres(type), staleTime: 24 * 3600_000 })
const picks = useMemo(() => {
const all = genres.data ?? []
const wanted = GENRE_PICKS[type]
const chosen = all.filter((g) => wanted.includes(g.name))
return (chosen.length ? chosen : all.slice(0, 8)).sort((a, b) => wanted.indexOf(a.name) - wanted.indexOf(b.name))
}, [genres.data, type])
const current = picks.find((g) => g.id === selected)?.id ?? picks[0]?.id
const items = useQuery({
queryKey: ['by-genre', type, current, region],
queryFn: () => api.byGenre(type, current!, region),
enabled: current != null,
staleTime: 10 * 60_000,
})
return (
<section aria-label="Browse by genre" className="space-y-4">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
<span className="h-5 w-1 rounded-full bg-accent" aria-hidden />
Recommended by genre
</h2>
<div className="flex gap-1 rounded-full border border-line bg-surface p-1" role="group" aria-label="Movies or series">
{(['movie', 'tv'] as const).map((t) => (
<button
key={t}
type="button"
aria-pressed={type === t}
onClick={() => {
setType(t)
setSelected(null)
}}
className={cn('rounded-full px-3 py-1 text-xs font-semibold', type === t ? 'bg-accent text-accent-fg' : 'text-muted')}
>
{t === 'movie' ? 'Movies' : 'Series'}
</button>
))}
</div>
</div>
<div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
{picks.map((g) => (
<button key={g.id} type="button" aria-pressed={g.id === current} onClick={() => setSelected(g.id)} className={cn('chip shrink-0 !px-4 !py-1.5 text-sm', g.id === current && 'chip-active')}>
{g.name}
</button>
))}
{current != null && (
<Link to={`/browse?type=${type}&genre=${current}`} className="chip shrink-0 !border-accent/60 !px-4 !py-1.5 text-sm text-accent">
See all &rarr;
</Link>
)}
</div>
<Row
title=""
items={items.data}
loading={genres.isPending || items.isPending}
error={genres.isError ? genres.error : items.isError ? items.error : undefined}
onRetry={() => void (genres.isError ? genres.refetch() : items.refetch())}
/>
</section>
)
}
function Spotlight({ region }: { region: string }) {
const q = useQuery({ queryKey: ['spotlight', region], queryFn: () => api.spotlight(region), staleTime: 15 * 60_000 })
const rows = [
{ title: 'Vijay: latest movies', items: q.data?.vijay },
{ title: 'Rajinikanth: latest movies', items: q.data?.rajinikanth },
{ title: 'Latest Telugu movies', subtitle: 'Released in the last 4 months', items: q.data?.telugu, viewAllHref: '/browse?type=movie&language=te&sort=newest' },
]
return (
<>
{rows.map((r) => (
<Row key={r.title} title={r.title} subtitle={r.subtitle} viewAllHref={r.viewAllHref} items={r.items} loading={q.isPending} error={q.isError ? q.error : undefined} onRetry={() => void q.refetch()} />
))}
</>
)
}

export default function Home() {
const { region } = useRegion()
const home = useQuery({ queryKey: ['home', region], queryFn: () => api.home(region), staleTime: 5 * 60_000 })
const s = home.data?.sections
const loading = home.isPending
const featured = (s?.trending_movies.items ?? []).filter((m) => m.backdrop).slice(0, 5)
const common = (key: string) => ({
items: s?.[key]?.items,
loading,
error: s?.[key]?.error ? new Error(s[key].error ?? '') : undefined,
onRetry: () => void home.refetch(),
})
return (
<>
<Hero items={featured} />
<div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
{home.isError ? (
<ErrorState error={home.error} onRetry={() => void home.refetch()} />
) : (
<>
<Row title="Trending Movies" viewAllHref="/browse?type=movie&sort=popularity" {...common('trending_movies')} />
<Row title="Trending Web Series" viewAllHref="/browse?type=tv&sort=popularity" {...common('trending_series')} />
<Spotlight region={region} />
<Row title="Popular on OTT Today" subtitle={`Most-watched titles streaming in ${region}`} {...common('popular_on_ott')} />
<Personalized />
<TasteRows />
<Row title="Top Rated Movies" viewAllHref="/browse?type=movie&sort=rating" {...common('top_rated_movies')} />
<Row title="Top Rated Series" viewAllHref="/browse?type=tv&sort=rating" {...common('top_rated_series')} />
<Row title="Recently Released Movies" subtitle="Released in the last 60 days" viewAllHref="/browse?type=movie&sort=newest" {...common('recent_movies')} />
<Row title="Upcoming Movies" {...common('upcoming_movies')} />
<GenreRow region={region} />
</>
)}
</div>
</>
)
}

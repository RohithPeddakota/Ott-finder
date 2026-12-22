import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { Row } from '../components/Row'
import { TasteRows } from '../components/TasteRows'
import { useTaste } from '../context/TasteContext'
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
const [i, setI] = useState(0)
const [paused, setPaused] = useState(false)
// The slow zoom on the active picture starts one frame after the first paint, so the first slide zooms too.
const [zoomReady, setZoomReady] = useState(false)
const hasItems = items.length > 0
useEffect(() => {
if (!hasItems) return
const id = requestAnimationFrame(() => requestAnimationFrame(() => setZoomReady(true)))
return () => cancelAnimationFrame(id)
}, [hasItems])
const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
const suppressClick = useRef(false)
const go = useCallback((n: number) => setI((cur) => (count ? (((n === Infinity ? cur + 1 : n === -Infinity ? cur - 1 : n) % count) + count) % count : 0)), [count])
useEffect(() => {
if (count < 2 || paused || document.documentElement.dataset.motion === 'off') return
const t = window.setInterval(() => go(Infinity), 7000)
return () => window.clearInterval(t)
}, [count, paused, go, i])
const item: TitleCardData | undefined = items[i]
if (!item) return <div className="skeleton h-[26rem] w-full !rounded-none sm:h-[34rem]" aria-hidden />
return (
<section
className="relative isolate select-none overflow-hidden border-b border-line"
aria-roledescription="carousel"
aria-label="Featured titles"
style={{ touchAction: 'pan-y' }}
onMouseEnter={() => setPaused(true)}
onMouseLeave={() => setPaused(false)}
onPointerDown={(e) => {
drag.current = { x: e.clientX, y: e.clientY, moved: false }
setPaused(true)
}}
onPointerUp={(e) => {
const d = drag.current
drag.current = null
setPaused(false)
if (!d) return
const dx = e.clientX - d.x
const dy = e.clientY - d.y
if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
d.moved = true
drag.current = null
suppressClick.current = true
go(dx < 0 ? Infinity : -Infinity)
}
}}
onPointerCancel={() => {
drag.current = null
setPaused(false)
}}
onClickCapture={(e) => {
if (suppressClick.current) {
e.preventDefault()
e.stopPropagation()
suppressClick.current = false
}
}}
onKeyDown={(e) => {
if (e.key === 'ArrowRight') go(Infinity)
if (e.key === 'ArrowLeft') go(-Infinity)
}}
>
<h1 className="sr-only">StreamScout: find where to watch any movie or web series</h1>
<div className="absolute inset-0 -z-20">
{items.map((it, n) => (
<img
key={`${it.media_type}-${it.id}`}
src={it.backdrop ?? ''}
alt=""
draggable={false}
loading={n === 0 ? 'eager' : 'lazy'}
fetchPriority={n === 0 ? 'high' : 'auto'}
className={cn(
'absolute inset-0 h-full w-full object-cover object-top will-change-transform',
n === i
? cn('opacity-100 [transition:opacity_1600ms_ease-in-out,transform_11000ms_cubic-bezier(.25,.6,.3,1)]', zoomReady ? 'scale-[1.12]' : 'scale-100')
: 'scale-100 opacity-0 [transition:opacity_1600ms_ease-in-out,transform_0s_linear_1600ms]',
)}
aria-hidden
/>
))}
</div>
<div className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
<div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/60 to-transparent sm:via-bg/40" />
<div className="mx-auto flex min-h-[26rem] max-w-7xl flex-col justify-end px-4 pb-10 pt-24 sm:min-h-[34rem] sm:px-20 sm:pb-14">
<div key={`${item.media_type}-${item.id}`} className="max-w-xl animate-row-in">
<p className="text-xs font-semibold uppercase tracking-wide text-accent">{item.media_type === 'tv' ? 'Trending web series' : 'Trending movie'}</p>
<h2 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">{item.title}</h2>
<p className="mt-1 text-sm font-medium text-muted">{[item.year, item.media_type === 'tv' ? 'Series' : 'Movie'].filter(Boolean).join(' · ')}</p>
<p className="mt-3 line-clamp-3 text-sm text-fg/85 sm:text-base">{item.overview}</p>
<div className="mt-5 flex flex-wrap items-center gap-2">
<Link to={titlePath(item.media_type, item.id)} className="btn-primary !px-5 !py-2.5">
<Play className="h-4 w-4 fill-current" aria-hidden /> Where to watch
</Link>
<Link to={titlePath(item.media_type, item.id)} className="btn-ghost !px-5 !py-2.5">
<Info className="h-4 w-4" aria-hidden /> Details
</Link>
</div>
</div>
{count > 1 && (
<div className="mt-6 flex items-center gap-1.5" role="group" aria-label="Choose a featured title">
{items.map((it, n) => (
<button key={`${it.media_type}-${it.id}`} type="button" aria-label={`Show ${it.title}`} aria-current={n === i} onClick={() => go(n)} className={cn('h-1.5 rounded-full transition-all duration-500', n === i ? 'w-8 bg-accent' : 'w-4 bg-fg/30 hover:bg-fg/60')} />
))}
</div>
)}
</div>
{count > 1 && (
<div className="pointer-events-none absolute bottom-6 right-4 flex gap-2 sm:inset-x-4 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:justify-between">
<button type="button" onClick={() => go(-Infinity)} className="glass pointer-events-auto grid h-10 w-10 place-items-center rounded-full shadow-lg transition hover:scale-105 sm:h-12 sm:w-12" aria-label="Previous featured title">
<ChevronLeft className="h-6 w-6" aria-hidden />
</button>
<button type="button" onClick={() => go(Infinity)} className="glass pointer-events-auto grid h-10 w-10 place-items-center rounded-full shadow-lg transition hover:scale-105 sm:h-12 sm:w-12" aria-label="Next featured title">
<ChevronRight className="h-6 w-6" aria-hidden />
</button>
</div>
)}
</section>
)
}
// One row per favourite actor or actress the person picked, built from TMDB's own "known for" list.
function PersonRow({ id, name }: { id: number; name: string }) {
const q = useQuery({ queryKey: ['person', id], queryFn: () => api.person(id), staleTime: 30 * 60_000, retry: 1 })
const items = (q.data?.known_for?.length ? q.data.known_for : q.data?.filmography ?? []).slice(0, 20)
if (q.isSuccess && items.length === 0) return null
return (
<Row
title={`Because you like ${name}`}
viewAllHref={`/person/${id}`}
items={items}
loading={q.isPending}
error={q.isError ? q.error : undefined}
onRetry={() => void q.refetch()}
/>
)
}
function FavouritePeopleRows() {
const { people } = useTaste()
return <>{people.slice(0, 4).map((p) => <PersonRow key={p.id} id={p.id} name={p.name} />)}</>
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
// Latest movies per language, in this order (matches the API's list). Each row loads only when it nears the screen.
const LANG_ROWS = [
['te', 'Telugu'], ['ta', 'Tamil'], ['hi', 'Hindi'], ['ml', 'Malayalam'], ['en', 'English'],
['kn', 'Kannada'], ['bn', 'Bengali'], ['mr', 'Marathi'], ['pa', 'Punjabi'], ['ko', 'Korean'], ['ja', 'Japanese'],
] as const
function LanguageRow({ code, name, region }: { code: string; name: string; region: string }) {
const holder = useRef<HTMLDivElement>(null)
const [near, setNear] = useState(typeof IntersectionObserver === 'undefined')
useEffect(() => {
const el = holder.current
if (!el || near) return
const io = new IntersectionObserver(([e]) => {
if (e?.isIntersecting) {
setNear(true)
io.disconnect()
}
}, { rootMargin: '400px 0px' })
io.observe(el)
return () => io.disconnect()
}, [near])
const q = useQuery({ queryKey: ['latest', code, region], queryFn: () => api.latest(code, region), enabled: near, staleTime: 5 * 60_000, refetchOnMount: 'always' })
// A language with nothing released lately simply has no row.
if (q.isSuccess && q.data.length === 0) return null
return (
<div ref={holder}>
<Row
title={`Latest ${name} movies`}
subtitle="Released in the last 90 days"
viewAllHref={`/browse?type=movie&language=${code}&sort=newest`}
items={q.data}
loading={!near || q.isPending}
error={q.isError ? q.error : undefined}
onRetry={() => void q.refetch()}
/>
</div>
)
}

export default function Home() {
const { region } = useRegion()
const taste = useTaste()
const home = useQuery({ queryKey: ['home', region], queryFn: () => api.home(region), staleTime: 60_000, refetchOnMount: 'always', refetchOnWindowFocus: true })
const s = home.data?.sections
const loading = home.isPending
const withArt = (l?: TitleCardData[]) => (l ?? []).filter((m) => m.backdrop)
const movies = withArt(s?.trending_movies.items)
const series = withArt(s?.trending_series?.items)
const featured = [movies[0], series[0], movies[1], series[1], movies[2], series[2], movies[3]].filter((x): x is TitleCardData => !!x)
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
<Row large title="Trending Movies" viewAllHref="/browse?type=movie&sort=popularity" {...common('trending_movies')} />
<Row large title="Trending Web Series" viewAllHref="/browse?type=tv&sort=popularity" {...common('trending_series')} />
<Row title="Popular on OTT Today" subtitle={`Most-watched titles streaming in ${region}`} {...common('popular_on_ott')} />
<FavouritePeopleRows />
{[...LANG_ROWS].sort((a, b) => Number(taste.languages.includes(b[0])) - Number(taste.languages.includes(a[0]))).map(([code, name]) => (
<LanguageRow key={code} code={code} name={name} region={region} />
))}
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

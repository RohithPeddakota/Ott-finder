import { useQuery } from '@tanstack/react-query'
import { Flame, Loader2, Mic, Search, TrendingUp, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRegion } from '../context/RegionContext'
import { useDebounce } from '../hooks/useDebounce'
import { VOICE_LANGS, useVoiceSearch } from '../hooks/useVoiceSearch'
import { logSearch, useTrendingSearches } from '../hooks/useTrendingSearches'
import { api } from '../lib/api'
import { cn, titlePath } from '../lib/utils'
import { Poster } from './Poster'
interface Option {
key: string
label: string
sub?: string
poster?: string | null
avatar?: string | null // set for people: shown as a round photo
href: string
term?: string
}
export function SearchBar({ large = false, className, autoFocus = false }: { large?: boolean; className?: string; autoFocus?: boolean }) {
const navigate = useNavigate()
const { region } = useRegion()
const id = useId()
const rootRef = useRef<HTMLDivElement>(null)
const inputRef = useRef<HTMLInputElement>(null)
const [value, setValue] = useState('')
const [open, setOpen] = useState(false)
const [active, setActive] = useState(-1)
const voice = useVoiceSearch((text) => {
setValue(text)
setActive(-1)
setOpen(true)
})
const q = useDebounce(value.trim(), 250)
const typed = q.length >= 2
const suggestions = useQuery({
queryKey: ['suggest', q],
queryFn: ({ signal }) => api.suggest(q, signal),
enabled: typed && open,
staleTime: 5 * 60_000,
})
// Actors and actresses matching the same words. Failing quietly: the title suggestions are the main result.
const people = useQuery({
queryKey: ['people', q],
queryFn: () => api.searchPeople(q),
enabled: typed && open,
staleTime: 10 * 60_000,
retry: false,
})
const trending = useTrendingSearches()
// Fallback when no one has searched yet (or accounts are disabled): TMDB's trending titles, labelled as such.
const home = useQuery({ queryKey: ['home', region], queryFn: () => api.home(region), enabled: open && !typed, staleTime: 5 * 60_000 })
const showTrendingTerms = (trending.data?.length ?? 0) > 0
const options: Option[] = useMemo(() => {
if (typed) {
const titles: Option[] = (suggestions.data ?? []).map((s) => ({
key: `${s.media_type}-${s.id}`,
label: s.title,
sub: `${s.year ?? 'TBA'} · ${s.media_type === 'tv' ? 'Series' : 'Movie'}`,
poster: s.poster,
href: titlePath(s.media_type, s.id),
}))
const folks: Option[] = (people.data ?? []).slice(0, 3).map((x) => ({
key: `person-${x.id}`,
label: x.name,
sub: x.known_for.length ? `${x.department === 'Acting' ? 'Actor' : (x.department ?? 'Person')} · ${x.known_for.slice(0, 2).join(', ')}` : (x.department ?? 'Person'),
avatar: x.profile ?? '',
href: `/person/${x.id}`,
}))
return [...titles, ...folks]
}
if (showTrendingTerms) {
return (trending.data ?? []).map((t) => ({ key: t, label: t, href: `/browse?q=${encodeURIComponent(t)}`, term: t }))
}
return (home.data?.sections.trending_movies?.items ?? []).slice(0, 6).map((m) => ({
key: `${m.media_type}-${m.id}`,
label: m.title,
sub: `${m.year ?? 'TBA'} · Movie`,
poster: m.poster,
href: titlePath(m.media_type, m.id),
}))
}, [typed, suggestions.data, people.data, showTrendingTerms, trending.data, home.data])
useEffect(() => {
setActive(-1)
}, [q, open])
useEffect(() => {
const onDown = (e: MouseEvent) => {
if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
}
document.addEventListener('mousedown', onDown)
return () => document.removeEventListener('mousedown', onDown)
}, [])
function go(href: string, term?: string) {
setOpen(false)
if (term) logSearch(term)
navigate(href)
}
function submit() {
const term = value.trim()
if (active >= 0 && options[active]) {
const o = options[active]
go(o.href, o.term)
} else if (term) {
go(`/browse?q=${encodeURIComponent(term)}`, term)
}
}
function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
if (e.key === 'ArrowDown') {
e.preventDefault()
setOpen(true)
setActive((a) => Math.min(a + 1, options.length - 1))
} else if (e.key === 'ArrowUp') {
e.preventDefault()
setActive((a) => Math.max(a - 1, -1))
} else if (e.key === 'Enter') {
e.preventDefault()
submit()
} else if (e.key === 'Escape') {
setOpen(false)
}
}
const loading = typed && (suggestions.isFetching || people.isFetching)
const listId = `${id}-list`
return (
<div ref={rootRef} className={cn('relative w-full', className)}>
<div
className={cn(
'glass flex items-center gap-2 rounded-full px-4 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30',
large ? 'h-14' : 'h-10',
)}
>
<Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
<input
ref={inputRef}
autoFocus={autoFocus}
role="combobox"
aria-expanded={open}
aria-controls={listId}
aria-autocomplete="list"
aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
aria-label="Search movies, web series and actors"
value={value}
onChange={(e) => {
setValue(e.target.value)
setOpen(true)
}}
onFocus={() => setOpen(true)}
onKeyDown={onKeyDown}
placeholder="Search movies, series & actors…"
className={cn('min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted', large ? 'text-base' : 'text-sm')}
autoComplete="off"
enterKeyHint="search"
/>
{loading && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Searching" />}
{value && (
<button
type="button"
onClick={() => {
setValue('')
setActive(-1)
inputRef.current?.focus()
}}
className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface2 text-muted transition hover:text-fg active:scale-90"
aria-label="Clear search"
>
<X className="h-3.5 w-3.5" aria-hidden />
</button>
)}
{voice.supported && (
<>
<select
value={voice.lang.code}
onChange={(e) => voice.setLang(e.target.value)}
aria-label="Voice search language"
className="hidden h-7 max-w-[5.5rem] shrink-0 cursor-pointer rounded-full bg-transparent px-1 text-[11px] font-semibold text-muted outline-none transition hover:text-fg focus-visible:ring-2 focus-visible:ring-accent sm:block"
>
{VOICE_LANGS.map((l) => (
<option key={l.code} value={l.code} className="bg-surface text-fg">
{l.native}
</option>
))}
</select>
<button
type="button"
onClick={voice.toggle}
aria-pressed={voice.listening}
aria-label={voice.listening ? 'Stop voice search' : `Search by voice in ${voice.lang.label}`}
className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full transition active:scale-90', voice.listening ? 'animate-pulse bg-red-500 text-white' : 'bg-surface2 text-muted hover:text-fg')}
>
<Mic className="h-4 w-4" aria-hidden />
</button>
</>
)}
{large && (
<button type="button" onClick={submit} className="btn-primary -mr-2 hidden sm:inline-flex">
Search
</button>
)}
</div>
<p className="sr-only" role="status" aria-live="polite">{voice.listening ? 'Listening' : ''}</p>
{(voice.listening || voice.message) && (
<p role={voice.message ? 'alert' : undefined} className="absolute left-0 right-0 top-full z-50 mt-2 rounded-2xl glass px-4 py-2 text-sm">
{voice.listening ? `Listening in ${voice.lang.label}… speak now.` : voice.message}
</p>
)}
{open && !voice.listening && !voice.message && (
<div id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] animate-pop overflow-y-auto rounded-2xl glass p-2 [backdrop-filter:blur(26px)_saturate(180%)]">
{!typed && (
<p className="flex items-center gap-1.5 px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted">
{showTrendingTerms ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <Flame className="h-3.5 w-3.5" aria-hidden />}
{showTrendingTerms ? 'Trending searches' : 'Trending now'}
</p>
)}
{typed && suggestions.isError && <p className="px-3 py-3 text-sm text-muted">Couldn&apos;t load suggestions. Press Enter to search anyway.</p>}
{typed && !suggestions.isFetching && !people.isFetching && !suggestions.isError && options.length === 0 && (
<p className="px-3 py-3 text-sm text-muted">No matches for &ldquo;{q}&rdquo;.</p>
)}
{options.map((o, i) => (
<button
key={o.key}
id={`${id}-opt-${i}`}
role="option"
aria-selected={i === active}
type="button"
onMouseEnter={() => setActive(i)}
onClick={() => go(o.href, o.term)}
className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition', i === active ? 'bg-surface2' : 'hover:bg-surface2')}
>
{o.avatar !== undefined ? (
o.avatar ? (
<img src={o.avatar} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-full border border-line object-cover" />
) : (
<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface2 text-xs font-bold text-muted">{o.label.slice(0, 1)}</span>
)
) : o.poster !== undefined ? (
<Poster src={o.poster} alt={o.label} className="w-9 shrink-0" rounded="rounded-md" />
) : (
<span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-surface2 text-muted">
<Search className="h-4 w-4" aria-hidden />
</span>
)}
<span className="min-w-0">
<span className="line-clamp-1 text-sm font-semibold">{o.label}</span>
{o.sub && <span className="block text-xs text-muted">{o.sub}</span>}
</span>
</button>
))}
{typed && (
<button type="button" onClick={submit} className="mt-1 w-full rounded-xl border-t border-line px-3 py-2.5 text-left text-sm font-semibold text-accent hover:bg-surface2">
See all results for &ldquo;{value.trim()}&rdquo; &rarr;
</button>
)}
</div>
)}
</div>
)
}

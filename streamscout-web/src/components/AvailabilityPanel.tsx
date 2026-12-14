import { useQuery } from '@tanstack/react-query'
import { CalendarClock, ExternalLink, Info, Play, SearchX, Tv2 } from 'lucide-react'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import type { AvailabilityEntry, MediaType } from '../lib/types'
import { cn, formatDateTime, safeHref } from '../lib/utils'
import { ErrorState } from './ErrorState'
const FALLBACK_REGIONS = [
{ code: 'IN', name: 'India' },
{ code: 'US', name: 'United States' },
{ code: 'GB', name: 'United Kingdom' },
{ code: 'AE', name: 'United Arab Emirates' },
{ code: 'CA', name: 'Canada' },
{ code: 'AU', name: 'Australia' },
]
const GROUPS: Array<{ type: AvailabilityEntry['type']; title: string; hint: string }> = [
{ type: 'stream', title: 'Streaming', hint: 'Included with a subscription' },
{ type: 'free', title: 'Free', hint: 'No subscription needed (may include ads)' },
{ type: 'rent', title: 'Rent', hint: 'Pay per title, temporary access' },
{ type: 'buy', title: 'Buy', hint: 'Pay once, keep it' },
]
const ALIASES: Record<string, string> = {
amazonprimevideo: 'primevideo', amazonvideo: 'primevideo', primevideo: 'primevideo',
jiohotstar: 'hotstar', disneyplushotstar: 'hotstar', disneyhotstar: 'hotstar', hotstar: 'hotstar',
sonylivpremium: 'sonyliv', sonyliv: 'sonyliv', zee5premium: 'zee5', zee5: 'zee5',
appletvplus: 'appletv', appletv: 'appletv', youtubepremium: 'youtube', youtube: 'youtube',
}
function providerKey(name: string): string {
const k = name.toLowerCase().replace(/[^a-z0-9]/g, '')
return ALIASES[k] ?? k
}
/** The same platform can be listed by both sources (or twice by one). Show each platform once per group. */
function dedupeEntries(entries: AvailabilityEntry[]): AvailabilityEntry[] {
const out = new Map<string, AvailabilityEntry>()
for (const e of entries) {
const key = `${e.type}:${providerKey(e.provider)}`
const prev = out.get(key)
if (!prev) {
out.set(key, { ...e, formats: [...e.formats] })
continue
}
const keep = !prev.url && e.url ? { ...e, formats: [...e.formats] } : prev
const other = keep === prev ? e : prev
keep.formats = Array.from(new Set([...keep.formats, ...other.formats]))
keep.logo = keep.logo ?? other.logo
keep.note = keep.note ?? other.note
out.set(key, keep)
}
return Array.from(out.values())
}
const SEARCH_URLS: Record<string, (q: string, region: string) => string> = {
netflix: (q) => `https://www.netflix.com/search?q=${q}`,
primevideo: (q) => `https://www.primevideo.com/search/?phrase=${q}`,
hotstar: (q) => `https://www.hotstar.com/in/search?q=${q}`,
youtube: (q) => `https://www.youtube.com/results?search_query=${q}`,
appletv: (q, r) => `https://tv.apple.com/${r}/search?term=${q}`,
googleplaymovies: (q) => `https://play.google.com/store/search?q=${q}&c=movies`,
}
/** Where a tile with no direct title link should go: the platform's own search page when we know it, else a JustWatch search. */
function fallbackLink(provider: string, title: string, region: string): { href: string; platform: boolean } {
const q = encodeURIComponent(title)
const r = region.toLowerCase()
const build = SEARCH_URLS[providerKey(provider)]
return build ? { href: build(q, r), platform: true } : { href: `https://www.justwatch.com/${r}/search?q=${q}`, platform: false }
}
const FALLBACK_LABEL: Record<string, string> = { rent: 'Rent', buy: 'Buy' }
function ProviderTile({ entry, title, region }: { entry: AvailabilityEntry; title: string; region: string }) {
const direct = safeHref(entry.url)
const fb = direct ? null : fallbackLink(entry.provider, title, region)
const href = direct ?? fb?.href
const inner = (
<>
{entry.logo ? (
<img src={entry.logo} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
) : (
<span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface2 text-muted">
<Tv2 className="h-5 w-5" aria-hidden />
</span>
)}
<span className="min-w-0 flex-1">
<span className="block truncate text-sm font-semibold">{entry.provider}</span>
<span className="block truncate text-xs text-muted">
{[entry.note, ...entry.formats].filter(Boolean).join(' · ') || (direct ? 'Official page' : fb?.platform ? `Search on ${entry.provider}` : href ? 'Search on JustWatch' : 'Availability listed')}
</span>
</span>
{direct && (
<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg">
<Play className="h-3 w-3 fill-current" aria-hidden /> Watch
</span>
)}
{!direct && href && (
<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent px-3 py-1.5 text-xs font-bold text-accent">
<ExternalLink className="h-3 w-3" aria-hidden /> {FALLBACK_LABEL[entry.type] ?? 'Open'}
</span>
)}
</>
)
const cls = 'flex items-center gap-3 rounded-2xl border border-line bg-surface2/50 p-2.5 transition'
return href ? (
<a
href={href}
target="_blank"
rel="noopener noreferrer"
className={cn(cls, 'hover:-translate-y-0.5 hover:border-accent/70')}
aria-label={direct ? `Watch on ${entry.provider} (opens the official page in a new tab)` : `See where to ${entry.type === 'buy' ? 'buy' : entry.type === 'rent' ? 'rent' : 'watch'} on ${entry.provider} ${fb?.platform ? '(search page, opens in a new tab)' : 'via JustWatch (opens in a new tab)'}`}
>
{inner}
</a>
) : (
<div className={cls}>{inner}</div>
)
}
interface Props {
type: MediaType
id: number
title: string
}
export function AvailabilityPanel({ type, id, title }: Props) {
const { region, setRegion } = useRegion()
const countries = useQuery({ queryKey: ['countries'], queryFn: api.countries, staleTime: 24 * 3600_000 })
const q = useQuery({
queryKey: ['availability', type, id, region],
queryFn: () => api.availability(type, id, region),
staleTime: 10 * 60_000,
})
const regionOptions = countries.data?.length ? countries.data : FALLBACK_REGIONS
const regionName = regionOptions.find((c) => c.code === region)?.name ?? region
const data = q.data
return (
<section className="card-surface space-y-4 p-5" aria-labelledby="where-h">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 id="where-h" className="text-lg font-bold">Where to watch</h2>
<label className="flex items-center gap-2 text-xs text-muted">
Region
<select className="input !w-auto !py-1.5" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region for availability">
{regionOptions.map((c) => (
<option key={c.code} value={c.code}>
{c.name}
</option>
))}
</select>
</label>
</div>
{q.isPending ? (
<div className="space-y-2" aria-busy="true" aria-label="Checking availability">
{Array.from({ length: 3 }, (_, i) => (
<div key={i} className="skeleton h-[66px]" />
))}
</div>
) : q.isError ? (
<ErrorState error={q.error} onRetry={() => void q.refetch()} compact />
) : (
data && (
<>
{data.status === 'coming_soon' && (
<Banner icon={<CalendarClock className="h-5 w-5" aria-hidden />} title="Coming soon">
This title hasn&apos;t been released yet and no platform has listed it in {regionName}.
</Banner>
)}
{data.status === 'not_available' && (
<Banner icon={<SearchX className="h-5 w-5" aria-hidden />} title={`Not available in ${regionName}`}>
None of our data sources list this title to stream, rent or buy in {regionName}. Try another region.
</Banner>
)}
{data.status === 'unknown' && (
<Banner icon={<Info className="h-5 w-5" aria-hidden />} title="Couldn't check availability">
Our availability sources didn&apos;t respond. Please try again in a moment.
</Banner>
)}
{GROUPS.map((g) => {
const rows = dedupeEntries(data.entries.filter((e) => e.type === g.type))
if (!rows.length) return null
return (
<div key={g.type}>
<div className="mb-2 flex items-baseline gap-2">
<h3 className="text-sm font-bold">{g.title}</h3>
<span className="text-xs text-muted">{g.hint}</span>
</div>
<div className="grid gap-2 sm:grid-cols-2">
{rows.map((e) => (
<ProviderTile key={`${providerKey(e.provider)}-${e.type}`} entry={e} title={title} region={region} />
))}
</div>
</div>
)
})}
{safeHref(data.justwatch_link) && data.entries.length > 0 && (
<a href={safeHref(data.justwatch_link)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
See the full listing on TMDB (JustWatch data) <ExternalLink className="h-3.5 w-3.5" aria-hidden />
</a>
)}
<div className="space-y-1 border-t border-line pt-3 text-xs text-muted">
<p>
<b className="text-fg">Availability data fetched:</b> {formatDateTime(data.fetched_at)} · Region: {regionName}
{data.sources.length > 0 && <> · Source: {data.sources.join(' + ')}</>}
</p>
{data.warnings.map((w) => (
<p key={w} className="flex gap-1.5">
<Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}
</p>
))}
{data.entries.some((e) => !e.url) && data.entries.length > 0 && (
<p>Outlined buttons open a search for this title on the platform (or JustWatch), because no direct title link was available for them.</p>
)}
</div>
</>
)
)}
</section>
)
}
function Banner({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
return (
<div className="flex gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4">
<span className="text-accent">{icon}</span>
<div>
<p className="font-semibold">{title}</p>
<p className="text-sm text-muted">{children}</p>
</div>
</div>
)
}

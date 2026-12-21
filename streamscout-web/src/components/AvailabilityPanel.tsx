import { useQuery } from '@tanstack/react-query'
import { CalendarClock, Clapperboard, ExternalLink, Globe2, Info, Play, SearchX, Ticket, Tv2 } from 'lucide-react'
import { useState } from 'react'
import { AFFILIATE_ENABLED, FIRE_TV_URL, PRIME_PLANS_URL, REQUIRE_LOGIN_FOR_AVAILABILITY } from '../config'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import type { AvailabilityEntry, MediaType } from '../lib/types'
import { cn, formatDateTime, safeHref } from '../lib/utils'
import { ErrorState } from './ErrorState'
/** Off until an approved ticketing affiliate link is set up. */
const BOOK_TICKETS_ENABLED = false
const FALLBACK_REGIONS = [
{ code: 'IN', name: 'India' },
{ code: 'US', name: 'United States' },
{ code: 'GB', name: 'United Kingdom' },
{ code: 'AE', name: 'United Arab Emirates' },
{ code: 'CA', name: 'Canada' },
{ code: 'AU', name: 'Australia' },
]
const TYPE_LABEL: Record<AvailabilityEntry['type'], string> = { stream: 'Stream', free: 'Free', rent: 'Rent', buy: 'Buy' }
const TYPE_ORDER: Record<AvailabilityEntry['type'], number> = { stream: 0, free: 1, rent: 2, buy: 3 }

const ALIASES: Record<string, string> = {
amazonprimevideo: 'primevideo', amazonvideo: 'primevideo', primevideo: 'primevideo',
jiohotstar: 'hotstar', disneyplushotstar: 'hotstar', disneyhotstar: 'hotstar', hotstar: 'hotstar',
sonylivpremium: 'sonyliv', sonyliv: 'sonyliv', zee5premium: 'zee5', zee5: 'zee5',
appletvplus: 'appletv', appletv: 'appletv', youtubepremium: 'youtube', youtube: 'youtube',
}
function providerKey(name: string): string {
let k = name.toLowerCase().replace(/[^a-z0-9]/g, '')
// "SonyLIV Amazon Channel", "Amazon MX Player" etc. are the same platform reached through Amazon.
k = k.replace(/amazonchannel$/, '')
if (k.startsWith('amazon') && k !== 'amazon' && !k.includes('video')) k = k.slice(6)
if (ALIASES[k]) return ALIASES[k]
// Catch variants such as "Amazon Video", "Amazon Prime Video with Ads", "Apple iTunes", "Apple TV Store".
if (k === 'amazon' || (k.startsWith('amazon') && k.includes('video'))) return 'primevideo'
if (k.startsWith('apple') || k === 'itunes') return 'appletv'
if (k.includes('hotstar')) return 'hotstar'
if (k.startsWith('zee5')) return 'zee5'
if (k.startsWith('sonyliv')) return 'sonyliv'
if (k.startsWith('mxplayer')) return 'mxplayer'
if (k.startsWith('etv')) return 'etvwin'
if (k.startsWith('youtube')) return 'youtube'
return k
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
keep.audio_languages = Array.from(new Set([...(keep.audio_languages ?? []), ...(other.audio_languages ?? [])]))
keep.subtitle_languages = Array.from(new Set([...(keep.subtitle_languages ?? []), ...(other.subtitle_languages ?? [])]))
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
interface Platform {
key: string
provider: string
logo: string | null
options: AvailabilityEntry[]
audio: string[]
subs: string[]
}

/** One card per platform, with a button for each way to get the title there (stream, rent, buy...). */
function mergePlatforms(entries: AvailabilityEntry[]): Platform[] {
const map = new Map<string, Platform>()
for (const e of dedupeEntries(entries)) {
const key = providerKey(e.provider)
const p = map.get(key) ?? { key, provider: e.provider, logo: null, options: [], audio: [], subs: [] }
p.logo = p.logo ?? e.logo ?? null
p.options.push(e)
p.audio = Array.from(new Set([...p.audio, ...(e.audio_languages ?? [])]))
p.subs = Array.from(new Set([...p.subs, ...(e.subtitle_languages ?? [])]))
map.set(key, p)
}
const list = Array.from(map.values())
for (const p of list) p.options.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type])
return list.sort((a, b) => TYPE_ORDER[a.options[0].type] - TYPE_ORDER[b.options[0].type] || a.provider.localeCompare(b.provider))
}

function OptionButton({ entry, title, region }: { entry: AvailabilityEntry; title: string; region: string }) {
const direct = safeHref(entry.url)
const fb = direct ? null : fallbackLink(entry.provider, title, region)
const href = direct ?? fb?.href
const label = [TYPE_LABEL[entry.type], entry.type === 'rent' || entry.type === 'buy' ? entry.note : null, ...entry.formats].filter(Boolean).join(' · ')
const cls = direct
? 'bg-accent text-accent-fg'
: 'border border-accent text-accent'
const body = (
<>
{direct ? <Play className="h-3 w-3 fill-current" aria-hidden /> : <ExternalLink className="h-3 w-3" aria-hidden />} {label}
</>
)
const base = 'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold'
if (!href) return <span className={cn(base, 'bg-surface2 text-muted')}>{label}</span>
return (
<a
href={href}
target="_blank"
rel="noopener noreferrer"
className={cn(base, cls, 'transition hover:opacity-90')}
aria-label={direct ? `${TYPE_LABEL[entry.type]} on ${entry.provider} (opens the official page in a new tab)` : `${TYPE_LABEL[entry.type]} on ${entry.provider}: search page, opens in a new tab`}
>
{body}
</a>
)
}

const LANG_KEY = 'ss:watchlang'
function readLang(): string {
try {
return localStorage.getItem(LANG_KEY) ?? ''
} catch {
return ''
}
}
function shortList(list: string[], max = 5): string {
return list.length > max ? `${list.slice(0, max).join(', ')} +${list.length - max}` : list.join(', ')
}
function PlatformCard({ platform, title, region, lang }: { platform: Platform; title: string; region: string; lang: string }) {
const hasLang = lang !== '' && platform.audio.includes(lang)
const missLang = lang !== '' && !hasLang
return (
<div className={cn('rounded-2xl border bg-surface2/50 p-2.5 transition', hasLang ? 'border-accent' : 'border-line', missLang && 'opacity-60')}>
<div className="flex items-center gap-3">
{platform.logo ? (
<img src={platform.logo} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
) : (
<span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-lg font-extrabold text-accent" aria-hidden>
{platform.provider.trim().charAt(0).toUpperCase() || <Tv2 className="h-5 w-5" />}
</span>
)}
<span className="min-w-0 flex-1 truncate text-sm font-semibold">{platform.provider}</span>
{hasLang && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-fg">{lang} audio</span>}
</div>
{(platform.audio.length > 0 || platform.subs.length > 0) && (
<div className="mt-2 space-y-0.5 text-xs text-muted">
{platform.audio.length > 0 && <p><b className="text-fg">Audio:</b> {shortList(platform.audio)}</p>}
{platform.subs.length > 0 && <p><b className="text-fg">Subtitles:</b> {shortList(platform.subs)}</p>}
</div>
)}
{missLang && <p className="mt-1 text-xs text-muted">{lang} audio isn&apos;t listed for this platform.</p>}
<div className="mt-2.5 flex flex-wrap gap-2">
{platform.options.map((o) => (
<OptionButton key={o.type} entry={o} title={title} region={region} />
))}
</div>
</div>
)
}

interface Props {
type: MediaType
id: number
title: string
}
function AvailabilityContent({ type, id, title }: Props) {
const { region, setRegion } = useRegion()
const countries = useQuery({ queryKey: ['countries'], queryFn: api.countries, staleTime: 24 * 3600_000 })
const q = useQuery({
queryKey: ['availability', type, id, region],
queryFn: () => api.availability(type, id, region),
staleTime: 10 * 60_000,
})
const regionOptions = countries.data?.length ? countries.data : FALLBACK_REGIONS
const [lang, setLang] = useState<string>(readLang)
const regionName = regionOptions.find((c) => c.code === region)?.name ?? region
const data = q.data
const audioLangs = Array.from(new Set((data?.entries ?? []).flatMap((e) => e.audio_languages ?? []))).sort()
const activeLang = audioLangs.includes(lang) ? lang : ''
function pickLang(v: string) {
setLang(v)
try {
localStorage.setItem(LANG_KEY, v)
} catch {
/* storage unavailable */
}
}
const platforms = data ? mergePlatforms(data.entries) : []
if (activeLang) platforms.sort((a, b) => Number(b.audio.includes(activeLang)) - Number(a.audio.includes(activeLang)))
return (
<section className="card-surface space-y-4 p-5" aria-labelledby="where-h">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 id="where-h" className="text-lg font-bold">Where to watch</h2>
<label className="flex min-w-0 max-w-full items-center gap-2 text-xs text-muted">
Region
<select className="input min-w-0 max-w-full !w-auto !py-1.5" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region for availability">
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
{data.status === 'in_theatres' && (
<Banner icon={<Clapperboard className="h-5 w-5" aria-hidden />} title="In theatres">
This movie is playing in theatres now. It isn&apos;t on any streaming platform in {regionName} yet. We&apos;ll show where to watch once it arrives on OTT.
</Banner>
)}
{BOOK_TICKETS_ENABLED && data.status === 'in_theatres' && (
<div className="flex flex-wrap items-center gap-3">
<a
href={`https://www.google.com/search?q=${encodeURIComponent(`${title} movie tickets ${regionName}`)}`}
target="_blank"
rel="noopener noreferrer"
className="btn-primary"
>
<Ticket className="h-4 w-4" aria-hidden /> Book tickets
</a>
<p className="min-w-0 text-xs text-muted">Opens a web search for ticket sites. We don&apos;t show showtimes or seat availability.</p>
</div>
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
{audioLangs.length > 0 && (
<label className="flex flex-wrap items-center gap-2 text-sm">
<Globe2 className="h-4 w-4 text-accent" aria-hidden />
<span className="font-semibold">Watch in your language</span>
<select className="input min-w-0 max-w-full !w-auto !py-1.5" value={activeLang} onChange={(e) => pickLang(e.target.value)} aria-label="Preferred audio language">
<option value="">Any language</option>
{audioLangs.map((l) => (
<option key={l} value={l}>
{l}
</option>
))}
</select>
</label>
)}
{data.entries.length > 0 && (
<div className="grid gap-2 sm:grid-cols-2">
{platforms.map((p) => (
<PlatformCard key={p.key} platform={p} title={title} region={region} lang={activeLang} />
))}
</div>
)}
{AFFILIATE_ENABLED && region === 'IN' && platforms.some((p) => p.key === 'primevideo' && p.options.some((o) => o.type === 'stream')) && (
<p className="rounded-xl border border-line bg-surface2/50 px-3 py-2 text-sm text-muted">
Prime Video needs an Amazon Prime membership.{' '}
<a href={PRIME_PLANS_URL} target="_blank" rel="sponsored noopener noreferrer" className="font-semibold text-accent hover:underline">
See Prime plans on Amazon.in
</a>
{' '}or watch on your TV with a{' '}
<a href={FIRE_TV_URL} target="_blank" rel="sponsored noopener noreferrer" className="font-semibold text-accent hover:underline">
Fire TV Stick
</a>{' '}
<span className="text-[11px] opacity-70">(affiliate links)</span>
</p>
)}
{AFFILIATE_ENABLED && region === 'IN' && !platforms.some((p) => p.key === 'primevideo' && p.options.some((o) => o.type === 'stream')) && platforms.some((p) => p.options.some((o) => o.type === 'stream')) && (
<p className="text-sm text-muted">
Want it on your TV?{' '}
<a href={FIRE_TV_URL} target="_blank" rel="sponsored noopener noreferrer" className="font-semibold text-accent hover:underline">
See Fire TV Stick on Amazon.in
</a>{' '}
<span className="text-[11px] opacity-70">(affiliate link)</span>
</p>
)}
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
{data.entries.length > 0 && audioLangs.length === 0 && (
<p>Audio and subtitle languages are shown only when our data source reports them for a platform.</p>
)}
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

export function AvailabilityPanel(props: Props) {
const { user, loading, available, openModal } = useAuth()
if (!REQUIRE_LOGIN_FOR_AVAILABILITY || !available || user) return <AvailabilityContent {...props} />
return (
<section className="card-surface space-y-3 p-5" aria-labelledby="where-h">
<h2 id="where-h" className="text-lg font-bold">Where to watch</h2>
{loading ? (
<div className="skeleton h-[66px]" aria-busy="true" aria-label="Checking your sign-in" />
) : (
<>
<p className="text-sm text-muted">Sign in or create a free account to see where {props.title} is streaming. You can also save titles to your watchlist and rate them.</p>
<button type="button" onClick={openModal} className="btn-primary">
Sign in or create account
</button>
</>
)}
</section>
)
}

import { Star, Tv, X } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { autoTrailerOn } from '../lib/autoTrailer'
import type { CardLike } from '../lib/types'
import { cn, titlePath } from '../lib/utils'
import { Poster } from './Poster'
interface Props {
item: CardLike
className?: string
onRemove?: () => void
delay?: number
}
export function TitleCard({ item, className, onRemove, delay = 0 }: Props) {
const rating = item.imdb_rating ?? item.tmdb_rating ?? null
const ratingLabel = item.imdb_rating != null ? 'IMDb' : 'TMDB'
const navigate = useNavigate()
const path = titlePath(item.media_type, item.id)
const [popping, setPopping] = useState(false)
const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null)
const timer = useRef<number | undefined>(undefined)
// Press and hold (finger or mouse button) previews the poster and plays its trailer, with sound, while the press lasts.
// Touch screens have no hover, so the hold also gives them the same grow effect a mouse hover has.
const qc = useQueryClient()
const [peek, setPeek] = useState(false)
const [clip, setClip] = useState<{ key: string; embed: string } | null>(null)
const holdTimer = useRef<number | undefined>(undefined)
const releaseTimer = useRef<number | undefined>(undefined)
const held = useRef(false)
const pressing = useRef(false)
const startPos = useRef({ x: 0, y: 0 })
useEffect(() => {
return () => {
window.clearTimeout(timer.current)
window.clearTimeout(holdTimer.current)
window.clearTimeout(releaseTimer.current)
}
}, [])
function holdStart(e: PointerEvent<HTMLAnchorElement>) {
if (e.pointerType === 'mouse' && e.button !== 0) return
const touch = e.pointerType !== 'mouse'
window.clearTimeout(releaseTimer.current)
window.clearTimeout(holdTimer.current)
pressing.current = true
startPos.current = { x: e.clientX, y: e.clientY }
holdTimer.current = window.setTimeout(() => {
const wantsClip = autoTrailerOn()
// a mouse press only counts as a hold when it will play something; touch always gets the grow preview
if (!wantsClip && !touch) return
held.current = true
setPeek(true)
if (!wantsClip) return
void qc
.fetchQuery({ queryKey: ['title', item.media_type, item.id], queryFn: () => api.title(item.media_type, item.id), staleTime: 5 * 60_000 })
.then((d) => {
const v = d.trailer ?? d.videos[0]
if (v && pressing.current) setClip({ key: v.key, embed: v.embed_url })
})
.catch(() => undefined)
}, touch ? 350 : 450)
}
function holdMove(e: PointerEvent<HTMLAnchorElement>) {
if (held.current || !holdTimer.current) return
// the finger or mouse moved: this is a scroll or a drag, not a hold
if (Math.hypot(e.clientX - startPos.current.x, e.clientY - startPos.current.y) > 10) {
window.clearTimeout(holdTimer.current)
holdTimer.current = undefined
pressing.current = false
}
}
function holdEnd(e: PointerEvent<HTMLAnchorElement>) {
window.clearTimeout(holdTimer.current)
holdTimer.current = undefined
pressing.current = false
setClip(null) // the trailer stops (and its sound with it) the moment the press ends
if (!held.current) return
// keep the grown preview up a little after release; the click that follows is swallowed in onClick
releaseTimer.current = window.setTimeout(
() => {
held.current = false
setPeek(false)
},
e.pointerType === 'mouse' ? 350 : 1400,
)
}
// Pop the card out, then open the title. Modified clicks (new tab etc.) and reduced-motion users skip the animation.
function onClick(e: MouseEvent<HTMLAnchorElement>) {
if (held.current) {
e.preventDefault()
return
}
if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
e.preventDefault()
if (popping) return
const rect = e.currentTarget.getBoundingClientRect()
setRipple({ x: e.clientX - rect.left, y: e.clientY - rect.top, key: Date.now() })
setPopping(true)
timer.current = window.setTimeout(() => navigate(path, { state: { autoplay: true } }), 230)
}
return (
<div className={cn('group relative animate-card-in [@media(hover:hover)]:hover:z-20', className ?? 'w-full')} style={{ animationDelay: `${Math.min(delay, 10) * 90}ms` }}>
<Link to={path} onClick={onClick} onPointerDown={holdStart} onPointerMove={holdMove} onPointerUp={holdEnd} onPointerCancel={holdEnd} onPointerLeave={(e) => { if (e.pointerType === 'mouse' && pressing.current) holdEnd(e) }} onContextMenu={(e) => { if (held.current || holdTimer.current) e.preventDefault() }} className="block select-none rounded-2xl [-webkit-touch-callout:none]" aria-label={`${item.title}${item.year ? ` (${item.year})` : ''}`}>
<div
className={cn(
'relative overflow-hidden rounded-2xl border border-white/15 shadow-card transition-[transform,box-shadow,border-color] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] active:scale-[.97] [@media(hover:hover)]:group-hover:scale-[1.15] [@media(hover:hover)]:group-hover:border-white/40 [@media(hover:hover)]:group-hover:shadow-[0_26px_50px_-12px_rgb(0_0_0/.85)] [@media(hover:hover)]:group-hover:delay-300',
peek && 'scale-[1.15] border-white/40 shadow-[0_26px_50px_-12px_rgb(0_0_0/.85)]',
popping && 'animate-pop-out shadow-[0_0_0_2px_rgb(var(--c-accent)/.8),0_26px_60px_-12px_rgb(var(--c-accent)/.55)]',
)}
>
<Poster src={item.poster} alt={item.title} rounded="rounded-none" className="" />
{clip && (
<div className="pointer-events-none absolute inset-0 z-10 overflow-hidden bg-black" aria-hidden>
<iframe
key={clip.key}
src={`${clip.embed}?autoplay=1&controls=0&playsinline=1&rel=0&modestbranding=1&disablekb=1&loop=1&playlist=${clip.key}`}
title={`${item.title} trailer`}
allow="autoplay; encrypted-media"
referrerPolicy="strict-origin-when-cross-origin"
tabIndex={-1}
className="absolute left-1/2 top-1/2 h-full w-[270%] max-w-none -translate-x-1/2 -translate-y-1/2"
/>
</div>
)}
{ripple && (
<span
key={ripple.key}
aria-hidden
className="pointer-events-none absolute z-10 aspect-square w-[260%] animate-ripple rounded-full bg-white/35 backdrop-blur-sm"
style={{ left: ripple.x, top: ripple.y }}
/>
)}
{item.media_type === 'tv' && (
<span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">
<Tv className="h-3 w-3" aria-hidden /> Series
</span>
)}
{rating != null && (
<span
className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-xs font-bold text-white backdrop-blur"
title={`${ratingLabel} rating`}
>
<Star className="h-3 w-3 fill-accent text-accent" aria-hidden />
{rating.toFixed(1)}
<span className="text-[9px] font-semibold uppercase text-white/60">{ratingLabel}</span>
</span>
)}
<div
className={cn(
'pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-3 pt-10 opacity-0 transition duration-500 ease-out [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:delay-300',
peek && 'translate-y-0 opacity-100',
)}
>
{item.genres && item.genres.length > 0 && (
<p className="mb-1 line-clamp-1 text-[11px] text-white/80">{item.genres.join(' · ')}</p>
)}
<span className="text-xs font-semibold text-accent">View details &rarr;</span>
</div>
</div>
<div className="mt-2 px-0.5">
<h3 className="line-clamp-1 text-sm font-semibold leading-tight">{item.title}</h3>
<p className="text-xs text-muted">
{item.year ?? 'TBA'} · {item.media_type === 'tv' ? 'Series' : 'Movie'}
</p>
</div>
</Link>
{onRemove && (
<button
type="button"
onClick={onRemove}
className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/75 text-white opacity-100 backdrop-blur transition hover:bg-red-600 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
aria-label={`Remove ${item.title}`}
>
<X className="h-4 w-4" aria-hidden />
</button>
)}
</div>
)
}
export function CardSkeleton({ className }: { className?: string }) {
return (
<div className={cn('w-full', className)} aria-hidden>
<div className="skeleton aspect-[2/3] rounded-2xl" />
<div className="skeleton mt-2 h-3.5 w-3/4" />
<div className="skeleton mt-1.5 h-3 w-1/3" />
</div>
)
}
export function GridSkeleton({ count = 12 }: { count?: number }) {
return (
<div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
{Array.from({ length: count }, (_, i) => (
<CardSkeleton key={i} />
))}
</div>
)
}

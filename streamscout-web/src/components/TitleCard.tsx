import { Star, Tv, X } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { QUALITY_FRAME, autoTrailerOn, trailerBlockedBy, trailerQuality } from '../lib/autoTrailer'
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
// Trailer preview, with sound: a mouse hovering a poster for a moment starts it, and on touch screens a press and hold does.
// Touch has no hover, so the hold also gives it the same grow effect a mouse hover has.
const qc = useQueryClient()
const { toast } = useToast()
const [peek, setPeek] = useState(false)
const [clip, setClip] = useState<{ key: string; embed: string } | null>(null)
type Rect = { left: number; top: number; width: number; height: number }
// The wide player grows out of the poster's own rectangle and shrinks back into it when the preview ends.
const [panel, setPanel] = useState<{ from: Rect; to: Rect; open: boolean } | null>(null)
const boxRef = useRef<HTMLDivElement>(null)
const panelTimer = useRef<number | undefined>(undefined)
const holdTimer = useRef<number | undefined>(undefined)
const hoverTimer = useRef<number | undefined>(undefined)
const leaveTimer = useRef<number | undefined>(undefined)
const releaseTimer = useRef<number | undefined>(undefined)
const held = useRef(false)
const wanted = useRef(false) // the finger is still down, or the mouse is still over the poster or its player
const startPos = useRef({ x: 0, y: 0 })
useEffect(() => {
return () => {
for (const t of [timer, holdTimer, hoverTimer, leaveTimer, releaseTimer, panelTimer]) window.clearTimeout(t.current)
}
}, [])
function playTrailer() {
void qc
.fetchQuery({ queryKey: ['title', item.media_type, item.id], queryFn: () => api.title(item.media_type, item.id), staleTime: 5 * 60_000 })
.then((d) => {
const v = d.trailer ?? d.videos[0]
if (!v || !wanted.current || !boxRef.current) return
const r = boxRef.current.getBoundingClientRect() // includes the hover grow, so the player starts exactly where the poster looks
const vw = window.innerWidth
const vh = window.innerHeight
const width = Math.min(Math.max(r.width * 2.6, 320), vw - 24)
const height = (width * 9) / 16
const to = {
width,
height,
left: Math.min(Math.max(r.left + r.width / 2 - width / 2, 12), vw - width - 12),
top: Math.min(Math.max(r.top + r.height / 2 - height / 2, 12), vh - height - 64),
}
window.clearTimeout(panelTimer.current)
setPanel({ from: { left: r.left, top: r.top, width: r.width, height: r.height }, to, open: false })
// two frames later the rectangle changes, so the browser animates the growth
requestAnimationFrame(() => requestAnimationFrame(() => setPanel((p) => (p ? { ...p, open: true } : p))))
setClip({ key: v.key, embed: v.embed_url })
})
.catch(() => undefined)
}
function stopTrailer() {
wanted.current = false
window.clearTimeout(holdTimer.current)
window.clearTimeout(hoverTimer.current)
holdTimer.current = undefined
setClip(null) // the trailer stops (and its sound with it) straight away
setPanel((p) => (p ? { ...p, open: false } : p)) // the player shrinks back into the poster
window.clearTimeout(panelTimer.current)
panelTimer.current = window.setTimeout(() => setPanel(null), 750)
}
// Desktop: hover the poster for a moment.
function hoverStart(e: PointerEvent<HTMLElement>) {
if (e.pointerType !== 'mouse' || !autoTrailerOn() || trailerBlockedBy()) return
window.clearTimeout(leaveTimer.current)
wanted.current = true
if (clip || hoverTimer.current) return
hoverTimer.current = window.setTimeout(() => {
hoverTimer.current = undefined
if (wanted.current) playTrailer()
}, 900)
}
function hoverEnd(e: PointerEvent<HTMLElement>) {
if (e.pointerType !== 'mouse') return
window.clearTimeout(hoverTimer.current)
hoverTimer.current = undefined
// a short grace period lets the pointer travel from the poster onto the wider player without closing it
window.clearTimeout(leaveTimer.current)
leaveTimer.current = window.setTimeout(stopTrailer, 160)
}
// Touch: press and hold.
function holdStart(e: PointerEvent<HTMLAnchorElement>) {
if (e.pointerType === 'mouse') return
window.clearTimeout(releaseTimer.current)
window.clearTimeout(holdTimer.current)
wanted.current = true
startPos.current = { x: e.clientX, y: e.clientY }
holdTimer.current = window.setTimeout(() => {
held.current = true
setPeek(true)
if (!autoTrailerOn()) return
if (trailerBlockedBy()) {
// Wi-Fi only is chosen and this is mobile data: say why nothing plays, once per visit
try {
if (sessionStorage.getItem('ss:trailer-net-hint')) return
sessionStorage.setItem('ss:trailer-net-hint', '1')
} catch {
// no session storage: the hint may repeat
}
toast('Trailers play on Wi-Fi only. Change this in Profile, Settings.')
return
}
playTrailer()
}, 350)
}
function holdMove(e: PointerEvent<HTMLAnchorElement>) {
if (e.pointerType === 'mouse' || held.current || !holdTimer.current) return
// the finger moved: this is a scroll, not a hold
if (Math.hypot(e.clientX - startPos.current.x, e.clientY - startPos.current.y) > 10) {
window.clearTimeout(holdTimer.current)
holdTimer.current = undefined
wanted.current = false
}
}
function holdEnd(e: PointerEvent<HTMLAnchorElement>) {
if (e.pointerType === 'mouse') return
stopTrailer()
if (!held.current) return
// keep the grown preview up a little after the finger lifts; the click that follows is swallowed in onClick
releaseTimer.current = window.setTimeout(() => {
held.current = false
setPeek(false)
}, 1400)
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
timer.current = window.setTimeout(() => navigate(path), 230)
}
return (
<div className={cn('group relative animate-card-in [@media(hover:hover)]:hover:z-20', className ?? 'w-full')} style={{ animationDelay: `${Math.min(delay, 10) * 90}ms` }}>
<Link to={path} onClick={onClick} onPointerDown={holdStart} onPointerMove={holdMove} onPointerUp={holdEnd} onPointerCancel={holdEnd} onPointerEnter={hoverStart} onPointerLeave={hoverEnd} onContextMenu={(e) => { if (held.current || holdTimer.current) e.preventDefault() }} className="block select-none rounded-2xl [-webkit-touch-callout:none]" aria-label={`${item.title}${item.year ? ` (${item.year})` : ''}`}>
<div
ref={boxRef}
style={panel ? { transitionDelay: '0ms' } : undefined}
className={cn(
'relative overflow-hidden rounded-2xl border border-white/15 shadow-card transition-[transform,box-shadow,border-color,opacity] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] active:scale-[.97] [@media(hover:hover)]:group-hover:scale-[1.15] [@media(hover:hover)]:group-hover:border-white/40 [@media(hover:hover)]:group-hover:shadow-[0_26px_50px_-12px_rgb(0_0_0/.85)] [@media(hover:hover)]:group-hover:delay-300',
panel?.open && '!opacity-0',
peek && 'scale-[1.15] border-white/40 shadow-[0_26px_50px_-12px_rgb(0_0_0/.85)]',
popping && 'animate-pop-out shadow-[0_0_0_2px_rgb(var(--c-accent)/.8),0_26px_60px_-12px_rgb(var(--c-accent)/.55)]',
)}
>
<Poster src={item.poster} alt={item.title} rounded="rounded-none" className="" />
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
{panel &&
createPortal(
<div
className={cn("fixed z-[95] overflow-hidden rounded-2xl border border-white/20 bg-black shadow-[0_30px_80px_-10px_rgb(0_0_0/.9)] transition-[left,top,width,height] duration-[700ms] ease-[cubic-bezier(.2,.8,.2,1)]", panel.open ? 'cursor-pointer' : 'pointer-events-none')}
style={panel.open ? panel.to : panel.from}
onPointerEnter={hoverStart}
onPointerLeave={hoverEnd}
onClick={() => navigate(path)}
aria-hidden
>
{item.poster && (
<img
src={item.poster}
alt=""
className={cn('absolute inset-0 h-full w-full object-cover transition-opacity duration-500', panel.open && clip ? 'opacity-0 delay-500' : 'opacity-100')}
/>
)}
{clip && panel.open && <TrailerFrame key={clip.key} embed={clip.embed} id={clip.key} title={`${item.title} trailer`} fromW={panel.from.width} toW={panel.to.width} />}
<p
className={cn(
'absolute inset-x-0 bottom-0 line-clamp-1 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-8 text-sm font-semibold text-white transition-opacity duration-500',
panel.open ? 'opacity-100 delay-500' : 'opacity-0',
)}
>
{item.title}
{item.year ? ` (${item.year})` : ''}
</p>
</div>,
document.body,
)}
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

/** The trailer is drawn at the chosen quality's size, then scaled to fit the player, because YouTube picks the video quality from the player size. */
function TrailerFrame({ embed, id, title, fromW, toW }: { embed: string; id: string; title: string; fromW: number; toW: number }) {
const f = QUALITY_FRAME[trailerQuality()]
const [w, setW] = useState(fromW)
useEffect(() => {
const raf = requestAnimationFrame(() => requestAnimationFrame(() => setW(toW)))
return () => cancelAnimationFrame(raf)
}, [toW])
return (
<iframe
src={`${embed}?autoplay=1&controls=0&playsinline=1&rel=0&modestbranding=1&disablekb=1&loop=1&playlist=${id}`}
title={title}
allow="autoplay; encrypted-media"
referrerPolicy="strict-origin-when-cross-origin"
tabIndex={-1}
style={{ width: f.w, height: f.h, transform: `scale(${w / f.w})`, transformOrigin: 'top left' }}
className="absolute left-0 top-0 max-w-none animate-[fadein_.6s_.35s_backwards] transition-transform duration-[700ms] ease-[cubic-bezier(.2,.8,.2,1)]"
/>
)
}

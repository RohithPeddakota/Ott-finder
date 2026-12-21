import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { TitleCardData } from '../lib/types'
import { CardSkeleton, TitleCard } from './TitleCard'
import { ErrorState } from './ErrorState'
interface Props {
title: string
subtitle?: ReactNode
items?: TitleCardData[]
loading?: boolean
error?: unknown
onRetry?: () => void
viewAllHref?: string
emptyText?: string
large?: boolean
}
export function Row({ title, subtitle, items, loading, error, onRetry, viewAllHref, emptyText, large }: Props) {
const scroller = useRef<HTMLDivElement>(null)
const sectionRef = useRef<HTMLElement>(null)
const [edge, setEdge] = useState({ left: false, right: true })
const cardW = large ? 'w-40 sm:w-48 lg:w-56' : 'w-36 sm:w-40 lg:w-44'
const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined')
useEffect(() => {
const el = sectionRef.current
if (!el || seen) return
const io = new IntersectionObserver(([e]) => {
if (e?.isIntersecting) {
setSeen(true)
io.disconnect()
}
}, { rootMargin: '0px 0px -8% 0px' })
io.observe(el)
return () => io.disconnect()
}, [seen])
const onScroll = () => {
const el = scroller.current
if (el) setEdge({ left: el.scrollLeft > 8, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8 })
}
const scrollBy = (dir: 1 | -1) =>
scroller.current?.scrollBy({ left: dir * Math.round(scroller.current.clientWidth * 0.85), behavior: 'smooth' })
return (
<section ref={sectionRef} className={seen ? 'animate-fade-up' : 'opacity-0'} aria-label={title}>
<div className="mb-3 flex items-end justify-between gap-4">
<div>
<h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
<span className="h-5 w-1 rounded-full bg-accent" aria-hidden />
{title}
</h2>
{subtitle && <p className="mt-0.5 pl-3 text-xs text-muted">{subtitle}</p>}
</div>
<div className="flex items-center gap-2">
{viewAllHref && (
<Link to={viewAllHref} className="text-sm font-semibold text-accent hover:underline">
See all
</Link>
)}
</div>
</div>
{error ? (
<ErrorState error={error} onRetry={onRetry} compact />
) : loading ? (
<div className="flex gap-4 overflow-hidden">
{Array.from({ length: 8 }, (_, i) => (
<CardSkeleton key={i} className={`${cardW} shrink-0`} />
))}
</div>
) : items && items.length > 0 ? (
<div className="group/row relative">
<div ref={scroller} onScroll={onScroll} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-8 pt-4 -mt-3 -mb-5 sm:-mx-6 sm:scroll-px-6 sm:px-6">
{items.map((item, i) => (
<TitleCard key={`${item.media_type}-${item.id}`} item={item} delay={i} className={`${cardW} shrink-0 snap-start`} />
))}
</div>
{edge.left && (
<button type="button" onClick={() => scrollBy(-1)} className="glass absolute -left-3 top-[40%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full opacity-0 shadow-lg transition hover:scale-105 focus-visible:opacity-100 group-hover/row:opacity-100 md:grid" aria-label={`Scroll ${title || 'row'} left`}>
<ChevronLeft className="h-6 w-6" aria-hidden />
</button>
)}
{edge.right && (
<button type="button" onClick={() => scrollBy(1)} className="glass absolute -right-3 top-[40%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full opacity-0 shadow-lg transition hover:scale-105 focus-visible:opacity-100 group-hover/row:opacity-100 md:grid" aria-label={`Scroll ${title || 'row'} right`}>
<ChevronRight className="h-6 w-6" aria-hidden />
</button>
)}
</div>
) : (
<p className="card-surface p-5 text-sm text-muted">{emptyText ?? 'Nothing to show here right now.'}</p>
)}
</section>
)
}

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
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
}

export function Row({ title, subtitle, items, loading, error, onRetry, viewAllHref, emptyText }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const scrollBy = (dir: 1 | -1) =>
    scroller.current?.scrollBy({ left: dir * Math.round(scroller.current.clientWidth * 0.85), behavior: 'smooth' })

  return (
    <section className="animate-fade-up" aria-label={title}>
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
          <div className="hidden gap-1 md:flex">
            <button type="button" onClick={() => scrollBy(-1)} className="btn-ghost !p-1.5" aria-label={`Scroll ${title} left`}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={() => scrollBy(1)} className="btn-ghost !p-1.5" aria-label={`Scroll ${title} right`}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : loading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 8 }, (_, i) => (
            <CardSkeleton key={i} className="w-36 shrink-0 sm:w-40 lg:w-44" />
          ))}
        </div>
      ) : items && items.length > 0 ? (
        <div ref={scroller} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-3 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6">
          {items.map((item) => (
            <TitleCard key={`${item.media_type}-${item.id}`} item={item} className="w-36 shrink-0 snap-start sm:w-40 lg:w-44" />
          ))}
        </div>
      ) : (
        <p className="card-surface p-5 text-sm text-muted">{emptyText ?? 'Nothing to show here right now.'}</p>
      )}
    </section>
  )
}

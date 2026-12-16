import { useQuery } from '@tanstack/react-query'
import { Info, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { LibraryItem } from '../context/LibraryContext'
import { api } from '../lib/api'
import { titlePath } from '../lib/utils'

// Apple TV style banner for the next title on the user's list.
export function ProfileHero({ item, onRemove }: { item: LibraryItem; onRemove: () => void }) {
  const q = useQuery({
    queryKey: ['title', item.media_type, item.id],
    queryFn: () => api.title(item.media_type, item.id),
    staleTime: 10 * 60_000,
    retry: 1,
  })
  const d = q.data
  const meta = [
    item.year ?? d?.year ?? null,
    item.media_type === 'tv' ? 'Series' : 'Movie',
    d?.genres.slice(0, 3).map((g) => g.name).join(' · ') || null,
    d?.runtime_minutes ? `${d.runtime_minutes} min` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section aria-label="Up next from your list" className="relative isolate animate-pop-in overflow-hidden rounded-3xl border border-white/10">
      {d?.backdrop ? (
        <img src={d.backdrop} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 -z-20 bg-gradient-to-br from-accent/30 to-bg" aria-hidden />
      )}
      <div
        className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/55 to-black/10 sm:bg-gradient-to-r sm:from-black/90 sm:via-black/60 sm:to-transparent"
        aria-hidden
      />
      <div className="flex min-h-[18rem] flex-col justify-end p-5 text-white sm:min-h-[22rem] sm:max-w-xl sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Up next from your list</p>
        <h2 className="mt-1 text-3xl font-extrabold leading-tight sm:text-4xl">{item.title}</h2>
        <p className="mt-1 text-sm text-white/75">{meta}</p>
        {d?.overview && <p className="mt-3 line-clamp-3 text-sm text-white/85">{d.overview}</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to={titlePath(item.media_type, item.id)} className="btn-primary">
            <Info className="h-4 w-4" aria-hidden /> Where to watch
          </Link>
          <button type="button" onClick={onRemove} className="btn-ghost !border-white/30 !text-white">
            <Trash2 className="h-4 w-4" aria-hidden /> Remove from list
          </button>
        </div>
      </div>
    </section>
  )
}

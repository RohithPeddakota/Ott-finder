import { Award, Bookmark, Clapperboard, Compass, Heart, Lock, Tv } from 'lucide-react'
import type { LibraryItem } from '../context/LibraryContext'
import { cn } from '../lib/utils'

interface Badge {
  id: string
  label: string
  hint: string
  icon: typeof Award
  value: number
  target: number
}

// Badges are worked out only from what the user has really saved or opened. Nothing is invented.
export function Achievements({ watchlist, favourites, recent }: { watchlist: LibraryItem[]; favourites: LibraryItem[]; recent: LibraryItem[] }) {
  const saved = [...watchlist, ...favourites]
  const uniqueSaved = new Set(saved.map((i) => `${i.media_type}:${i.id}`))
  const series = new Set(saved.filter((i) => i.media_type === 'tv').map((i) => i.id)).size
  const movies = new Set(saved.filter((i) => i.media_type === 'movie').map((i) => i.id)).size
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)
  const thisMonth = saved.filter((i) => new Date(i.at).getTime() >= monthStart.getTime()).length

  const badges: Badge[] = [
    { id: 'start', label: 'First pick', hint: 'Save your first title', icon: Bookmark, value: uniqueSaved.size, target: 1 },
    { id: 'fan', label: 'Super fan', hint: 'Favourite 5 titles', icon: Heart, value: favourites.length, target: 5 },
    { id: 'collector', label: 'Collector', hint: 'Save 10 titles', icon: Award, value: uniqueSaved.size, target: 10 },
    { id: 'cinephile', label: 'Cinephile', hint: 'Save 5 movies', icon: Clapperboard, value: movies, target: 5 },
    { id: 'binge', label: 'Binge planner', hint: 'Save 5 series', icon: Tv, value: series, target: 5 },
    { id: 'explorer', label: 'Explorer', hint: 'Open 20 titles', icon: Compass, value: recent.length, target: 20 },
  ]
  const earned = badges.filter((b) => b.value >= b.target).length

  return (
    <section className="card-surface p-5" aria-labelledby="ach-h">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="ach-h" className="text-lg font-bold">Achievements</h2>
        <p className="text-xs text-muted">
          {earned} of {badges.length} earned · {thisMonth} added this month
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {badges.map((b) => {
          const done = b.value >= b.target
          const Icon = done ? b.icon : Lock
          const pct = Math.min(100, Math.round((b.value / b.target) * 100))
          return (
            <li key={b.id} className={cn('rounded-2xl border p-3 transition duration-300', done ? 'border-accent/60 bg-accent/10' : 'border-line bg-surface2/60')}>
              <span className={cn('grid h-9 w-9 place-items-center rounded-xl', done ? 'bg-accent text-accent-fg' : 'bg-surface2 text-muted')}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <p className="mt-2 text-sm font-semibold leading-tight">{b.label}</p>
              <p className="text-[11px] text-muted">{done ? 'Earned' : b.hint}</p>
              {!done && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={b.target} aria-valuenow={b.value} aria-label={`${b.label} progress`}>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

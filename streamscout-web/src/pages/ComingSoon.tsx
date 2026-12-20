import { useQuery } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertButton } from '../components/AlertButton'
import { ErrorState } from '../components/ErrorState'
import { Poster } from '../components/Poster'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import type { ScheduleItem } from '../lib/types'
import { cn, titlePath } from '../lib/utils'

type Tab = 'coming' | 'recent'

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  const base = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  if (diff === 0) return `Today, ${base}`
  if (diff === 1) return `Tomorrow, ${base}`
  if (diff === -1) return `Yesterday, ${base}`
  return base
}

export default function ComingSoon() {
  const { region } = useRegion()
  const [tab, setTab] = useState<Tab>('coming')
  const q = useQuery({ queryKey: ['schedule', region], queryFn: () => api.schedule(region), staleTime: 60_000, refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: 5 * 60_000 })
  useEffect(() => {
    document.title = 'New and upcoming OTT releases | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  const items = tab === 'coming' ? q.data?.coming : q.data?.recent
  const groups = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>()
    for (const i of items ?? []) {
      const k = i.release_on ?? ''
      map.set(k, [...(map.get(k) ?? []), i])
    }
    return [...map.entries()]
  }, [items])

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold sm:text-3xl">
        <CalendarClock className="h-6 w-6 text-accent" aria-hidden /> OTT releases
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Release dates come from TMDB for {region}. Dates can change. Tap <b>Remind me</b> and we&apos;ll tell you once a streaming platform actually lists the title.
      </p>
      <div className="mt-5 flex gap-2" role="tablist" aria-label="Release view">
        {([['coming', 'Coming soon'], ['recent', 'New on OTT']] as const).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            type="button"
            onClick={() => setTab(k)}
            className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', tab === k ? 'bg-accent text-accent-fg' : 'border border-line text-muted hover:bg-surface2 hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="mt-6 space-y-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
      ) : q.isError ? (
        <div className="mt-6">
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </div>
      ) : groups.length === 0 ? (
        <p className="mt-8 text-sm text-muted">{tab === 'coming' ? 'No dated OTT releases found yet. Check back soon.' : 'Nothing new in the last two weeks.'}</p>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map(([day, list]) => (
            <section key={day} aria-label={dayLabel(day)}>
              <h2 className="mb-2 text-sm font-bold text-muted">{dayLabel(day)}</h2>
              <ul className="space-y-3">
                {list.map((t) => (
                  <li key={`${t.media_type}-${t.id}`} className="flex gap-3 rounded-xl border border-line bg-surface p-3">
                    <Link to={titlePath(t.media_type, t.id)} className="w-16 shrink-0 sm:w-20" aria-label={t.title}>
                      <Poster src={t.poster} alt="" className="w-full" rounded="rounded-lg" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={titlePath(t.media_type, t.id)} className="block truncate font-semibold hover:text-accent">
                        {t.title}
                      </Link>
                      <p className="text-xs text-muted">
                        {t.media_type === 'tv' ? 'Series' : 'Movie'}
                        {t.language_name ? ` · ${t.language_name}` : ''}
                        {t.genres.length ? ` · ${t.genres.join(', ')}` : ''}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted">{t.overview}</p>
                      {tab === 'recent' && t.platforms && t.platforms.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <ul className="flex items-center gap-1.5" aria-label="Streaming on">
                            {t.platforms.map((p) => (
                              <li key={p.id}>
                                {p.logo ? <img src={p.logo} alt={p.name} title={p.name} className="h-7 w-7 rounded-md" loading="lazy" /> : <span className="rounded-md bg-surface2 px-2 py-1 text-xs font-semibold">{p.name}</span>}
                              </li>
                            ))}
                          </ul>
                          <Link to={titlePath(t.media_type, t.id)} className="btn-primary !px-3 !py-1.5 text-sm">
                            Watch now
                          </Link>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <AlertButton card={t} compact />
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

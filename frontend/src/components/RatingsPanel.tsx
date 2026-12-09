import { useQuery } from '@tanstack/react-query'
import { Info, Star } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useRatingStats } from '../hooks/useRatingStats'
import { api } from '../lib/api'
import { supabaseConfigured } from '../lib/supabase'
import type { MediaType, RatingValue } from '../lib/types'
import { cn, compactNumber, safeHref } from '../lib/utils'
import { ErrorState } from './ErrorState'

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="text-sm font-bold">{title}</h3>
        <span className="text-xs text-muted">{hint}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function Score({ label, value }: { label: string; value: RatingValue | null }) {
  const href = safeHref(value?.url)
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      {value ? (
        <>
          <p className="mt-1 text-2xl font-extrabold">{value.display}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, value.score ?? 0))}%` }} />
          </div>
          {value.votes ? <p className="mt-1.5 text-xs text-muted">{compactNumber(value.votes)} votes</p> : null}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">Not available</p>
      )}
    </>
  )
  const cls = 'rounded-xl border border-line bg-surface2/50 p-3 transition'
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn(cls, 'hover:border-accent/60')}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function MemberRatings({ type, id }: { type: MediaType; id: number }) {
  const { user, openModal } = useAuth()
  const { toast } = useToast()
  const { stats, error, submit } = useRatingStats(type, id, user?.id ?? null)
  const [hover, setHover] = useState<number | null>(null)
  const shown = hover ?? stats?.mine ?? 0

  async function rate(n: number) {
    if (!user) return openModal()
    const result = await submit(stats?.mine === n ? null : n)
    toast(result ?? (stats?.mine === n ? 'Rating removed' : `You rated this ${n}/10`), result ? 'error' : 'ok')
  }

  return (
    <Group title="OTT Finder members" hint="Submitted by users of this site">
      <div className="col-span-2 rounded-xl border border-line bg-surface2/50 p-3">
        {error ? (
          <p className="text-sm text-muted">{error}</p>
        ) : (
          <>
            <p className="text-sm">
              {stats?.average != null ? (
                <>
                  <b className="text-xl font-extrabold">{stats.average.toFixed(1)}</b>
                  <span className="text-muted"> /10 · {stats.count} {stats.count === 1 ? 'rating' : 'ratings'}</span>
                </>
              ) : (
                <span className="text-muted">No member ratings yet. Be the first!</span>
              )}
            </p>
            <div className="mt-2 flex items-center gap-0.5" onMouseLeave={() => setHover(null)} role="group" aria-label="Rate this title out of 10">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHover(n)}
                  onClick={() => void rate(n)}
                  aria-label={`Rate ${n} out of 10`}
                  aria-pressed={stats?.mine === n}
                  className="p-0.5"
                >
                  <Star className={cn('h-5 w-5 transition', n <= shown ? 'fill-accent text-accent' : 'text-muted')} aria-hidden />
                </button>
              ))}
              <span className="ml-2 text-xs text-muted">
                {user ? (stats?.mine ? `Your rating: ${stats.mine}/10` : 'Tap to rate') : 'Sign in to rate'}
              </span>
            </div>
          </>
        )}
      </div>
    </Group>
  )
}

export function RatingsPanel({ type, id }: { type: MediaType; id: number }) {
  const q = useQuery({ queryKey: ['ratings', type, id], queryFn: () => api.ratings(type, id), staleTime: 30 * 60_000 })

  return (
    <section className="card-surface space-y-5 p-5" aria-labelledby="ratings-h">
      <h2 id="ratings-h" className="text-lg font-bold">Ratings</h2>
      {q.isPending ? (
        <div className="grid grid-cols-2 gap-3" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} compact />
      ) : (
        <>
          <Group title="Critics" hint="Professional reviews">
            <Score label="Rotten Tomatoes" value={q.data.rotten_tomatoes} />
            <Score label="Metacritic" value={q.data.metacritic} />
          </Group>
          <Group title="Audience votes" hint="Aggregated from each site's users">
            <Score label="IMDb" value={q.data.imdb} />
            <Score label="TMDB" value={q.data.tmdb} />
          </Group>
          {supabaseConfigured && <MemberRatings type={type} id={id} />}
          {q.data.notes.length > 0 && (
            <ul className="space-y-1 text-xs text-muted">
              {q.data.notes.map((n) => (
                <li key={n} className="flex gap-1.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {n}
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted">
            Scores come straight from IMDb, Rotten Tomatoes, Metacritic (via OMDb) and TMDB. We never estimate or invent a rating.
          </p>
        </>
      )}
    </section>
  )
}

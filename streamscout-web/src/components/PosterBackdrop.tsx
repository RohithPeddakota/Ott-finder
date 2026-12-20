import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useRegion } from '../context/RegionContext'
import type { BrowseFilters } from '../lib/types'

const COLS = 6
const PER_COL = 6

const base: BrowseFilters = { q: '', type: 'movie', genre: '', language: '', country: '', provider: '', availability: '', year_from: '', year_to: '', min_imdb: '', sort: 'popularity', page: 1 }

// Slowly drifting wall of real, popular Telugu and Tamil movie posters from TMDB. Falls back to a soft glow if none load.
export function PosterBackdrop() {
  const { region } = useRegion()
  const south = useQuery({
    queryKey: ['south-posters', region],
    queryFn: async () => {
      const [te, ta] = await Promise.all([api.browse({ ...base, language: 'te' }, region), api.browse({ ...base, language: 'ta' }, region)])
      const out: string[] = []
      for (let i = 0; i < Math.max(te.results.length, ta.results.length); i++) {
        for (const list of [te.results, ta.results]) if (list[i]?.poster) out.push(list[i].poster as string)
      }
      return out
    },
    staleTime: 30 * 60_000,
    retry: 1,
  })
  const posters = Array.from(new Set(south.data ?? []))
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {posters.length >= COLS ? (
        <div className="wall-wrap absolute -inset-x-24 -inset-y-32 grid -rotate-6 grid-cols-6 gap-3 opacity-80 sm:gap-4">
          {Array.from({ length: COLS }, (_, c) => {
            const col = Array.from({ length: PER_COL }, (_, r) => posters[(c * PER_COL + r * 5 + c) % posters.length])
            return (
              <div key={c} className="overflow-hidden">
                <div className={`wall-col flex flex-col gap-3 sm:gap-4 ${c % 2 ? 'wall-up' : 'wall-down'}`} style={{ animationDuration: `${70 + c * 9}s` }}>
                  {[...col, ...col].map((src, i) => (
                    <img key={i} src={src} alt="" loading="eager" decoding="async" className="aspect-[2/3] w-full rounded-lg object-cover" />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-accent/20 blur-3xl" />
      )}
      <div className="absolute inset-0 bg-bg/30" />
      <div className="absolute inset-0 bg-gradient-to-b from-bg/70 via-transparent to-bg" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(var(--c-bg))_0%,transparent_65%)]" />
    </div>
  )
}

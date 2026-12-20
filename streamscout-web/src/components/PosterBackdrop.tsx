import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useRegion } from '../context/RegionContext'
import type { BrowseFilters } from '../lib/types'

const COLS = 6
const PER_COL = 6

const base: BrowseFilters = { q: '', type: 'movie', genre: '', language: '', country: '', provider: '', availability: '', year_from: '', year_to: '', min_imdb: '', sort: 'popularity', page: 1 }

const VIJAY = 91547 // TMDB person ids (checked against the API: Vijay, Rajinikanth)
const RAJINIKANTH = 91555

const interleave = (lists: string[][]): string[] => {
  const out: string[] = []
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i])
  return out
}

// Slowly drifting wall of real posters from TMDB: the latest Vijay and Rajinikanth films, the latest Telugu releases, and popular Telugu and Tamil movies. Falls back to a soft glow if none load.
export function PosterBackdrop() {
  const { region } = useRegion()
  const south = useQuery({
    queryKey: ['south-posters-v2', region],
    queryFn: async () => {
      const ok = <T extends { poster: string | null; media_type: string }>(l: T[]) => l.filter((t) => t.poster && t.media_type === 'movie').map((t) => t.poster as string)
      const [vijay, rajini, teNew, tePop, taPop] = await Promise.all([
        api.person(VIJAY).catch(() => null),
        api.person(RAJINIKANTH).catch(() => null),
        api.browse({ ...base, language: 'te', sort: 'newest' }, region).catch(() => null),
        api.browse({ ...base, language: 'te' }, region).catch(() => null),
        api.browse({ ...base, language: 'ta' }, region).catch(() => null),
      ])
      // Filmography comes newest first and can hold untitled or unreleased entries; only titles with a year and a poster are used.
      const star = (p: typeof vijay) => ok((p?.filmography ?? []).filter((t) => t.year)).slice(0, 7)
      return interleave([star(vijay), star(rajini), ok(teNew?.results ?? []).slice(0, 10), ok(tePop?.results ?? []), ok(taPop?.results ?? [])])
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
                <div className={`wall-col flex flex-col gap-3 sm:gap-4 ${c % 2 ? 'wall-up' : 'wall-down'}`} style={{ animationDuration: `${150 + c * 20}s` }}>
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

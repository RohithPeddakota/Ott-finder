import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { LibraryItem } from '../context/LibraryContext'
import { api } from '../lib/api'

function top(counts: Map<string, number>, n: number): Array<[string, number]> {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n)
}

function Bars({ title, rows, empty }: { title: string; rows: Array<[string, number]>; empty: string }) {
  const max = rows[0]?.[1] ?? 1
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {rows.map(([name, n]) => (
            <li key={name}>
              <div className="flex justify-between text-sm">
                <span>{name}</span>
                <span className="tabular-nums text-muted">{n}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(8, Math.round((n / max) * 100))}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// What the user's saved titles have in common, worked out from TMDB details of up to 8 titles.
export function TasteStats({ items }: { items: LibraryItem[] }) {
  const unique = useMemo(() => {
    const seen = new Set<string>()
    const out: LibraryItem[] = []
    for (const i of items) {
      const key = `${i.media_type}:${i.id}`
      if (!seen.has(key)) {
        seen.add(key)
        out.push(i)
      }
    }
    return out.slice(0, 12)
  }, [items])
  const results = useQueries({
    queries: unique.map((i) => ({
      queryKey: ['title', i.media_type, i.id],
      queryFn: () => api.title(i.media_type, i.id),
      staleTime: 30 * 60_000,
      retry: 1,
    })),
  })
  if (unique.length < 2) {
    return (
      <section className="card-surface p-5" aria-label="Your taste">
        <h2 className="text-lg font-bold">Your taste</h2>
        <p className="mt-1 text-sm text-muted">Save or favourite a few titles and your favourite genres and languages will show up here.</p>
      </section>
    )
  }
  const loading = results.some((r) => r.isLoading)
  const genres = new Map<string, number>()
  const languages = new Map<string, number>()
  for (const r of results) {
    const d = r.data
    if (!d) continue
    for (const g of d.genres) genres.set(g.name, (genres.get(g.name) ?? 0) + 1)
    if (d.language_name) languages.set(d.language_name, (languages.get(d.language_name) ?? 0) + 1)
  }
  const topGenre = top(genres, 1)[0]?.[0]
  const topLang = top(languages, 1)[0]?.[0]
  const summary =
    topGenre && topLang ? `You lean towards ${topGenre} and ${topLang} titles.` : topGenre ? `You lean towards ${topGenre}.` : null
  const movies = unique.filter((i) => i.media_type === 'movie').length
  const series = unique.length - movies
  const moviePct = Math.round((movies / unique.length) * 100)
  return (
    <section className="card-surface p-5" aria-label="Your taste">
      <h2 className="text-lg font-bold">Your taste</h2>
      <p className="mt-1 text-xs text-muted">Worked out from up to {unique.length} titles from your list, favourites and history.</p>
      <div className="mt-4">
        <div className="flex justify-between text-xs text-muted">
          <span>{movies} movie{movies === 1 ? '' : 's'}</span>
          <span>{series} series</span>
        </div>
        <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-line" role="img" aria-label={`${movies} movies and ${series} series`}>
          <span className="bg-accent" style={{ width: `${moviePct}%` }} />
        </div>
      </div>
      {summary && !loading && <p className="mt-4 text-base font-semibold sm:text-lg">{summary}</p>}
      {loading && genres.size === 0 ? (
        <div className="skeleton mt-4 h-24 w-full" aria-hidden />
      ) : (
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <Bars title="Genres" rows={top(genres, 5)} empty="Genres aren't available right now." />
          <Bars title="Languages" rows={top(languages, 4)} empty="Languages aren't available right now." />
        </div>
      )}
    </section>
  )
}

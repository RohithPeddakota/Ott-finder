import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useLibrary, type LibraryItem } from '../context/LibraryContext'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import { Row } from './Row'

// Home rows built from the user's own library. Everything comes from TMDB; nothing is invented.
function top<T extends string | number>(counts: Map<T, number>): T | null {
  let best: T | null = null
  let n = 0
  for (const [k, v] of counts) {
    if (v > n) {
      best = k
      n = v
    }
  }
  return best
}

export function TasteRows() {
  const lib = useLibrary()
  const { region } = useRegion()
  const favourites = lib.list('favourite')
  const watchlist = lib.list('watchlist')
  const recent = lib.list('recent')
  const anchor: LibraryItem | undefined = favourites[0] ?? watchlist[0]
  const sample = useMemo(() => {
    const seen = new Set<string>()
    const out: LibraryItem[] = []
    for (const i of [...favourites, ...watchlist, ...recent]) {
      const key = `${i.media_type}:${i.id}`
      if (!seen.has(key)) {
        seen.add(key)
        out.push(i)
      }
    }
    return out.slice(0, 8)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib])
  const exclude = useMemo(() => new Set(lib.items.map((i) => `${i.media_type}:${i.id}`)), [lib])

  // 1) "Because you liked X": TMDB's own recommendations for one title.
  const anchorKey = anchor ? `${anchor.media_type}:${anchor.id}` : null
  const because = useQuery({
    queryKey: ['because', anchorKey],
    queryFn: () => api.recommendations([anchorKey!], [...exclude].slice(0, 100)),
    enabled: lib.ready && anchorKey != null,
    staleTime: 10 * 60_000,
  })

  // 2) "More <language> <genre>": the most common genre and language across the user's saved titles.
  const details = useQueries({
    queries: sample.map((i) => ({
      queryKey: ['title', i.media_type, i.id],
      queryFn: () => api.title(i.media_type, i.id),
      staleTime: 30 * 60_000,
      retry: 1,
    })),
  })
  const taste = useMemo(() => {
    const genres = new Map<number, number>()
    const langs = new Map<string, number>()
    const genreNames = new Map<number, string>()
    const langNames = new Map<string, string>()
    for (const r of details) {
      const d = r.data
      if (!d) continue
      for (const g of d.genres) {
        genres.set(g.id, (genres.get(g.id) ?? 0) + 1)
        genreNames.set(g.id, g.name)
      }
      if (d.original_language) {
        langs.set(d.original_language, (langs.get(d.original_language) ?? 0) + 1)
        langNames.set(d.original_language, d.language_name ?? d.original_language.toUpperCase())
      }
    }
    const g = top(genres)
    const l = top(langs)
    return g != null && l != null ? { genre: g, genreName: genreNames.get(g) ?? '', lang: l, langName: langNames.get(l) ?? l } : null
  }, [details])
  const more = useQuery({
    queryKey: ['taste-browse', taste?.genre, taste?.lang, region],
    queryFn: () =>
      api.browse(
        { q: '', type: 'all', genre: String(taste!.genre), language: taste!.lang, country: '', provider: '', availability: '', year_from: '', year_to: '', min_imdb: '', sort: 'rating', page: 1 },
        region,
      ),
    enabled: lib.ready && taste != null,
    staleTime: 10 * 60_000,
  })

  if (!lib.ready || !anchor) return null
  const moreItems = (more.data?.results ?? []).filter((t) => !exclude.has(`${t.media_type}:${t.id}`) && `${t.media_type}:${t.id}` !== anchorKey).slice(0, 20)
  return (
    <>
      <Row
        title={`Because you liked ${anchor.title}`}
        subtitle="Titles TMDB lists as similar, without the ones you already saved"
        items={because.data}
        loading={because.isPending}
        error={because.isError ? because.error : undefined}
        onRetry={() => void because.refetch()}
      />
      {taste && (
        <Row
          title={`More ${taste.langName} ${taste.genreName}`}
          subtitle="Top rated in your most-saved genre and language"
          viewAllHref={`/browse?genre=${taste.genre}&language=${taste.lang}&sort=rating`}
          items={moreItems}
          loading={more.isPending}
          error={more.isError ? more.error : undefined}
          onRetry={() => void more.refetch()}
        />
      )}
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { CardSkeleton, TitleCard } from '../components/TitleCard'
import { useRegion } from '../context/RegionContext'
import { api } from '../lib/api'
import { GENRE_PAGES, LANGUAGE_PAGES, genrePage, languagePage } from '../lib/collections'
import type { TitleCardData } from '../lib/types'
import NotFound from './NotFound'

const DEFAULT_TITLE = 'StreamScout - Where to watch any movie or series'

function Grid({ items, loading }: { items?: TitleCardData[]; loading: boolean }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
      {loading
        ? Array.from({ length: 10 }, (_, i) => <CardSkeleton key={i} />)
        : items?.map((item, i) => <TitleCard key={`${item.media_type}-${item.id}`} item={item} delay={i} />)}
    </div>
  )
}

function Shell({ title, heading, intro, loading, error, onRetry, items, others }: {
  title: string
  heading: string
  intro: string
  loading: boolean
  error: unknown
  onRetry: () => void
  items?: TitleCardData[]
  others: Array<{ to: string; label: string }>
}) {
  useEffect(() => {
    document.title = title
    return () => {
      document.title = DEFAULT_TITLE
    }
  }, [title])
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{heading}</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted">{intro}</p>
      {error ? (
        <div className="mt-6">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : items && items.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Nothing to show here right now. Try again later.</p>
      ) : (
        <Grid items={items} loading={loading} />
      )}
      <nav aria-label="More lists" className="mt-10 flex flex-wrap gap-2">
        {others.map((o) => (
          <Link key={o.to} to={o.to} className="chip px-3 py-1.5 text-sm">
            {o.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

export function LatestByLanguage() {
  const { slug } = useParams()
  const page = languagePage(slug)
  const { region } = useRegion()
  const q = useQuery({
    queryKey: ['latest', page?.code, region],
    queryFn: () => api.latest(page!.code, region),
    enabled: !!page,
    staleTime: 5 * 60_000,
  })
  if (!page) return <NotFound />
  return (
    <Shell
      title={`New ${page.label} movies and web series on OTT | StreamScout`}
      heading={`New ${page.label} movies and web series`}
      intro={`The latest ${page.label} movies and web series, taken from TMDB. Open a title to see which OTT platforms stream it in your region. Availability changes often, so confirm on the platform before subscribing.`}
      loading={q.isPending}
      error={q.error}
      onRetry={() => void q.refetch()}
      items={q.data}
      others={[
        ...LANGUAGE_PAGES.filter((l) => l.slug !== page.slug).map((l) => ({ to: `/latest/${l.slug}`, label: l.label })),
        { to: '/coming-soon', label: 'Coming soon' },
      ]}
    />
  )
}

export function PopularByGenre() {
  const { slug } = useParams()
  const page = genrePage(slug)
  const { region } = useRegion()
  const q = useQuery({
    queryKey: ['genre-page', page?.slug, region],
    queryFn: async () => {
      const [movies, shows] = await Promise.all([
        page?.movie ? api.byGenre('movie', page.movie, region) : Promise.resolve([]),
        page?.tv ? api.byGenre('tv', page.tv, region) : Promise.resolve([]),
      ])
      // Alternate movies and series so both show near the top, and drop any repeat.
      const out: TitleCardData[] = []
      const seen = new Set<string>()
      for (let i = 0; i < Math.max(movies.length, shows.length); i++) {
        for (const item of [movies[i], shows[i]]) {
          if (!item) continue
          const key = `${item.media_type}-${item.id}`
          if (!seen.has(key)) {
            seen.add(key)
            out.push(item)
          }
        }
      }
      return out
    },
    enabled: !!page,
    staleTime: 5 * 60_000,
  })
  if (!page) return <NotFound />
  const kinds = page.movie && page.tv ? 'movies and web series' : 'movies'
  return (
    <Shell
      title={`Popular ${page.label} ${kinds} on OTT | StreamScout`}
      heading={`Popular ${page.label} ${kinds}`}
      intro={`Popular ${page.label.toLowerCase()} ${kinds}, taken from TMDB. Open a title to see which OTT platforms stream it in your region. Availability changes often, so confirm on the platform before subscribing.`}
      loading={q.isPending}
      error={q.error}
      onRetry={() => void q.refetch()}
      items={q.data}
      others={[
        ...GENRE_PAGES.filter((g) => g.slug !== page.slug).map((g) => ({ to: `/genre/${g.slug}`, label: g.label })),
        { to: '/browse', label: 'Browse everything' },
      ]}
    />
  )
}

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { FiltersPanel } from '../components/FiltersPanel'
import { Pagination } from '../components/Pagination'
import { GridSkeleton, TitleCard } from '../components/TitleCard'
import { useRegion } from '../context/RegionContext'
import { useDebounce } from '../hooks/useDebounce'
import { useHealth } from '../hooks/useHealth'
import { api } from '../lib/api'
import type { BrowseFilters } from '../lib/types'

const DEFAULTS: BrowseFilters = {
  q: '', type: 'all', genre: '', language: '', country: '', provider: '', availability: '',
  year_from: '', year_to: '', min_imdb: '', sort: 'relevance', page: 1,
}

function parse(sp: URLSearchParams): BrowseFilters {
  const type = sp.get('type')
  const availability = sp.get('availability') as BrowseFilters['availability'] | null
  return {
    q: sp.get('q') ?? '',
    type: type === 'movie' || type === 'tv' ? type : 'all',
    genre: /^\d+$/.test(sp.get('genre') ?? '') ? sp.get('genre')! : '',
    language: sp.get('language') ?? '',
    country: sp.get('country') ?? '',
    provider: /^\d+$/.test(sp.get('provider') ?? '') ? sp.get('provider')! : '',
    availability: availability && ['stream', 'free', 'rent', 'buy'].includes(availability) ? availability : '',
    year_from: sp.get('year_from') ?? '',
    year_to: sp.get('year_to') ?? '',
    min_imdb: sp.get('min_imdb') ?? '',
    sort: sp.get('sort') ?? 'relevance',
    page: Math.max(1, Number(sp.get('page')) || 1),
  }
}

function serialize(f: BrowseFilters): URLSearchParams {
  const sp = new URLSearchParams()
  ;(Object.keys(DEFAULTS) as Array<keyof BrowseFilters>).forEach((k) => {
    if (String(f[k]) !== String(DEFAULTS[k]) && f[k] !== '') sp.set(k, String(f[k]))
  })
  return sp
}

export default function Browse() {
  const [sp, setSp] = useSearchParams()
  const { region } = useRegion()
  const filters = useMemo(() => parse(sp), [sp])
  const health = useHealth()
  const [showFilters, setShowFilters] = useState(false)
  const [qInput, setQInput] = useState(filters.q)
  const debouncedQ = useDebounce(qInput, 400)

  const update = (patch: Partial<BrowseFilters>) =>
    setSp(serialize({ ...filters, ...patch, page: patch.page ?? 1 }), { replace: true })

  // Keep the local text box in sync with the URL (e.g. when searching from the navbar).
  useEffect(() => setQInput(filters.q), [filters.q])
  useEffect(() => {
    if (debouncedQ.trim() !== filters.q.trim()) update({ q: debouncedQ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ])

  const mediaForLists = filters.type === 'tv' ? 'tv' : 'movie'
  const genres = useQuery({ queryKey: ['genres', filters.type], queryFn: () => api.genres(filters.type), staleTime: 24 * 3600_000 })
  const providers = useQuery({ queryKey: ['providers', mediaForLists, region], queryFn: () => api.providers(mediaForLists, region), staleTime: 24 * 3600_000 })
  const countries = useQuery({ queryKey: ['countries'], queryFn: api.countries, staleTime: 24 * 3600_000 })

  const results = useQuery({
    queryKey: ['browse', filters, region],
    queryFn: () => api.browse(filters, region),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
  })

  useEffect(() => window.scrollTo({ top: 0, behavior: 'smooth' }), [filters.page])

  const chips: Array<{ label: string; clear: Partial<BrowseFilters> }> = []
  if (filters.type !== 'all') chips.push({ label: filters.type === 'tv' ? 'Web series' : 'Movies', clear: { type: 'all', genre: '', provider: '' } })
  if (filters.genre) chips.push({ label: genres.data?.find((g) => String(g.id) === filters.genre)?.name ?? 'Genre', clear: { genre: '' } })
  if (filters.language) chips.push({ label: { te: 'Telugu', ta: 'Tamil', hi: 'Hindi', ml: 'Malayalam', kn: 'Kannada', en: 'English' }[filters.language] ?? filters.language.toUpperCase(), clear: { language: '' } })
  if (filters.provider) chips.push({ label: providers.data?.find((p) => String(p.id) === filters.provider)?.name ?? 'Platform', clear: { provider: '', availability: '' } })
  if (filters.min_imdb) chips.push({ label: `IMDb ${filters.min_imdb}+`, clear: { min_imdb: '' } })
  if (filters.country) chips.push({ label: countries.data?.find((c) => c.code === filters.country)?.name ?? filters.country, clear: { country: '' } })
  if (filters.year_from || filters.year_to) chips.push({ label: `${filters.year_from || '…'}–${filters.year_to || '…'}`, clear: { year_from: '', year_to: '' } })

  const data = results.data
  const heading = filters.q ? `Results for “${filters.q}”` : filters.type === 'tv' ? 'Web series' : filters.type === 'movie' ? 'Movies' : 'Browse movies & series'

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{heading}</h1>
          {data && (
            <p className="mt-1 text-sm text-muted" aria-live="polite">
              {data.exact_total ? `${data.total_results.toLocaleString()} titles` : 'Matches from the most relevant titles'}
              {results.isFetching && ' · updating…'}
            </p>
          )}
        </div>
        <button type="button" className="btn-ghost lg:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filters {chips.length > 0 && `(${chips.length})`}
        </button>
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-full border border-line bg-surface px-4 focus-within:border-accent">
        <Search className="h-4 w-4 text-muted" aria-hidden />
        <input
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder="Search by title… (leave empty to browse with filters)"
          aria-label="Search by title"
          className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        {qInput && (
          <button type="button" onClick={() => { setQInput(''); update({ q: '' }) }} aria-label="Clear search" className="text-muted hover:text-fg">
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      {chips.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={() => update(c.clear)} className="chip chip-active" aria-label={`Remove filter ${c.label}`}>
              {c.label} <X className="h-3 w-3" aria-hidden />
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
        <aside className={`${showFilters ? 'block' : 'hidden'} card-surface h-fit p-5 lg:sticky lg:top-24 lg:block`}>
          <FiltersPanel
            filters={filters}
            onChange={update}
            onReset={() => setSp(new URLSearchParams(filters.q ? { q: filters.q } : {}), { replace: true })}
            genres={genres.data ?? []}
            providers={providers.data ?? []}
            countries={countries.data ?? []}
            imdbEnabled={health.data?.integrations.omdb ?? false}
            region={region}
          />
        </aside>

        <section aria-label="Results" aria-busy={results.isFetching}>
          {results.isPending ? (
            <GridSkeleton />
          ) : results.isError && !data ? (
            <ErrorState error={results.error} onRetry={() => void results.refetch()} />
          ) : data ? (
            <>
              {results.isError && <div className="mb-4"><ErrorState error={results.error} onRetry={() => void results.refetch()} compact /></div>}
              {data.results.length === 0 ? (
                <div className="card-surface p-10 text-center">
                  <p className="text-lg font-semibold">No titles match these filters</p>
                  <p className="mt-1 text-sm text-muted">
                    {data.notes.length > 0 ? 'None of the titles scanned on this page matched. Try the next page, or relax a filter.' : 'Try removing a filter or searching a different title.'}
                  </p>
                </div>
              ) : (
                <div className={`grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 ${results.isFetching ? 'opacity-60 transition-opacity' : ''}`}>
                  {data.results.map((item) => (
                    <TitleCard key={`${item.media_type}-${item.id}`} item={item} />
                  ))}
                </div>
              )}
              {data.notes.map((n) => (
                <p key={n} className="mt-4 text-xs text-muted">{n}</p>
              ))}
              <Pagination page={data.page} totalPages={data.total_pages} onChange={(page) => update({ page })} />
            </>
          ) : null}
        </section>
      </div>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Calendar, Clock, ExternalLink, Globe, Languages, Play, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AvailabilityPanel } from '../components/AvailabilityPanel'
import { ErrorState } from '../components/ErrorState'
import { ListButtons } from '../components/ListButtons'
import { PeopleRow } from '../components/PeopleRow'
import { Poster } from '../components/Poster'
import { RatingsPanel } from '../components/RatingsPanel'
import { Row } from '../components/Row'
import { ShareButton } from '../components/ShareButton'
import { TrailerModal } from '../components/TrailerModal'
import { useLibrary } from '../context/LibraryContext'
import { api } from '../lib/api'
import type { MediaType, TitleDetail as Detail } from '../lib/types'
import { formatDate, formatRuntime, safeHref } from '../lib/utils'
import NotFound from './NotFound'

function Fact({ icon: Icon, label, children }: { icon: typeof Clock; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="text-sm font-medium">{children}</p>
      </div>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading title">
      <div className="skeleton h-72 !rounded-none sm:h-96" />
      <div className="mx-auto -mt-32 grid max-w-7xl gap-6 px-4 sm:px-6 md:grid-cols-[16rem_1fr]">
        <div className="skeleton aspect-[2/3] w-44 md:w-full" />
        <div className="space-y-3 pt-24">
          <div className="skeleton h-9 w-2/3" />
          <div className="skeleton h-4 w-1/2" />
          <div className="skeleton h-24 w-full" />
        </div>
      </div>
    </div>
  )
}

function Body({ d }: { d: Detail }) {
  const [trailerOpen, setTrailerOpen] = useState(false)
  const lib = useLibrary()
  const { addRecent } = lib
  useEffect(() => {
    addRecent({ id: d.id, media_type: d.media_type, title: d.title, poster: d.poster, year: d.year })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.id, d.media_type])

  const card = { id: d.id, media_type: d.media_type, title: d.title, poster: d.poster, year: d.year }
  const runtime = formatRuntime(d.runtime_minutes)
  const released = formatDate(d.release_date)
  const makers = d.media_type === 'tv' ? d.creators : d.directors
  const makersLabel = d.media_type === 'tv' ? 'Created by' : 'Director'
  const trailerLink = safeHref(d.trailer?.url)
  const shareText = `${d.title}${d.year ? ` (${d.year})` : ''} on OTT Finder - see ratings and where to watch it.`

  return (
    <>
      <div className="relative isolate">
        {d.backdrop ? (
          <img src={d.backdrop} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40" fetchPriority="high" />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/85 to-bg/40" />
        <div className="mx-auto grid max-w-7xl gap-6 px-4 pb-8 pt-10 sm:px-6 sm:pt-14 md:grid-cols-[16rem_1fr] md:gap-8">
          <Poster src={d.poster} alt={`${d.title} poster`} className="w-40 shadow-card md:w-full" />
          <div className="space-y-4">
            <div>
              <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
                {d.title} {d.year && <span className="font-medium text-muted">({d.year})</span>}
              </h1>
              {d.tagline && <p className="mt-1 italic text-muted">{d.tagline}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="chip">{d.media_type === 'tv' ? 'Web series' : 'Movie'}</span>
              {d.certification && (
                <span className="chip" title={`Certification (${d.certification.region})`}>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> {d.certification.value}
                </span>
              )}
              {d.status && d.status !== 'Released' && d.status !== 'Ended' && <span className="chip chip-active">{d.status}</span>}
              {d.genres.map((g) => (
                <span key={g.id} className="chip">{g.name}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {d.trailer && (
                <button type="button" className="btn-primary" onClick={() => setTrailerOpen(true)}>
                  <Play className="h-4 w-4 fill-current" aria-hidden /> Watch trailer
                </button>
              )}
              <ListButtons card={card} />
              <ShareButton title={d.title} text={shareText} />
            </div>
            <p className="max-w-3xl text-[15px] leading-relaxed">{d.overview || 'No storyline has been published for this title yet.'}</p>
            <div className="grid max-w-3xl grid-cols-2 gap-x-6 gap-y-4 pt-2 sm:grid-cols-3">
              {released && <Fact icon={Calendar} label="Release date">{released}</Fact>}
              {runtime && <Fact icon={Clock} label={d.media_type === 'tv' ? 'Episode runtime' : 'Runtime'}>{runtime}</Fact>}
              {d.language_name && <Fact icon={Languages} label="Language">{d.language_name}</Fact>}
              {d.media_type === 'tv' && d.seasons ? (
                <Fact icon={Calendar} label="Seasons">{d.seasons} season{d.seasons > 1 ? 's' : ''}{d.episodes ? ` · ${d.episodes} episodes` : ''}</Fact>
              ) : null}
              {makers.length > 0 && <Fact icon={Play} label={makersLabel}>{makers.map((m) => m.name).join(', ')}</Fact>}
              {d.countries.length > 0 && <Fact icon={Globe} label="Country">{d.countries.join(', ')}</Fact>}
            </div>
            <div className="flex flex-wrap gap-4 pt-1 text-sm">
              {d.imdb_url && (
                <a href={d.imdb_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                  IMDb page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
              <a href={d.tmdb_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                TMDB page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
              {trailerLink && (
                <a href={trailerLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                  Trailer on YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-10 px-4 pb-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          <AvailabilityPanel type={d.media_type} id={d.id} />
          <RatingsPanel type={d.media_type} id={d.id} />
        </div>

        <section aria-labelledby="cast-h">
          <h2 id="cast-h" className="mb-3 text-lg font-bold">Cast</h2>
          <PeopleRow people={d.cast} />
        </section>
        {d.crew.length > 0 && (
          <section aria-labelledby="crew-h">
            <h2 id="crew-h" className="mb-3 text-lg font-bold">Crew</h2>
            <PeopleRow people={d.crew} />
          </section>
        )}

        {d.similar.length > 0 && <Row title={`Similar ${d.media_type === 'tv' ? 'series' : 'movies'}`} items={d.similar} />}
        {d.recommendations.length > 0 && <Row title="You might also like" items={d.recommendations} />}
      </div>

      {trailerOpen && d.videos.length > 0 && <TrailerModal videos={d.videos} title={d.title} onClose={() => setTrailerOpen(false)} />}
    </>
  )
}

export default function TitleDetailPage() {
  const params = useParams()
  const type = params.type as MediaType
  const id = Number(params.id)
  const valid = (type === 'movie' || type === 'tv') && Number.isInteger(id) && id > 0

  const q = useQuery({
    queryKey: ['title', type, id],
    queryFn: () => api.title(type, id),
    enabled: valid,
    staleTime: 10 * 60_000,
    retry: (count, err) => (err as { status?: number }).status !== 404 && count < 1,
  })

  useEffect(() => {
    if (q.data) document.title = `${q.data.title}${q.data.year ? ` (${q.data.year})` : ''} - Where to watch | OTT Finder`
    return () => {
      document.title = 'OTT Finder - Where to watch any movie or series'
    }
  }, [q.data])

  if (!valid) return <NotFound />
  if (q.isPending) return <DetailSkeleton />
  if (q.isError) {
    if ((q.error as { status?: number }).status === 404) return <NotFound />
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </div>
    )
  }
  return <Body d={q.data} />
}

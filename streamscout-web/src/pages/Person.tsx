import { useQuery } from '@tanstack/react-query'
import { Cake, ExternalLink, MapPin, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { Row } from '../components/Row'
import { TitleCard } from '../components/TitleCard'
import { api } from '../lib/api'
import { formatDate, safeHref } from '../lib/utils'
import NotFound from './NotFound'

function PersonSkeleton() {
return (
<div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[16rem_1fr]" aria-busy="true" aria-label="Loading person">
<div className="skeleton aspect-[2/3] w-44 md:w-full" />
<div className="space-y-3">
<div className="skeleton h-9 w-2/3" />
<div className="skeleton h-4 w-1/3" />
<div className="skeleton h-40 w-full" />
</div>
</div>
)
}

export default function PersonPage() {
const params = useParams()
const id = Number(params.id)
const valid = Number.isInteger(id) && id > 0
const [expanded, setExpanded] = useState(false)
const [imgFailed, setImgFailed] = useState(false)
const [showAll, setShowAll] = useState(false)
const q = useQuery({
queryKey: ['person', id],
queryFn: () => api.person(id),
enabled: valid,
staleTime: 30 * 60_000,
retry: (count, err) => (err as { status?: number }).status !== 404 && count < 1,
})
useEffect(() => {
if (q.data) document.title = `${q.data.name} – StreamScout`
}, [q.data])

if (!valid) return <NotFound />
if (q.isPending) return <PersonSkeleton />
if (q.isError) {
if ((q.error as { status?: number }).status === 404) return <NotFound />
return (
<div className="mx-auto max-w-2xl px-4 py-16">
<ErrorState error={q.error} onRetry={() => void q.refetch()} />
</div>
)
}
const p = q.data
const bio = p.biography
const longBio = bio.length > 700
const born = formatDate(p.birthday)
const died = formatDate(p.deathday)
const films = showAll ? p.filmography : p.filmography.slice(0, 20)
return (
<div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
<div className="grid gap-6 md:grid-cols-[16rem_1fr]">
<div>
{p.profile && !imgFailed ? (
<img src={p.profile} alt={p.name} onError={() => setImgFailed(true)} className="w-44 rounded-xl border border-line object-cover shadow-lg md:w-full" />
) : (
<span className="grid aspect-[2/3] w-44 place-items-center rounded-xl border border-line bg-surface2 text-muted md:w-full">
<User className="h-12 w-12" aria-hidden />
</span>
)}
</div>
<div>
<h1 className="text-3xl font-extrabold sm:text-4xl">{p.name}</h1>
{p.known_for_department && <p className="mt-1 text-sm text-muted">{p.known_for_department}</p>}
<div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
{born && (
<span className="flex items-center gap-2"><Cake className="h-4 w-4 text-accent" aria-hidden />Born {born}{died ? ` · Died ${died}` : ''}</span>
)}
{p.place_of_birth && (
<span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-accent" aria-hidden />{p.place_of_birth}</span>
)}
</div>
{p.also_known_as.length > 0 && <p className="mt-2 text-xs text-muted">Also known as {p.also_known_as.join(', ')}</p>}
<h2 className="mb-1 mt-6 text-lg font-bold">Biography</h2>
{bio ? (
<>
<p className={`whitespace-pre-line text-sm leading-relaxed text-muted ${longBio && !expanded ? 'line-clamp-6' : ''}`}>{bio}</p>
{longBio && (
<button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-sm font-semibold text-accent">
{expanded ? 'Show less' : 'Read more'}
</button>
)}
</>
) : (
<p className="text-sm text-muted">No biography is available for this person yet.</p>
)}
<div className="mt-4 flex flex-wrap gap-3 text-sm">
{safeHref(p.imdb_url) && (
<a href={safeHref(p.imdb_url)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent">IMDb <ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
)}
<a href={p.tmdb_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent">TMDB <ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
</div>
</div>
</div>
{p.known_for.length > 0 && <Row title="Known for" items={p.known_for} />}
{p.filmography.length > 0 && (
<section aria-labelledby="film-h">
<h2 id="film-h" className="mb-3 text-lg font-bold">Filmography</h2>
<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
{films.map((t) => <TitleCard key={`${t.media_type}-${t.id}`} item={t} />)}
</div>
{p.filmography.length > 20 && (
<button type="button" onClick={() => setShowAll((v) => !v)} className="btn-ghost mt-4">
{showAll ? 'Show fewer' : `Show all ${p.filmography.length}`}
</button>
)}
</section>
)}
<p className="text-center text-xs text-muted"><Link to="/" className="underline">Back to home</Link></p>
</div>
)
}

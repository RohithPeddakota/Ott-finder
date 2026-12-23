import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MusicCard } from '../components/MusicCard'
import { OriginalSongs } from '../components/OriginalSongs'
import { api } from '../lib/api'
import { useIsAdmin } from '../lib/useIsAdmin'

const MOODS = [
  ['Telugu', 'telugu movie'],
  ['Hindi', 'bollywood film songs'],
  ['Tamil', 'tamil film songs'],
  ['Malayalam', 'malayalam film songs'],
  ['Kannada', 'kannada film songs'],
  ['Punjabi', 'punjabi songs'],
  ['English', 'movie soundtrack'],
] as const

export default function MusicPage() {
  const { admin } = useIsAdmin()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [chip, setChip] = useState<string | null>(null)
  useEffect(() => {
    document.title = 'Free music and movie songs | StreamScout'
  }, [])
  const query = term.length >= 2 ? term : chip
  const results = useQuery({ queryKey: ['songs', query], queryFn: () => api.songSearch(query as string), enabled: !!query, staleTime: 12 * 3600_000, retry: false })
  const err = results.error as { code?: string } | null
  const notReady = results.isError && !!err?.code?.endsWith('_not_configured')
  const busy = results.isError && err?.code === 'music_busy'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold sm:text-3xl">Music</h1>
      <p className="mt-1 max-w-xl text-sm text-muted">Search movie songs and soundtracks, then press play. Songs play in YouTube&apos;s own player, from the labels&apos; official videos, and keep playing while you browse StreamScout.</p>

      {admin && (
        <p className="mt-6">
          <Link to="/music/upload" className="inline-flex rounded-full border border-accent px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/10">Upload a song</Link>
        </p>
      )}
      <OriginalSongs />

      <h2 className="mb-1 mt-10 text-lg font-bold">Movie songs</h2>
      <p className="text-sm text-muted">Official song videos from the film labels.</p>
      <form
        className="mt-3 flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setTerm(text.trim())
          setChip(null)
        }}
      >
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-surface2/60 px-3 py-2.5 focus-within:border-accent">
          <Search className="h-4 w-4 text-muted" aria-hidden />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a song, movie or artist" aria-label="Search music" className="w-full bg-transparent text-sm outline-none" />
        </label>
        <button type="submit" disabled={text.trim().length < 2} className="rounded-xl bg-accent px-4 text-sm font-bold text-white disabled:opacity-50">Search</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Browse by language">
        {MOODS.map(([label, q]) => (
          <button
            key={label}
            type="button"
            aria-pressed={chip === q}
            onClick={() => { setChip(chip === q ? null : q); setText(''); setTerm('') }}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${chip === q ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface2/60 text-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {query && <h2 className="mb-3 mt-8 text-lg font-bold">{term.length >= 2 ? `Results for “${term}”` : `${MOODS.find(([, q]) => q === chip)?.[0]} songs`}</h2>}
      {!query ? (
        <p className="mt-8 text-sm text-muted">Pick a language above, or search for a song or movie.</p>
      ) : notReady ? (
        <p className="text-sm text-muted">Music isn&apos;t switched on yet. Check back soon.</p>
      ) : busy ? (
        <p className="text-sm text-muted">Music search has reached its limit for today. Try again tomorrow.</p>
      ) : results.isError ? (
        <p role="alert" className="text-sm text-red-400">Couldn&apos;t load music. Check your connection and try again.</p>
      ) : results.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : results.data.length === 0 ? (
        <p className="text-sm text-muted">Nothing found. Try another spelling.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {results.data.map((m) => (
            <li key={`${m.kind}-${m.id}`}>
              <MusicCard item={m} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-8 text-xs text-muted">Movie songs are YouTube&apos;s official videos, and we don&apos;t host any film audio. StreamScout Originals are songs uploaded by the site owner.</p>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MusicCard } from '../components/MusicCard'
import { api } from '../lib/api'

const MOODS = [
  ['Telugu', 'telugu film songs'],
  ['Hindi', 'bollywood film songs'],
  ['Tamil', 'tamil film songs'],
  ['Malayalam', 'malayalam film songs'],
  ['Kannada', 'kannada film songs'],
  ['Punjabi', 'punjabi songs'],
  ['English', 'movie soundtrack'],
] as const

export default function MusicPage() {
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [chip, setChip] = useState<string | null>(null)
  useEffect(() => {
    document.title = 'Free music and movie songs | StreamScout'
  }, [])
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 350)
    return () => clearTimeout(t)
  }, [text])
  const query = term.length >= 2 ? term : chip
  const results = useQuery({ queryKey: ['music', query ?? 'new'], queryFn: () => (query ? api.musicSearch(query) : api.musicNew()), staleTime: 3600_000, retry: false })
  const notReady = results.isError && (results.error as { code?: string } | null)?.code === 'spotify_not_configured'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold sm:text-3xl">Music</h1>
      <p className="mt-1 max-w-xl text-sm text-muted">Search movie songs and soundtracks, then press play. Songs play in Spotify&apos;s own player and keep playing while you browse StreamScout.</p>

      <label className="mt-5 flex max-w-xl items-center gap-2 rounded-xl border border-line bg-surface2/60 px-3 py-2.5 focus-within:border-accent">
        <Search className="h-4 w-4 text-muted" aria-hidden />
        <input value={text} onChange={(e) => { setText(e.target.value); setChip(null) }} placeholder="Search a song, movie or artist" aria-label="Search music" className="w-full bg-transparent text-sm outline-none" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Browse by language">
        {MOODS.map(([label, q]) => (
          <button
            key={label}
            type="button"
            aria-pressed={chip === q}
            onClick={() => { setChip(chip === q ? null : q); setText('') }}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${chip === q ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface2/60 text-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold">{query ? (term.length >= 2 ? `Results for “${term}”` : MOODS.find(([, q]) => q === chip)?.[0] + ' songs') : 'New releases'}</h2>
      {notReady ? (
        <p className="text-sm text-muted">Music isn&apos;t switched on yet. Check back soon.</p>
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
      <p className="mt-8 text-xs text-muted">Music and artwork from Spotify. Lyrics aren&apos;t shown here; open a song in Spotify to see them where available.</p>
    </div>
  )
}

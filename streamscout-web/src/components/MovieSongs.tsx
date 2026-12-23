import { useQuery } from '@tanstack/react-query'
import { Loader2, Music2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { MusicCard } from './MusicCard'

// Official song videos for a movie. It loads only when asked, so a movie page never uses YouTube's daily search allowance on its own.
export function MovieSongs({ title, year }: { title: string; year: number | null }) {
  const [asked, setAsked] = useState(false)
  const q = useQuery({ queryKey: ['movie-songs', title, year], queryFn: () => api.movieSongs(title, year), enabled: asked, staleTime: 12 * 3600_000, retry: false })
  return (
    <section aria-labelledby="songs-h">
      <h2 id="songs-h" className="mb-3 text-lg font-bold">Songs</h2>
      {!asked ? (
        <button type="button" onClick={() => setAsked(true)} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface2/60 px-4 py-2 text-sm font-semibold hover:border-accent">
          <Music2 className="h-4 w-4 text-accent" aria-hidden /> Find songs from this movie
        </button>
      ) : q.isPending ? (
        <p className="inline-flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Looking for songs…</p>
      ) : q.isError ? (
        <p role="alert" className="text-sm text-muted">Songs aren&apos;t available right now. Try again later.</p>
      ) : q.data.length === 0 ? (
        <p className="text-sm text-muted">No official songs found for this movie.</p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {q.data.map((m) => (
              <li key={m.id}>
                <MusicCard item={m} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Played in YouTube&apos;s own player from the labels&apos; videos.</p>
        </>
      )}
    </section>
  )
}

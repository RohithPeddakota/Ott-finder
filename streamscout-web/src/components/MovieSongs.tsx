import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { MusicCard } from './MusicCard'

// Soundtrack albums for a movie, matched by name on Spotify. Hidden when Spotify has nothing or is not set up.
export function MovieSongs({ title, year }: { title: string; year: number | null }) {
  const q = useQuery({ queryKey: ['music-movie', title, year], queryFn: () => api.musicMovie(title, year), staleTime: 6 * 3600_000, retry: false })
  if (!q.data || q.data.length === 0) return null
  return (
    <section aria-labelledby="songs-h">
      <h2 id="songs-h" className="mb-3 text-lg font-bold">Songs</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {q.data.map((m) => (
          <li key={m.id}>
            <MusicCard item={m} />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Played in Spotify&apos;s own player. Without a Spotify account you hear 30-second previews.</p>
    </section>
  )
}

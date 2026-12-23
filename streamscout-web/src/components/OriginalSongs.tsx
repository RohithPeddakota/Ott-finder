import { useQuery } from '@tanstack/react-query'
import { Music2, Pause, Play } from 'lucide-react'
import { useAudioPlayer } from '../context/AudioPlayerContext'
import { fetchSongs, songFileUrl } from '../lib/songs'

// Songs uploaded by the site owner, played in our own player.
export function OriginalSongs() {
  const q = useQuery({ queryKey: ['own-songs'], queryFn: fetchSongs, staleTime: 5 * 60_000, retry: 1 })
  const a = useAudioPlayer()
  if (q.isPending || q.isError || !q.data || q.data.length === 0) return null
  const songs = q.data
  return (
    <section aria-labelledby="orig-h" className="mt-8">
      <h2 id="orig-h" className="mb-3 text-lg font-bold">StreamScout Originals</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {songs.map((s, i) => {
          const on = a.song?.id === s.id
          const cover = songFileUrl(s.cover_path)
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => (on ? a.toggle() : a.play(songs, i))}
                aria-label={`${on && a.playing ? 'Pause' : 'Play'} ${s.title} by ${s.artist}`}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface2 ${on ? 'bg-accent/10' : ''}`}
              >
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface2">
                  {cover ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Music2 className="m-auto mt-3 h-6 w-6 text-muted" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-semibold ${on ? 'text-accent' : ''}`}>{s.title}</span>
                  <span className="block truncate text-xs text-muted">{s.artist}{s.lyrics ? ' · Lyrics' : ''}</span>
                </span>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-white">
                  {on && a.playing ? <Pause className="h-4 w-4 fill-current" aria-hidden /> : <Play className="h-4 w-4 translate-x-px fill-current" aria-hidden />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

import { Music2, Play } from 'lucide-react'
import { useMusicPlayer } from '../context/MusicPlayerContext'
import type { MusicItem } from '../lib/types'

export function MusicCard({ item }: { item: MusicItem }) {
  const { play, current } = useMusicPlayer()
  const on = current?.id === item.id
  return (
    <button
      type="button"
      onClick={() => play(item)}
      aria-label={`Play ${item.name} by ${item.artists}`}
      aria-pressed={on}
      className={`group w-full rounded-xl border p-2 text-left transition ${on ? 'border-accent bg-accent/10' : 'border-line bg-surface2/40 hover:border-accent/60'}`}
    >
      <span className={`relative block overflow-hidden rounded-lg bg-surface2 ${item.kind === 'video' ? 'aspect-video' : 'aspect-square'}`}>
        {item.image ? <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Music2 className="m-auto h-8 w-8 text-muted" aria-hidden />}
        <span className="absolute bottom-2 right-2 grid h-10 w-10 place-items-center rounded-full bg-accent text-white opacity-90 shadow-lg transition group-hover:scale-105">
          <Play className="h-5 w-5 translate-x-px fill-current" aria-hidden />
        </span>
      </span>
      <span className="mt-2 line-clamp-2 text-sm font-semibold">{item.name}</span>
      <span className="block truncate text-xs text-muted">
        {item.kind === 'album' ? 'Album · ' : ''}{item.artists}
        {item.year ? ` · ${item.year}` : ''}
      </span>
    </button>
  )
}

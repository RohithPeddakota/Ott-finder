import { FileText, Pause, Play, Repeat1, SkipBack, SkipForward, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAudioPlayer } from '../context/AudioPlayerContext'
import { parseLyrics, songFileUrl } from '../lib/songs'
import { useNavHeight } from '../lib/useNavHeight'

const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00')

export function AudioPlayerBar() {
  const a = useAudioPlayer()
  const navH = useNavHeight(a.song)
  const [showLyrics, setShowLyrics] = useState(false)
  const lyrics = useMemo(() => parseLyrics(a.song?.lyrics ?? null), [a.song])
  const hasLyrics = lyrics.lines.some((l) => l.text)
  const box = useRef<HTMLDivElement>(null)
  const activeLine = useMemo(() => {
    if (!lyrics.synced) return -1
    let found = -1
    lyrics.lines.forEach((l, i) => {
      if ((l.time as number) <= a.time + 0.25) found = i
    })
    return found
  }, [lyrics, a.time])

  useEffect(() => setShowLyrics(false), [a.song?.id])
  useEffect(() => {
    if (!showLyrics || activeLine < 0 || !box.current) return
    const el = box.current.children[activeLine] as HTMLElement | undefined
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current.scrollTo({ top: el.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2, behavior: reduce ? 'auto' : 'smooth' })
  }, [activeLine, showLyrics])

  if (!a.song) return null
  const cover = songFileUrl(a.song.cover_path)
  return (
    <>
      <div aria-hidden style={{ height: 120 + navH }} />
      <section aria-label="Music player" style={{ bottom: navH }} className="fixed inset-x-0 z-[45] border-t border-line bg-surface/95 shadow-2xl backdrop-blur">
        {showLyrics && hasLyrics && (
          <div ref={box} className="mx-auto max-h-[38vh] max-w-2xl overflow-y-auto px-5 py-4 text-center" aria-label="Lyrics">
            {lyrics.lines.map((l, i) => (
              <p key={i} className={`min-h-[1.5rem] py-0.5 text-base transition-colors ${lyrics.synced ? (i === activeLine ? 'font-bold text-accent' : 'text-muted') : 'text-fg'}`}>
                {l.text || '\u00a0'}
              </p>
            ))}
          </div>
        )}
        <div className="mx-auto max-w-3xl px-3 pb-3 pt-2 sm:px-4">
          <div className="flex items-center gap-3">
            {cover ? <img src={cover} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-12 shrink-0 rounded-lg bg-surface2" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{a.song.title}</p>
              <p className="truncate text-xs text-muted">{a.song.artist}</p>
            </div>
            {hasLyrics && (
              <button type="button" onClick={() => setShowLyrics((v) => !v)} aria-pressed={showLyrics} aria-label="Lyrics" className={`btn-ghost !p-2 ${showLyrics ? '!border-accent text-accent' : ''}`}>
                <FileText className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" onClick={a.toggleRepeat} aria-pressed={a.repeat} aria-label="Repeat this song" className={`btn-ghost !p-2 ${a.repeat ? '!border-accent text-accent' : ''}`}>
              <Repeat1 className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={a.close} aria-label="Close player" className="btn-ghost !p-2">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="w-9 text-right text-xs tabular-nums text-muted">{clock(a.time)}</span>
            <input
              type="range"
              min={0}
              max={a.duration || 0}
              step={0.5}
              value={Math.min(a.time, a.duration || 0)}
              onChange={(e) => a.seek(Number(e.target.value))}
              aria-label="Seek"
              className="h-1 flex-1 accent-[var(--accent,#facc15)]"
            />
            <span className="w-9 text-xs tabular-nums text-muted">{clock(a.duration)}</span>
          </div>
          <div className="mt-1 flex items-center justify-center gap-4">
            <button type="button" onClick={a.prev} aria-label="Previous song" className="btn-ghost !p-2.5">
              <SkipBack className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={a.toggle} aria-label={a.playing ? 'Pause' : 'Play'} className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-lg">
              {a.playing ? <Pause className="h-6 w-6 fill-current" aria-hidden /> : <Play className="h-6 w-6 translate-x-px fill-current" aria-hidden />}
            </button>
            <button type="button" onClick={a.next} aria-label="Next song" className="btn-ghost !p-2.5">
              <SkipForward className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      </section>
    </>
  )
}

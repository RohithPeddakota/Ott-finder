import { ChevronDown, ChevronUp, ExternalLink, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMusicPlayer } from '../context/MusicPlayerContext'

export function MusicPlayerBar() {
  const { current, close } = useMusicPlayer()
  const [tall, setTall] = useState(false)
  const [navH, setNavH] = useState(0) // the phone menu bar stays visible under the player
  useEffect(() => {
    const read = () => setNavH((document.querySelector('nav[aria-label="Mobile"]') as HTMLElement | null)?.offsetHeight ?? 0)
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [current])
  useEffect(() => setTall(false), [current?.id])
  if (!current) return null
  const isVideo = current.kind === 'video'
  const height = tall ? 352 : 152
  return (
    <>
      <div aria-hidden style={{ height: (isVideo ? 300 : 200) + navH }} />
      <section aria-label="Music player" style={{ bottom: navH }} className="fixed inset-x-0 z-[45] border-t border-line bg-surface/95 shadow-2xl backdrop-blur">
        <div className="mx-auto max-w-3xl px-3 pb-3 pt-2 sm:px-4">
          <div className="mb-2 flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {current.name} <span className="font-normal text-muted">· {current.artists}</span>
            </p>
            {!isVideo && (
            <button type="button" onClick={() => setTall((t) => !t)} className="btn-ghost !p-1.5 text-xs" aria-expanded={tall} aria-label={tall ? 'Hide track list' : 'Show track list'}>
              {tall ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
            </button>
            )}
            <a href={current.url} target="_blank" rel="noopener noreferrer" className="btn-ghost !p-1.5" aria-label={isVideo ? 'Open on YouTube' : 'Open in Spotify'}>
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
            <button type="button" onClick={close} className="btn-ghost !p-1.5" aria-label="Close player">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <iframe
            key={current.embed_url}
            title={`${isVideo ? 'Video' : 'Spotify'} player: ${current.name}`}
            src={current.embed_url}
            width="100%"
            height={isVideo ? undefined : height}
            className={isVideo ? 'mx-auto aspect-video w-full max-w-md' : undefined}
            style={{ border: 0, borderRadius: 12, transition: 'height 300ms ease' }}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
          />
        </div>
      </section>
    </>
  )
}

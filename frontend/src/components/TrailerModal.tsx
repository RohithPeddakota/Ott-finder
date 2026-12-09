import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Video } from '../lib/types'
import { cn } from '../lib/utils'

interface Props {
  videos: Video[]
  title: string
  onClose: () => void
}

export function TrailerModal({ videos, title, onClose }: Props) {
  const [index, setIndex] = useState(0)
  const video = videos[index]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  if (!video) return null
  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} trailer`}
      onClick={onClose}
    >
      <div className="w-full max-w-4xl animate-pop" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between text-white">
          <p className="line-clamp-1 text-sm font-semibold">
            {title} · {video.name}
          </p>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/15" aria-label="Close trailer">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="aspect-video overflow-hidden rounded-2xl bg-black shadow-card">
          <iframe
            key={video.key}
            src={`${video.embed_url}?autoplay=1&rel=0`}
            title={`${title} - ${video.name}`}
            className="h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        {videos.length > 1 && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {videos.map((v, i) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setIndex(i)}
                className={cn('chip shrink-0', i === index && 'chip-active')}
              >
                {v.type}: {v.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

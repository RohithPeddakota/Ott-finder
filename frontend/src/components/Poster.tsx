import { Film } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/utils'

interface Props {
  src: string | null | undefined
  alt: string
  className?: string
  ratio?: string
  rounded?: string
}

export function Poster({ src, alt, className, ratio = 'aspect-[2/3]', rounded = 'rounded-2xl' }: Props) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const missing = !src || failed
  return (
    <div className={cn('relative overflow-hidden bg-surface2', ratio, rounded, className)}>
      {missing ? (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-surface2 to-surface p-3 text-center">
          <div className="flex flex-col items-center gap-2 text-muted">
            <Film className="h-8 w-8" aria-hidden />
            <span className="line-clamp-3 text-xs font-medium">{alt}</span>
          </div>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn('h-full w-full object-cover transition-opacity duration-500', loaded ? 'opacity-100' : 'opacity-0')}
        />
      )}
    </div>
  )
}

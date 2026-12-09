import { Bookmark, BookmarkCheck, Heart } from 'lucide-react'
import { useLibrary } from '../context/LibraryContext'
import type { CardLike } from '../lib/types'
import { cn } from '../lib/utils'

export function ListButtons({ card }: { card: CardLike }) {
  const lib = useLibrary()
  const inWatchlist = lib.has('watchlist', card.media_type, card.id)
  const isFav = lib.has('favourite', card.media_type, card.id)
  return (
    <>
      <button
        type="button"
        onClick={() => void lib.toggle('watchlist', card)}
        aria-pressed={inWatchlist}
        className={cn('btn-ghost', inWatchlist && '!border-accent !text-accent')}
      >
        {inWatchlist ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
        {inWatchlist ? 'In watchlist' : 'Watchlist'}
      </button>
      <button
        type="button"
        onClick={() => void lib.toggle('favourite', card)}
        aria-pressed={isFav}
        className={cn('btn-ghost', isFav && '!border-red-400 !text-red-400')}
      >
        <Heart className={cn('h-4 w-4', isFav && 'fill-current')} aria-hidden />
        {isFav ? 'Favourited' : 'Favourite'}
      </button>
    </>
  )
}

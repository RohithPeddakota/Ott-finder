import { Bookmark, Clock, Heart, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TitleCard, GridSkeleton } from '../components/TitleCard'
import { useAuth } from '../context/AuthContext'
import { useLibrary, type LibraryKind } from '../context/LibraryContext'
import { cn } from '../lib/utils'

const TABS: Array<{ kind: LibraryKind; label: string; icon: typeof Bookmark; empty: string }> = [
  { kind: 'watchlist', label: 'Watchlist', icon: Bookmark, empty: 'Save titles you want to watch later and they will show up here.' },
  { kind: 'favourite', label: 'Favourites', icon: Heart, empty: 'Tap the heart on any title to add it to your favourites.' },
  { kind: 'recent', label: 'Recently viewed', icon: Clock, empty: 'Titles you open will appear here.' },
]

export default function Library() {
  const lib = useLibrary()
  const { user, available, openModal } = useAuth()
  const [kind, setKind] = useState<LibraryKind>('watchlist')
  const tab = TABS.find((t) => t.kind === kind)!
  const items = lib.list(kind)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">My library</h1>
      {!user && (
        <p className="mt-2 text-sm text-muted">
          Saved on this device only.{' '}
          {available ? (
            <button type="button" onClick={openModal} className="font-semibold text-accent hover:underline">
              Sign in to sync across devices
            </button>
          ) : (
            'Accounts are not enabled on this deployment.'
          )}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.kind}
                type="button"
                role="tab"
                aria-selected={kind === t.kind}
                onClick={() => setKind(t.kind)}
                className={cn('chip !px-4 !py-2 text-sm', kind === t.kind && 'chip-active')}
              >
                <Icon className="h-4 w-4" aria-hidden /> {t.label} ({lib.list(t.kind).length})
              </button>
            )
          })}
        </div>
        {items.length > 0 && kind === 'recent' && (
          <button type="button" className="btn-ghost" onClick={() => void lib.clear('recent')}>
            <Trash2 className="h-4 w-4" aria-hidden /> Clear history
          </button>
        )}
      </div>

      <div className="mt-6">
        {!lib.ready ? (
          <GridSkeleton count={6} />
        ) : items.length === 0 ? (
          <div className="card-surface p-10 text-center">
            <p className="font-semibold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">{tab.empty}</p>
            <Link to="/browse" className="btn-primary mt-4">
              Browse titles
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {items.map((i) => (
              <TitleCard key={`${i.kind}-${i.media_type}-${i.id}`} item={i} onRemove={() => void lib.remove(kind, i.media_type, i.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

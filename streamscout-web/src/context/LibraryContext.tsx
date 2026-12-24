import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { account } from '../lib/account'
import type { CardLike, MediaType } from '../lib/types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

export type LibraryKind = 'watchlist' | 'favourite' | 'recent'
export interface LibraryItem {
  kind: LibraryKind
  media_type: MediaType
  id: number
  title: string
  poster: string | null
  year: number | null
  at: string
}
interface LibraryValue {
  items: LibraryItem[]
  ready: boolean
  synced: boolean
  list: (kind: LibraryKind) => LibraryItem[]
  has: (kind: LibraryKind, type: MediaType, id: number) => boolean
  toggle: (kind: Exclude<LibraryKind, 'recent'>, card: CardLike) => Promise<void>
  remove: (kind: LibraryKind, type: MediaType, id: number) => Promise<void>
  addRecent: (card: CardLike) => void
  clear: (kind: LibraryKind) => Promise<void>
}

const STORAGE_KEY = 'ottfinder:library:v1'
const RECENT_LIMIT = 30

const LibraryContext = createContext<LibraryValue | null>(null)

function readGuest(): LibraryItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as LibraryItem[]) : []
  } catch {
    return []
  }
}
function writeGuest(items: LibraryItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    /* storage full or unavailable */
  }
}

/** The shape the API stores and returns. */
interface Row {
  kind: LibraryKind
  media_type: MediaType
  tmdb_id: number
  title: string
  poster: string | null
  year: number | null
  at: string
}
const fromRow = (r: Row): LibraryItem => ({ kind: r.kind, media_type: r.media_type, id: r.tmdb_id, title: r.title, poster: r.poster, year: r.year, at: r.at })
const toRow = (i: LibraryItem): Row => ({ kind: i.kind, media_type: i.media_type, tmdb_id: i.id, title: i.title.slice(0, 300), poster: i.poster, year: i.year, at: i.at })

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const { toast } = useToast()
  const [items, setItems] = useState<LibraryItem[]>([])
  const [ready, setReady] = useState(false)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const userId = user?.id ?? null

  // Load (and, on first sign-in, merge the device's guest list into the account without overwriting anything already saved).
  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    async function load() {
      if (!userId) {
        if (!cancelled) {
          setItems(readGuest())
          setReady(true)
        }
        return
      }
      const guest = readGuest()
      if (guest.length) {
        try {
          for (let n = 0; n < guest.length; n += 100) {
            await account('PUT', '/me/library', { items: guest.slice(n, n + 100).map(toRow), keep_existing: true })
          }
          writeGuest([])
        } catch {
          /* keep the guest list on this device and try again next time */
        }
      }
      let rows: Row[] = []
      try {
        rows = await account<Row[]>('GET', '/me/library')
      } catch {
        if (!cancelled) toast('Could not load your saved titles.', 'error')
      }
      if (cancelled) return
      setItems(rows.map(fromRow))
      setReady(true)
    }
    setReady(false)
    void load()
    return () => {
      cancelled = true
    }
  }, [userId, authLoading, toast])

  const persistLocal = useCallback(
    (next: LibraryItem[]) => {
      if (!userId) writeGuest(next)
    },
    [userId],
  )

  const has = useCallback((kind: LibraryKind, type: MediaType, id: number) => items.some((i) => i.kind === kind && i.media_type === type && i.id === id), [items])
  const list = useCallback((kind: LibraryKind) => items.filter((i) => i.kind === kind).sort((a, b) => b.at.localeCompare(a.at)), [items])

  /** Each remote call returns an Error, or null when it worked (or when there is no account to save to). */
  const upsertRemote = useCallback(
    async (item: LibraryItem): Promise<Error | null> => {
      if (!userId) return null
      try {
        await account('PUT', '/me/library', { items: [toRow(item)] })
        return null
      } catch (e) {
        return e as Error
      }
    },
    [userId],
  )
  const deleteRemote = useCallback(
    async (kind: LibraryKind, type: MediaType, id: number): Promise<Error | null> => {
      if (!userId) return null
      try {
        await account('DELETE', `/me/library?kind=${kind}&media_type=${type}&tmdb_id=${id}`)
        return null
      } catch (e) {
        return e as Error
      }
    },
    [userId],
  )

  const remove = useCallback(
    async (kind: LibraryKind, type: MediaType, id: number) => {
      const before = itemsRef.current
      const next = before.filter((i) => !(i.kind === kind && i.media_type === type && i.id === id))
      setItems(next)
      persistLocal(next)
      const error = await deleteRemote(kind, type, id)
      if (error) {
        setItems(before)
        persistLocal(before)
        toast('Could not update your list. Please try again.', 'error')
      }
    },
    [deleteRemote, persistLocal, toast],
  )

  const toggle = useCallback(
    async (kind: Exclude<LibraryKind, 'recent'>, card: CardLike) => {
      const exists = itemsRef.current.some((i) => i.kind === kind && i.media_type === card.media_type && i.id === card.id)
      const label = kind === 'watchlist' ? 'watchlist' : 'favourites'
      if (exists) {
        await remove(kind, card.media_type, card.id)
        toast(`Removed from ${label}`)
        return
      }
      const item: LibraryItem = { kind, media_type: card.media_type, id: card.id, title: card.title, poster: card.poster, year: card.year, at: new Date().toISOString() }
      const before = itemsRef.current
      const next = [item, ...before]
      setItems(next)
      persistLocal(next)
      const error = await upsertRemote(item)
      if (error) {
        setItems(before)
        persistLocal(before)
        toast('Could not update your list. Please try again.', 'error')
      } else {
        toast(`Added to ${label}`)
      }
    },
    [persistLocal, remove, toast, upsertRemote],
  )

  const addRecent = useCallback(
    (card: CardLike) => {
      const item: LibraryItem = { kind: 'recent', media_type: card.media_type, id: card.id, title: card.title, poster: card.poster, year: card.year, at: new Date().toISOString() }
      const others = itemsRef.current.filter((i) => !(i.kind === 'recent' && i.media_type === item.media_type && i.id === item.id))
      const recents = [item, ...others.filter((i) => i.kind === 'recent')].slice(0, RECENT_LIMIT)
      const dropped = others.filter((i) => i.kind === 'recent').slice(RECENT_LIMIT - 1)
      const next = [...others.filter((i) => i.kind !== 'recent'), ...recents]
      setItems(next)
      persistLocal(next)
      void upsertRemote(item)
      dropped.forEach((d) => void deleteRemote('recent', d.media_type, d.id))
    },
    [deleteRemote, persistLocal, upsertRemote],
  )

  const clear = useCallback(
    async (kind: LibraryKind) => {
      const before = itemsRef.current
      const next = before.filter((i) => i.kind !== kind)
      setItems(next)
      persistLocal(next)
      if (userId) {
        try {
          await account('DELETE', `/me/library?kind=${kind}`)
        } catch {
          setItems(before)
          persistLocal(before)
          toast('Could not clear this list.', 'error')
        }
      }
    },
    [persistLocal, toast, userId],
  )

  const value = useMemo(
    () => ({ items, ready, synced: Boolean(userId), list, has, toggle, remove, addRecent, clear }),
    [items, ready, userId, list, has, toggle, remove, addRecent, clear],
  )
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary(): LibraryValue {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider')
  return ctx
}

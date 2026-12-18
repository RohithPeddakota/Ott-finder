import { useQueries, useQuery } from '@tanstack/react-query'
import { Check, Loader2, Search, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { cn } from '../lib/utils'

export interface TitleAvatar {
  url: string
  title: string
}

// Well-known titles, looked up by name at runtime so the artwork always comes from TMDB.
const FAMOUS = ['Breaking Bad', 'Game of Thrones', 'Stranger Things', 'Money Heist', 'Squid Game', 'Panchayat', 'The Family Man', 'Sacred Games', 'Inception', 'The Dark Knight', 'Interstellar', 'Baahubali', 'RRR', 'Dangal', 'Jawan', 'Pushpa']

function Tile({ t, selected, onPick, size = 'h-14 w-14' }: { t: TitleAvatar; selected: boolean; onPick: (t: TitleAvatar) => void; size?: string }) {
  return (
    <button type="button" onClick={() => onPick(t)} aria-pressed={selected} aria-label={`Use ${t.title} as your profile picture`} title={t.title} className={cn('relative shrink-0 overflow-hidden rounded-2xl border border-line transition duration-300 hover:scale-105 active:scale-95', size, selected && 'ring-2 ring-white ring-offset-2 ring-offset-bg')}>
      <img src={t.url} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
      {selected && <span className="absolute inset-0 grid place-items-center bg-black/50"><Check className="h-5 w-5 text-white" aria-hidden /></span>}
    </button>
  )
}


interface Props {
  gradients: string[]
  avatar: number
  image: TitleAvatar | null
  savedName: string
  fallbackName: string
  onAvatar: (n: number) => void
  onImage: (v: TitleAvatar | null) => void
  onSaveName: (name: string) => Promise<string | null>
  onClose: () => void
}

// Edit name, icon and colour in one place, with a live preview of the profile tile.
export function ProfileEditor({ gradients, avatar, image, savedName, fallbackName, onAvatar, onImage, onSaveName, onClose }: Props) {
  const [name, setName] = useState(savedName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const shown = name.trim() || fallbackName
  const initial = shown.charAt(0).toUpperCase() || '?'
  const [term, setTerm] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(term.trim()), 350)
    return () => window.clearTimeout(t)
  }, [term])
  const found = useQuery({
    queryKey: ['avatar-search', debounced],
    queryFn: ({ signal }) => api.suggest(debounced, signal),
    enabled: debounced.length >= 2,
    staleTime: 10 * 60_000,
  })
  const famous = useQueries({
    queries: FAMOUS.map((name) => ({
      queryKey: ['avatar-famous', name],
      queryFn: ({ signal }: { signal?: AbortSignal }) => api.suggest(name, signal),
      staleTime: 24 * 3600_000,
      retry: 1,
    })),
  })
  const toTile = (s: { title: string; poster: string | null } | undefined): TitleAvatar | null => (s?.poster ? { url: s.poster, title: s.title } : null)
  const famousTiles = famous.map((q) => toTile(q.data?.find((x) => x.poster))).filter((t): t is TitleAvatar => !!t)
  const foundTiles = (found.data ?? []).map(toTile).filter((t): t is TitleAvatar => !!t).slice(0, 8)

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

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (name.trim() === savedName) return onClose()
    setBusy(true)
    const err = await onSaveName(name.trim())
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="edit-h" className="glass max-h-[92vh] w-full animate-pop-in overflow-y-auto rounded-t-3xl p-5 sm:max-w-md sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="edit-h" className="text-xl font-extrabold">Edit profile</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-ghost !p-2">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="mt-4 flex items-center gap-4">
          <div className={cn('relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-3xl bg-gradient-to-br text-4xl font-extrabold text-white shadow-xl', gradients[avatar])} aria-hidden>
            {image ? <img src={image.url} alt="" className="absolute inset-0 h-full w-full object-cover object-top" /> : initial}
          </div>
          <p className="min-w-0 truncate text-lg font-bold">{shown}</p>
        </div>
        <label className="mt-5 block text-sm font-medium">
          Display name
          <input className="input mt-1" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
        </label>
        <fieldset className="mt-5 min-w-0">
          <legend className="text-sm font-medium">Profile picture</legend>
          <p className="mt-1 text-xs text-muted">Pick the poster of a movie or series you love, or search for any title.</p>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input !pl-9" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search a movie or series" aria-label="Search for a title" />
          </div>
          {debounced.length >= 2 && (
            <div className="mt-3">
              {found.isFetching ? (
                <div className="skeleton h-14 w-full" aria-hidden />
              ) : foundTiles.length ? (
                <div className="flex flex-wrap gap-2">{foundTiles.map((t) => <Tile key={t.url} t={t} selected={image?.url === t.url} onPick={onImage} />)}</div>
              ) : (
                <p className="text-sm text-muted">No titles found. Try another name.</p>
              )}
            </div>
          )}
          <p className="mt-4 text-xs font-semibold text-muted">Popular picks</p>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
            <button type="button" onClick={() => onImage(null)} aria-pressed={!image} aria-label="Use my initial" className={cn('grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-xl font-bold text-white', gradients[avatar], !image && 'ring-2 ring-white ring-offset-2 ring-offset-bg')}>
              {initial}
            </button>
            {famousTiles.length === 0 && famous.some((q) => q.isLoading) && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-14 w-14 shrink-0" aria-hidden />)}
            {famousTiles.map((t) => <Tile key={t.url} t={t} selected={image?.url === t.url} onPick={onImage} />)}
          </div>
        </fieldset>
        <fieldset className="mt-5 min-w-0">
          <legend className="text-sm font-medium">Colour behind your initial</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {gradients.map((g, n) => (
              <button key={g} type="button" onClick={() => onAvatar(n)} aria-pressed={avatar === n} aria-label={`Colour ${n + 1}`} className={cn('grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br text-white transition duration-300 hover:scale-110 active:scale-95', g, avatar === n && 'ring-2 ring-white ring-offset-2 ring-offset-bg')}>
                {avatar === n && <Check className="h-5 w-5" aria-hidden />}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="mt-3 text-xs text-muted">Your picture and colour are saved on this device. Your name is saved to your account.</p>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Save
          </button>
        </div>
      </form>
    </div>
  )
}

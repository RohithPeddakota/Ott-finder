import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { cn } from '../lib/utils'

interface Props {
  gradients: string[]
  icons: string[]
  avatar: number
  icon: string
  savedName: string
  fallbackName: string
  onAvatar: (n: number) => void
  onIcon: (v: string) => void
  onSaveName: (name: string) => Promise<string | null>
  onClose: () => void
}

// Edit name, icon and colour in one place, with a live preview of the profile tile.
export function ProfileEditor({ gradients, icons, avatar, icon, savedName, fallbackName, onAvatar, onIcon, onSaveName, onClose }: Props) {
  const [name, setName] = useState(savedName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const shown = name.trim() || fallbackName
  const initial = shown.charAt(0).toUpperCase() || '?'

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
          <div className={cn('grid h-20 w-20 shrink-0 place-items-center rounded-3xl bg-gradient-to-br text-4xl font-extrabold text-white shadow-xl', gradients[avatar])} aria-hidden>
            {icon || initial}
          </div>
          <p className="min-w-0 truncate text-lg font-bold">{shown}</p>
        </div>
        <label className="mt-5 block text-sm font-medium">
          Display name
          <input className="input mt-1" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
        </label>
        <fieldset className="mt-5">
          <legend className="text-sm font-medium">Icon</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {['', ...icons].map((e) => (
              <button key={e || 'initial'} type="button" onClick={() => onIcon(e)} aria-pressed={icon === e} aria-label={e ? `Icon ${e}` : 'Use my initial'} className={cn('grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br text-xl font-bold text-white transition duration-300 hover:scale-110 active:scale-95', gradients[avatar], icon === e && 'ring-2 ring-white ring-offset-2 ring-offset-bg')}>
                {e || initial}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-5">
          <legend className="text-sm font-medium">Colour</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {gradients.map((g, n) => (
              <button key={g} type="button" onClick={() => onAvatar(n)} aria-pressed={avatar === n} aria-label={`Colour ${n + 1}`} className={cn('grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br text-white transition duration-300 hover:scale-110 active:scale-95', g, avatar === n && 'ring-2 ring-white ring-offset-2 ring-offset-bg')}>
                {avatar === n && <Check className="h-5 w-5" aria-hidden />}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="mt-3 text-xs text-muted">Icon and colour are saved on this device. Your name is saved to your account.</p>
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

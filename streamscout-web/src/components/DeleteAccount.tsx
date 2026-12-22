import { Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { AVATAR_KEY, IMAGE_KEY, announceAvatarChange } from '../lib/avatar'
import { supabase } from '../lib/supabase'

const WORD = 'DELETE'

/** Permanently deletes the signed-in account and everything saved with it. */
export function DeleteAccount() {
  const { signOut } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (!supabase || typed.trim().toUpperCase() !== WORD) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('delete_my_account')
    if (err) {
      setBusy(false)
      setError("We couldn't delete your account. Check your connection and try again.")
      return
    }
    try {
      localStorage.removeItem(AVATAR_KEY)
      localStorage.removeItem(IMAGE_KEY)
    } catch {
      // storage unavailable: nothing to clear
    }
    announceAvatarChange()
    await signOut()
    toast('Your account and saved data were deleted')
    navigate('/')
  }

  return (
    <section className="card-surface border-red-500/30 p-5" aria-labelledby="delete-h">
      <h2 id="delete-h" className="text-lg font-bold">Delete account</h2>
      <p className="mt-1 text-sm text-muted">
        This permanently deletes your account, watchlist, favourites, recently viewed titles, ratings, release alerts, notifications and phone alert settings. It can&apos;t be undone.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost mt-4 !border-red-500/50 !text-red-400 hover:!bg-red-500/10">
          <Trash2 className="h-4 w-4" aria-hidden /> Delete my account
        </button>
      ) : (
        <div className="mt-4 space-y-3 rounded-2xl border border-red-500/40 bg-red-500/5 p-4">
          <label className="block text-sm">
            <span className="font-semibold">
              Type {WORD} to confirm
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="mt-1.5 w-full rounded-xl border border-line bg-surface2 px-3 py-2 outline-none focus:border-red-400"
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy || typed.trim().toUpperCase() !== WORD}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
              {busy ? 'Deleting…' : 'Delete my account for good'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setTyped('')
                setError('')
              }}
              disabled={busy}
              className="btn-ghost"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

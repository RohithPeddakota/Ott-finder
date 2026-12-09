import { Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export function AuthModal() {
  const { modalOpen, closeModal, available, signIn, signUp } = useAuth()
  const { toast } = useToast()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'info' } | null>(null)

  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeModal()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modalOpen, closeModal])

  useEffect(() => {
    if (modalOpen) setMessage(null)
  }, [modalOpen, mode])

  if (!modalOpen) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const result = mode === 'in' ? await signIn(email.trim(), password) : await signUp(email.trim(), password)
    setBusy(false)
    if (result === 'CONFIRM_EMAIL') {
      setMessage({ text: 'Check your inbox and confirm your email, then sign in.', tone: 'info' })
      setMode('in')
    } else if (result) {
      setMessage({ text: result, tone: 'error' })
    } else {
      toast(mode === 'in' ? 'Welcome back!' : 'Account created')
      setPassword('')
      closeModal()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[95] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-title"
      onClick={closeModal}
    >
      <div className="card-surface relative w-full max-w-sm animate-pop p-6 shadow-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={closeModal} className="absolute right-3 top-3 rounded-full p-1.5 text-muted hover:bg-surface2" aria-label="Close">
          <X className="h-4 w-4" aria-hidden />
        </button>
        <h2 id="auth-title" className="text-xl font-bold">
          {mode === 'in' ? 'Sign in' : 'Create your account'}
        </h2>
        {!available ? (
          <p className="mt-3 text-sm text-muted">
            Accounts aren&apos;t enabled on this deployment (Supabase isn&apos;t configured). Your watchlist and favourites are
            still saved on this device.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <p className="text-sm text-muted">Sync your watchlist, favourites and recently viewed across devices, and rate titles.</p>
            <label className="block text-sm font-medium">
              Email
              <input className="input mt-1" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </label>
            <label className="block text-sm font-medium">
              Password
              <input
                className="input mt-1"
                type="password"
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {message && (
              <p role="alert" className={`text-sm ${message.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>
                {message.text}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {mode === 'in' ? 'Sign in' : 'Sign up'}
            </button>
            <p className="text-center text-sm text-muted">
              {mode === 'in' ? 'New here?' : 'Already have an account?'}{' '}
              <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
                {mode === 'in' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

import { Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
export function AuthModal() {
const { modalOpen, closeModal, available, signIn, signUp, signInWithGoogle, signInWithX } = useAuth()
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
async function social(provider: 'google' | 'x') {
setBusy(true)
setMessage(null)
const result = provider === 'google' ? await signInWithGoogle() : await signInWithX()
// On success the browser leaves for the provider, so only errors come back here.
if (result) {
setBusy(false)
setMessage({ text: result, tone: 'error' })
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
<button type="button" onClick={() => void social('google')} disabled={busy} className="btn-ghost w-full">
<svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
<path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
<path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
</svg>
Continue with Google
</button>
<button type="button" onClick={() => void social('x')} disabled={busy} className="btn-ghost w-full">
<svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
</svg>
Continue with X
</button>
<div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
<span className="h-px flex-1 bg-line" /> or use email <span className="h-px flex-1 bg-line" />
</div>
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

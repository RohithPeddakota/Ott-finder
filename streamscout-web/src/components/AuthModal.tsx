import { ArrowLeft, Loader2, Smartphone, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MOBILE_LOGIN, TURNSTILE_SITE_KEY } from '../config'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { TurnstileWidget } from './TurnstileWidget'
export function AuthModal() {
const { modalOpen, closeModal, available, signIn, signUp, signInWithGoogle, signInWithX, sendPhoneCode, verifyPhoneCode } = useAuth()
const { toast } = useToast()
const [mode, setMode] = useState<'in' | 'up'>('in')
const [email, setEmail] = useState('')
const [password, setPassword] = useState('')
const [busy, setBusy] = useState(false)
const [agreed, setAgreed] = useState(false)
const [captcha, setCaptcha] = useState<string | null>(null)
const [captchaDown, setCaptchaDown] = useState(false)
const [captchaRound, setCaptchaRound] = useState(0)
const [phoneMode, setPhoneMode] = useState(false)
const [mobile, setMobile] = useState('')
const [code, setCode] = useState('')
const [codeSent, setCodeSent] = useState(false)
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
useEffect(() => {
if (!modalOpen) {
setAgreed(false)
setPhoneMode(false)
setCodeSent(false)
setCode('')
}
}, [modalOpen])
if (!modalOpen) return null
async function submit(e: FormEvent) {
e.preventDefault()
if (!agreed) return setMessage({ text: 'Please accept the Terms of use and Privacy policy to continue.', tone: 'error' })
setBusy(true)
setMessage(null)
const token = captcha ?? undefined
const result = mode === 'in' ? await signIn(email.trim(), password, token) : await signUp(email.trim(), password, token)
setBusy(false)
// A bot-check token works once, so ask for a new one whatever the outcome.
setCaptcha(null)
setCaptchaRound((n) => n + 1)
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
function fullNumber(): string | null {
const raw = mobile.replace(/[\s-]/g, '')
const n = /^\d{10}$/.test(raw) ? `+91${raw}` : raw
return /^\+\d{8,15}$/.test(n) ? n : null
}
async function sendCode(e: FormEvent) {
e.preventDefault()
if (!agreed) return setMessage({ text: 'Please accept the Terms of use and Privacy policy to continue.', tone: 'error' })
const phone = fullNumber()
if (!phone) return setMessage({ text: 'Enter a valid mobile number, for example 98765 43210.', tone: 'error' })
setBusy(true)
setMessage(null)
const error = await sendPhoneCode(phone)
setBusy(false)
if (error) return setMessage({ text: error, tone: 'error' })
setCodeSent(true)
setMessage({ text: `We sent a 6-digit code to ${phone}.`, tone: 'info' })
}
async function checkCode(e: FormEvent) {
e.preventDefault()
const phone = fullNumber()
if (!phone) return
setBusy(true)
setMessage(null)
const error = await verifyPhoneCode(phone, code.trim())
setBusy(false)
if (error) return setMessage({ text: error, tone: 'error' })
toast('Welcome!')
setCode('')
setCodeSent(false)
closeModal()
}
async function social(provider: 'google' | 'x') {
if (!agreed) return setMessage({ text: 'Please accept the Terms of use and Privacy policy to continue.', tone: 'error' })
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
phoneMode ? (
<form onSubmit={codeSent ? checkCode : sendCode} className="mt-4 space-y-3">
<button type="button" onClick={() => { setPhoneMode(false); setCodeSent(false); setMessage(null) }} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
<ArrowLeft className="h-4 w-4" aria-hidden /> Back
</button>
<p className="text-sm text-muted">Sign in with a one-time code sent by SMS. No password needed.</p>
<label className="block text-sm font-medium">
Mobile number
<div className="mt-1 flex items-center gap-2">
<span className="input !w-auto shrink-0 text-muted">+91</span>
<input className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" required value={mobile} onChange={(e) => setMobile(e.target.value)} disabled={codeSent} autoFocus />
</div>
</label>
{codeSent && (
<label className="block text-sm font-medium">
6-digit code
<input className="input mt-1 tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
</label>
)}
<label className="flex items-start gap-2 text-xs leading-relaxed text-muted">
<input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />
<span>
I agree to the{' '}
<Link to="/terms/" target="_blank" className="font-semibold text-accent hover:underline">
Terms of use
</Link>{' '}
and the{' '}
<Link to="/privacy/" target="_blank" className="font-semibold text-accent hover:underline">
Privacy policy
</Link>
</span>
</label>
{message && (
<p role="alert" className={`text-sm ${message.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>
{message.text}
</p>
)}
<button type="submit" disabled={busy || !agreed || (codeSent && code.length < 6)} className="btn-primary w-full">
{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
{codeSent ? 'Verify and sign in' : 'Send code'}
</button>
{codeSent && (
<button type="button" onClick={() => { setCodeSent(false); setCode(''); setMessage(null) }} className="w-full text-center text-sm font-semibold text-accent hover:underline">
Use a different number
</button>
)}
</form>
) : (
<form onSubmit={submit} className="mt-4 space-y-3">
<p className="text-sm text-muted">Sync your watchlist, favourites and recently viewed across devices, and rate titles.</p>
<label className="flex items-start gap-2 text-xs leading-relaxed text-muted">
<input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />
<span>
I agree to the{' '}
<Link to="/terms/" target="_blank" className="font-semibold text-accent hover:underline">
Terms of use
</Link>{' '}
and the{' '}
<Link to="/privacy/" target="_blank" className="font-semibold text-accent hover:underline">
Privacy policy
</Link>
</span>
</label>
<button type="button" onClick={() => void social('google')} disabled={busy || !agreed} className="btn-ghost w-full">
<svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
<path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
<path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
</svg>
Continue with Google
</button>
<button type="button" onClick={() => void social('x')} disabled={busy || !agreed} className="btn-ghost w-full">
<svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
</svg>
Continue with X
</button>
{MOBILE_LOGIN && (
<button type="button" onClick={() => { setPhoneMode(true); setMessage(null) }} disabled={busy} className="btn-ghost w-full">
<Smartphone className="h-4 w-4" aria-hidden />
Continue with mobile
</button>
)}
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
<TurnstileWidget onToken={setCaptcha} onUnavailable={() => setCaptchaDown(true)} resetKey={captchaRound} />
{message && (
<p role="alert" className={`text-sm ${message.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>
{message.text}
</p>
)}
<button type="submit" disabled={busy || !agreed || (!!TURNSTILE_SITE_KEY && !captcha && !captchaDown)} className="btn-primary w-full">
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
)
)}
</div>
</div>
)
}

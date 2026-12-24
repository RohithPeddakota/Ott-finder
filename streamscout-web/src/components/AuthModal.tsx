import { Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { TURNSTILE_SITE_KEY } from '../config'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { TurnstileWidget } from './TurnstileWidget'

type View = 'in' | 'up' | 'confirm' | 'forgot' | 'reset'
type Message = { text: string; tone: 'error' | 'info' }

const TITLES: Record<View, string> = {
  in: 'Sign in',
  up: 'Create your account',
  confirm: 'Check your email',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
}

export function AuthModal() {
  const { modalOpen, closeModal, available, signIn, signUp, confirmSignUp, resendCode, forgotPassword, resetPassword, signInWithGoogle } = useAuth()
  const { toast } = useToast()
  const [view, setView] = useState<View>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaDown, setCaptchaDown] = useState(false)
  const [captchaRound, setCaptchaRound] = useState(0)
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeModal()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modalOpen, closeModal])

  useEffect(() => {
    if (modalOpen) setMessage(null)
  }, [modalOpen, view])

  useEffect(() => {
    if (!modalOpen) {
      setAgreed(false)
      setView('in')
      setCode('')
      setPassword('')
    }
  }, [modalOpen])

  if (!modalOpen) return null

  const needsAgreement = () => {
    if (agreed) return false
    setMessage({ text: 'Please accept the Terms of use and Privacy policy to continue.', tone: 'error' })
    return true
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (needsAgreement()) return
    setBusy(true)
    setMessage(null)
    let result: string | null = null
    if (view === 'in') result = await signIn(email, password)
    else if (view === 'up') {
      result = await signUp(email, password, captcha ?? undefined)
      // A bot-check token works once, so ask for a new one whatever the outcome.
      setCaptcha(null)
      setCaptchaRound((n) => n + 1)
    }
    setBusy(false)
    if (result === 'CONFIRM_EMAIL') {
      setCode('')
      setView('confirm')
      setMessage({ text: `We sent a 6-digit code to ${email.trim()}.`, tone: 'info' })
    } else if (result) {
      setMessage({ text: result, tone: 'error' })
    } else {
      toast('Welcome back!')
      setPassword('')
      closeModal()
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const err = await confirmSignUp(email, code, password)
    setBusy(false)
    if (err) return setMessage({ text: err, tone: 'error' })
    toast('Account created')
    setPassword('')
    closeModal()
  }

  async function resend() {
    setMessage(null)
    const err = await resendCode(email)
    setMessage(err ? { text: err, tone: 'error' } : { text: 'We sent you a new code.', tone: 'info' })
  }

  async function sendReset(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const err = await forgotPassword(email)
    setBusy(false)
    if (err) return setMessage({ text: err, tone: 'error' })
    setCode('')
    setPassword('')
    setView('reset')
    setMessage({ text: `If ${email.trim()} has an account, we sent a 6-digit code to it.`, tone: 'info' })
  }

  async function finishReset(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const err = await resetPassword(email, code, password)
    if (err) {
      setBusy(false)
      return setMessage({ text: err, tone: 'error' })
    }
    const signInError = await signIn(email, password)
    setBusy(false)
    if (signInError) {
      setView('in')
      return setMessage({ text: 'Password changed. Sign in with the new password.', tone: 'info' })
    }
    toast('Password changed. Welcome back!')
    setPassword('')
    closeModal()
  }

  async function google() {
    if (needsAgreement()) return
    setBusy(true)
    setMessage(null)
    const result = await signInWithGoogle()
    // On success the browser leaves for Google, so only errors come back here.
    if (result) {
      setBusy(false)
      setMessage({ text: result, tone: 'error' })
    }
  }

  const agreement = (
    <label className="flex items-start gap-2 text-xs leading-relaxed text-muted">
      <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />
      <span>
        I agree to the{' '}
        <Link to="/terms/" target="_blank" className="font-semibold text-accent hover:underline">Terms of use</Link> and the{' '}
        <Link to="/privacy/" target="_blank" className="font-semibold text-accent hover:underline">Privacy policy</Link>
      </span>
    </label>
  )
  const alert = message && (
    <p role="alert" className={`text-sm ${message.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>{message.text}</p>
  )
  const link = (label: string, to: View) => (
    <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setView(to)}>{label}</button>
  )
  const spinner = busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />

  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={closeModal}>
      <div className="card-surface relative w-full max-w-sm animate-pop p-6 shadow-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={closeModal} className="absolute right-3 top-3 rounded-full p-1.5 text-muted hover:bg-surface2" aria-label="Close">
          <X className="h-4 w-4" aria-hidden />
        </button>
        <h2 id="auth-title" className="text-xl font-bold">{TITLES[view]}</h2>

        {!available ? (
          <p className="mt-3 text-sm text-muted">Accounts aren&apos;t enabled on this deployment. Your watchlist and favourites are still saved on this device.</p>
        ) : view === 'confirm' ? (
          <form onSubmit={confirm} className="mt-4 space-y-3">
            <p className="text-sm text-muted">Enter the code from the email to finish creating your account.</p>
            <label className="block text-sm font-medium">
              6-digit code
              <input className="input mt-1 tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
            </label>
            {alert}
            <button type="submit" disabled={busy || code.length < 6} className="btn-primary w-full">{spinner}Confirm</button>
            <p className="text-center text-sm text-muted">
              No email? <button type="button" className="font-semibold text-accent hover:underline" onClick={() => void resend()}>Send a new code</button>
            </p>
          </form>
        ) : view === 'forgot' ? (
          <form onSubmit={sendReset} className="mt-4 space-y-3">
            <p className="text-sm text-muted">Enter your email and we&apos;ll send a code to set a new password.</p>
            <label className="block text-sm font-medium">
              Email
              <input className="input mt-1" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </label>
            {alert}
            <button type="submit" disabled={busy} className="btn-primary w-full">{spinner}Send code</button>
            <p className="text-center text-sm text-muted">{link('Back to sign in', 'in')}</p>
          </form>
        ) : view === 'reset' ? (
          <form onSubmit={finishReset} className="mt-4 space-y-3">
            <label className="block text-sm font-medium">
              6-digit code
              <input className="input mt-1 tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
            </label>
            <label className="block text-sm font-medium">
              New password
              <input className="input mt-1" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {alert}
            <button type="submit" disabled={busy || code.length < 6} className="btn-primary w-full">{spinner}Change password and sign in</button>
            <p className="text-center text-sm text-muted">{link('Back to sign in', 'in')}</p>
          </form>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <p className="text-sm text-muted">Sync your watchlist, favourites and recently viewed across devices, and rate titles.</p>
            {agreement}
            <button type="button" onClick={() => void google()} disabled={busy || !agreed} className="btn-ghost w-full">
              <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
                <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
              </svg>
              Continue with Google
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
              <input className="input mt-1" type="password" autoComplete={view === 'in' ? 'current-password' : 'new-password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {view === 'up' && <TurnstileWidget onToken={setCaptcha} onUnavailable={() => setCaptchaDown(true)} resetKey={captchaRound} />}
            {view === 'up' && <p className="text-xs text-muted">At least 8 characters, with a number and a lowercase letter.</p>}
            {alert}
            <button type="submit" disabled={busy || !agreed || (view === 'up' && !!TURNSTILE_SITE_KEY && !captcha && !captchaDown)} className="btn-primary w-full">
              {spinner}
              {view === 'in' ? 'Sign in' : 'Sign up'}
            </button>
            {view === 'in' && <p className="text-center text-sm text-muted">{link('Forgot your password?', 'forgot')}</p>}
            <p className="text-center text-sm text-muted">
              {view === 'in' ? 'New here?' : 'Already have an account?'} {link(view === 'in' ? 'Create an account' : 'Sign in', view === 'in' ? 'up' : 'in')}
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

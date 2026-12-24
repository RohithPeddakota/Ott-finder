import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { finishGoogle } from '../lib/cognito'

/** Where Google sends the person back to. Trades the one-time code for a session, then returns to the page they were on. */
export default function AuthCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    finishGoogle(window.location.search)
      .then((back) => {
        window.location.replace(back) // full load so the new session is picked up everywhere
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Sign-in did not finish. Try again.'))
  }, [])

  return (
    <main className="mx-auto grid min-h-[50vh] max-w-md place-items-center px-4 text-center">
      {error ? (
        <div>
          <p role="alert" className="text-red-400">{error}</p>
          <button type="button" className="btn-primary mt-4" onClick={() => navigate('/', { replace: true })}>Back to StreamScout</button>
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Signing you in…</p>
      )}
    </main>
  )
}

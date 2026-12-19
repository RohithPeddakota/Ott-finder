import { useState } from 'react'
import { Link } from 'react-router-dom'

const KEY = 'ss:cookie-notice'

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function CookieNotice() {
  const [hidden, setHidden] = useState(seen)
  if (hidden) return null
  const close = () => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* storage blocked, the notice just comes back next visit */
    }
    setHidden(true)
  }
  return (
    <div role="region" aria-label="Cookie notice" className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-xl rounded-xl border border-line bg-surface p-3 shadow-lg md:bottom-4">
      <p className="text-xs leading-relaxed text-muted">
        StreamScout stores only what the site needs to work: your sign-in, theme, region and language. No advertising or tracking cookies.{' '}
        <Link to="/privacy" className="font-semibold text-accent hover:underline">
          Privacy policy
        </Link>
      </p>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={close} className="btn-primary !px-3 !py-1.5 text-sm">
          Got it
        </button>
      </div>
    </div>
  )
}

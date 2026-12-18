import { useEffect, useRef } from 'react'
import { TURNSTILE_SITE_KEY } from '../config'

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id?: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loader: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loader ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing')))
    s.onerror = () => {
      loader = null
      reject(new Error('Turnstile failed to load'))
    }
    document.head.appendChild(s)
  })
  return loader
}

interface Props {
  /** Called with a fresh single-use token, or null when it expires or fails. */
  onToken: (token: string | null) => void
  /** Called when the check can't run at all (script blocked, offline). The form should stay usable. */
  onUnavailable: () => void
  /** Change this value to get a new token, for example after a failed sign-in. */
  resetKey: number
}

export function TurnstileWidget({ onToken, onUnavailable, resetKey }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const cb = useRef({ onToken, onUnavailable })
  cb.current = { onToken, onUnavailable }

  useEffect(() => {
    let id: string | undefined
    let api: TurnstileApi | undefined
    let cancelled = false
    cb.current.onToken(null)
    loadTurnstile()
      .then((t) => {
        if (cancelled || !box.current) return
        api = t
        id = t.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: 'interaction-only',
          theme: 'auto',
          callback: (token: string) => cb.current.onToken(token),
          'expired-callback': () => cb.current.onToken(null),
          'error-callback': () => cb.current.onUnavailable(),
        })
      })
      .catch(() => cb.current.onUnavailable())
    return () => {
      cancelled = true
      if (api && id) api.remove(id)
    }
  }, [resetKey])

  return <div ref={box} className="flex min-h-0 justify-center" />
}

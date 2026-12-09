import { AlertTriangle, KeyRound, RefreshCw, WifiOff } from 'lucide-react'
import { ApiError } from '../lib/api'

interface Props {
  error: unknown
  onRetry?: () => void
  compact?: boolean
}

export function ErrorState({ error, onRetry, compact }: Props) {
  const api = error instanceof ApiError ? error : null
  const setup = api?.isSetupProblem ?? false
  const offline = api?.code === 'network'
  const Icon = setup ? KeyRound : offline ? WifiOff : AlertTriangle
  const message = api?.message ?? 'Something went wrong. Please try again.'
  return (
    <div
      role="alert"
      className={`card-surface flex flex-col items-center gap-3 text-center ${compact ? 'p-5' : 'p-8'}`}
    >
      <Icon className="h-8 w-8 text-accent" aria-hidden />
      <div className="max-w-md space-y-1">
        <p className="font-semibold">{setup ? 'Server setup needed' : offline ? "You're offline" : 'Something went wrong'}</p>
        <p className="text-sm text-muted">{message}</p>
        {setup && (
          <p className="text-xs text-muted">
            Add your API keys to <code className="rounded bg-surface2 px-1">backend/.env</code> and restart the API (see the README).
          </p>
        )}
      </div>
      {onRetry && !setup && (
        <button type="button" onClick={onRetry} className="btn-ghost">
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </button>
      )}
    </div>
  )
}

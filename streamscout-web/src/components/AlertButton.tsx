import { Bell, BellRing } from 'lucide-react'
import { useAlerts } from '../context/AlertsContext'
import type { CardLike } from '../lib/types'
import { cn } from '../lib/utils'

export function AlertButton({ card, compact = false }: { card: CardLike; compact?: boolean }) {
  const { isFollowing, toggle } = useAlerts()
  const on = isFollowing(card.media_type, card.id)
  const label = on ? 'Reminder on. Tap to remove' : 'Remind me when it is streaming'
  return (
    <button
      type="button"
      onClick={() => void toggle(card)}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={cn(compact ? 'btn-ghost !px-3 !py-1.5 text-sm' : 'btn-ghost', on && '!border-accent !text-accent')}
    >
      {on ? <BellRing className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
      {on ? 'Reminder on' : 'Remind me'}
    </button>
  )
}

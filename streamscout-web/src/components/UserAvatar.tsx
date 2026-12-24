import type { AppUser } from '../context/AuthContext'
import { AVATARS, useAvatar } from '../lib/avatar'
import { cn } from '../lib/utils'

function socialPhoto(user: AppUser): string | null {
  const m = user.user_metadata ?? {}
  const url = typeof m.avatar_url === 'string' ? m.avatar_url : typeof m.picture === 'string' ? m.picture : ''
  return /^https:\/\//.test(url) ? url : null
}

function initial(user: AppUser): string {
  const name = typeof user.user_metadata?.full_name === 'string' ? (user.user_metadata.full_name as string) : ''
  return (name || user.email || '?').trim().charAt(0).toUpperCase() || '?'
}

/** Round profile picture: the title artwork picked on the profile page, else the sign-in photo, else a coloured initial. */
export function UserAvatar({ user, className }: { user: AppUser; className?: string }) {
  const { avatar, image } = useAvatar()
  const src = image?.url ?? socialPhoto(user)
  return src ? (
    <img src={src} alt="" referrerPolicy="no-referrer" className={cn('h-9 w-9 rounded-full object-cover ring-2 ring-accent/70', className)} />
  ) : (
    <span className={cn('grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br text-sm font-bold text-white ring-2 ring-accent/70', AVATARS[avatar], className)} aria-hidden>
      {initial(user)}
    </span>
  )
}

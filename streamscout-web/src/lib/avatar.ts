import { useEffect, useState } from 'react'
import type { TitleAvatar } from '../components/ProfileEditor'

export const AVATARS = [
  'from-rose-500 to-orange-400',
  'from-violet-500 to-fuchsia-400',
  'from-sky-500 to-cyan-300',
  'from-emerald-500 to-lime-300',
  'from-amber-500 to-yellow-300',
  'from-indigo-500 to-blue-400',
  'from-pink-500 to-red-400',
  'from-teal-500 to-emerald-300',
]
export const AVATAR_KEY = 'ss:avatar'
export const IMAGE_KEY = 'ss:avatar-title'
const CHANGED = 'ss:avatar-changed'

export function readImage(): TitleAvatar | null {
  try {
    const v = JSON.parse(localStorage.getItem(IMAGE_KEY) ?? 'null') as TitleAvatar | null
    return v && typeof v.title === 'string' && /^https:\/\/image\.tmdb\.org\//.test(v.url) ? v : null
  } catch {
    return null
  }
}

export function readAvatar(): number {
  try {
    const n = Number(localStorage.getItem(AVATAR_KEY))
    return Number.isInteger(n) && n >= 0 && n < AVATARS.length ? n : 0
  } catch {
    return 0
  }
}

/** Tell the rest of the page (for example the top bar) that the saved picture or colour changed. */
export function announceAvatarChange() {
  window.dispatchEvent(new Event(CHANGED))
}

/** The picture and colour chosen on the profile page, kept in sync across the page. */
export function useAvatar() {
  const [state, setState] = useState(() => ({ avatar: readAvatar(), image: readImage() }))
  useEffect(() => {
    const sync = () => setState({ avatar: readAvatar(), image: readImage() })
    window.addEventListener(CHANGED, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGED, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return state
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { disablePush, enablePush, pushState, sendTestPush, type PushState } from '../lib/push'
import { account, AccountError } from '../lib/account'
import type { CardLike, MediaType } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { useRegion } from './RegionContext'
import { useToast } from './ToastContext'

export interface AppNotification {
  id: string
  media_type: MediaType
  tmdb_id: number
  title: string
  poster: string | null
  body: string
  created_at: string
  read_at: string | null
}

interface AlertsValue {
  notifications: AppNotification[]
  unread: number
  isFollowing: (type: MediaType, id: number) => boolean
  toggle: (card: CardLike) => Promise<void>
  markAllRead: () => Promise<void>
  dismiss: (id: string) => Promise<void>
  push: PushState
  enablePhoneAlerts: () => Promise<void>
  disablePhoneAlerts: () => Promise<void>
  testPhoneAlerts: (delaySeconds: number) => Promise<string>
}

const AlertsContext = createContext<AlertsValue | null>(null)
const key = (t: MediaType, id: number) => `${t}:${id}`
const POLL_MS = 2 * 60_000

// Reminders ("tell me when this reaches OTT") and the notifications they produce. Both live in the signed-in user's account.
export function AlertsProvider({ children }: { children: ReactNode }) {
  const { user, openModal } = useAuth()
  const { region } = useRegion()
  const { toast } = useToast()
  const [following, setFollowing] = useState<Set<string>>(new Set())
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const userId = user?.id ?? null
  const [push, setPush] = useState<PushState>('off')
  useEffect(() => {
    if (!userId) return
    void pushState().then(setPush)
  }, [userId])
  const enablePhoneAlerts = useCallback(async () => {
    try {
      const next = await enablePush()
      setPush(next)
      if (next === 'on') toast('Phone alerts are on for this device.')
      else if (next === 'denied') toast('Notifications are blocked in your browser settings.', 'error')
    } catch {
      toast('Could not turn on phone alerts. Try again.', 'error')
    }
  }, [toast])
  const testPhoneAlerts = useCallback(async (delaySeconds: number): Promise<string> => {
    try {
      const r = await sendTestPush(delaySeconds)
      if (r.devices === 0) return 'No device is saved for this account. Turn phone alerts off and on again.'
      if (r.delivered === 0) return 'Google did not accept the test. Turn phone alerts off and on again.'
      return `Sent to ${r.delivered} of ${r.devices} saved device${r.devices > 1 ? 's' : ''}. If nothing shows, check Chrome's notification settings on the phone.`
    } catch (e) {
      return e instanceof Error ? e.message : 'The test could not be sent.'
    }
  }, [])
  const disablePhoneAlerts = useCallback(async () => {
    try {
      await disablePush()
    } finally {
      setPush(await pushState())
    }
  }, [])

  const refresh = useCallback(async () => {
    if (!userId) return
    try {
      const r = await account<{ following: Array<{ media_type: MediaType; tmdb_id: number }>; notifications: AppNotification[] }>('GET', '/me/alerts')
      setFollowing(new Set(r.following.map((x) => key(x.media_type, x.tmdb_id))))
      setNotifications(r.notifications)
    } catch {
      /* keep what is already shown; the next poll tries again */
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setFollowing(new Set())
      setNotifications([])
      return
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), POLL_MS)
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [userId, refresh])

  const toggle = useCallback(
    async (card: CardLike) => {
      if (!userId) {
        toast('Sign in to get reminders when titles reach OTT.')
        openModal()
        return
      }
      const k = key(card.media_type, card.id)
      const was = following.has(k)
      // Ask for notification permission right on the tap (browsers only allow it from a user action), once per session.
      if (!was && push === 'off') {
        let asked = false
        try {
          asked = sessionStorage.getItem('ss:push-asked') === '1'
          sessionStorage.setItem('ss:push-asked', '1')
        } catch {
          /* storage unavailable: ask anyway */
        }
        if (!asked) void enablePhoneAlerts()
      }
      setFollowing((prev) => {
        const next = new Set(prev)
        if (was) next.delete(k)
        else next.add(k)
        return next
      })
      try {
        if (was) await account('DELETE', `/me/alerts/${card.media_type}/${card.id}`)
        else await account('POST', '/me/alerts', { media_type: card.media_type, tmdb_id: card.id, region, title: card.title.slice(0, 200), poster: card.poster, year: card.year })
      } catch (e) {
        setFollowing((prev) => {
          const next = new Set(prev)
          if (was) next.add(k)
          else next.delete(k)
          return next
        })
        toast(e instanceof AccountError && e.code === 'alert_cap' ? 'You can follow up to 200 titles.' : 'Could not update the reminder. Try again.', 'error')
        return
      }
      toast(was ? 'Reminder removed.' : `We'll tell you when ${card.title} is streaming.`)
    },
    [userId, following, region, toast, openModal, push, enablePhoneAlerts],
  )

  const markAllRead = useCallback(async () => {
    if (!userId) return
    const now = new Date().toISOString()
    setNotifications((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    try {
      await account('POST', '/me/notifications/read')
    } catch {
      /* the next poll shows the true state */
    }
  }, [userId])

  const dismiss = useCallback(
    async (id: string) => {
      if (!userId) return
      setNotifications((list) => list.filter((n) => n.id !== id))
      try {
        await account('DELETE', `/me/notifications?id=${encodeURIComponent(id)}`)
      } catch {
        /* the next poll shows the true state */
      }
    },
    [userId],
  )

  const value = useMemo<AlertsValue>(
    () => ({
      notifications,
      unread: notifications.filter((n) => !n.read_at).length,
      isFollowing: (t, id) => following.has(key(t, id)),
      toggle,
      markAllRead,
      dismiss,
      push,
      enablePhoneAlerts,
      disablePhoneAlerts,
      testPhoneAlerts,
    }),
    [notifications, following, toggle, markAllRead, dismiss, push, enablePhoneAlerts, disablePhoneAlerts, testPhoneAlerts],
  )
  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
}

export function useAlerts(): AlertsValue {
  const v = useContext(AlertsContext)
  if (!v) throw new Error('useAlerts must be used inside AlertsProvider')
  return v
}

import { VAPID_PUBLIC_KEY } from '../config'
import { account, AccountError } from './account'

export type PushState = 'unsupported' | 'denied' | 'off' | 'on'

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  try {
    return await navigator.serviceWorker.getRegistration('/sw.js')
  } catch {
    return undefined
  }
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const sub = await (await registration())?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

/** Ask permission, subscribe this browser, and save the subscription to the signed-in account. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('This browser did not give a usable push address.')
  try {
    await account('PUT', '/me/push', { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }) // saving the same device again is fine
  } catch (e) {
    if (e instanceof AccountError && e.code === 'push_cap') throw new Error('You can use phone alerts on up to 10 devices.')
    throw e
  }
  return 'on'
}

/** Stop alerts on this device: remove it from the account and from the browser. */
export async function disablePush(): Promise<void> {
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return
  try {
    await account('DELETE', `/me/push?endpoint=${encodeURIComponent(sub.endpoint)}`)
  } catch {
    /* the device is still removed from this browser below */
  }
  await sub.unsubscribe()
}

export interface PushTestResult {
  devices: number
  delivered: number
  gone: number
  failed: number
}

/** Asks the server to send a real test notification to this account's devices, optionally after a short wait so the site can be closed first. */
export async function sendTestPush(delaySeconds: number): Promise<PushTestResult> {
  try {
    return await account<PushTestResult>('POST', `/push/test?delay=${delaySeconds}`)
  } catch (e) {
    throw new Error(e instanceof AccountError && e.status === 401 ? 'Sign in again to send a test notification.' : 'The test could not be sent. Try again.')
  }
}

/** Checks this phone without involving the push service: permission, service worker, saved subscription, and a notification shown locally. */
export async function checkThisDevice(): Promise<string> {
  if (!pushSupported()) return 'This browser cannot receive push notifications.'
  const parts = [`Permission: ${Notification.permission}`]
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    parts.push(`Service worker: ${reg?.active ? 'active' : reg ? 'installing' : 'not registered'}`)
    const sub = await reg?.pushManager.getSubscription()
    parts.push(`Push address: ${sub ? 'saved in this browser' : 'missing'}`)
    if (reg && Notification.permission === 'granted') {
      await reg.showNotification('StreamScout check 1 (plain)', { body: 'Plain notification with no icon.', tag: 'local-check-1' })
      await new Promise((r) => setTimeout(r, 2500))
      await reg.showNotification('StreamScout check 2 (with icon)', { body: 'Notification with the app icon.', icon: '/icon-192.png', badge: '/icon-192.png', tag: 'local-check-2' })
      parts.push('Two local notifications were shown. Check the top of your screen and the notification shade')
    }
  } catch (e) {
    parts.push(`Error: ${e instanceof Error ? e.message : 'unknown'}`)
  }
  return parts.join('. ')
}

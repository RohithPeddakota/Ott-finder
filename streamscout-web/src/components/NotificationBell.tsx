import { Bell, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAlerts } from '../context/AlertsContext'
import { checkThisDevice } from '../lib/push'
import { cn, titlePath } from '../lib/utils'

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 60) return `${mins || 1}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return `${Math.round(mins / 1440)}d ago`
}

export function NotificationBell() {
  const { notifications, unread, markAllRead, dismiss, push, enablePhoneAlerts, disablePhoneAlerts, testPhoneAlerts } = useAlerts()
  const [testing, setTesting] = useState<0 | 1 | 2>(0)
  const [testMsg, setTestMsg] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o)
          if (!open && unread) window.setTimeout(() => void markAllRead(), 1500)
        }}
        className="btn-ghost relative !p-2"
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-fg">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="fixed inset-x-3 top-[4.25rem] z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
          <p className="px-2 pb-1 pt-1 text-sm font-bold">Notifications</p>
          {notifications.length === 0 ? (
            <p className="px-2 py-4 text-sm text-muted">
              Nothing yet. Tap <b>Remind me</b> on a title and we&apos;ll tell you here when it&apos;s streaming. See{' '}
              <Link to="/coming-soon" onClick={() => setOpen(false)} className="font-semibold text-accent hover:underline">
                what&apos;s coming
              </Link>
              .
            </p>
          ) : (
            <ul className="space-y-1">
              {notifications.map((n) => (
                <li key={n.id} className={cn('flex items-start gap-2 rounded-lg p-2', !n.read_at && 'bg-surface2')}>
                  <Link to={titlePath(n.media_type, n.tmdb_id)} onClick={() => setOpen(false)} className="flex min-w-0 flex-1 gap-2">
                    {n.poster ? <img src={n.poster} alt="" className="h-14 w-10 shrink-0 rounded object-cover" loading="lazy" /> : <span className="h-14 w-10 shrink-0 rounded bg-surface2" />}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{n.title}</span>
                      <span className="block text-xs text-muted">{n.body}</span>
                      <span className="block text-[11px] text-muted/80">{ago(n.created_at)}</span>
                    </span>
                  </Link>
                  <button type="button" onClick={() => void dismiss(n.id)} className="rounded p-1 text-muted hover:bg-surface2 hover:text-fg" aria-label={`Dismiss ${n.title}`}>
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {push !== 'unsupported' && (
            <div className="mt-2 border-t border-line px-2 pb-1 pt-2 text-xs text-muted">
              {push === 'denied' ? (
                <p>Phone alerts are blocked. Allow notifications for this site in your browser settings to turn them on.</p>
              ) : push === 'on' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>Phone alerts are on for this device.</span>
                    <button type="button" onClick={() => void disablePhoneAlerts()} className="font-semibold text-accent hover:underline">
                      Turn off
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([[1, 0, 'Send test now'], [2, 10, 'Test in 10 s']] as const).map(([id, delay, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={testing !== 0}
                        onClick={() => {
                          setTesting(id)
                          setTestMsg(delay ? 'Sending in 10 seconds. You can close the site now.' : 'Sending…')
                          void testPhoneAlerts(delay).then(setTestMsg).finally(() => setTesting(0))
                        }}
                        className="btn-ghost !px-2 !py-1.5 text-xs"
                      >
                        {testing === id ? 'Sending…' : label}
                      </button>
                    ))}
                  </div>
                  <button type="button" disabled={testing !== 0} onClick={() => { setTestMsg('Checking…'); void checkThisDevice().then(setTestMsg) }} className="btn-ghost w-full !py-1.5 text-xs">
                    Check this phone
                  </button>
                  <p role="status" aria-live="polite">{testMsg || 'Send a test to check that alerts reach this phone, even when the site is closed.'}</p>
                </div>
              ) : (
                <button type="button" onClick={() => void enablePhoneAlerts()} className="btn-primary w-full !py-1.5 text-sm">
                  Get alerts on this device
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

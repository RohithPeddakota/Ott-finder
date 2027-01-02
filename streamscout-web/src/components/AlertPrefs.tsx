import { BellRing, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { account } from '../lib/account'

const LANGS: Array<{ code: string; label: string }> = [
{ code: 'te', label: 'Telugu' },
{ code: 'ta', label: 'Tamil' },
{ code: 'hi', label: 'Hindi' },
{ code: 'ml', label: 'Malayalam' },
{ code: 'kn', label: 'Kannada' },
{ code: 'en', label: 'English' },
{ code: 'bn', label: 'Bengali' },
{ code: 'mr', label: 'Marathi' },
{ code: 'pa', label: 'Punjabi' },
{ code: 'ko', label: 'Korean' },
{ code: 'ja', label: 'Japanese' },
]

interface Prefs {
region: string
digest: boolean
day_before: boolean
after_release: boolean
email_alerts: boolean
languages: string[]
}
const DEFAULTS: Prefs = { region: 'IN', digest: true, day_before: true, after_release: true, email_alerts: false, languages: [] }

const TOGGLES: Array<{ key: 'digest' | 'day_before' | 'after_release' | 'email_alerts'; title: string; text: string }> = [
{ key: 'digest', title: 'New on OTT, daily', text: 'One notification each morning with titles that just reached a streaming platform.' },
{ key: 'day_before', title: 'A day before release', text: 'A reminder the day before a title on your watchlist is released.' },
{ key: 'after_release', title: 'After it is streaming', text: 'A nudge a couple of days after a title you follow starts streaming.' },
{ key: 'email_alerts', title: 'Email me alerts', text: 'Emails to your sign-in address: one when a title on your watchlist starts streaming in India, and at most one a day with new OTT titles and the languages you picked. When nothing is new, we send title suggestions instead, at most every third day (if New on OTT, daily is on). Every email has an unsubscribe link.' },
]

export function AlertPrefs() {
const { user } = useAuth()
const { toast } = useToast()
const [prefs, setPrefs] = useState<Prefs>(DEFAULTS)
const [loading, setLoading] = useState(true)
const [saving, setSaving] = useState(false)
const [failed, setFailed] = useState(false)
const loaded = useRef(false)

useEffect(() => {
if (!user) {
setLoading(false)
return
}
let alive = true
account<Prefs>('GET', '/me/prefs')
.then((data) => {
if (alive) setPrefs({ ...DEFAULTS, ...data, languages: data.languages ?? [] })
})
.catch(() => {
if (alive) setFailed(true)
})
.finally(() => {
if (!alive) return
loaded.current = true
setLoading(false)
})
return () => {
alive = false
}
}, [user])

const save = useCallback(
async (next: Prefs) => {
if (!user) return
const prev = prefs
setPrefs(next)
setSaving(true)
try {
await account('PUT', '/me/prefs', next)
toast('Alert settings saved')
} catch {
setPrefs(prev)
toast("Couldn't save your alert settings. Try again.")
}
setSaving(false)
},
[prefs, user, toast],
)

if (!user) return null

return (
<section className="card-surface p-5" aria-labelledby="alertprefs-h">
<h2 id="alertprefs-h" className="flex items-center gap-2 text-lg font-bold">
<BellRing className="h-5 w-5 text-accent" aria-hidden /> Release alerts
{(loading || saving) && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Loading" />}
</h2>
<p className="mt-1 text-sm text-muted">
Titles you add to your watchlist are followed automatically. Turn on notifications from the bell in the top bar to get these on this device.
</p>
{failed && <p role="alert" className="mt-2 text-sm text-red-400">Couldn't load your saved settings, showing the defaults.</p>}
<ul className="mt-4 space-y-2">
{TOGGLES.map((t) => (
<li key={t.key}>
<label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface2/60 p-3">
<input
type="checkbox"
className="mt-1 h-4 w-4 accent-[var(--accent,#e50914)]"
checked={prefs[t.key]}
disabled={loading || saving}
onChange={(e) => void save({ ...prefs, [t.key]: e.target.checked })}
/>
<span>
<span className="block font-semibold">{t.title}</span>
<span className="text-sm text-muted">{t.text}</span>
</span>
</label>
</li>
))}
</ul>
<h3 className="mt-5 font-semibold">Languages to alert me about</h3>
<p className="text-sm text-muted">Get a notification when a new title in these languages reaches OTT.</p>
<div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Alert languages">
{LANGS.map((l) => {
const on = prefs.languages.includes(l.code)
return (
<button
key={l.code}
type="button"
aria-pressed={on}
disabled={loading || saving}
onClick={() => void save({ ...prefs, languages: on ? prefs.languages.filter((c) => c !== l.code) : [...prefs.languages, l.code] })}
className={`rounded-full border px-3 py-1.5 text-sm transition duration-300 ${on ? 'border-accent bg-accent/15 font-semibold' : 'border-line bg-surface2/60 hover:border-accent/50'}`}
>
{l.label}
</button>
)
})}
</div>
</section>
)
}

import { Bookmark, Compass, Download, Loader2, Mic, Pencil, Settings, ShieldCheck, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Achievements } from '../components/Achievements'
import { AlertPrefs } from '../components/AlertPrefs'
import { AutoTrailerSwitch } from '../components/AutoTrailerSwitch'
import { MotionSwitch } from '../components/MotionToggle'
import { VOICE_LANGS, useVoiceLang } from '../hooks/useVoiceSearch'
import { ProfileCover } from '../components/ProfileCover'
import { ProfileEditor, type TitleAvatar } from '../components/ProfileEditor'
import { ProfileHero } from '../components/ProfileHero'
import { TasteStats } from '../components/TasteStats'
import { TitleCard } from '../components/TitleCard'
import { useAuth } from '../context/AuthContext'
import { useLibrary, type LibraryItem } from '../context/LibraryContext'
import { useToast } from '../context/ToastContext'
import { AVATARS, AVATAR_KEY, IMAGE_KEY, announceAvatarChange, readAvatar, readImage } from '../lib/avatar'
import { cn } from '../lib/utils'
const PROVIDER_LABEL: Record<string, string> = { email: 'Email and password', google: 'Google', x: 'X', twitter: 'X' }
type Tab = 'overview' | 'account' | 'settings' | 'security'
const TABS: Array<{ id: Tab; label: string; icon: typeof User }> = [
{ id: 'overview', label: 'Overview', icon: Bookmark },
{ id: 'account', label: 'Account', icon: User },
{ id: 'settings', label: 'Settings', icon: Settings },
{ id: 'security', label: 'Security', icon: ShieldCheck },
]
function Shelf({ title, items, empty, onRemove }: { title: string; items: LibraryItem[]; empty: string; onRemove?: (i: LibraryItem) => void }) {
return (
<section aria-label={title} className="animate-fade-up">
<div className="mb-3 flex items-end justify-between gap-4">
<h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
<span className="h-5 w-1 rounded-full bg-accent" aria-hidden />
{title}
</h2>
<Link to="/library" className="text-sm font-semibold text-accent hover:underline">
See all
</Link>
</div>
{items.length === 0 ? (
<div className="card-surface flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
<p className="text-sm text-muted">{empty}</p>
<Link to="/browse" className="btn-ghost shrink-0 !py-1.5"><Compass className="h-4 w-4" aria-hidden /> Browse titles</Link>
</div>
) : (
<div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-3 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6">
{items.slice(0, 12).map((i, n) => (
<TitleCard key={`${i.kind}-${i.media_type}-${i.id}`} item={i} delay={n} onRemove={onRemove ? () => onRemove(i) : undefined} className="w-36 shrink-0 snap-start sm:w-40 lg:w-44" />
))}
</div>
)}
</section>
)
}
export default function Profile() {
const { user, loading, openModal, signOut, updateName, updatePassword } = useAuth()
const lib = useLibrary()
const { toast } = useToast()
const [tab, setTab] = useState<Tab>('overview')
const [avatar, setAvatar] = useState<number>(readAvatar)
const [image, setImage] = useState<TitleAvatar | null>(readImage)
const [editing, setEditing] = useState(false)
const [password, setPassword] = useState('')
const [confirm, setConfirm] = useState('')
const [pwBusy, setPwBusy] = useState(false)
const [pwMessage, setPwMessage] = useState<{ text: string; tone: 'error' | 'ok' } | null>(null)
if (loading) {
return (
<div className="mx-auto max-w-4xl px-4 py-10 sm:px-6" aria-busy="true">
<div className="skeleton h-44 w-full !rounded-3xl" />
<div className="skeleton mt-6 h-10 w-64" />
</div>
)
}
if (!user) {
return (
<div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
<div className={cn('mx-auto grid h-24 w-24 animate-pop-in place-items-center rounded-3xl bg-gradient-to-br text-white shadow-2xl', AVATARS[avatar])}>
<User className="h-10 w-10" aria-hidden />
</div>
<h1 className="mt-6 text-2xl font-extrabold">Who is watching?</h1>
<p className="mt-2 text-sm text-muted">Sign in to see your profile, your list and your account settings.</p>
<button type="button" onClick={openModal} className="btn-primary mt-5">
Sign in
</button>
</div>
)
}
const savedName = typeof user.user_metadata?.full_name === 'string' ? (user.user_metadata.full_name as string) : ''
const display = savedName || user.email?.split('@')[0] || 'You'
const initial = display.trim().charAt(0).toUpperCase() || '?'
const providers = (user.app_metadata?.providers as string[] | undefined) ?? [user.app_metadata?.provider ?? 'email']
const joined = user.created_at ? new Date(user.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null
const watchlist = lib.list('watchlist')
const favourites = lib.list('favourite')
const recent = lib.list('recent')
const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
const isNew = watchlist.length + favourites.length + recent.length === 0
const stats = [
{ label: 'On my list', value: watchlist.length, to: '/library' },
{ label: 'Favourites', value: favourites.length, to: '/library' },
{ label: 'Opened', value: recent.length, to: '/library' },
{ label: 'Added this month', value: [...watchlist, ...favourites].filter((i) => new Date(i.at).getTime() >= monthStart).length, to: '/library' },
]
function pickAvatar(n: number) {
setAvatar(n)
try {
localStorage.setItem(AVATAR_KEY, String(n))
} catch {
/* storage unavailable */
}
announceAvatarChange()
}
function pickImage(v: TitleAvatar | null) {
setImage(v)
try {
if (v) localStorage.setItem(IMAGE_KEY, JSON.stringify(v))
else localStorage.removeItem(IMAGE_KEY)
} catch {
/* storage unavailable */
}
announceAvatarChange()
}
function removeItem(i: LibraryItem) {
void lib.remove(i.kind, i.media_type, i.id)
}
async function saveName(value: string): Promise<string | null> {
const error = await updateName(value)
if (!error) toast('Profile updated')
return error
}
function exportList() {
const data = { exported_at: new Date().toISOString(), my_list: watchlist, favourites, recently_viewed: recent }
const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
const a = document.createElement('a')
a.href = url
a.download = 'streamscout-my-list.json'
a.click()
URL.revokeObjectURL(url)
toast('List exported')
}
async function savePassword(e: FormEvent) {
e.preventDefault()
setPwMessage(null)
if (password.length < 8) return setPwMessage({ text: 'Use at least 8 characters.', tone: 'error' })
if (password !== confirm) return setPwMessage({ text: 'The two passwords do not match.', tone: 'error' })
setPwBusy(true)
const error = await updatePassword(password)
setPwBusy(false)
if (error) {
setPwMessage({ text: error, tone: 'error' })
} else {
setPassword('')
setConfirm('')
setPwMessage({ text: 'Password updated.', tone: 'ok' })
toast('Password updated')
}
}
return (
<div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
<ProfileCover
name={display}
email={user.email}
glyph={initial}
image={image?.url}
gradient={AVATARS[avatar]}
posters={[...favourites, ...watchlist, ...recent].map((i) => i.poster).filter((p): p is string => !!p).filter((p, n, arr) => arr.indexOf(p) === n).slice(0, 12)}
providers={providers.map((p) => PROVIDER_LABEL[p] ?? p)}
joined={joined}
stats={stats}
onEdit={() => setEditing(true)}
onSignOut={() => void signOut()}
/>
<div className="glass-bar sticky top-16 z-30 -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 py-2 sm:mx-0 sm:rounded-full sm:px-3" role="tablist" aria-label="Profile sections">
{TABS.map((t) => {
const Icon = t.icon
return (
<button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn('chip !px-4 !py-2 text-sm', tab === t.id && 'chip-active')}>
<Icon className="h-4 w-4" aria-hidden /> {t.label}
</button>
)
})}
</div>
<div key={tab} className="mt-6 animate-page">
{tab === 'overview' && (
<div className="space-y-8">
{isNew && (
<section className="card-surface p-6 text-center sm:p-8" aria-label="Get started">
<h2 className="text-xl font-extrabold">Welcome to StreamScout</h2>
<p className="mx-auto mt-1 max-w-md text-sm text-muted">Your profile fills up as you explore. Start with any of these:</p>
<ol className="mx-auto mt-4 grid max-w-xl gap-3 text-left text-sm sm:grid-cols-3">
<li className="rounded-2xl border border-line bg-surface2/60 p-3"><span className="font-semibold">1. Browse</span><br /><span className="text-muted">Filter by language, genre or the OTT you use.</span></li>
<li className="rounded-2xl border border-line bg-surface2/60 p-3"><span className="font-semibold">2. Save</span><br /><span className="text-muted">Add titles to My list or tap the heart.</span></li>
<li className="rounded-2xl border border-line bg-surface2/60 p-3"><span className="font-semibold">3. Watch</span><br /><span className="text-muted">See exactly where each title streams in India.</span></li>
</ol>
<Link to="/browse" className="btn-primary mt-5"><Compass className="h-4 w-4" aria-hidden /> Start browsing</Link>
</section>
)}
{!isNew && (watchlist.length > 0 ? (
<>
<ProfileHero item={watchlist[0]} onRemove={() => removeItem(watchlist[0])} />
{watchlist.length > 1 && <Shelf title="Up next" items={watchlist.slice(1)} empty="" onRemove={removeItem} />}
</>
) : (
<Shelf title="My list" items={watchlist} empty="Save titles you want to watch later and they will show up here." />
))}
{!isNew && <TasteStats items={[...favourites, ...watchlist, ...recent]} />}
<Achievements watchlist={watchlist} favourites={favourites} recent={recent} />
{!isNew && <Shelf title="Favourites" items={favourites} empty="Tap the heart on any title to add it to your favourites." onRemove={removeItem} />}
{!isNew && <Shelf title="Recently viewed" items={recent} empty="Titles you open will appear here." onRemove={removeItem} />}
</div>
)}
{tab === 'account' && (
<div className="space-y-6">
<section className="card-surface p-5" aria-labelledby="acct-h">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 id="acct-h" className="text-lg font-bold">Account details</h2>
<button type="button" onClick={() => setEditing(true)} className="btn-ghost !py-1.5"><Pencil className="h-4 w-4" aria-hidden /> Edit name and picture</button>
</div>
<dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
<div><dt className="text-xs font-semibold uppercase tracking-wide text-muted">Name</dt><dd className="mt-0.5 font-medium">{display}</dd></div>
<div><dt className="text-xs font-semibold uppercase tracking-wide text-muted">Email</dt><dd className="mt-0.5 break-all font-medium">{user.email ?? 'Not set'}</dd></div>
<div><dt className="text-xs font-semibold uppercase tracking-wide text-muted">Sign-in method</dt><dd className="mt-0.5 font-medium">{providers.map((p) => PROVIDER_LABEL[p] ?? p).join(', ')}</dd></div>
<div><dt className="text-xs font-semibold uppercase tracking-wide text-muted">Member since</dt><dd className="mt-0.5 font-medium">{joined ?? 'Unknown'}</dd></div>
</dl>
</section>
<section className="card-surface p-5" aria-labelledby="export-h">
<h2 id="export-h" className="text-lg font-bold">Your data</h2>
<p className="mt-1 text-sm text-muted">Download your list, favourites and recently viewed titles as a JSON file.</p>
<button type="button" onClick={exportList} className="btn-ghost mt-4"><Download className="h-4 w-4" aria-hidden /> Export my list</button>
</section>
</div>
)}
{tab === 'settings' && (
<>
<AlertPrefs />
<section className="card-surface p-5" aria-labelledby="motion-h">
<h2 id="motion-h" className="text-lg font-bold">Animations</h2>
<p className="mt-1 text-sm text-muted">Turn off the opening animation, the moving poster wall and other motion. Saved on this device.</p>
<MotionSwitch className="mt-3 rounded-2xl border border-line bg-surface2/60 px-4 py-2.5" />
</section>
<section className="card-surface p-5" aria-labelledby="trailer-h">
<h2 id="trailer-h" className="text-lg font-bold">Trailers</h2>
<p className="mt-1 text-sm text-muted">On a computer, hover a poster for a moment to play its trailer, with sound. On a phone, press and hold it. Opening a title doesn't start a trailer. Saved on this device.</p>
<AutoTrailerSwitch className="mt-3 rounded-2xl border border-line bg-surface2/60 px-4 py-2.5" />
</section>
<VoiceSettings />
</>
)}
{tab === 'security' && (
<section className="card-surface p-5" aria-labelledby="password-h">
<h2 id="password-h" className="text-lg font-bold">{providers.includes('email') ? 'Change password' : 'Set a password'}</h2>
{!providers.includes('email') && (
<p className="mt-1 text-sm text-muted">You signed in with {providers.map((p) => PROVIDER_LABEL[p] ?? p).join(', ')}. Setting a password also lets you sign in with your email.</p>
)}
<form onSubmit={savePassword} className="mt-4 max-w-md space-y-3">
<label className="block text-sm font-medium">
New password
<input className="input mt-1" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
</label>
<label className="block text-sm font-medium">
Confirm new password
<input className="input mt-1" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
</label>
{pwMessage && (
<p role="alert" className={`text-sm ${pwMessage.tone === 'error' ? 'text-red-400' : 'text-accent'}`}>
{pwMessage.text}
</p>
)}
<button type="submit" disabled={pwBusy} className="btn-primary">
{pwBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Update password
</button>
</form>
</section>
)}
</div>
{editing && (
<ProfileEditor gradients={AVATARS} avatar={avatar} image={image} savedName={savedName} fallbackName={display} onAvatar={pickAvatar} onImage={pickImage} onSaveName={saveName} onClose={() => setEditing(false)} />
)}
</div>
)
}

function VoiceSettings() {
const { lang, setLang } = useVoiceLang()
const { toast } = useToast()
const supported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
return (
<section className="card-surface p-5" aria-labelledby="voice-h">
<h2 id="voice-h" className="flex items-center gap-2 text-lg font-bold"><Mic className="h-5 w-5 text-accent" aria-hidden /> Voice search language</h2>
<p className="mt-1 text-sm text-muted">The language the microphone in the search bar listens for. Saved on this device. Odia, Assamese and some other Indian languages aren't supported by browsers yet.</p>
<div role="radiogroup" aria-label="Voice search language" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
{VOICE_LANGS.map((l) => {
const on = l.code === lang.code
return (
<button
key={l.code}
type="button"
role="radio"
aria-checked={on}
onClick={() => {
setLang(l.code)
toast(`Voice search set to ${l.label}`)
}}
className={`rounded-2xl border p-3 text-left transition duration-300 ${on ? 'border-accent bg-accent/10' : 'border-line bg-surface2/60 hover:border-accent/50'}`}
>
<span className="block text-lg font-bold leading-snug">{l.native}</span>
<span className="text-xs text-muted">{l.label}</span>
</button>
)
})}
</div>
{!supported && <p className="mt-3 text-sm text-muted">This browser can't do voice search. Try Chrome or Edge to use the microphone.</p>}
</section>
)
}

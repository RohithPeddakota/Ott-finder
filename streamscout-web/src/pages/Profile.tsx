import { Bookmark, Clock, Compass, Download, Heart, Loader2, LogOut, Pencil, ShieldCheck, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Achievements } from '../components/Achievements'
import { ProfileEditor } from '../components/ProfileEditor'
import { ProfileHero } from '../components/ProfileHero'
import { TasteStats } from '../components/TasteStats'
import { TitleCard } from '../components/TitleCard'
import { useAuth } from '../context/AuthContext'
import { useLibrary, type LibraryItem } from '../context/LibraryContext'
import { useToast } from '../context/ToastContext'
import { cn } from '../lib/utils'
const PROVIDER_LABEL: Record<string, string> = { email: 'Email and password', google: 'Google', x: 'X', twitter: 'X' }
const AVATARS = [
'from-rose-500 to-orange-400',
'from-violet-500 to-fuchsia-400',
'from-sky-500 to-cyan-300',
'from-emerald-500 to-lime-300',
'from-amber-500 to-yellow-300',
'from-indigo-500 to-blue-400',
'from-pink-500 to-red-400',
'from-teal-500 to-emerald-300',
]
const AVATAR_KEY = 'ss:avatar'
const ICON_KEY = 'ss:avatar-icon'
const ICONS = ['🎬', '🍿', '🎭', '🦸', '👽', '🚀', '🐉', '🧙', '🕵️', '🎮', '🐼', '🦊']
function readIcon(): string {
try {
const v = localStorage.getItem(ICON_KEY) ?? ''
return ICONS.includes(v) ? v : ''
} catch {
return ''
}
}
function readAvatar(): number {
try {
const n = Number(localStorage.getItem(AVATAR_KEY))
return Number.isInteger(n) && n >= 0 && n < AVATARS.length ? n : 0
} catch {
return 0
}
}
type Tab = 'overview' | 'account' | 'security'
const TABS: Array<{ id: Tab; label: string; icon: typeof User }> = [
{ id: 'overview', label: 'Overview', icon: Bookmark },
{ id: 'account', label: 'Account', icon: User },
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
const [icon, setIcon] = useState<string>(readIcon)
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
const stats = [
{ label: 'My list', value: watchlist.length, icon: Bookmark },
{ label: 'Favourites', value: favourites.length, icon: Heart },
{ label: 'Viewed', value: recent.length, icon: Clock },
]
function pickAvatar(n: number) {
setAvatar(n)
try {
localStorage.setItem(AVATAR_KEY, String(n))
} catch {
/* storage unavailable */
}
}
function pickIcon(v: string) {
setIcon(v)
try {
localStorage.setItem(ICON_KEY, v)
} catch {
/* storage unavailable */
}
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
<section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-pop-in" aria-label="Profile">
<div className={cn('pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br opacity-30 blur-3xl', AVATARS[avatar])} aria-hidden />
<div className="relative flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
<div className={cn('grid h-24 w-24 shrink-0 place-items-center rounded-3xl bg-gradient-to-br text-5xl font-extrabold text-white shadow-2xl ring-4 ring-white/10 sm:h-28 sm:w-28', AVATARS[avatar])} aria-hidden>
{icon || initial}
</div>
<div className="min-w-0 flex-1">
<p className="text-xs font-semibold uppercase tracking-widest text-muted">Profile</p>
<h1 className="truncate text-3xl font-extrabold sm:text-4xl">{display}</h1>
<p className="mt-1 break-all text-sm text-muted">{user.email}</p>
<div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
{providers.map((p) => (
<span key={p} className="chip !cursor-default">{PROVIDER_LABEL[p] ?? p}</span>
))}
{joined && <span className="chip !cursor-default">Member since {joined}</span>}
</div>
</div>
<div className="flex shrink-0 flex-wrap justify-center gap-2">
<button type="button" onClick={() => setEditing(true)} className="btn-primary">
<Pencil className="h-4 w-4" aria-hidden /> Edit profile
</button>
<button type="button" onClick={() => void signOut()} className="btn-ghost">
<LogOut className="h-4 w-4" aria-hidden /> Sign out
</button>
</div>
</div>
<div className="relative mt-6 grid grid-cols-3 gap-3">
{stats.map((s) => {
const Icon = s.icon
return (
<Link key={s.label} to="/library" className="glass rounded-2xl p-3 text-center transition duration-300 hover:-translate-y-0.5 active:scale-95 sm:p-4">
<Icon className="mx-auto h-4 w-4 text-accent" aria-hidden />
<p className="mt-1 text-2xl font-extrabold sm:text-3xl">{s.value}</p>
<p className="text-xs text-muted">{s.label}</p>
</Link>
)
})}
</div>
</section>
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
{watchlist.length + favourites.length + recent.length === 0 && (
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
{watchlist.length > 0 ? (
<>
<ProfileHero item={watchlist[0]} onRemove={() => removeItem(watchlist[0])} />
{watchlist.length > 1 && <Shelf title="Up next" items={watchlist.slice(1)} empty="" onRemove={removeItem} />}
</>
) : (
<Shelf title="My list" items={watchlist} empty="Save titles you want to watch later and they will show up here." />
)}
<TasteStats items={[...favourites, ...watchlist, ...recent]} />
<Achievements watchlist={watchlist} favourites={favourites} recent={recent} />
<Shelf title="Favourites" items={favourites} empty="Tap the heart on any title to add it to your favourites." onRemove={removeItem} />
<Shelf title="Recently viewed" items={recent} empty="Titles you open will appear here." onRemove={removeItem} />
</div>
)}
{tab === 'account' && (
<div className="space-y-6">
<section className="card-surface p-5" aria-labelledby="acct-h">
<div className="flex flex-wrap items-center justify-between gap-3">
<h2 id="acct-h" className="text-lg font-bold">Account details</h2>
<button type="button" onClick={() => setEditing(true)} className="btn-ghost !py-1.5"><Pencil className="h-4 w-4" aria-hidden /> Edit name, icon and colour</button>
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
<ProfileEditor gradients={AVATARS} icons={ICONS} avatar={avatar} icon={icon} savedName={savedName} fallbackName={display} onAvatar={pickAvatar} onIcon={pickIcon} onSaveName={saveName} onClose={() => setEditing(false)} />
)}
</div>
)
}

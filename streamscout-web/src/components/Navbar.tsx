import { Bookmark, Clapperboard, Compass, CalendarClock, Home, LogOut, Moon, Music2, Radio, Search, Sun, Tv, User } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { LIVE_TV_ENABLED, MUSIC_ENABLED } from '../config'
import { useAlerts } from '../context/AlertsContext'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { useTheme } from '../context/ThemeContext'
import { cn } from '../lib/utils'
import { Logo } from './Logo'
import { NotificationBell } from './NotificationBell'
import { MotionToggle } from './MotionToggle'
import { SearchOverlay } from './SearchOverlay'
import { UserAvatar } from './UserAvatar'
const allLinks = [
{ to: '/', label: 'Home', icon: Home, end: true },
{ to: '/browse?type=movie', label: 'Movies', icon: Clapperboard, end: false },
{ to: '/browse?type=tv', label: 'Series', icon: Tv, end: false },
{ to: '/browse', label: 'Browse', icon: Compass, end: true },
{ to: '/coming-soon', label: 'Coming soon', icon: CalendarClock, end: true },
{ to: '/music', label: 'Music', icon: Music2, end: true },
{ to: '/live', label: 'Live TV', icon: Radio, end: true },
]
const links = allLinks.filter((l) => (LIVE_TV_ENABLED || l.to !== '/live') && (MUSIC_ENABLED || l.to !== '/music'))
const mobileLinks = [...links.filter((l) => l.label !== 'Browse'), { to: '/library', label: 'Library', icon: Bookmark, end: true }]
export function Navbar() {
const { theme, toggle } = useTheme()
const { user, openModal, signOut } = useAuth()
const { push, disablePhoneAlerts } = useAlerts()
const { region } = useRegion()
const { search } = useLocation()
const [searchOpen, setSearchOpen] = useState(false)
const params = new URLSearchParams(search)
// Highlight Movies / Series / Browse based on the current ?type=
const isActive = (to: string, end: boolean, pathname: string) => {
if (!to.startsWith('/browse')) return false
if (pathname !== '/browse') return false
const want = new URLSearchParams(to.split('?')[1] ?? '').get('type')
return want ? params.get('type') === want : !end || !params.get('type')
}
return (
<>
<header className="glass-bar sticky top-0 z-40 border-b border-line/60">
<div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
<Logo />
<nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Primary">
{links.map((l) => (
<NavLink
key={l.label}
to={l.to}
end={l.end}
className={({ isActive: routeActive }) => {
const active = !l.to.startsWith('/browse') ? routeActive : isActive(l.to, l.end, window.location.pathname)
return cn('whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition', active ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface2 hover:text-fg')
}}
>
{l.label}
</NavLink>
))}
</nav>
<div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
<span className="hidden rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-muted sm:inline" title="Region used for OTT availability">
{region}
</span>
<Link to="/library" className="btn-ghost hidden !p-2 md:inline-flex" aria-label="My library">
<Bookmark className="h-4 w-4" aria-hidden />
</Link>
{user && <NotificationBell />}
<span className="hidden sm:inline-flex">
<MotionToggle />
</span>
<button type="button" onClick={toggle} className="btn-ghost !p-2" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
{theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
</button>
{user ? (
<>
<Link to="/profile" className="rounded-full transition active:scale-95" title={user.email ?? 'Your profile'} aria-label="Your profile">
<UserAvatar user={user} />
</Link>
<button type="button" onClick={() => void (async () => { if (push === 'on') await disablePhoneAlerts().catch(() => undefined); await signOut() })()} className="btn-ghost hidden !px-3 md:inline-flex" title="Sign out" aria-label="Sign out">
<LogOut className="h-4 w-4" aria-hidden /> <span className="hidden 2xl:inline">Sign out</span>
</button>
</>
) : (
<button type="button" onClick={openModal} className="btn-primary max-sm:!px-2.5" aria-label="Sign in">
<User className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Sign in</span>
</button>
)}
<button type="button" onClick={() => setSearchOpen(true)} className="btn-ghost !p-2" aria-label="Search movies, web series and actors">
<Search className="h-5 w-5" aria-hidden />
</button>
</div>
</div>
</header>
<SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
<nav className="glass-bar fixed inset-x-0 bottom-0 z-40 border-t border-line/60 md:hidden" aria-label="Mobile">
<ul className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${mobileLinks.length}, minmax(0, 1fr))` }}>
{mobileLinks.map((l) => {
const Icon = l.icon
return (
<li key={l.label}>
<NavLink
to={l.to}
end={l.end}
className={({ isActive: routeActive }) => {
const active = !l.to.startsWith('/browse') ? routeActive : isActive(l.to, l.end, window.location.pathname)
return cn('flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold', active ? 'text-accent' : 'text-muted')
}}
>
<Icon className="h-5 w-5" aria-hidden />
{l.label}
</NavLink>
</li>
)
})}
</ul>
</nav>
</>
)
}

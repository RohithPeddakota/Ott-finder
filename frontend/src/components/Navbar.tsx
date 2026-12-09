import { Bookmark, Clapperboard, Compass, Home, LogOut, Moon, Sun, Tv, User } from 'lucide-react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { useTheme } from '../context/ThemeContext'
import { cn } from '../lib/utils'
import { Logo } from './Logo'
import { SearchBar } from './SearchBar'

const links = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/browse?type=movie', label: 'Movies', icon: Clapperboard, end: false },
  { to: '/browse?type=tv', label: 'Series', icon: Tv, end: false },
  { to: '/browse', label: 'Browse', icon: Compass, end: true },
]

export function Navbar() {
  const { theme, toggle } = useTheme()
  const { user, openModal, signOut } = useAuth()
  const { region } = useRegion()
  const { search } = useLocation()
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
      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Primary">
            {links.map((l) => (
              <NavLink
                key={l.label}
                to={l.to}
                end={l.end}
                className={({ isActive: routeActive }) => {
                  const active = l.to === '/' ? routeActive : isActive(l.to, l.end, window.location.pathname)
                  return cn('rounded-full px-3 py-1.5 text-sm font-semibold transition', active ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface2 hover:text-fg')
                }}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="mx-auto hidden max-w-xl flex-1 md:block">
            <SearchBar />
          </div>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <span className="hidden rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-muted sm:inline" title="Region used for OTT availability">
              {region}
            </span>
            <Link to="/library" className="btn-ghost hidden !p-2 md:inline-flex" aria-label="My library">
              <Bookmark className="h-4 w-4" aria-hidden />
            </Link>
            <button type="button" onClick={toggle} className="btn-ghost !p-2" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </button>
            {user ? (
              <button type="button" onClick={() => void signOut()} className="btn-ghost !px-3" title={user.email ?? 'Signed in'}>
                <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
              </button>
            ) : (
              <button type="button" onClick={openModal} className="btn-primary">
                <User className="h-4 w-4" aria-hidden /> <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
        <div className="px-4 pb-3 md:hidden">
          <SearchBar />
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-xl md:hidden" aria-label="Mobile">
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {[...links.filter((l) => l.label !== 'Browse'), { to: '/library', label: 'Library', icon: Bookmark, end: true }].map((l) => {
            const Icon = l.icon
            return (
              <li key={l.label}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive: routeActive }) => {
                    const active = l.to === '/' || l.to === '/library' ? routeActive : isActive(l.to, l.end, window.location.pathname)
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

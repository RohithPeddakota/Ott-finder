import { Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { PosterBackdrop } from '../components/PosterBackdrop'
import { useAuth } from '../context/AuthContext'

// Shown instead of the site when REQUIRE_LOGIN_TO_ENTER is on and the visitor is signed out.
export default function Welcome() {
  const { loading, openModal } = useAuth()
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <PosterBackdrop />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <Logo />
        <h1 className="mt-8 text-3xl font-extrabold leading-tight sm:text-4xl">Find where to watch any movie or series</h1>
        <ul className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Highlights">
          {['Movies and series', 'IMDb, Rotten Tomatoes, Metacritic', 'Made for India', 'Voice search'].map((t) => (
            <li key={t} className="rounded-full border border-line bg-surface2/60 px-3 py-1 text-xs font-semibold text-muted">
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">
          Sign in or create a free account to see where titles stream in India, with IMDb, Rotten Tomatoes and Metacritic ratings.
        </p>
        {loading ? (
          <Loader2 className="mt-8 h-6 w-6 animate-spin text-muted" aria-label="Checking your sign-in" />
        ) : (
          <button type="button" onClick={openModal} className="btn-primary mt-8 w-full max-w-xs">
            Sign in or create account
          </button>
        )}
      </main>
      <p className="px-6 pb-6 text-center text-xs text-muted">
        <Link to="/terms" className="hover:text-fg hover:underline">Terms of use</Link>
        {' · '}
        <Link to="/privacy" className="hover:text-fg hover:underline">Privacy policy</Link>
      </p>
    </div>
  )
}

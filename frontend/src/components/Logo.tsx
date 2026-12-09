import { Link } from 'react-router-dom'

export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`flex items-center gap-2 ${className}`} aria-label="OTT Finder home">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
          <path d="M7 4.5v15l13-7.5z" />
        </svg>
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight">
        OTT <span className="text-accent">Finder</span>
      </span>
    </Link>
  )
}

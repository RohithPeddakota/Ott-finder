import { Link } from 'react-router-dom'
export function Logo({ className = '' }: { className?: string }) {
return (
<Link to="/" className={`flex shrink-0 items-center gap-2 ${className}`} aria-label="StreamScout home">
<span className="logo-tile grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg">
<svg viewBox="0 0 24 24" className="logo-play h-4 w-4" fill="currentColor" aria-hidden>
<path d="M7 4.5v15l13-7.5z" />
</svg>
</span>
<span className="font-display text-lg font-extrabold tracking-tight max-[359px]:text-base">
Stream<span className="text-accent">Scout</span>
</span>
</Link>
)
}

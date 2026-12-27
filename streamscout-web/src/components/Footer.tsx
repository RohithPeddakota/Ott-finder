import { Link } from 'react-router-dom'
import { MotionSwitch } from './MotionToggle'
import { AFFILIATE_ENABLED } from '../config'

export function Footer() {
return (
<footer className="mt-16 border-t border-line bg-surface/40">
<div data-nosnippet className="mx-auto max-w-7xl space-y-3 px-4 py-8 text-xs leading-relaxed text-muted sm:px-6">
<p>
<b className="text-fg">StreamScout</b> <span className="opacity-60">v2.0</span> helps you find where to watch movies and series in your region. Availability
changes often, so confirm on the platform before subscribing.
</p>
<p>
Movie &amp; series data, images and TMDB ratings: <b>TMDB</b>. This product uses the TMDB API but is not endorsed or
certified by TMDB. Streaming availability: <b>JustWatch</b> (via TMDB) and <b>Watchmode</b>. IMDb, Rotten Tomatoes
and Metacritic scores: <b>OMDb</b>. All trademarks belong to their respective owners.
</p>
{AFFILIATE_ENABLED && <p>As an Amazon Associate, I earn from qualifying purchases.</p>}
<p>
<Link to="/privacy" className="font-semibold hover:text-fg hover:underline">
Privacy policy and cookies
</Link>{' · '}
<Link to="/terms" className="font-semibold hover:text-fg hover:underline">
Terms of use
</Link>
</p>
<p>
<MotionSwitch />
</p>
</div>
</footer>
)
}

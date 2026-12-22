import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { QUALITY_FRAME, setTrailerNet, setTrailerQuality, trailerNet, trailerQuality, type TrailerNet, type TrailerQuality } from '../lib/autoTrailer'
import { cn } from '../lib/utils'
import { AutoTrailerSwitch } from './AutoTrailerSwitch'

const NETS: Array<{ id: TrailerNet; label: string }> = [
{ id: 'wifi', label: 'Wi-Fi only' },
{ id: 'any', label: 'Wi-Fi and mobile data' },
]

/** Settings for the trailer that plays on posters: on/off, which network it may use, and the video quality. */
export function TrailerSettings() {
const [net, setNet] = useState<TrailerNet>(trailerNet)
const [quality, setQuality] = useState<TrailerQuality>(trailerQuality)
return (
<section className="card-surface p-5" aria-labelledby="trailer-h">
<h2 id="trailer-h" className="text-lg font-bold">Trailers</h2>
<p className="mt-1 text-sm text-muted">
On a computer, hover a poster for a moment to play its trailer, with sound. On a phone, press and hold it. Opening a title doesn&apos;t start a trailer. Saved on this device.
</p>
<AutoTrailerSwitch className="mt-3 rounded-2xl border border-line bg-surface2/60 px-4 py-2.5" />

<h3 className="mt-5 font-semibold">Play trailers on</h3>
<div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Network for trailers">
{NETS.map((n) => (
<button
key={n.id}
type="button"
role="radio"
aria-checked={net === n.id}
onClick={() => {
setTrailerNet(n.id)
setNet(n.id)
}}
className={cn('rounded-full border px-3 py-1.5 text-sm transition duration-300', net === n.id ? 'border-accent bg-accent/15 font-semibold' : 'border-line bg-surface2/60 hover:border-accent/50')}
>
{n.label}
</button>
))}
</div>
{net === 'any' ? (
<p role="alert" className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
<TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
<span>Caution: mobile data will be used. Each trailer you play downloads video, and your mobile plan may charge for it. Lower the video quality below to use less.</span>
</p>
) : (
<p className="mt-2 text-sm text-muted">Trailers won&apos;t play while you&apos;re on mobile data or have Data Saver on. Some browsers don&apos;t tell us which network you&apos;re on, and trailers play there.</p>
)}

<h3 className="mt-5 font-semibold">Video quality</h3>
<div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Trailer video quality">
{(Object.keys(QUALITY_FRAME) as TrailerQuality[]).map((q) => (
<button
key={q}
type="button"
role="radio"
aria-checked={quality === q}
onClick={() => {
setTrailerQuality(q)
setQuality(q)
}}
className={cn('rounded-2xl border p-3 text-left transition duration-300', quality === q ? 'border-accent bg-accent/15' : 'border-line bg-surface2/60 hover:border-accent/50')}
>
<span className="block font-semibold">{QUALITY_FRAME[q].label}</span>
<span className="block text-xs text-muted">{QUALITY_FRAME[q].note}</span>
</button>
))}
</div>
<p className="mt-2 text-xs text-muted">YouTube makes the final choice, so the quality you get can vary with your connection.</p>
</section>
)
}

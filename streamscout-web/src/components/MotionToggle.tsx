import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../lib/utils'

type Mode = 'full' | 'off'
const EVENT = 'ss:motion-change'

function read(): Mode {
try {
return localStorage.getItem('ss:motion') === 'off' ? 'off' : 'full'
} catch {
return 'full'
}
}

/** Shared state so every toggle on the page (top bar, footer, settings) stays in step. */
function useMotion(): [Mode, () => void] {
const [mode, setMode] = useState<Mode>(read)
useEffect(() => {
const sync = () => setMode(read())
window.addEventListener(EVENT, sync)
return () => window.removeEventListener(EVENT, sync)
}, [])
function flip() {
const next: Mode = mode === 'full' ? 'off' : 'full'
document.documentElement.dataset.motion = next
try {
localStorage.setItem('ss:motion', next)
} catch {
// private mode: the choice still applies until the page closes
}
setMode(next)
window.dispatchEvent(new Event(EVENT))
}
return [mode, flip]
}

/** Icon button for the top bar. */
export function MotionToggle() {
const [mode, flip] = useMotion()
const label = mode === 'full' ? 'Animations on. Tap to turn off' : 'Animations off. Tap to turn on'
return (
<button type="button" onClick={flip} className="btn-ghost !p-2" aria-pressed={mode === 'full'} aria-label={label} title={label}>
<Sparkles className={cn('h-4 w-4', mode === 'off' ? 'opacity-40' : 'text-accent')} aria-hidden />
</button>
)
}

/** Labelled On/Off switch for the footer and the settings page. */
export function MotionSwitch({ className }: { className?: string }) {
const [mode, flip] = useMotion()
const on = mode === 'full'
return (
<button
type="button"
role="switch"
aria-checked={on}
onClick={flip}
className={cn('inline-flex items-center gap-2 font-semibold hover:text-fg', className)}
>
<Sparkles className={cn('h-4 w-4', on ? 'text-accent' : 'opacity-40')} aria-hidden />
Animations: {on ? 'On' : 'Off'}
</button>
)
}

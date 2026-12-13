import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/utils'
function read(): 'full' | 'off' {
try {
return localStorage.getItem('ss:motion') === 'off' ? 'off' : 'full'
} catch {
return 'full'
}
}
export function MotionToggle() {
const [mode, setMode] = useState<'full' | 'off'>(read)
function flip() {
const next = mode === 'full' ? 'off' : 'full'
setMode(next)
document.documentElement.dataset.motion = next
try {
localStorage.setItem('ss:motion', next)
} catch {
}
}
const label = mode === 'full' ? 'Animations on. Tap to turn off' : 'Animations off. Tap to turn on'
return (
<button type="button" onClick={flip} className="btn-ghost !p-2" aria-pressed={mode === 'full'} aria-label={label} title={label}>
<Sparkles className={cn('h-4 w-4', mode === 'off' ? 'opacity-40' : 'text-accent')} aria-hidden />
</button>
)
}

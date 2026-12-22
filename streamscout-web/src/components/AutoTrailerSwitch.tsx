import { Clapperboard } from 'lucide-react'
import { useState } from 'react'
import { autoTrailerOn, setAutoTrailer } from '../lib/autoTrailer'
import { cn } from '../lib/utils'

/** On/Off switch for the trailer that plays while a poster is pressed and held. */
export function AutoTrailerSwitch({ className }: { className?: string }) {
const [on, setOn] = useState(autoTrailerOn)
return (
<button
type="button"
role="switch"
aria-checked={on}
onClick={() => {
setAutoTrailer(!on)
setOn(!on)
}}
className={cn('inline-flex items-center gap-2 font-semibold hover:text-fg', className)}
>
<Clapperboard className={cn('h-4 w-4', on ? 'text-accent' : 'opacity-40')} aria-hidden />
Hold to play trailer: {on ? 'On' : 'Off'}
</button>
)
}

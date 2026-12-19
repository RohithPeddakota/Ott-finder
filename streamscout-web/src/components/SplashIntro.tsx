import { useEffect, useState } from 'react'

const KEY = 'ss:splash'
const WORD = 'StreamScout'

function shouldPlay(): boolean {
  try {
    if (sessionStorage.getItem(KEY) === '1') return false
    if (localStorage.getItem('ss:motion') === 'off') return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return true
  } catch {
    return false
  }
}

// A short logo animation when the site opens. Plays once per visit and is skipped when animations are off.
export function SplashIntro() {
  const [phase, setPhase] = useState<'play' | 'out' | 'done'>(() => (shouldPlay() ? 'play' : 'done'))
  useEffect(() => {
    if (phase === 'done') return
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    const toOut = window.setTimeout(() => setPhase('out'), 2100)
    const toDone = window.setTimeout(() => setPhase('done'), 2600)
    return () => {
      window.clearTimeout(toOut)
      window.clearTimeout(toDone)
    }
  }, [phase === 'done'])
  if (phase === 'done') return null
  return (
    <div className={`splash ${phase === 'out' ? 'splash-out' : ''}`} role="presentation" aria-hidden onClick={() => setPhase('done')}>
      <div className="splash-tile">
        <div className="splash-ring" />
        <svg viewBox="0 0 24 24" className="splash-play" fill="currentColor">
          <path d="M7 4.5v15l13-7.5z" />
        </svg>
      </div>
      <div className="splash-word font-display">
        {WORD.split('').map((ch, i) => (
          <span key={i} className={i >= 6 ? 'text-accent' : ''} style={{ animationDelay: `${0.75 + i * 0.05}s` }}>
            {ch}
          </span>
        ))}
      </div>
      <div className="splash-line" />
    </div>
  )
}

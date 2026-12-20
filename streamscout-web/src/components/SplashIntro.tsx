import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { createSplashSound, type SplashSound } from '../lib/splashSound'
import { PosterBackdrop } from './PosterBackdrop'

const KEY = 'ss:splash'
const SOUND_KEY = 'ss:sound'
const OUT_MS = 7600
const DONE_MS = 8300
const WORD = 'StreamScout'
const TAGS = ['Movies', 'Web series', 'Where to watch', 'New on OTT', 'OTT alerts']

function shouldPlay(): boolean {
  try {
    if (sessionStorage.getItem(KEY) === '1') return false
    if (localStorage.getItem('ss:motion') === 'off') return false
    return true
  } catch {
    return false
  }
}

// A short logo animation when the site opens. Plays once per visit and is skipped when the site's animation toggle is off. It deliberately does not follow the device's reduced-motion setting, so it still plays on phones with animations removed.
export function SplashIntro() {
  const [phase, setPhase] = useState<'play' | 'out' | 'done'>(() => (shouldPlay() ? 'play' : 'done'))
  const [sound, setSound] = useState<'on' | 'off' | 'ask'>('off')
  const engine = useRef<SplashSound | null>(null)
  useEffect(() => {
    if (phase === 'done') return
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    let muted = false
    try {
      muted = localStorage.getItem(SOUND_KEY) === 'off'
    } catch {
      /* ignore */
    }
    if (!muted) {
      const snd = createSplashSound()
      engine.current = snd
      if (snd?.canAutoplay) {
        void snd.start()
        setSound('on')
      } else if (snd) setSound('ask') // browsers block sound until a tap, so offer a button
    }
    const toOut = window.setTimeout(() => setPhase('out'), OUT_MS)
    const toDone = window.setTimeout(() => setPhase('done'), DONE_MS)
    return () => {
      window.clearTimeout(toOut)
      window.clearTimeout(toDone)
      engine.current?.stop()
      engine.current = null
    }
  }, [phase === 'done'])
  if (phase === 'done') return null
  const toggleSound = async (e: React.MouseEvent) => {
    e.stopPropagation() // do not skip the intro
    if (sound === 'on') {
      engine.current?.stop()
      engine.current = null
      setSound('off')
      try {
        localStorage.setItem(SOUND_KEY, 'off')
      } catch {
        /* ignore */
      }
      return
    }
    try {
      localStorage.removeItem(SOUND_KEY)
    } catch {
      /* ignore */
    }
    engine.current ??= createSplashSound()
    await engine.current?.start()
    setSound(engine.current ? 'on' : 'off')
  }
  return (
    <div className={`splash ${phase === 'out' ? 'splash-out' : ''}`} role="presentation" onClick={() => setPhase('done')}>
      <button type="button" className="splash-sound" onClick={toggleSound} aria-label={sound === 'on' ? 'Turn music off' : 'Turn music on'}>
        {sound === 'on' ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}
        <span>{sound === 'on' ? 'Music on' : 'Music off'}</span>
      </button>
      <PosterBackdrop />
      <div className="splash-tile">
        <div className="splash-ring" />
        <svg viewBox="0 0 24 24" className="splash-play" fill="currentColor">
          <path d="M7 4.5v15l13-7.5z" />
        </svg>
      </div>
      <div className="splash-word font-display">
        {WORD.split('').map((ch, i) => (
          <span key={i} className={i >= 6 ? 'text-accent' : ''} style={{ animationDelay: `${2.2 + i * 0.16}s` }}>
            {ch}
          </span>
        ))}
      </div>
      <div className="splash-line" />
      <ul className="splash-tags" aria-hidden>
        {TAGS.map((t, i) => (
          <li key={t} style={{ animationDelay: `${3.8 + i * 0.45}s` }}>
            {t}
          </li>
        ))}
      </ul>
      <div className="splash-made">
        Made in India
        <svg viewBox="0 0 30 20" className="splash-flag h-4 w-6 rounded-[3px] shadow" aria-label="India flag" role="img">
          <rect width="30" height="7" fill="#FF9933" />
          <rect y="7" width="30" height="6" fill="#fff" />
          <rect y="13" width="30" height="7" fill="#138808" />
          <g className="splash-chakra" stroke="#000080" strokeWidth=".25">
            <circle cx="15" cy="10" r="2.6" fill="none" strokeWidth=".6" />
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} x1="15" y1="10" x2={15 + 2.6 * Math.cos((i * Math.PI) / 6)} y2={10 + 2.6 * Math.sin((i * Math.PI) / 6)} />
            ))}
          </g>
        </svg>
      </div>
    </div>
  )
}

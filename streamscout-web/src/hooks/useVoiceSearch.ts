import { useCallback, useEffect, useRef, useState } from 'react'

interface RecognitionResult {
  isFinal: boolean
  0: { transcript: string }
}
interface Recognition {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionCtor = new () => Recognition

export const VOICE_LANGS = [
  { code: 'en-IN', short: 'EN', label: 'English (India)' },
  { code: 'te-IN', short: 'తె', label: 'Telugu' },
  { code: 'hi-IN', short: 'हि', label: 'Hindi' },
] as const

const KEY = 'ss:voice-lang'

function ctor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings to search by voice.',
  'service-not-allowed': 'Microphone access is blocked. Allow it in your browser settings to search by voice.',
  'no-speech': "Didn't catch that. Tap the mic and try again.",
  'audio-capture': 'No microphone found on this device.',
  network: 'Voice search needs an internet connection.',
}

// Browser speech recognition. Audio is handled by the browser's own speech service, nothing is sent to our server.
export function useVoiceSearch(onText: (text: string, final: boolean) => void) {
  const supported = ctor() !== null
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [langIndex, setLangIndex] = useState(() => {
    try {
      const i = VOICE_LANGS.findIndex((l) => l.code === localStorage.getItem(KEY))
      return i >= 0 ? i : 0
    } catch {
      return 0
    }
  })
  const recRef = useRef<Recognition | null>(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  useEffect(() => () => recRef.current?.abort(), [])

  const cycleLang = useCallback(() => {
    setLangIndex((i) => {
      const next = (i + 1) % VOICE_LANGS.length
      try {
        localStorage.setItem(KEY, VOICE_LANGS[next].code)
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }, [])

  const toggle = useCallback(() => {
    const C = ctor()
    if (!C) return
    if (recRef.current) {
      recRef.current.stop()
      return
    }
    setMessage(null)
    const rec = new C()
    rec.lang = VOICE_LANGS[langIndex].code
    rec.interimResults = true
    rec.maxAlternatives = 1
    rec.continuous = false
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1]
      if (last) onTextRef.current(last[0].transcript.trim(), last.isFinal)
    }
    rec.onerror = (e) => {
      if (e.error !== 'aborted') setMessage(MESSAGES[e.error] ?? "Voice search didn't work. Try again or type your search.")
    }
    rec.onend = () => {
      recRef.current = null
      setListening(false)
    }
    recRef.current = rec
    try {
      rec.start()
      setListening(true)
    } catch {
      recRef.current = null
      setMessage("Voice search didn't start. Try again.")
    }
  }, [langIndex])

  return { supported, listening, message, toggle, lang: VOICE_LANGS[langIndex], cycleLang }
}

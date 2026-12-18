import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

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

// Indian languages that browser speech recognition (Chrome and Edge) supports.
export const VOICE_LANGS = [
  { code: 'en-IN', short: 'EN', native: 'English', label: 'English (India)' },
  { code: 'hi-IN', short: 'हि', native: 'हिन्दी', label: 'Hindi' },
  { code: 'te-IN', short: 'తె', native: 'తెలుగు', label: 'Telugu' },
  { code: 'ta-IN', short: 'த', native: 'தமிழ்', label: 'Tamil' },
  { code: 'kn-IN', short: 'ಕ', native: 'ಕನ್ನಡ', label: 'Kannada' },
  { code: 'ml-IN', short: 'മ', native: 'മലയാളം', label: 'Malayalam' },
  { code: 'mr-IN', short: 'म', native: 'मराठी', label: 'Marathi' },
  { code: 'bn-IN', short: 'বা', native: 'বাংলা', label: 'Bengali' },
  { code: 'gu-IN', short: 'ગુ', native: 'ગુજરાતી', label: 'Gujarati' },
  { code: 'pa-Guru-IN', short: 'ਪੰ', native: 'ਪੰਜਾਬੀ', label: 'Punjabi' },
  { code: 'ur-IN', short: 'اردو', native: 'اردو', label: 'Urdu' },
] as const

const KEY = 'ss:voice-lang'
const EVENT = 'ss:voice-lang-change'

function readLang(): string {
  try {
    const v = localStorage.getItem(KEY)
    return VOICE_LANGS.some((l) => l.code === v) ? (v as string) : VOICE_LANGS[0].code
  } catch {
    return VOICE_LANGS[0].code
  }
}

// Shared by the search bar and the Settings tab, so a change in one shows up in the other straight away.
export function setVoiceLang(code: string) {
  try {
    localStorage.setItem(KEY, code)
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}

export function useVoiceLang() {
  const code = useSyncExternalStore(subscribe, readLang, () => VOICE_LANGS[0].code)
  return { lang: VOICE_LANGS.find((l) => l.code === code) ?? VOICE_LANGS[0], setLang: setVoiceLang }
}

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
  const { lang, setLang } = useVoiceLang()
  const recRef = useRef<Recognition | null>(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  useEffect(() => () => recRef.current?.abort(), [])

  const toggle = useCallback(() => {
    const C = ctor()
    if (!C) return
    if (recRef.current) {
      recRef.current.stop()
      return
    }
    setMessage(null)
    const rec = new C()
    rec.lang = lang.code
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
  }, [lang.code])

  return { supported, listening, message, toggle, lang, setLang }
}

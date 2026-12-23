import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { songFileUrl, type OwnSong } from '../lib/songs'
import { useMusicPlayer } from './MusicPlayerContext'

interface AudioValue {
  song: OwnSong | null
  queue: OwnSong[]
  playing: boolean
  time: number
  duration: number
  repeat: boolean
  play: (queue: OwnSong[], index: number) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  toggleRepeat: () => void
  close: () => void
}
const AudioContextValue = createContext<AudioValue | null>(null)

// One <audio> element for the whole app, so a song keeps playing while you browse, and the phone's lock screen can control it.
export function AudioPlayerProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLAudioElement>(null)
  const yt = useMusicPlayer()
  const [queue, setQueue] = useState<OwnSong[]>([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [repeat, setRepeat] = useState(false)
  const song = index >= 0 ? (queue[index] ?? null) : null
  const repeatRef = useRef(repeat)
  repeatRef.current = repeat

  const startAt = useCallback((q: OwnSong[], i: number) => {
    setQueue(q)
    setIndex(i)
  }, [])
  const play = useCallback((q: OwnSong[], i: number) => {
    yt.close() // only one player at a time
    startAt(q, i)
  }, [yt, startAt])
  const next = useCallback(() => setIndex((i) => (queue.length ? (i + 1) % queue.length : i)), [queue.length])
  const prev = useCallback(() => {
    const a = ref.current
    if (a && a.currentTime > 3) a.currentTime = 0
    else setIndex((i) => (queue.length ? (i - 1 + queue.length) % queue.length : i))
  }, [queue.length])
  const toggle = useCallback(() => {
    const a = ref.current
    if (!a) return
    if (a.paused) void a.play().catch(() => setPlaying(false))
    else a.pause()
  }, [])
  const seek = useCallback((s: number) => {
    if (ref.current) ref.current.currentTime = s
  }, [])
  const close = useCallback(() => {
    ref.current?.pause()
    setIndex(-1)
    setQueue([])
  }, [])

  // Load and start whenever the chosen song changes.
  useEffect(() => {
    const a = ref.current
    if (!a) return
    if (!song) {
      a.removeAttribute('src')
      a.load()
      setTime(0)
      setDuration(0)
      return
    }
    a.src = songFileUrl(song.audio_path) ?? ''
    setTime(0)
    setDuration(0)
    void a.play().catch(() => setPlaying(false))
  }, [song])

  // A YouTube song starting pauses ours.
  useEffect(() => {
    if (yt.current) close()
  }, [yt.current, close])

  // Lock screen and headset controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    if (!song) {
      ms.metadata = null
      return
    }
    const art = songFileUrl(song.cover_path)
    ms.metadata = new MediaMetadata({ title: song.title, artist: song.artist, album: 'StreamScout Originals', artwork: art ? [{ src: art, sizes: '512x512' }] : [] })
    ms.setActionHandler('play', () => void ref.current?.play())
    ms.setActionHandler('pause', () => ref.current?.pause())
    ms.setActionHandler('previoustrack', prev)
    ms.setActionHandler('nexttrack', next)
    ms.setActionHandler('seekto', (d) => {
      if (d.seekTime != null && ref.current) ref.current.currentTime = d.seekTime
    })
    return () => {
      for (const k of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'] as const) ms.setActionHandler(k, null)
    }
  }, [song, next, prev])

  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = song ? (playing ? 'playing' : 'paused') : 'none'
  }, [playing, song])

  const value = useMemo(
    () => ({ song, queue, playing, time, duration, repeat, play, toggle, next, prev, seek, toggleRepeat: () => setRepeat((r) => !r), close }),
    [song, queue, playing, time, duration, repeat, play, toggle, next, prev, seek, close],
  )
  return (
    <AudioContextValue.Provider value={value}>
      {children}
      <audio
        ref={ref}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={() => {
          if (repeatRef.current && ref.current) {
            ref.current.currentTime = 0
            void ref.current.play()
          } else setIndex((i) => (queue.length > 1 ? (i + 1) % queue.length : i))
        }}
      />
    </AudioContextValue.Provider>
  )
}

export function useAudioPlayer(): AudioValue {
  const v = useContext(AudioContextValue)
  if (!v) throw new Error('useAudioPlayer must be used inside AudioPlayerProvider')
  return v
}

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { MusicItem } from '../lib/types'

interface MusicPlayerValue {
  current: MusicItem | null
  play: (item: MusicItem) => void
  close: () => void
}
const MusicPlayerContext = createContext<MusicPlayerValue | null>(null)

// Holds the song or album that is playing. The player itself sits in the app shell, so music keeps playing while you browse.
export function MusicPlayerProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<MusicItem | null>(null)
  const play = useCallback((item: MusicItem) => setCurrent(item), [])
  const close = useCallback(() => setCurrent(null), [])
  const value = useMemo(() => ({ current, play, close }), [current, play, close])
  return <MusicPlayerContext.Provider value={value}>{children}</MusicPlayerContext.Provider>
}

export function useMusicPlayer(): MusicPlayerValue {
  const v = useContext(MusicPlayerContext)
  if (!v) throw new Error('useMusicPlayer must be used inside MusicPlayerProvider')
  return v
}

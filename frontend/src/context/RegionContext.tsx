import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

interface RegionValue {
  region: string
  setRegion: (code: string) => void
}

const RegionContext = createContext<RegionValue | null>(null)

function initialRegion(): string {
  try {
    return localStorage.getItem('ottfinder:region') || 'IN'
  } catch {
    return 'IN'
  }
}

/** OTT availability is region specific. Defaults to India (IN). */
export function RegionProvider({ children }: { children: ReactNode }) {
  const [region, setRegionState] = useState(initialRegion)
  const setRegion = useCallback((code: string) => {
    const next = code.toUpperCase()
    setRegionState(next)
    try {
      localStorage.setItem('ottfinder:region', next)
    } catch {
      /* storage unavailable */
    }
  }, [])
  const value = useMemo(() => ({ region, setRegion }), [region, setRegion])
  return <RegionContext.Provider value={value}>{children}</RegionContext.Provider>
}

export function useRegion(): RegionValue {
  const ctx = useContext(RegionContext)
  if (!ctx) throw new Error('useRegion must be used inside RegionProvider')
  return ctx
}

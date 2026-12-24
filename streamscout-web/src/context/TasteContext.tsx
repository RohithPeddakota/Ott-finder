import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { account } from '../lib/account'
import { useAuth } from '../context/AuthContext'

export interface FavPerson {
  id: number
  name: string
  profile: string | null
}
interface TasteValue {
  ready: boolean
  hasChosen: boolean // a row exists (saved or skipped), so the first-time prompt is not shown again
  languages: string[]
  people: FavPerson[]
  save: (languages: string[], people: FavPerson[]) => Promise<boolean>
}
const TasteContext = createContext<TasteValue | null>(null)

export function TasteProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [ready, setReady] = useState(false)
  const [hasChosen, setHasChosen] = useState(false)
  const [languages, setLanguages] = useState<string[]>([])
  const [people, setPeople] = useState<FavPerson[]>([])

  useEffect(() => {
    setLanguages([])
    setPeople([])
    setHasChosen(false)
    if (!user) {
      setReady(false)
      return
    }
    let alive = true
    setReady(false)
    account<{ taste: { languages: string[]; people: FavPerson[] } | null }>('GET', '/me/taste')
      .then(({ taste }) => {
        if (!alive) return
        if (taste) {
          setLanguages(taste.languages ?? [])
          setPeople(taste.people ?? [])
          setHasChosen(true)
        }
        setReady(true)
      })
      .catch(() => {
        if (!alive) return
        setHasChosen(true) // could not check; never nag the person with a prompt we cannot save
        setReady(true)
      })
    return () => {
      alive = false
    }
  }, [user])

  const save = useCallback(
    async (langs: string[], favs: FavPerson[]) => {
      if (!user) return false
      try {
        await account('PUT', '/me/taste', { languages: langs, people: favs })
      } catch {
        return false
      }
      setLanguages(langs)
      setPeople(favs)
      setHasChosen(true)
      return true
    },
    [user],
  )

  const value = useMemo(() => ({ ready, hasChosen, languages, people, save }), [ready, hasChosen, languages, people, save])
  return <TasteContext.Provider value={value}>{children}</TasteContext.Provider>
}

export function useTaste(): TasteValue {
  const v = useContext(TasteContext)
  if (!v) throw new Error('useTaste must be used inside TasteProvider')
  return v
}

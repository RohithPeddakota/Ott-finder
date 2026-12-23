import { useEffect, useState } from 'react'

/** Height of the phone menu bar (0 on larger screens), so a fixed player can sit above it. */
export function useNavHeight(active: unknown): number {
  const [h, setH] = useState(0)
  useEffect(() => {
    const read = () => setH((document.querySelector('nav[aria-label="Mobile"]') as HTMLElement | null)?.offsetHeight ?? 0)
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [active])
  return h
}

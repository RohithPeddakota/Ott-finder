import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { SearchBar } from './SearchBar'

/** Full-width search panel opened from the search icon in the top bar. Closes on Escape, on outside tap, or after you pick a result. */
export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (open) onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-bg/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto mt-3 flex max-w-2xl items-start gap-2 px-4 sm:mt-16">
        <div className="min-w-0 flex-1">
          <SearchBar large autoFocus />
        </div>
        <button type="button" onClick={onClose} className="btn-ghost mt-2 !p-2" aria-label="Close search">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </div>
  )
}

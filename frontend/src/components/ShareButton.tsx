import { Share2 } from 'lucide-react'
import { useToast } from '../context/ToastContext'

interface Props {
  title: string
  text: string
  label?: string
}

export function ShareButton({ title, text, label = 'Share' }: Props) {
  const { toast } = useToast()
  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied to clipboard')
    } catch {
      toast('Could not copy the link', 'error')
    }
  }
  return (
    <button type="button" onClick={share} className="btn-ghost">
      <Share2 className="h-4 w-4" aria-hidden /> {label}
    </button>
  )
}

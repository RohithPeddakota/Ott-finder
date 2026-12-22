import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTaste, type FavPerson } from '../context/TasteContext'
import { useToast } from '../context/ToastContext'
import { TastePicker } from './TastePicker'

// Shown once, right after a person first signs in (email, Google or X). Skipping saves an empty choice so it never asks again.
export function TasteOnboarding() {
  const { user } = useAuth()
  const { ready, hasChosen, save } = useTaste()
  const { toast } = useToast()
  const [languages, setLanguages] = useState<string[]>([])
  const [people, setPeople] = useState<FavPerson[]>([])
  const [busy, setBusy] = useState(false)
  if (!user || !ready || hasChosen) return null

  const finish = async (skip: boolean) => {
    setBusy(true)
    const ok = await save(skip ? [] : languages, skip ? [] : people)
    setBusy(false)
    if (!ok) toast("Couldn't save your choices. Try again.")
    else if (!skip) toast('Your home page is now personalised')
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-end bg-black/70 p-0 sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="onb-h">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-3xl">
        <div className="overflow-y-auto p-5 sm:p-6">
          <h2 id="onb-h" className="text-xl font-bold">Make StreamScout yours</h2>
          <p className="mt-1 text-sm text-muted">Tell us what you like and your home page will start with it. You can change this any time in Profile.</p>
          <div className="mt-5">
            <TastePicker languages={languages} people={people} onLanguages={setLanguages} onPeople={setPeople} />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-line p-4">
          <button type="button" disabled={busy} onClick={() => void finish(true)} className="rounded-full px-4 py-2 text-sm font-semibold text-muted hover:text-fg disabled:opacity-50">
            Skip for now
          </button>
          <button
            type="button"
            disabled={busy || (languages.length === 0 && people.length === 0)}
            onClick={() => void finish(false)}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Save my picks
          </button>
        </div>
      </div>
    </div>
  )
}

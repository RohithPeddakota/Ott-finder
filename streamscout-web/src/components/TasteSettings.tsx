import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTaste, type FavPerson } from '../context/TasteContext'
import { useToast } from '../context/ToastContext'
import { TastePicker } from './TastePicker'

export function TasteSettings() {
  const { user } = useAuth()
  const taste = useTaste()
  const { toast } = useToast()
  const [languages, setLanguages] = useState<string[]>([])
  const [people, setPeople] = useState<FavPerson[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setLanguages(taste.languages)
    setPeople(taste.people)
  }, [taste.languages, taste.people])
  if (!user) return null
  const same = JSON.stringify(languages) === JSON.stringify(taste.languages) && JSON.stringify(people.map((p) => p.id)) === JSON.stringify(taste.people.map((p) => p.id))
  return (
    <section className="card-surface p-5" aria-labelledby="taste-h">
      <h2 id="taste-h" className="flex items-center gap-2 text-lg font-bold">
        <Sparkles className="h-5 w-5 text-accent" aria-hidden /> Your taste
      </h2>
      {!taste.ready ? (
        <p className="mt-3 text-sm text-muted">Loading…</p>
      ) : (
        <div className="mt-4">
          <TastePicker languages={languages} people={people} onLanguages={setLanguages} onPeople={setPeople} />
          <button
            type="button"
            disabled={busy || same}
            onClick={async () => {
              setBusy(true)
              const ok = await taste.save(languages, people)
              setBusy(false)
              toast(ok ? 'Your picks are saved' : "Couldn't save your picks. Try again.")
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Save changes
          </button>
        </div>
      )}
    </section>
  )
}

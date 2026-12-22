import { useQuery } from '@tanstack/react-query'
import { Check, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FavPerson } from '../context/TasteContext'
import { api } from '../lib/api'
import { CONTENT_LANGS, MAX_PICKS } from '../lib/languages'

function Face({ p, size = 'h-9 w-9' }: { p: { name: string; profile: string | null }; size?: string }) {
  const [failed, setFailed] = useState(false)
  return p.profile && !failed ? (
    <img src={p.profile} alt="" loading="lazy" onError={() => setFailed(true)} className={`${size} shrink-0 rounded-full border border-line object-cover`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-full border border-line bg-surface2 text-xs font-bold text-muted`}>{p.name.slice(0, 1)}</span>
  )
}

interface Props {
  languages: string[]
  people: FavPerson[]
  onLanguages: (l: string[]) => void
  onPeople: (p: FavPerson[]) => void
}

export function TastePicker({ languages, people, onLanguages, onPeople }: Props) {
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])
  const searching = term.length >= 2
  const hits = useQuery({
    queryKey: ['people', searching ? term : 'popular'],
    queryFn: () => (searching ? api.searchPeople(term) : api.popularPeople()),
    staleTime: 10 * 60_000,
  })
  const chosen = new Set(people.map((p) => p.id))
  const toggleLang = (code: string) =>
    onLanguages(languages.includes(code) ? languages.filter((c) => c !== code) : languages.length < MAX_PICKS ? [...languages, code] : languages)
  const togglePerson = (p: FavPerson) =>
    onPeople(chosen.has(p.id) ? people.filter((x) => x.id !== p.id) : people.length < MAX_PICKS ? [...people, { id: p.id, name: p.name, profile: p.profile }] : people)

  return (
    <div className="space-y-6">
      <section aria-labelledby="tp-lang">
        <h3 id="tp-lang" className="font-semibold">Languages you like to watch</h3>
        <p className="text-sm text-muted">We show these first on your home page. Pick as many as you like.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Content languages">
          {CONTENT_LANGS.map((l) => {
            const on = languages.includes(l.code)
            return (
              <button
                key={l.code}
                type="button"
                aria-pressed={on}
                onClick={() => toggleLang(l.code)}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface2/60 text-muted hover:text-fg'}`}
              >
                {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                {l.label}
              </button>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="tp-act">
        <h3 id="tp-act" className="font-semibold">Favourite actors and actresses</h3>
        <p className="text-sm text-muted">We add rows with their films and series to your home page.</p>
        {people.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Your picks">
            {people.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => togglePerson(p)} aria-label={`Remove ${p.name}`} className="inline-flex items-center gap-2 rounded-full border border-accent bg-accent/15 py-1 pl-1 pr-3 text-sm font-semibold text-accent">
                  <Face p={p} size="h-6 w-6" />
                  {p.name}
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface2/60 px-3 py-2 focus-within:border-accent">
          <Search className="h-4 w-4 text-muted" aria-hidden />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search an actor or actress"
            aria-label="Search an actor or actress"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <p className="mt-2 text-xs text-muted">{searching ? 'Search results' : 'Popular right now'}</p>
        {hits.isError ? (
          <p role="alert" className="mt-2 text-sm text-red-400">Couldn&apos;t load people. Check your connection and try again.</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {(hits.data ?? []).slice(0, 10).map((p) => {
              const on = chosen.has(p.id)
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePerson(p)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${on ? 'border-accent bg-accent/10' : 'border-line bg-surface2/40 hover:border-accent/60'}`}
                  >
                    <Face p={p} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      {p.known_for.length > 0 && <span className="block truncate text-xs text-muted">{p.known_for.slice(0, 2).join(', ')}</span>}
                    </span>
                    {on && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden />}
                  </button>
                </li>
              )
            })}
            {hits.isPending && <li className="text-sm text-muted">Loading…</li>}
            {hits.isSuccess && hits.data.length === 0 && <li className="text-sm text-muted">No one found. Try another spelling.</li>}
          </ul>
        )}
      </section>
    </div>
  )
}

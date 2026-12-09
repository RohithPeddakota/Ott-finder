import { RotateCcw } from 'lucide-react'
import type { BrowseFilters, Country, Genre, Provider } from '../lib/types'
import { cn } from '../lib/utils'

const CHIP_LANGUAGES = [
  { code: 'te', name: 'Telugu' },
  { code: 'ta', name: 'Tamil' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'kn', name: 'Kannada' },
  { code: 'en', name: 'English' },
]

const SORTS = [
  { value: 'relevance', label: 'Best match' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'rating', label: 'Rating (TMDB)' },
  { value: 'votes', label: 'Most voted' },
  { value: 'newest', label: 'Newest first' },
]

interface Props {
  filters: BrowseFilters
  onChange: (patch: Partial<BrowseFilters>) => void
  onReset: () => void
  genres: Genre[]
  providers: Provider[]
  countries: Country[]
  imdbEnabled: boolean
  region: string
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  )
}

export function FiltersPanel({ filters, onChange, onReset, genres, providers, countries, imdbEnabled, region }: Props) {
  const imdb = Number(filters.min_imdb || 0)
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Filters</h2>
        <button type="button" onClick={onReset} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
        </button>
      </div>

      <div role="group" aria-label="Type" className="grid grid-cols-3 gap-1 rounded-full border border-line bg-surface p-1">
        {([['all', 'All'], ['movie', 'Movies'], ['tv', 'Web series']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onChange({ type: value, genre: '', provider: '', availability: '' })}
            aria-pressed={filters.type === value}
            className={cn('rounded-full px-2 py-1.5 text-xs font-semibold transition', filters.type === value ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Language</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => onChange({ language: '' })} className={cn('chip', !filters.language && 'chip-active')}>
            Any
          </button>
          {CHIP_LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              aria-pressed={filters.language === l.code}
              onClick={() => onChange({ language: filters.language === l.code ? '' : l.code })}
              className={cn('chip', filters.language === l.code && 'chip-active')}
            >
              {l.name}
            </button>
          ))}
        </div>
      </div>

      <Field label="Genre">
        <select className="input" value={filters.genre} onChange={(e) => onChange({ genre: e.target.value })}>
          <option value="">Any genre</option>
          {genres.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label={`OTT platform (${region})`}>
        <select
          className="input"
          value={filters.provider}
          onChange={(e) => onChange({ provider: e.target.value, availability: e.target.value ? filters.availability || 'stream' : '' })}
        >
          <option value="">Any platform</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>

      {filters.provider && (
        <Field label="Availability type">
          <select className="input" value={filters.availability || 'stream'} onChange={(e) => onChange({ availability: e.target.value as BrowseFilters['availability'] })}>
            <option value="stream">Streaming (subscription)</option>
            <option value="free">Free</option>
            <option value="rent">Rent</option>
            <option value="buy">Buy</option>
          </select>
        </Field>
      )}

      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Min IMDb rating</span>
          <span className="text-sm font-bold text-accent">{imdb > 0 ? `${imdb.toFixed(1)}+` : 'Any'}</span>
        </div>
        <input
          type="range"
          min={0}
          max={9}
          step={0.5}
          value={imdb}
          disabled={!imdbEnabled}
          onChange={(e) => onChange({ min_imdb: Number(e.target.value) > 0 ? e.target.value : '' })}
          className="mt-2 w-full accent-[rgb(var(--c-accent))] disabled:opacity-40"
          aria-label="Minimum IMDb rating"
        />
        {!imdbEnabled && <p className="mt-1 text-xs text-muted">Needs an OMDb API key on the server.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Year from">
          <input className="input" inputMode="numeric" placeholder="1990" maxLength={4} value={filters.year_from} onChange={(e) => onChange({ year_from: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Year to">
          <input className="input" inputMode="numeric" placeholder="2026" maxLength={4} value={filters.year_to} onChange={(e) => onChange({ year_to: e.target.value.replace(/\D/g, '') })} />
        </Field>
      </div>

      <Field label="Country of origin">
        <select className="input" value={filters.country} onChange={(e) => onChange({ country: e.target.value })}>
          <option value="">Any country</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Sort by">
        <select className="input" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value })}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

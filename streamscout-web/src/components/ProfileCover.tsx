import { LogOut, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../lib/utils'

interface Stat {
  label: string
  value: number
  to: string
}

interface Props {
  name: string
  email: string | null | undefined
  glyph: string
  image?: string | null
  gradient: string
  posters: string[]
  providers: string[]
  joined: string | null
  stats: Stat[]
  onEdit: () => void
  onSignOut: () => void
}

// The wall behind the profile is made from the user's own saved posters, so every profile looks different.
function PosterWall({ posters, gradient }: { posters: string[]; gradient: string }) {
  const cols = 7
  const filled = posters.length ? Array.from({ length: cols * 3 }, (_, i) => posters[i % posters.length]) : []
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      {filled.length ? (
        <div className="absolute -inset-x-10 -inset-y-16 grid -rotate-6 grid-cols-7 gap-3 opacity-60 saturate-125">
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className={cn('flex flex-col gap-3', c % 2 ? 'translate-y-10' : '-translate-y-4')}>
              {[0, 1, 2].map((r) => (
                <img key={r} src={filled[r * cols + c]} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-lg object-cover" />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className={cn('absolute -right-20 -top-24 h-96 w-96 rounded-full bg-gradient-to-br opacity-30 blur-3xl', gradient)} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-bg/80 via-transparent to-transparent" />
    </div>
  )
}

export function ProfileCover({ name, email, glyph, image, gradient, posters, providers, joined, stats, onEdit, onSignOut }: Props) {
  return (
    <section aria-label="Profile" className="relative isolate overflow-hidden rounded-3xl border border-line">
      <PosterWall posters={posters} gradient={gradient} />
      <div className="px-5 pb-5 pt-20 sm:px-8 sm:pb-7 sm:pt-28">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
          <div className={cn('relative grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-[2rem] bg-gradient-to-br text-6xl font-black text-white shadow-2xl ring-4 ring-bg sm:h-36 sm:w-36 sm:text-7xl', gradient)} aria-hidden>
            {image ? <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover object-top" /> : glyph}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-4xl font-black leading-none tracking-tight sm:text-6xl">{name}</h1>
            <p className="mt-2 break-all text-sm text-fg/70">{email}</p>
            <p className="mt-1 text-sm text-muted">
              Signed in with {providers.join(', ')}
              {joined ? `, member since ${joined}` : ''}
            </p>
          </div>
          <div className="flex gap-2 sm:pb-1">
            <button type="button" onClick={onEdit} className="btn-primary">
              <Pencil className="h-4 w-4" aria-hidden /> Edit profile
            </button>
            <button type="button" onClick={onSignOut} className="btn-ghost" aria-label="Sign out">
              <LogOut className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-bg/60 backdrop-blur-md sm:grid-cols-4">
          {stats.map((s, i) => (
            <Link
              key={s.label}
              to={s.to}
              className={cn(
                'group px-4 py-3 transition-colors hover:bg-surface2/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
                i > 0 && 'sm:border-l sm:border-dashed sm:border-line',
                i % 2 === 1 && 'border-l border-dashed border-line sm:border-l',
                i > 1 && 'border-t border-line sm:border-t-0',
              )}
            >
              <dd className="text-3xl font-black tabular-nums leading-none sm:text-4xl">{s.value}</dd>
              <dt className="mt-1 text-sm text-muted group-hover:text-fg">{s.label}</dt>
            </Link>
          ))}
        </dl>
      </div>
    </section>
  )
}

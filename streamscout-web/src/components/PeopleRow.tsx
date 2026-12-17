import { User } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Person } from '../lib/types'
function Avatar({ person }: { person: Person }) {
const [failed, setFailed] = useState(false)
return person.profile && !failed ? (
<img src={person.profile} alt="" loading="lazy" onError={() => setFailed(true)} className="h-24 w-24 rounded-full border border-line object-cover" />
) : (
<span className="grid h-24 w-24 place-items-center rounded-full border border-line bg-surface2 text-muted">
<User className="h-8 w-8" aria-hidden />
</span>
)
}
export function PeopleRow({ people }: { people: Person[] }) {
if (!people.length) return <p className="text-sm text-muted">Cast information isn&apos;t available yet.</p>
return (
<ul className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
{people.map((p) => (
<li key={`${p.id}-${p.role}`} className="w-24 shrink-0 text-center">
<Link to={`/person/${p.id}`} className="group block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" aria-label={`${p.name} – view details`}>
<Avatar person={p} />
<p className="mt-2 line-clamp-2 text-xs font-semibold leading-tight group-hover:text-accent">{p.name}</p>
{p.role && <p className="line-clamp-2 text-[11px] text-muted">{p.role}</p>}
</Link>
</li>
))}
</ul>
)
}

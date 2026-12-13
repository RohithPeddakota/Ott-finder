import { useEffect } from 'react'
const GUARD_KEY = 'ottfinder:reloaded-for'
async function latestBuild(): Promise<string | null> {
try {
const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
if (!res.ok) return null
const body: unknown = await res.json()
const build = (body as { build?: unknown }).build
return typeof build === 'string' ? build : null
} catch {
return null
}
}
/** If a newer version of the site has been deployed, reload once so visitors never get stuck on an old copy. */
export function useUpdateCheck() {
useEffect(() => {
if (typeof __BUILD_ID__ === 'undefined') return
let stopped = false
const check = async () => {
const latest = await latestBuild()
if (stopped || !latest || latest === __BUILD_ID__) return
try {
// Reload at most once per new version, so a bad response can never cause a loop.
if (sessionStorage.getItem(GUARD_KEY) === latest) return
sessionStorage.setItem(GUARD_KEY, latest)
} catch {
return
}
window.location.reload()
}
const onVisible = () => {
if (document.visibilityState === 'visible') void check()
}
void check()
document.addEventListener('visibilitychange', onVisible)
const timer = window.setInterval(() => void check(), 10 * 60_000)
return () => {
stopped = true
document.removeEventListener('visibilitychange', onVisible)
window.clearInterval(timer)
}
}, [])
}

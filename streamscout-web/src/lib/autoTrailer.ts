export const AUTO_TRAILER_KEY = 'ss:autotrailer'

/** Whether pressing and holding a poster should play its trailer. On unless the visitor turned it off. */
export function autoTrailerOn(): boolean {
try {
return localStorage.getItem(AUTO_TRAILER_KEY) !== 'off'
} catch {
return true
}
}

export function setAutoTrailer(on: boolean): void {
try {
localStorage.setItem(AUTO_TRAILER_KEY, on ? 'on' : 'off')
} catch {
// private mode: the choice applies until the page closes only
}
}

export type TrailerNet = 'wifi' | 'any'
export type TrailerQuality = 'high' | 'medium' | 'low'
const NET_KEY = 'ss:trailer-net'
const QUALITY_KEY = 'ss:trailer-quality'

/** Where trailers may play. Wi-Fi only unless the visitor chose to allow mobile data. */
export function trailerNet(): TrailerNet {
try {
return localStorage.getItem(NET_KEY) === 'any' ? 'any' : 'wifi'
} catch {
return 'wifi'
}
}
export function setTrailerNet(v: TrailerNet): void {
try {
localStorage.setItem(NET_KEY, v)
} catch {
// private mode: the choice applies until the page closes only
}
}

export function trailerQuality(): TrailerQuality {
try {
const v = localStorage.getItem(QUALITY_KEY)
return v === 'high' || v === 'low' ? v : 'medium'
} catch {
return 'medium'
}
}
export function setTrailerQuality(v: TrailerQuality): void {
try {
localStorage.setItem(QUALITY_KEY, v)
} catch {
// private mode: the choice applies until the page closes only
}
}

interface NetInfo {
type?: string
saveData?: boolean
}
/**
 * Whether a trailer may start now. 'cellular' means the browser says this is mobile data (or Data Saver is on) while the
 * visitor chose Wi-Fi only. Browsers that don't report the connection type (desktop browsers, iPhone) count as fine.
 */
export function trailerBlockedBy(): 'cellular' | null {
if (trailerNet() === 'any') return null
const c = (navigator as Navigator & { connection?: NetInfo }).connection
if (!c) return null
return c.type === 'cellular' || c.saveData === true ? 'cellular' : null
}

/** The size the trailer is drawn at before it is scaled to fit. YouTube picks the video quality from the player size. */
export const QUALITY_FRAME: Record<TrailerQuality, { w: number; h: number; label: string; note: string }> = {
high: { w: 1280, h: 720, label: 'High', note: 'Sharpest picture, most data' },
medium: { w: 854, h: 480, label: 'Medium', note: 'Balanced' },
low: { w: 426, h: 240, label: 'Low', note: 'Least data' },
}

export const AUTO_TRAILER_KEY = 'ss:autotrailer'

/** Whether opening a title from a poster should start its trailer. On unless the visitor turned it off. */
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

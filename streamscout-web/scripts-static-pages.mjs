// After the build: write /privacy/ and /terms/ as real pages whose text is already in the HTML.
// Search engines and Google's verification checks that don't run the site's JavaScript then read the full policy.
// They also load as a fresh visit when the host has no single-page-app rewrite rule.
import { build } from 'esbuild'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

if (!existsSync('dist/index.html')) process.exit(1)
const SITE = 'https://www.streamscout.app'
const TMP = resolve('.prerender.tmp.mjs')

const entry = `
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import Privacy from './src/pages/Privacy.tsx'
import Terms from './src/pages/Terms.tsx'
const wrap = (C) => renderToString(createElement(MemoryRouter, null, createElement(C)))
export const html = { privacy: wrap(Privacy), terms: wrap(Terms) }
`
let html = { privacy: '', terms: '' }
try {
  const origError = console.error
  console.error = (...args) => {
    if (String(args[0]).includes('useLayoutEffect')) return // react-router's harmless server-render notice
    origError(...args)
  }
  const out = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: 'jsx' },
    bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic', write: false,
    loader: { '.tsx': 'tsx' },
  })
  writeFileSync(TMP, out.outputFiles[0].text)
  html = (await import(pathToFileURL(TMP).href)).html
  console.error = origError
} catch (err) {
  // never fail the deploy over this: the pages still work, they just load their text in the browser
  console.warn('static-pages: could not prerender the policy text:', err instanceof Error ? err.message : err)
} finally {
  rmSync(TMP, { force: true })
}

const META = {
  privacy: { title: 'Privacy policy | StreamScout', description: 'How StreamScout handles your information: accounts, Google sign-in, lists and ratings, alerts, trailers, cookies and the services we use.' },
  terms: { title: 'Terms and conditions | StreamScout', description: 'The terms for using StreamScout, a site that shows where to watch movies and web series.' },
}
const base = readFileSync('dist/index.html', 'utf8')
for (const page of ['privacy', 'terms']) {
  const url = `${SITE}/${page}`
  const { title, description } = META[page]
  let out = base
    .replace('<link rel="canonical" href="https://www.streamscout.app/" />', `<link rel="canonical" href="${url}" />`)
    .replace('<meta property="og:url" content="https://www.streamscout.app/" />', `<meta property="og:url" content="${url}" />`)
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${description}" />`)
  if (!out.includes('<div id="root"></div>')) throw new Error('root element not found in dist/index.html')
  if (html[page]) out = out.replace('<div id="root"></div>', `<div id="root">${html[page]}</div>`)
  mkdirSync(`dist/${page}`, { recursive: true })
  writeFileSync(`dist/${page}/index.html`, out)
}

// The Google sign-in returns to /auth/callback. With no single-page-app rewrite on the host, that address needs its own copy of the app shell.
mkdirSync('dist/auth/callback', { recursive: true })
writeFileSync('dist/auth/callback/index.html', base.replace('</head>', '<meta name="robots" content="noindex" /></head>'))

// Same reason for every other page: give each sitemap address (and the menu pages left out of it) its own copy of the app shell,
// so a direct visit or a refresh does not return "Not Found". Titles that are not in the sitemap still need a host rewrite rule.
const listed = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => new URL(m[1]).pathname)
// Movie and series pages get their own title, description and text in the HTML, read from the site's API at build time.
// If the API is slow or down, those pages keep the plain app shell and the deploy still succeeds.
const API = process.env.SEO_API_BASE || readFileSync('src/config.ts', 'utf8').match(/API_BASE = '([^']+)'/)?.[1]
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
// Structured data (schema.org) and a share image for each page, written from the same real API data. Nothing is invented: a field that the API
// did not return is left out, and no rating is added.
const ldJson = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`
const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null)
const withExtras = (html, ld, image) =>
  html.replace('</head>', () => `${image ? `<meta property="og:image" content="${esc(image)}" />\n` : ''}${ld ? `${ldJson(ld)}\n` : ''}</head>`)
const details = new Map()
const queue = listed.filter((p) => /^\/title\/(movie|tv)\/\d+$/.test(p))
const total = queue.length
const deadline = Date.now() + 4 * 60_000
async function worker() {
  while (queue.length && Date.now() < deadline) {
    const path = queue.shift()
    try {
      const res = await fetch(`${API}${path.replace('/title/', '/titles/')}`, { signal: AbortSignal.timeout(15_000) })
      if (res.ok) details.set(path, await res.json())
    } catch {
      // keep the plain shell for this page
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
console.log(`static-pages: details for ${details.size} of ${total} titles`)

function describe(page, t) {
  const name = `${t.title}${t.year ? ` (${t.year})` : ''}`
  const title = esc(`${name} - Where to watch on OTT | StreamScout`)
  const summary = `Where to watch ${name} online: OTT platforms, ratings, cast and trailer. ${t.overview || ''}`
  const description = esc(summary.length > 160 ? `${summary.slice(0, 157).trimEnd()}...` : summary.trim())
  // Replacements are functions so that a "$" in a film's text is kept as written
  return page
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, () => `<meta name="description" content="${description}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${title}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, () => `<meta property="og:description" content="${description}" />`)
    .replace('<div id="root"></div>', () => `<div id="root"><h1>${esc(name)}</h1><p>${esc(t.overview || '')}</p></div>`)
}
function titleExtras(page, path, t) {
  const image = httpsUrl(t.poster)
  const ld = { '@context': 'https://schema.org', '@type': t.media_type === 'tv' ? 'TVSeries' : 'Movie', name: t.title, url: `${SITE}${path}` }
  if (t.overview) ld.description = t.overview
  if (image) ld.image = image
  if (t.release_date) ld.datePublished = t.release_date
  if (t.genres && t.genres.length) ld.genre = t.genres.map((g) => g.name).filter(Boolean)
  const dirs = (t.directors || []).filter((d) => d && d.name).map((d) => ({ '@type': 'Person', name: d.name }))
  if (t.media_type !== 'tv' && dirs.length) ld.director = dirs
  return withExtras(page, ld, image)
}
// Language and genre list pages (src/lib/collections.ts has the same two lists). Each one gets the real titles from the API written into
// its HTML, so a search engine reads the list without running the app. If the API is down, the page keeps the plain app shell.
const LANGUAGE_PAGES = [['telugu', 'te', 'Telugu'], ['tamil', 'ta', 'Tamil'], ['hindi', 'hi', 'Hindi'], ['malayalam', 'ml', 'Malayalam'], ['kannada', 'kn', 'Kannada'], ['english', 'en', 'English'], ['bengali', 'bn', 'Bengali'], ['marathi', 'mr', 'Marathi'], ['punjabi', 'pa', 'Punjabi'], ['korean', 'ko', 'Korean'], ['japanese', 'ja', 'Japanese']]
const GENRE_PAGES = [['action', 'Action', 28, 10759], ['comedy', 'Comedy', 35, 35], ['drama', 'Drama', 18, 18], ['thriller', 'Thriller', 53, 0], ['crime', 'Crime', 80, 80], ['horror', 'Horror', 27, 0], ['romance', 'Romance', 10749, 0], ['sci-fi', 'Sci-Fi', 878, 10765], ['mystery', 'Mystery', 9648, 9648], ['animation', 'Animation', 16, 16], ['family', 'Family', 10751, 10751]]
async function getList(path) {
  try {
    const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(20_000) })
    return res.ok ? await res.json() : []
  } catch {
    return []
  }
}
function writeCollection(route, title, heading, intro, items) {
  const url = `${SITE}/${route}`
  const seen = new Set()
  const rows = items
    .filter((t) => t && t.title && !seen.has(`${t.media_type}-${t.id}`) && seen.add(`${t.media_type}-${t.id}`))
    .slice(0, 40)
    .map((t) => `<li><a href="/title/${t.media_type}/${t.id}">${esc(t.title)}${t.year ? ` (${t.year})` : ''}</a></li>`)
    .join('')
  const description = esc(intro.length > 160 ? `${intro.slice(0, 157).trimEnd()}...` : intro)
  mkdirSync(`dist/${route}`, { recursive: true })
  writeFileSync(
    `dist/${route}/index.html`,
    base
      .replace('<link rel="canonical" href="https://www.streamscout.app/" />', `<link rel="canonical" href="${url}" />`)
      .replace('<meta property="og:url" content="https://www.streamscout.app/" />', `<meta property="og:url" content="${url}" />`)
      .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*" \/>/, () => `<meta name="description" content="${description}" />`)
      .replace(/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${esc(title)}" />`)
      .replace(/<meta property="og:description" content="[^"]*" \/>/, () => `<meta property="og:description" content="${description}" />`)
      .replace('<div id="root"></div>', () => `<div id="root"><h1>${esc(heading)}</h1><p>${esc(intro)}</p>${rows ? `<ul>${rows}</ul>` : ''}</div>`),
  )
  return rows ? items.length : 0
}
let collectionsFilled = 0
for (const [slug, code, label] of LANGUAGE_PAGES) {
  const items = await getList(`/latest/${code}`)
  collectionsFilled += writeCollection(`latest/${slug}`, `New ${label} movies and web series on OTT | StreamScout`, `New ${label} movies and web series`, `The latest ${label} movies and web series, taken from TMDB. Open a title to see which OTT platforms stream it in your region.`, items) ? 1 : 0
}
for (const [slug, label, movie, tv] of GENRE_PAGES) {
  const items = [...(movie ? await getList(`/discover/genre?type=movie&genre=${movie}`) : []), ...(tv ? await getList(`/discover/genre?type=tv&genre=${tv}`) : [])]
  const kinds = movie && tv ? 'movies and web series' : 'movies'
  collectionsFilled += writeCollection(`genre/${slug}`, `Popular ${label} ${kinds} on OTT | StreamScout`, `Popular ${label} ${kinds}`, `Popular ${label.toLowerCase()} ${kinds}, taken from TMDB. Open a title to see which OTT platforms stream it in your region.`, items) ? 1 : 0
}
console.log(`static-pages: ${collectionsFilled} of ${LANGUAGE_PAGES.length + GENRE_PAGES.length} list pages filled with titles`)

for (const path of new Set([...listed, '/browse', '/coming-soon', '/library', '/profile'])) {
  const route = path.replace(/^\/+|\/+$/g, '')
  if (!route || existsSync(`dist/${route}/index.html`)) continue // home, and the pages written above
  const url = `${SITE}/${route}`
  mkdirSync(`dist/${route}`, { recursive: true })
  const page = base
      .replace('<link rel="canonical" href="https://www.streamscout.app/" />', `<link rel="canonical" href="${url}" />`)
      .replace('<meta property="og:url" content="https://www.streamscout.app/" />', `<meta property="og:url" content="${url}" />`)
  const t = details.get(path)
  writeFileSync(`dist/${route}/index.html`, t ? titleExtras(describe(page, t), path, t) : page)
}

// Person pages: popular people plus the top billed cast of the titles above get their own page, with a real name, biography and film list in the HTML.
// They are added to dist/sitemap.xml too. Only people the API returned are written; nothing is invented, and a failed lookup writes no page.
const personIds = new Set((await getList('/people/popular')).map((p) => p.id))
for (const t of details.values()) for (const c of (t.cast || []).slice(0, 5)) if (c && c.id) personIds.add(c.id)
const personQueue = [...personIds].slice(0, 400)
const personDeadline = Date.now() + 3 * 60_000
const personPages = []
async function personWorker() {
  while (personQueue.length && Date.now() < personDeadline) {
    const id = personQueue.shift()
    try {
      const res = await fetch(`${API}/people/${id}`, { signal: AbortSignal.timeout(15_000) })
      if (!res.ok) continue
      const p = await res.json()
      if (!p || !p.name) continue
      const url = `${SITE}/person/${id}`
      const films = [...(p.known_for || []), ...(p.filmography || [])]
      const seen = new Set()
      const rows = films
        .filter((t) => t && t.title && !seen.has(`${t.media_type}-${t.id}`) && seen.add(`${t.media_type}-${t.id}`))
        .slice(0, 30)
        .map((t) => `<li><a href="/title/${t.media_type}/${t.id}">${esc(t.title)}${t.year ? ` (${t.year})` : ''}</a></li>`)
        .join('')
      const title = esc(`${p.name} - Movies and web series | StreamScout`)
      const bio = (p.biography || '').replace(/\s+/g, ' ').trim()
      const summary = `${p.name}${p.known_for_department ? `, ${p.known_for_department}` : ''}: movies and web series, and where to watch them on OTT. ${bio}`
      const description = esc(summary.length > 160 ? `${summary.slice(0, 157).trimEnd()}...` : summary.trim())
      mkdirSync(`dist/person/${id}`, { recursive: true })
      const pImage = httpsUrl(p.profile)
      const pLd = { '@context': 'https://schema.org', '@type': 'Person', name: p.name, url }
      if (bio) pLd.description = bio.slice(0, 300)
      if (pImage) pLd.image = pImage
      if (p.birthday) pLd.birthDate = p.birthday
      if (p.deathday) pLd.deathDate = p.deathday
      if (p.known_for_department) pLd.jobTitle = p.known_for_department
      writeFileSync(
        `dist/person/${id}/index.html`,
        withExtras(base
          .replace('<link rel="canonical" href="https://www.streamscout.app/" />', `<link rel="canonical" href="${url}" />`)
          .replace('<meta property="og:url" content="https://www.streamscout.app/" />', `<meta property="og:url" content="${url}" />`)
          .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
          .replace(/<meta name="description" content="[^"]*" \/>/, () => `<meta name="description" content="${description}" />`)
          .replace(/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${title}" />`)
          .replace(/<meta property="og:description" content="[^"]*" \/>/, () => `<meta property="og:description" content="${description}" />`)
          .replace('<div id="root"></div>', () => `<div id="root"><h1>${esc(p.name)}</h1>${bio ? `<p>${esc(bio.slice(0, 600))}</p>` : ''}${rows ? `<ul>${rows}</ul>` : ''}</div>`), pLd, pImage),
      )
      personPages.push(url)
    } catch {
      // no page for this person
    }
  }
}
await Promise.all(Array.from({ length: 4 }, personWorker))
if (personPages.length) {
  const sm = readFileSync('dist/sitemap.xml', 'utf8')
  writeFileSync('dist/sitemap.xml', sm.replace('</urlset>', `${personPages.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>`))
}
console.log(`static-pages: ${personPages.length} person pages written`)

// Fallback for any address that has no page of its own (a person page, a title that is not in the sitemap). If the host serves 404.html for
// a missing address, the app opens and shows the right page for a visitor; search engines still get a 404 and a noindex.
writeFileSync('dist/404.html', base.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <meta name="robots" content="noindex" />'))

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
for (const path of new Set([...listed, '/browse', '/coming-soon', '/library', '/profile'])) {
  const route = path.replace(/^\/+|\/+$/g, '')
  if (!route || existsSync(`dist/${route}/index.html`)) continue // home, and the pages written above
  const url = `${SITE}/${route}`
  mkdirSync(`dist/${route}`, { recursive: true })
  const page = base
      .replace('<link rel="canonical" href="https://www.streamscout.app/" />', `<link rel="canonical" href="${url}" />`)
      .replace('<meta property="og:url" content="https://www.streamscout.app/" />', `<meta property="og:url" content="${url}" />`)
  const t = details.get(path)
  writeFileSync(`dist/${route}/index.html`, t ? describe(page, t) : page)
}

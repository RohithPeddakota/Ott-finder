// Copies the built index.html into /privacy/ and /terms/ so these pages load
// as a fresh visit even when the host has no single-page-app rewrite rule.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
for (const page of ['privacy', 'terms']) {
  if (!existsSync('dist/index.html')) process.exit(1)
  mkdirSync(`dist/${page}`, { recursive: true })
  const url = `https://www.streamscout.dpdns.org/${page}`
  const html = readFileSync('dist/index.html', 'utf8')
    .replace('<link rel="canonical" href="https://www.streamscout.dpdns.org/" />', `<link rel="canonical" href="${url}" />`)
    .replace('<meta property="og:url" content="https://www.streamscout.dpdns.org/" />', `<meta property="og:url" content="${url}" />`)
  writeFileSync(`dist/${page}/index.html`, html)
}

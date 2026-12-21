// Copies the built index.html into /privacy/ and /terms/ so these pages load
// as a fresh visit even when the host has no single-page-app rewrite rule.
import { cpSync, mkdirSync, existsSync } from 'node:fs'
for (const page of ['privacy', 'terms']) {
  if (!existsSync('dist/index.html')) process.exit(1)
  mkdirSync(`dist/${page}`, { recursive: true })
  cpSync('dist/index.html', `dist/${page}/index.html`)
}

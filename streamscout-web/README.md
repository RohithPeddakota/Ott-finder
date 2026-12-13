# StreamScout web (Embarko deployment)

The React + Vite + Tailwind frontend that is live at https://streamscout.dpdns.org.
Public settings live in `src/config.ts` (Supabase URL and publishable key are public by design).
Secrets (TMDB, OMDb, Watchmode) are only environment variables on the API app, never in this repo.

Local: `npm install && npm run dev`.

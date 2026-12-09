# OTT Finder

Search any movie or web series, check its ratings, and find which OTT platform streams it (default region: India).

**Stack:** React + TypeScript + Tailwind (Vite) · FastAPI (Python) · Supabase (Postgres + Auth)

## Data sources (no scraping, nothing invented)

| What | Source | Key |
|---|---|---|
| Titles, posters, cast, trailers, TMDB rating, certification, search | TMDB API | `TMDB_API_KEY` or `TMDB_READ_TOKEN` (required) |
| IMDb rating, Rotten Tomatoes, Metacritic | OMDb API | `OMDB_API_KEY` (recommended) |
| OTT availability (stream / free / rent / buy) | TMDB watch-providers (JustWatch data) | same TMDB key |
| Official deep links to the platform's title page | Watchmode API | `WATCHMODE_API_KEY` (optional) |
| Accounts, watchlist, favourites, recently viewed, member ratings, trending searches | Supabase | `VITE_SUPABASE_*` (optional) |

Behaviour when a source is missing is explicit, never silent or faked:
- No OMDb key -> IMDb / RT / Metacritic show "not available" with a note; the IMDb filter is disabled.
- No Watchmode key -> availability still shows (JustWatch data) but without "Watch" deep links.
- Title not listed anywhere in the region -> "Not available in <region>", or "Coming soon" if unreleased.
- Every availability response carries a `fetched_at` timestamp, shown in the UI with its sources.
- Member ratings (Supabase) are shown in a separate "OTT Finder members" block, labelled as user-submitted.

## Run locally

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add your keys
uvicorn app.main:app --reload   # http://localhost:8000/docs

# 2. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env            # optional: Supabase keys
npm run dev                     # http://localhost:5173  (proxies /api -> :8000)
```

Optional accounts: create a Supabase project, run `supabase/schema.sql` in its SQL editor, then put the project URL and **anon** key in `frontend/.env`. Without Supabase the app works fully and keeps your watchlist on the device.

## Tests and checks

```bash
cd backend && pytest             # 12 offline tests (upstream APIs mocked)
cd frontend && npm run build     # type-check + production build
```

## Deploy

- **API:** any Python host (Render, Fly.io, Cloud Run). Start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Set the env vars from `backend/.env.example` and `CORS_ORIGINS` to your site's origin.
- **Web:** `npm run build`, host `frontend/dist` on Netlify/Vercel/Cloudflare Pages with an SPA fallback to `index.html`. Set `VITE_API_BASE` to `https://<your-api>/api` at build time.
- API keys live only in the backend environment. The browser only ever receives the public Supabase anon key.

## API overview

`GET /api/home` · `/api/browse` (q, type, genre, language, country, provider, monetization, year_from/to, min_imdb, sort, page) · `/api/search/suggest` · `/api/titles/{movie|tv}/{id}` · `.../ratings` · `.../availability?region=IN` · `/api/providers` · `/api/genres` · `/api/countries` · `/api/recommendations` · `/api/health`

## Known limits

- Filtering by IMDb rating, or combining a text search with platform/country, is applied to ~40 candidates per page (IMDb ratings are not queryable by TMDB), so such pages can show fewer results; use Next to scan further. The UI says so.
- Free-tier quotas apply (OMDb 1,000/day, Watchmode monthly). Responses are cached (OMDb 3 days, availability 6 h, lists 15 min).
- Streaming catalogues change daily; always confirm on the platform.

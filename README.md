# StreamScout

Find where to watch any movie or web series in India, with ratings from IMDb, Rotten Tomatoes and Metacritic.

**Live site:** https://www.streamscout.dpdns.org

**Stack:** React, TypeScript and Tailwind (Vite) on the frontend. FastAPI (Python) on the backend. Supabase for accounts and saved lists.

## Features

- Search by title, with voice search in 11 Indian languages (uses the browser's speech recognition).
- Where to watch: stream, free, rent or buy options per region, with the time the data was fetched.
- Ratings from IMDb, Rotten Tomatoes, Metacritic and TMDB, plus a separate block for ratings by StreamScout members.
- Browse and filter by genre, language, country, platform, year and rating.
- Title pages with cast, trailers and recommendations. Cast pages with biography and filmography.
- Accounts with Google or email sign-in, a watchlist, favourites and recently viewed titles, a profile page with taste stats and badges.
- Dark and light themes, mobile layout, and a Cloudflare Turnstile check on email sign-in.

## Data sources: nothing scraped, nothing invented

| What | Source |
|---|---|
| Titles, posters, cast, trailers, TMDB rating | TMDB API |
| IMDb, Rotten Tomatoes, Metacritic ratings | OMDb API |
| Where to watch (stream, free, rent, buy) | TMDB watch providers (JustWatch data), Watchmode, Movie of the Night |
| Accounts, saved lists, member ratings, trending searches | Supabase |

When a source is missing or has no data, the site says so ("not available"). It never fills the gap with made-up ratings or streaming availability.

## Project layout

```
backend/         FastAPI app (app/), offline tests (tests/), requirements.txt
streamscout-web/ React frontend (src/), static files (public/)
supabase/        schema.sql for the database tables and policies
```

`frontend/` is the earlier version of the web app and is kept for reference.

## Run locally

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # add your own API keys
uvicorn app.main:app --reload   # http://localhost:8000/docs

# Frontend (new terminal)
cd streamscout-web
npm install
npm run dev                 # http://localhost:5173
```

Set `VITE_API_BASE` to your API address (ending in `/api`) if it isn't the default. Public settings such as the Supabase URL and publishable key live in `streamscout-web/src/config.ts`.

## Environment variables (backend)

API keys are read from environment variables and are never committed. The names are:

`TMDB_READ_TOKEN` (or `TMDB_API_KEY`), `OMDB_API_KEY`, `WATCHMODE_API_KEY`, `MOTN_API_KEY`, `DEFAULT_REGION`, `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`.

## Tests and checks

```bash
cd backend && pytest                 # offline tests, upstream APIs are mocked
cd streamscout-web && npm run build  # type-check and production build
pip-audit -r backend/requirements.txt && (cd streamscout-web && npm audit)
```

## Deployment

- **API:** AWS Lambda behind a Function URL (Python 3.13, using Mangum to run FastAPI). Keys are Lambda environment variables.
- **Web:** AWS Amplify, built from the `main` branch, with a custom domain through Cloudflare DNS.
- **Database and auth:** Supabase, with row-level security on every table.

## Security notes

- Secrets live only in the Lambda environment or in service dashboards.
- Search logging is rate limited in the database, and email sign-in is protected by Cloudflare Turnstile.
- Dependencies are pinned and checked with `pip-audit` and `npm audit`.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability comes from JustWatch (via TMDB), Watchmode and Movie of the Night. IMDb, Rotten Tomatoes and Metacritic scores come from OMDb. All trademarks belong to their respective owners.

The site contains an Amazon Associates link for Prime plans, and is disclosed as an affiliate link.

## Known limits

- Free-tier quotas apply to OMDb, Watchmode and Movie of the Night, so responses are cached.
- Streaming catalogues change often. Always confirm on the platform before subscribing.
- The site is rendered in the browser, so link previews show the site-wide preview, not a per-title one.

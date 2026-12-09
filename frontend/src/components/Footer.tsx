export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-surface/40">
      <div className="mx-auto max-w-7xl space-y-3 px-4 py-8 text-xs leading-relaxed text-muted sm:px-6">
        <p>
          <b className="text-fg">OTT Finder</b> helps you find where to watch movies and series in your region. Availability
          changes often, so confirm on the platform before subscribing.
        </p>
        <p>
          Movie &amp; series data, images and TMDB ratings: <b>TMDB</b>. This product uses the TMDB API but is not endorsed or
          certified by TMDB. Streaming availability: <b>JustWatch</b> (via TMDB) and <b>Watchmode</b>. IMDb, Rotten Tomatoes
          and Metacritic scores: <b>OMDb</b>. All trademarks belong to their respective owners.
        </p>
      </div>
    </footer>
  )
}

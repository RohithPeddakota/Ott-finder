import { ExternalLink, Play, Radio } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LIVE_CHANNELS, LIVE_LANGUAGES, OFFICIAL_LIVE_APPS, type LiveChannel } from '../lib/liveChannels'
import { cn } from '../lib/utils'

const youtubeUrl = (c: LiveChannel) => `https://www.youtube.com/@${c.handle}/live`
const embedUrl = (c: LiveChannel) => `https://www.youtube-nocookie.com/embed/live_stream?channel=${c.youtubeChannelId}&autoplay=1`

export default function LiveTV() {
  const [language, setLanguage] = useState('All')
  const [playing, setPlaying] = useState<LiveChannel | null>(null)
  useEffect(() => {
    document.title = 'Live TV news channels | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  const shown = language === 'All' ? LIVE_CHANNELS : LIVE_CHANNELS.filter((c) => c.language === language)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold sm:text-3xl">
        <Radio className="h-6 w-6 text-accent" aria-hidden /> Live TV
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Live news channels in Indian languages, opened from each channel&apos;s own official YouTube stream. Use the play icon to try the player here. Some channels only allow YouTube itself.
      </p>

      {playing && (
        <section className="mt-6 max-w-4xl" aria-label={`Now playing ${playing.name}`}>
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
            <iframe
              key={playing.youtubeChannelId}
              title={`${playing.name} live`}
              src={embedUrl(playing)}
              className="h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {playing.name} <span className="font-normal text-muted">· {playing.language}</span>
            </p>
            <div className="flex gap-2">
              <a href={youtubeUrl(playing)} target="_blank" rel="noopener noreferrer" className="btn-ghost !px-3 text-sm">
                <ExternalLink className="h-4 w-4" aria-hidden /> Open on YouTube
              </a>
              <button type="button" onClick={() => setPlaying(null)} className="btn-ghost !px-3 text-sm">
                Close player
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="mt-6" aria-labelledby="apps-h">
        <h2 id="apps-h" className="text-lg font-bold">
          Entertainment channels and live sport (official apps)
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">These stream only inside their own apps, so we link you to the official sites. Some need a subscription.</p>
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OFFICIAL_LIVE_APPS.map((a) => (
            <li key={a.name}>
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex h-full items-center justify-between gap-2 rounded-xl border border-accent/40 bg-surface p-4 transition hover:bg-surface2">
                <span className="min-w-0">
                  <span className="block font-semibold">{a.name}</span>
                  <span className="block text-xs text-muted">{a.note}</span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mt-10 text-lg font-bold">News channels</h2>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by language">
        {LIVE_LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLanguage(l)}
            aria-pressed={language === l}
            className={cn('rounded-full px-3 py-1.5 text-sm font-semibold transition', language === l ? 'bg-accent text-accent-fg' : 'border border-line text-muted hover:bg-surface2 hover:text-fg')}
          >
            {l}
          </button>
        ))}
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((c) => {
          const active = playing?.youtubeChannelId === c.youtubeChannelId
          return (
            <li key={c.youtubeChannelId} className={cn('flex items-center gap-3 rounded-xl border p-3', active ? 'border-accent bg-surface2' : 'border-line bg-surface')}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-xs text-muted">{c.language}</p>
              </div>
              <a href={youtubeUrl(c)} target="_blank" rel="noopener noreferrer" className="btn-primary !px-3 !py-1.5 text-sm" aria-label={`Watch ${c.name} live on YouTube`}>
                <ExternalLink className="h-4 w-4" aria-hidden /> Watch live
              </a>
              <button type="button" onClick={() => setPlaying(c)} className="btn-ghost !p-2" aria-label={`Play ${c.name} here`} title="Play here (if the channel allows it)">
                <Play className="h-4 w-4" aria-hidden />
              </button>
            </li>
          )
        })}
      </ul>

    </div>
  )
}

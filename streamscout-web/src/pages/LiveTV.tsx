import { ExternalLink, Play, Radio } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { LIVE_CHANNELS, LIVE_LANGUAGES, APP_GROUPS, type LiveChannel } from '../lib/liveChannels'
import { cn } from '../lib/utils'

const youtubeUrl = (c: LiveChannel) => `https://www.youtube.com/@${c.handle}/live`
const embedUrl = (c: LiveChannel) => `https://www.youtube-nocookie.com/embed/live_stream?channel=${c.youtubeChannelId}&autoplay=1`

function ChannelLogo({ name, logo }: { name: string; logo: string | null }) {
  const [failed, setFailed] = useState(false)
  if (!logo || failed) return <Radio className="h-5 w-5 shrink-0 text-muted" aria-hidden />
  return <img src={logo} alt="" aria-hidden loading="lazy" onError={() => setFailed(true)} className="h-7 w-7 shrink-0 rounded bg-white object-contain p-0.5" title={name} />
}

export default function LiveTV() {
  const [language, setLanguage] = useState('All')
  const [playing, setPlaying] = useState<LiveChannel | null>(null)
  useEffect(() => {
    document.title = 'Live TV news channels | StreamScout'
    return () => {
      document.title = 'StreamScout - Where to watch any movie or series'
    }
  }, [])
  const names = APP_GROUPS.flatMap((g) => g.channels)
  const { data: logos } = useQuery({ queryKey: ['channel-logos'], queryFn: () => api.channelLogos(names), staleTime: 24 * 3600 * 1000, retry: 0 })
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
          Entertainment channels
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">These channels play only inside their official apps, so each one opens the app&apos;s website.</p>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {APP_GROUPS.map((g) => (
            <div key={g.app} className="rounded-xl border border-accent/40 bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold">{g.app}</h3>
                <a href={g.url} target="_blank" rel="noopener noreferrer" className="btn-primary !px-3 !py-1.5 text-sm">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Open {g.app}
                </a>
              </div>
              <p className="mt-1 text-xs text-muted">{g.note}</p>
              {g.channels.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {g.channels.map((n) => (
                    <li key={n}>
                      <a href={g.url} target="_blank" rel="noopener noreferrer" className="flex h-full items-center gap-2 rounded-lg border border-line bg-surface2 p-2 text-sm font-semibold transition hover:border-accent">
                        <ChannelLogo name={n} logo={logos?.[n] ?? null} />
                        <span className="min-w-0 truncate">{n}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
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

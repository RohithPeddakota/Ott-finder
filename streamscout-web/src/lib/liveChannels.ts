// Official live news channels. Each one streams on its own, verified YouTube channel; we only embed
// YouTube's own player and link to the channel. We do not host, restream or scrape any video.
// If a channel is not live right now, the player shows YouTube's message and the "Open on YouTube" link still works.
export interface LiveChannel {
  name: string
  language: string
  youtubeChannelId: string
  handle: string
}

export const LIVE_CHANNELS: LiveChannel[] = [
  { name: 'NDTV 24x7', language: 'English', youtubeChannelId: 'UCZFMm1mMw0F81Z37aaEzTUA', handle: 'NDTV' },
  { name: 'India Today', language: 'English', youtubeChannelId: 'UCYPvAwZP8pZhSMW8qs7cVCw', handle: 'IndiaToday' },
  { name: 'WION', language: 'English', youtubeChannelId: 'UC_gUM8rL-Lrg6O3adPW9K1g', handle: 'WION' },
  { name: 'DD News', language: 'English', youtubeChannelId: 'UCKwucPzHZ7zCUIf7If-Wo1g', handle: 'DDNews' },
  { name: 'Aaj Tak', language: 'Hindi', youtubeChannelId: 'UCt4t-jeY85JegMlZ-E5UWtA', handle: 'aajtak' },
  { name: 'ABP News', language: 'Hindi', youtubeChannelId: 'UCRWFSbif-RFENbBrSiez1DA', handle: 'ABPNews' },
  { name: 'Zee News', language: 'Hindi', youtubeChannelId: 'UCIvaYmXn910QMdemBG3v1pQ', handle: 'ZeeNews' },
  { name: 'India TV', language: 'Hindi', youtubeChannelId: 'UCttspZesZIDEwwpVIgoZtWQ', handle: 'indiatv' },
  { name: 'NTV Telugu', language: 'Telugu', youtubeChannelId: 'UCumtYpCY26F6Jr3satUgMvA', handle: 'NTVTelugu' },
  { name: 'Sakshi TV', language: 'Telugu', youtubeChannelId: 'UCZ9m4KOh8Ei60428xeGYDCQ', handle: 'SakshiTV' },
  { name: 'Polimer News', language: 'Tamil', youtubeChannelId: 'UC8Z-VjXBtDJTvq6aqkIskPg', handle: 'PolimerNews' },
  { name: 'Thanthi TV', language: 'Tamil', youtubeChannelId: 'UC-JFyL0zDFOsPMpuWu39rPA', handle: 'thanthitv' },
  { name: 'TV9 Kannada', language: 'Kannada', youtubeChannelId: 'UC8dnBi4WUErqYQHZ4PfsLTg', handle: 'tv9kannada' },
  { name: 'Public TV', language: 'Kannada', youtubeChannelId: 'UCl-OodciBGZ0k8K8rBZGe4w', handle: 'PublicTV' },
  { name: 'News18 Kannada', language: 'Kannada', youtubeChannelId: 'UCa-vioGhe2btBcZneaPonKA', handle: 'News18Kannada' },
  { name: 'Asianet News', language: 'Malayalam', youtubeChannelId: 'UCf8w5m0YsRa8MHQ5bwSGmbw', handle: 'asianetnews' },
  { name: 'TwentyFour News', language: 'Malayalam', youtubeChannelId: 'UCiOf1Pf8bhz0ki3gMBcAUuQ', handle: 'twentyfournews' },
  { name: 'Manorama News', language: 'Malayalam', youtubeChannelId: 'UCP0uG-mcMImgKnJz-VjJZmQ', handle: 'ManoramaNews' },
  { name: 'PTC News', language: 'Punjabi', youtubeChannelId: 'UCQLEbraENUGWh6p1Rv664rQ', handle: 'ptcnews' },
  { name: 'News Live', language: 'Assamese', youtubeChannelId: 'UCLNRe42ODg0ZsuhaMcYZbiw', handle: 'NewsLiveAssam' },
]

export const LIVE_LANGUAGES = ['All', ...Array.from(new Set(LIVE_CHANNELS.map((c) => c.language)))]

// Entertainment channels, grouped by the official app they stream on. We only link to the app; the streams are
// licensed to it. Only names confirmed from the provider's own listing are included.
export interface AppGroup {
  app: string
  url: string
  note: string
  channels: string[]
}
export const APP_GROUPS: AppGroup[] = [
  {
    app: 'Sun NXT',
    url: 'https://www.sunnxt.com',
    note: 'Live channels from the Sun TV Network. Needs a Sun NXT subscription.',
    channels: ['Sun TV', 'Gemini TV', 'Udaya TV', 'Surya TV', 'K TV', 'Sun News', 'Sun Music', 'Sun Neo', 'Sun Marathi', 'Sun Bangla'],
  },
  { app: 'ZEE5', url: 'https://www.zee5.com', note: 'Live TV in entertainment, news, movies and devotional. Most paid plans include it.', channels: [] },
  { app: 'JioHotstar', url: 'https://www.hotstar.com', note: 'Live sport and live channels.', channels: [] },
]

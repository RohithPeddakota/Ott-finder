import { supabase } from './supabase'

export interface OwnSong {
  id: string
  title: string
  artist: string
  lyrics: string | null
  audio_path: string
  cover_path: string | null
  created_at: string
}

export const SONG_BUCKET = 'songs'
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024
export const MAX_COVER_BYTES = 2 * 1024 * 1024

export function songFileUrl(path: string | null): string | null {
  if (!path || !supabase) return null
  return supabase.storage.from(SONG_BUCKET).getPublicUrl(path).data.publicUrl
}

export async function fetchSongs(): Promise<OwnSong[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('songs').select('id,title,artist,lyrics,audio_path,cover_path,created_at').order('created_at', { ascending: false }).limit(200)
  if (error) throw new Error('Could not load songs')
  return (data ?? []) as OwnSong[]
}

export interface LyricLine {
  time: number | null
  text: string
}

/** Reads "[mm:ss.xx] line" timestamps. With fewer than two timestamped lines the lyrics are shown as plain text. */
export function parseLyrics(raw: string | null): { synced: boolean; lines: LyricLine[] } {
  if (!raw) return { synced: false, lines: [] }
  const stamp = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g
  const out: LyricLine[] = []
  let timed = 0
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const times = [...line.matchAll(stamp)]
    const text = line.replace(stamp, '').trim()
    if (times.length === 0) {
      if (/^\[(ar|ti|al|by|offset|length):/i.test(line.trim())) continue // LRC tag lines are not lyrics
      out.push({ time: null, text })
      continue
    }
    for (const m of times) {
      const frac = m[3] ? Number(`0.${m[3]}`) : 0
      out.push({ time: Number(m[1]) * 60 + Number(m[2]) + frac, text })
      timed += 1
    }
  }
  if (timed < 2) return { synced: false, lines: raw.replace(/\[[^\]]*\]/g, '').replace(/\r/g, '').split('\n').map((t) => ({ time: null, text: t.trim() })) }
  return { synced: true, lines: out.filter((l) => l.time !== null).sort((a, b) => (a.time as number) - (b.time as number)) }
}

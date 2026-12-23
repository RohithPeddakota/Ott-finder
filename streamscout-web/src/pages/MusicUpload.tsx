import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { fetchSongs, MAX_AUDIO_BYTES, MAX_COVER_BYTES, SONG_BUCKET } from '../lib/songs'
import { supabase } from '../lib/supabase'
import { useIsAdmin } from '../lib/useIsAdmin'

const ext = (f: File) => (f.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin'

export default function MusicUploadPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const admin = useIsAdmin()
  const songs = useQuery({ queryKey: ['own-songs'], queryFn: fetchSongs })
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [lyrics, setLyrics] = useState('')
  const [audio, setAudio] = useState<File | null>(null)
  const [cover, setCover] = useState<File | null>(null)
  const [rights, setRights] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    document.title = 'Upload songs | StreamScout'
  }, [])

  if (!user) return <Gate>Sign in to continue.</Gate>
  if (admin.loading) return <Gate>Checking your access…</Gate>
  if (!admin.admin) return <Gate>This page is only for the site owner.</Gate>

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!supabase || !audio) return
    if (!audio.type.startsWith('audio/')) return setError('Choose an audio file, such as an MP3 or M4A.')
    if (audio.size > MAX_AUDIO_BYTES) return setError('The audio file is over 25 MB. Export a smaller MP3.')
    if (cover && (!cover.type.startsWith('image/') || cover.size > MAX_COVER_BYTES)) return setError('The cover must be an image under 2 MB.')
    setBusy(true)
    const id = crypto.randomUUID()
    const audioPath = `audio/${id}.${ext(audio)}`
    const coverPath = cover ? `covers/${id}.${ext(cover)}` : null
    const up = await supabase.storage.from(SONG_BUCKET).upload(audioPath, audio, { contentType: audio.type, cacheControl: '31536000' })
    if (up.error) {
      setBusy(false)
      return setError(`Couldn't upload the audio: ${up.error.message}`)
    }
    if (cover && coverPath) {
      const c = await supabase.storage.from(SONG_BUCKET).upload(coverPath, cover, { contentType: cover.type, cacheControl: '31536000' })
      if (c.error) {
        await supabase.storage.from(SONG_BUCKET).remove([audioPath])
        setBusy(false)
        return setError(`Couldn't upload the cover: ${c.error.message}`)
      }
    }
    const ins = await supabase.from('songs').insert({ id, title: title.trim(), artist: artist.trim(), lyrics: lyrics.trim() || null, audio_path: audioPath, cover_path: coverPath })
    if (ins.error) {
      await supabase.storage.from(SONG_BUCKET).remove([audioPath, ...(coverPath ? [coverPath] : [])])
      setBusy(false)
      return setError(`Couldn't save the song: ${ins.error.message}`)
    }
    setBusy(false)
    setTitle('')
    setArtist('')
    setLyrics('')
    setAudio(null)
    setCover(null)
    setRights(false)
    ;(e.target as HTMLFormElement).reset()
    toast('Song uploaded')
    void qc.invalidateQueries({ queryKey: ['own-songs'] })
  }

  const remove = async (id: string, audioPath: string, coverPath: string | null) => {
    if (!supabase || !window.confirm('Delete this song for everyone?')) return
    const del = await supabase.from('songs').delete().eq('id', id)
    if (del.error) return toast("Couldn't delete the song")
    await supabase.storage.from(SONG_BUCKET).remove([audioPath, ...(coverPath ? [coverPath] : [])])
    toast('Song deleted')
    void qc.invalidateQueries({ queryKey: ['own-songs'] })
  }

  const field = 'w-full rounded-xl border border-line bg-surface2/60 px-3 py-2.5 text-sm outline-none focus:border-accent'
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link to="/music" className="text-sm text-muted hover:text-fg">&larr; Music</Link>
      <h1 className="mt-2 text-2xl font-bold">Upload a song</h1>
      <p className="mt-1 text-sm text-muted">Songs you upload play for everyone in StreamScout Originals. Only upload music you made or have written permission to share.</p>
      <form onSubmit={submit} className="card-surface mt-5 space-y-4 p-5">
        <label className="block text-sm font-semibold">Song title
          <input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} className={`${field} mt-1 font-normal`} />
        </label>
        <label className="block text-sm font-semibold">Artist
          <input required maxLength={100} value={artist} onChange={(e) => setArtist(e.target.value)} className={`${field} mt-1 font-normal`} />
        </label>
        <label className="block text-sm font-semibold">Audio file (MP3 or M4A, up to 25 MB)
          <input required type="file" accept="audio/*" onChange={(e) => setAudio(e.target.files?.[0] ?? null)} className={`${field} mt-1 font-normal`} />
        </label>
        <label className="block text-sm font-semibold">Cover picture (optional, up to 2 MB)
          <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} className={`${field} mt-1 font-normal`} />
        </label>
        <label className="block text-sm font-semibold">Lyrics (optional)
          <textarea rows={8} maxLength={20000} value={lyrics} onChange={(e) => setLyrics(e.target.value)} className={`${field} mt-1 font-normal`} placeholder={'Plain lyrics, or lines with timestamps so they follow the song:\n[00:12.50] First line\n[00:18.00] Second line'} />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-1" />
          <span>I made this song and its lyrics, or I have written permission to share them here.</span>
        </label>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <button type="submit" disabled={busy || !rights || !audio || !title.trim() || !artist.trim()} className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {busy ? 'Uploading…' : 'Upload song'}
        </button>
      </form>

      <h2 className="mb-2 mt-8 text-lg font-bold">Your uploads</h2>
      {songs.data && songs.data.length > 0 ? (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {songs.data.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{s.title}</span>
                <span className="block truncate text-xs text-muted">{s.artist}</span>
              </span>
              <button type="button" onClick={() => void remove(s.id, s.audio_path, s.cover_path)} aria-label={`Delete ${s.title}`} className="btn-ghost !p-2 text-red-400">
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing uploaded yet.</p>
      )}
    </div>
  )
}

function Gate({ children }: { children: string }) {
  return <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-muted sm:px-6">{children}</div>
}

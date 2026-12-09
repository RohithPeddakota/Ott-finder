import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { MediaType } from '../lib/types'

export interface RatingStats {
  average: number | null
  count: number
  mine: number | null
}

/** OTT Finder member ratings (user-submitted, stored in Supabase). */
export function useRatingStats(type: MediaType, id: number, userId: string | null) {
  const [stats, setStats] = useState<RatingStats | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!supabase) return
    const { data, error: rpcError } = await supabase.rpc('title_rating_stats', { p_media_type: type, p_tmdb_id: id })
    if (rpcError) {
      setError('Member ratings are unavailable right now.')
      return
    }
    const row = Array.isArray(data) ? data[0] : data
    let mine: number | null = null
    if (userId) {
      const res = await supabase
        .from('ratings')
        .select('rating')
        .match({ user_id: userId, media_type: type, tmdb_id: id })
        .maybeSingle()
      mine = (res.data as { rating: number } | null)?.rating ?? null
    }
    setError(null)
    setStats({ average: row?.average != null ? Number(row.average) : null, count: Number(row?.count ?? 0), mine })
  }, [type, id, userId])

  useEffect(() => {
    setStats(null)
    void refresh()
  }, [refresh])

  const submit = useCallback(
    async (rating: number | null): Promise<string | null> => {
      if (!supabase || !userId) return 'Sign in to rate titles.'
      const query = supabase.from('ratings')
      const { error: dbError } =
        rating === null
          ? await query.delete().match({ user_id: userId, media_type: type, tmdb_id: id })
          : await query.upsert(
              { user_id: userId, media_type: type, tmdb_id: id, rating },
              { onConflict: 'user_id,media_type,tmdb_id' },
            )
      if (dbError) return 'Could not save your rating.'
      await refresh()
      return null
    },
    [id, refresh, type, userId],
  )

  return { stats, error, submit }
}

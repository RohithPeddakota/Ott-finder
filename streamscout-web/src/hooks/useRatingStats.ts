import { useCallback, useEffect, useState } from 'react'
import { account, open } from '../lib/account'
import type { MediaType } from '../lib/types'

export interface RatingStats {
  average: number | null
  count: number
  mine: number | null
}

/** StreamScout member ratings (submitted by signed-in people, stored in the StreamScout account database). */
export function useRatingStats(type: MediaType, id: number, userId: string | null) {
  const [stats, setStats] = useState<RatingStats | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [pub, mine] = await Promise.all([
        open<{ average: number | null; count: number }>('GET', `/titles/${type}/${id}/member-rating`),
        userId ? account<{ rating: number | null }>('GET', `/me/ratings/${type}/${id}`).catch(() => ({ rating: null })) : Promise.resolve({ rating: null }),
      ])
      setError(null)
      setStats({ average: pub.average != null ? Number(pub.average) : null, count: Number(pub.count ?? 0), mine: mine.rating })
    } catch {
      setError('Member ratings are unavailable right now.')
    }
  }, [type, id, userId])

  useEffect(() => {
    setStats(null)
    void refresh()
  }, [refresh])

  const submit = useCallback(
    async (rating: number | null): Promise<string | null> => {
      if (!userId) return 'Sign in to rate titles.'
      try {
        if (rating === null) await account('DELETE', `/me/ratings/${type}/${id}`)
        else await account('PUT', `/me/ratings/${type}/${id}`, { rating })
      } catch {
        return 'Could not save your rating.'
      }
      await refresh()
      return null
    },
    [id, refresh, type, userId],
  )

  return { stats, error, submit }
}

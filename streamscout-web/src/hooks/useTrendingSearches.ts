import { useQuery } from '@tanstack/react-query'
import { open } from '../lib/account'

/** Most-searched terms across StreamScout visitors (the last 7 days, terms searched at least twice). */
export function useTrendingSearches() {
  return useQuery({
    queryKey: ['trending-searches'],
    staleTime: 5 * 60_000,
    queryFn: () => open<string[]>('GET', '/search/trending?n=8'),
  })
}

export function logSearch(term: string) {
  const t = term.trim()
  if (t.length < 2) return
  void open('POST', '/search/log', { term: t }).catch(() => undefined)
}

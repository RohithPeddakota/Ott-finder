import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** Most-searched terms across OTT Finder users (Supabase RPC). Empty when Supabase isn't configured. */
export function useTrendingSearches() {
  return useQuery({
    queryKey: ['trending-searches'],
    enabled: Boolean(supabase),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase!.rpc('trending_searches', { n: 8 })
      if (error) throw error
      return ((data as Array<{ term: string }> | null) ?? []).map((r) => r.term)
    },
  })
}

export function logSearch(term: string) {
  const t = term.trim()
  if (!supabase || t.length < 2) return
  void supabase.rpc('log_search', { p_term: t })
}

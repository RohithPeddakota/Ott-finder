import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

/** Which server-side integrations are configured (drives which filters/notices the UI shows). */
export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 5 * 60_000, retry: 1 })
}

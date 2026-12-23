import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { supabase } from './supabase'

/** True only for accounts listed in site_admins. The database enforces this too; this just decides what to show. */
export function useIsAdmin(): { loading: boolean; admin: boolean } {
  const { user } = useAuth()
  const q = useQuery({
    queryKey: ['is-admin', user?.id],
    enabled: !!supabase && !!user,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase!.from('site_admins').select('user_id').eq('user_id', user!.id).maybeSingle()
      return !!data
    },
  })
  return { loading: !!user && q.isPending, admin: !!q.data }
}

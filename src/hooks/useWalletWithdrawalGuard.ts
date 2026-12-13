import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { readWalletFreezeStatus, walletWithdrawalRestriction } from '@/lib/walletWithdrawalGuard';

export function useWalletWithdrawalGuard(enabled = true) {
  const { employee, user } = useAuth();
  const email = employee?.email || user?.email || '';
  const query = useQuery({
    queryKey: ['wallet-freeze-status', email],
    enabled: enabled && !!email,
    queryFn: () => readWalletFreezeStatus(supabase, email),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    retry: false,
  });
  const restriction = walletWithdrawalRestriction(query.data ?? (employee as any));
  const message = restriction || (query.error instanceof Error ? query.error.message : null);
  return { message, blocked: !!message || !query.data || query.isFetching, checking: query.isFetching };
}

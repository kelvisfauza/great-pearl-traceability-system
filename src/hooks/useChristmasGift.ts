import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface ChristmasGiftAward {
  id: string; employee_id: string; year: number; performance_score: number; amount: number;
  review_evidence: string; reviewed_by: string; reviewed_email: string;
  status: 'pending_finance' | 'ready' | 'paid' | 'rejected';
  reference: string | null; claimed_at: string | null;
}

export function useChristmasGift() {
  const { employee } = useAuth();
  const [award, setAward] = useState<ChristmasGiftAward | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!employee?.id) { setAward(null); return; }
    const { data, error: readError } = await supabase.from('christmas_gift_awards').select('*').eq('employee_id', employee.id).eq('year', 2026).maybeSingle();
    if (readError) { setError(readError.message); setAward(null); return; }
    setError(null); setAward(data as ChristmasGiftAward | null);
  }, [employee?.id]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);
  const claim = async () => {
    if (!award || busy) return;
    setBusy(true); setError(null);
    try {
      const { data, error: claimError } = await supabase.rpc('christmas_gift_action', { p_action: 'claim', p_award_id: award.id });
      const result = data as { ok?: boolean; error?: string } | null;
      if (claimError || !result?.ok) throw new Error(claimError?.message || result?.error || 'Gift could not be opened.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Gift could not be opened. Refresh before trying again.'); }
    finally { setBusy(false); }
  };
  return { award, error, busy, claim, refresh: load };
}
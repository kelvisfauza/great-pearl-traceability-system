import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { giftWork } from '@/lib/christmasGiftDesk';

/** Points approvers to the Christmas gifts and saved vouchers, with what waits for them. Finance passes onOpen to stay on its own page. */
export default function ChristmasGiftsNotice({ onOpen }: { onOpen?: () => void }) {
  const { user, employee, isAdmin, hasPermission } = useAuth();
  const [work, setWork] = useState<{ waiting: number; toAssess: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const admin = isAdmin();
  const canDecide = admin || hasPermission('Finance:process') || hasPermission('Finance:approve');
  const userId = user?.id;
  const employeeId = employee?.id;

  useEffect(() => {
    if (!userId || !employeeId || (!admin && !canDecide)) return;
    let live = true;
    void (async () => {
      const [awards, vouchers] = await Promise.all([
        supabase.from('christmas_gift_awards').select('status, employee_id, reviewed_by').eq('year', 2026).range(0, 999),
        admin ? supabase.from('christmas_vouchers').select('employee_id').eq('year', 2026).range(0, 999) : Promise.resolve({ data: [], error: null }),
      ]);
      if (!live) return;
      // A failed read is said, never shown as nothing waiting.
      if (awards.error || vouchers.error) { setFailed(true); return; }
      setFailed(false);
      setWork(giftWork(awards.data ?? [], (vouchers.data ?? []).map((voucher) => String(voucher.employee_id)), { userId, employeeId, canAssess: admin, canDecide }));
    })();
    return () => { live = false; };
  }, [userId, employeeId, admin, canDecide]);

  if (!admin && !canDecide) return null;
  const summary = failed
    ? 'The gift records could not be read. Open the page to try again.'
    : !work
      ? 'Checking what is waiting…'
      : [
          `${work.waiting} ${work.waiting === 1 ? 'gift' : 'gifts'} waiting for your approval`,
          admin ? `${work.toAssess} saved ${work.toAssess === 1 ? 'voucher' : 'vouchers'} not yet assessed` : null,
        ].filter(Boolean).join(' · ');
  return (
    <section aria-label="Christmas gifts and vouchers" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 p-4">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 font-semibold"><Gift className="h-4 w-4 shrink-0 text-primary" />Christmas gifts and vouchers</h3>
        <p className="text-sm text-muted-foreground">{summary}</p>
      </div>
      {onOpen
        ? <Button className="shrink-0" onClick={onOpen}>Open</Button>
        : <Button asChild className="shrink-0"><Link to="/christmas-gifts">Open</Link></Button>}
    </section>
  );
}

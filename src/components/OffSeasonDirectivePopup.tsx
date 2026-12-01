import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { Megaphone } from 'lucide-react';

const STORAGE_KEY = 'off-season-directive-dec2026-v1';
// 30-day arrangement from 1 Dec 2026
const EXPIRES_AT = new Date('2026-12-31T21:00:00Z').getTime();

const POINTS = [
  'Office operations are suspended for 30 days, effective immediately.',
  'Only Admins and Timothy (IT & Procurement) report to the office, half-day.',
  'Everyone else works remotely on system balancing, reconciliations and outstanding tasks.',
  'Stay reachable on Teams, official email and phone during working hours, and send daily progress reports to your supervisor.',
  'Office meals are suspended. The system will award a daily lunch allowance on working days.',
  'This is not leave. Report to the office whenever management asks.',
];

export const OffSeasonDirectivePopup = () => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user?.id || Date.now() > EXPIRES_AT) return;
    if (localStorage.getItem(`${STORAGE_KEY}:${user.id}`)) return;
    const t = window.setTimeout(() => setOpen(true), 1500);
    return () => window.clearTimeout(t);
  }, [user?.id]);

  const dismiss = () => {
    if (user?.id) localStorage.setItem(`${STORAGE_KEY}:${user.id}`, '1');
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss(); }}>
      <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-emerald-900 to-emerald-700 px-6 pt-6 pb-5 text-emerald-50">
          <div className="flex items-center gap-2 mb-2">
            <Megaphone className="h-5 w-5 text-amber-300" />
            <span className="text-xs uppercase tracking-widest text-amber-200">Management Directive</span>
          </div>
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="text-xl font-bold text-white">Off-Season Closure and Remote Working</DialogTitle>
            <DialogDescription className="text-emerald-100 text-sm">Effective immediately, for 30 days.</DialogDescription>
          </DialogHeader>
        </div>
        <ul className="px-6 py-4 space-y-2 text-sm list-disc pl-10">
          {POINTS.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <p className="px-6 text-xs text-muted-foreground">Full details are in the email sent to your official mailbox.</p>
        <DialogFooter className="px-6 pb-5 pt-2">
          <Button onClick={dismiss} className="bg-emerald-800 hover:bg-emerald-900 text-white">I understand</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default OffSeasonDirectivePopup;

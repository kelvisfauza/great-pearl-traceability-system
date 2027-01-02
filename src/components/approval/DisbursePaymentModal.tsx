import { finishOnPhone, phoneRefs } from '@/lib/phoneHandoff';
import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Banknote, Send, Smartphone } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ReleaseReceiptDialog } from '@/components/finance/ReleaseReceiptDialog';
import type { ReleaseReceiptData } from '@/utils/financeReleaseReceipt';

export type DisburseTarget = {
  requestId: string;
  title: string;
  amount: number;
  phone?: string;
  recipientName?: string;
};

interface Props {
  target: DisburseTarget | null;
  onClose: () => void;
  onDone?: () => void;
  /** Runs before the payout (e.g. Finance final approval). Return false to stop. */
  onBeforeSend?: () => Promise<boolean>;
  confirmLabel?: string;
}

export const DisbursePaymentModal: React.FC<Props> = ({ target, onClose, onDone, onBeforeSend, confirmLabel }) => {
  const { toast } = useToast();
  const [provider, setProvider] = useState<'yo' | 'gosente' | 'cash'>('gosente');
  const [phone, setPhone] = useState('');
  // Cash is sometimes drawn from the bank and sometimes separate office cash, so it is asked each time.
  const [cashSource, setCashSource] = useState<'bank' | 'office' | ''>('');
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<ReleaseReceiptData | null>(null);

  useEffect(() => {
    if (target) {
      setPhone(target.phone || '');
      setProvider(Number(target.amount) >= 65000 ? 'yo' : 'gosente');
      setCashSource('');
    }
  }, [target]);

  const handleSend = async () => {
    if (!target) return;
    if (provider !== 'cash' && !phone.trim()) {
      toast({ title: 'Phone required', description: 'Enter the recipient mobile money number.', variant: 'destructive' });
      return;
    }
    if (provider === 'cash' && !cashSource) {
      toast({ title: 'Where is the cash coming from?', description: 'Choose bank money or office cash before paying.', variant: 'destructive' });
      return;
    }
    setSending(true);
    try {
      // Money is released from the approver's phone: the request is sent there and this window closes.
      if (await finishOnPhone(phoneRefs(target.requestId), target.title)) {
        onClose();
        return;
      }
      if (onBeforeSend) {
        const okToSend = await onBeforeSend();
        if (!okToSend) return;
      }
      const { data: sessionRes } = await supabase.auth.getSession();
      const actorEmail = sessionRes?.session?.user?.email || localStorage.getItem('userEmail') || '';
      const { data, error } = await supabase.functions.invoke('disburse-approval-request', {
        body: { request_id: target.requestId, provider, phone: phone.trim(), actor_email: actorEmail, ...(provider === 'cash' && cashSource ? { cash_source: cashSource } : {}) },
      });
      if (error || !data?.ok) {
        const uncertain = data?.payout_status === 'uncertain';
        toast({
          title: uncertain ? 'Payout Needs Review' : 'Payout Failed',
          description: uncertain
            ? 'The provider outcome is uncertain. The wallet charge remains secured; do not retry this payout.'
            : data?.error || error?.message || 'Could not release the money. You can retry only after a confirmed failure.',
          variant: 'destructive',
        });
      } else {
        toast({
          title: provider === 'cash' ? 'Marked as Cash' : 'Money Released',
          description: `UGX ${Number(target.amount).toLocaleString()} — ${provider === 'cash' ? 'cash prepared' : 'sent'}. Recipient notified by SMS. Ref: ${data.payout_ref}${data.cash_note ? `. ${data.cash_note}` : ''}`,
        });
        const { data: ar } = await supabase.from('approval_requests').select('admin_approved_1_by,admin_approved_1_at,admin_approved_2_by,admin_approved_2_at,admin_final_approval_by,admin_final_approval_at').eq('id', target.requestId).maybeSingle();
        const a: any = ar || {};
        setReceipt(({
          reference: data.payout_ref || `REL-${target.requestId.slice(0, 8).toUpperCase()}`,
          title: target.title, amount: Number(target.amount), recipientName: target.recipientName,
          phone: provider === 'cash' ? undefined : phone.trim(), channel: provider,
          releasedBy: actorEmail, requestId: target.requestId,
          approvals: [
            { label: 'Admin 1', by: a.admin_approved_1_by, at: a.admin_approved_1_at },
            { label: 'Admin 2', by: a.admin_approved_2_by, at: a.admin_approved_2_at },
            { label: 'Admin final', by: a.admin_approved_1_by ? null : a.admin_final_approval_by, at: a.admin_final_approval_at },
          ],
        } as any));
        onDone?.();
        onClose();
      }
    } catch (e: any) {
      toast({ title: 'Payout Error', description: e?.message || 'Unexpected error', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            {confirmLabel ? 'Approve & Pay' : 'Release Payment'}
          </DialogTitle>
        </DialogHeader>

        {target && (
          <div className="space-y-5">
            <div className="p-4 rounded-lg border bg-muted/40">
              <p className="font-medium text-foreground">{target.title}</p>
              <p className="text-2xl font-bold text-foreground">UGX {Number(target.amount).toLocaleString()}</p>
              {target.recipientName && (
                <p className="text-sm text-muted-foreground">Recipient: {target.recipientName}</p>
              )}
            </div>

            <div className="space-y-3">
              <Label className="text-base font-semibold">Payment Method</Label>
              <RadioGroup value={provider} onValueChange={(v: 'yo' | 'gosente' | 'cash') => setProvider(v)}>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <RadioGroupItem value="yo" id="pm-yo" />
                  <Label htmlFor="pm-yo" className="flex items-center gap-2 cursor-pointer flex-1">
                    <Smartphone className="h-4 w-4 text-primary" /> Yo Payments
                    <span className="ml-auto text-xs text-muted-foreground">Best for larger amounts</span>
                  </Label>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <RadioGroupItem value="gosente" id="pm-gs" />
                  <Label htmlFor="pm-gs" className="flex items-center gap-2 cursor-pointer flex-1">
                    <Smartphone className="h-4 w-4 text-primary" /> GosentePay
                    <span className="ml-auto text-xs text-muted-foreground">Small / instant</span>
                  </Label>
                </div>
                <div className="flex items-center space-x-3 p-3 border rounded-lg">
                  <RadioGroupItem value="cash" id="pm-cash" />
                  <Label htmlFor="pm-cash" className="flex items-center gap-2 cursor-pointer flex-1">
                    <Banknote className="h-4 w-4 text-primary" /> Cash (no transfer)
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {provider === 'cash' && (
              <div className="space-y-3">
                <Label className="text-base font-semibold">Where is the cash coming from?</Label>
                <RadioGroup value={cashSource} onValueChange={(v: 'bank' | 'office') => setCashSource(v)}>
                  <div className="flex items-center space-x-3 p-3 border rounded-lg">
                    <RadioGroupItem value="bank" id="cs-bank" />
                    <Label htmlFor="cs-bank" className="cursor-pointer flex-1">
                      Bank money
                      <span className="block text-xs font-normal text-muted-foreground">Withdrawn from the company bank account. Cash at Bank is reduced.</span>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 p-3 border rounded-lg">
                    <RadioGroupItem value="office" id="cs-office" />
                    <Label htmlFor="cs-office" className="cursor-pointer flex-1">
                      Office cash
                      <span className="block text-xs font-normal text-muted-foreground">Cash already kept at the office. No account balance changes.</span>
                    </Label>
                  </div>
                </RadioGroup>
              </div>
            )}

            {provider !== 'cash' && (
              <div className="space-y-2">
                <Label htmlFor="pm-phone">Recipient Mobile Money Number</Label>
                <Input
                  id="pm-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07XXXXXXXX"
                />
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              The recipient receives an SMS confirmation once the money is released.
            </p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={sending}>Later</Button>
          <Button onClick={handleSend} disabled={sending} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {sending ? 'Releasing…' : confirmLabel ? (provider === 'cash' ? `${confirmLabel} (Cash)` : confirmLabel) : provider === 'cash' ? 'Mark as Cash & Notify' : 'Release Money'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ReleaseReceiptDialog data={receipt} onClose={() => setReceipt(null)} />
    </>
  );
};

export default DisbursePaymentModal;
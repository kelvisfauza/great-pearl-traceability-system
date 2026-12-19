import { escapeHtml } from "@/lib/escapeHtml";
import React, { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Printer, ShieldCheck } from 'lucide-react';

import { LOAN_TERMS_VERSION, buildLoanTerms, type LoanTermsApplication } from '@/lib/loanTerms';

export { LOAN_TERMS_VERSION, buildLoanTerms, type LoanTermsApplication };

const fmt = (n: number) => `UGX ${Math.round(n || 0).toLocaleString()}`;

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  application: LoanTermsApplication | null;
  submitting?: boolean;
  onAccept: (meta: { version: string; signature: string; acceptedAt: string }) => void;
  /** Optional header title, e.g. for signing revised terms */
  title?: string;
  /** Optional accept button label */
  acceptLabel?: string;
  /** Optional banner shown above the form (e.g. the admin's reason for revision) */
  notice?: string;
}

const LoanTermsDialog: React.FC<Props> = ({ open, onOpenChange, application, submitting, onAccept, title, acceptLabel, notice }) => {

  const [agreed, setAgreed] = useState(false);
  const [deductionOk, setDeductionOk] = useState(false);
  const [truthful, setTruthful] = useState(false);
  const [signature, setSignature] = useState('');

  const terms = useMemo(() => (application ? buildLoanTerms(application) : []), [application]);
  if (!application) return null;

  const a = application;
  const nameMatches = signature.trim().toLowerCase() === a.borrowerName.trim().toLowerCase();
  const canAccept = agreed && deductionOk && truthful && nameMatches && !submitting;

  const printForm = () => {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return;
    w.document.write(`<html><head><title>Loan Application Form – ${escapeHtml(a.borrowerName)}</title>
    <style>body{font-family:Georgia,serif;padding:28px;color:#111;font-size:12px;line-height:1.5}
    h1{font-size:17px;margin:0}h2{font-size:13px;margin:16px 0 6px;border-bottom:1px solid #999;padding-bottom:3px}
    .head{text-align:center;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:14px}
    table{width:100%;border-collapse:collapse;margin-bottom:8px}td{padding:4px 6px;border:1px solid #ccc}
    td.l{background:#f4f4f4;width:34%;font-weight:bold}
    .t{margin-bottom:8px}.t b{display:block}
    .sig{margin-top:24px;display:flex;justify-content:space-between}
    .sig div{width:45%;border-top:1px solid #111;padding-top:4px;font-size:11px}
    </style></head><body>
    <div class="head"><h1>YEDA COFFEE COMPANY LIMITED</h1>
    <div>Great Agro Coffee • P.O Box 431420, Kasese, Uganda • Operations: +256393101103</div>
    <div style="margin-top:6px;font-weight:bold">STAFF LOAN APPLICATION &amp; AGREEMENT FORM (${LOAN_TERMS_VERSION})</div></div>
    <h2>A. Applicant Details</h2>
    <table>
      <tr><td class="l">Full Name</td><td>${escapeHtml(a.borrowerName)}</td><td class="l">Email</td><td>${escapeHtml(a.borrowerEmail)}</td></tr>
      <tr><td class="l">Phone</td><td>${escapeHtml(a.borrowerPhone || '-')}</td><td class="l">Department</td><td>${escapeHtml(a.borrowerDepartment || '-')}</td></tr>
      <tr><td class="l">Position</td><td>${escapeHtml(a.borrowerPosition || '-')}</td><td class="l">Monthly Salary</td><td>${escapeHtml(a.borrowerSalary ? fmt(a.borrowerSalary) : '-')}</td></tr>
    </table>
    <h2>B. Facility Applied For</h2>
    <table>
      <tr><td class="l">Loan Product</td><td>${escapeHtml(a.loanTypeLabel)}</td><td class="l">Requested Amount</td><td>${fmt(a.requestedAmount)}</td></tr>
      <tr><td class="l">Evaluation Fee (capitalised)</td><td>${fmt(a.evaluationFee)}${a.riskCoverFee ? ` (risk cover ${fmt(a.riskCoverFee)} deducted from payout)` : ''}</td><td class="l">Contract Principal</td><td>${fmt(a.principal)}</td></tr>
      <tr><td class="l">Interest Rate</td><td>${escapeHtml(a.monthlyRate)}% / month (${escapeHtml(a.dailyRate.toFixed(3))}% / day)</td><td class="l">Interest Cap</td><td>${escapeHtml(a.maxRate)}% of principal</td></tr>
      <tr><td class="l">Duration</td><td>${escapeHtml(a.durationMonths)} month(s)</td><td class="l">Repayment</td><td>${escapeHtml(a.frequency)}, ${escapeHtml(a.numInstallments)} installment(s)</td></tr>
      <tr><td class="l">Installment</td><td>${fmt(a.installmentAmount)}</td><td class="l">First Due Date</td><td>${escapeHtml(a.firstRepaymentDate)}</td></tr>
      <tr><td class="l">Total Interest</td><td>${fmt(a.totalInterest)}</td><td class="l">Total Repayable</td><td><b>${fmt(a.totalRepayable)}</b></td></tr>
      ${a.purpose ? `<tr><td class="l">Purpose</td><td colspan="3">${escapeHtml(a.purpose)}</td></tr>` : ''}
    </table>
    <h2>C. Guarantors</h2>
    <table>${a.guarantors.length ? a.guarantors.map((g, i) => `<tr><td class="l">Guarantor ${i + 1}</td><td>${escapeHtml(g.name)}</td><td class="l">Contact</td><td>${escapeHtml(g.phone || g.email || '-')}</td></tr>`).join('') : '<tr><td colspan="4">No guarantor required for this product.</td></tr>'}</table>
    <h2>D. Terms &amp; Conditions</h2>
    ${terms.map(t => `<div class="t"><b>${escapeHtml(t.title)}</b>${escapeHtml(t.body)}</div>`).join('')}
    <h2>E. Declaration</h2>
    <div class="t">I confirm that I have read, understood and accepted the terms above; that the information given is true; and that I authorise salary and wallet deductions (including overdraft creation) for the recovery of this facility.</div>
    <div class="sig"><div>Applicant: ${escapeHtml(a.borrowerName)} — Date: ${new Date().toLocaleDateString()}</div><div>For the Company (Authorised Approver)</div></div>
    </body></html>`);
    w.document.close();
    w.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" /> {title || 'Loan Application Form & Terms'}
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-3">
          <div className="space-y-4 text-sm">
            {notice && (
              <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-xs">{notice}</div>
            )}

            <div className="rounded-lg border p-3">
              <div className="font-semibold mb-2">A. Applicant</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">Name</span><span>{a.borrowerName}</span>
                <span className="text-muted-foreground">Email</span><span>{a.borrowerEmail}</span>
                <span className="text-muted-foreground">Phone</span><span>{a.borrowerPhone || '-'}</span>
                <span className="text-muted-foreground">Department</span><span>{a.borrowerDepartment || '-'}</span>
                <span className="text-muted-foreground">Monthly salary</span><span>{a.borrowerSalary ? fmt(a.borrowerSalary) : '-'}</span>
              </div>
            </div>

            <div className="rounded-lg border p-3">
              <div className="font-semibold mb-2">B. Facility applied for</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">Product</span><span>{a.loanTypeLabel}</span>
                <span className="text-muted-foreground">Requested</span><span>{fmt(a.requestedAmount)}</span>
                <span className="text-muted-foreground">Evaluation fee</span><span>{fmt(a.evaluationFee)} (added to principal)</span>
                {!!a.riskCoverFee && <><span className="text-muted-foreground">Risk cover fee</span><span>{fmt(a.riskCoverFee)} (deducted from payout)</span><span className="text-muted-foreground">You receive</span><span>{fmt(a.requestedAmount - a.riskCoverFee)}</span></>}
                <span className="text-muted-foreground">Principal</span><span>{fmt(a.principal)}</span>
                <span className="text-muted-foreground">Interest</span><span>{a.monthlyRate}%/month ({a.dailyRate.toFixed(3)}%/day), cap {a.maxRate}%</span>
                <span className="text-muted-foreground">Duration</span><span>{a.durationMonths} month(s)</span>
                <span className="text-muted-foreground">Repayment</span><span>{a.frequency} — {a.numInstallments} × {fmt(a.installmentAmount)}</span>
                <span className="text-muted-foreground">First due</span><span>{a.firstRepaymentDate}</span>
                <span className="text-muted-foreground">Total interest</span><span>{fmt(a.totalInterest)}</span>
                <span className="text-muted-foreground font-semibold">Total repayable</span><span className="font-semibold">{fmt(a.totalRepayable)}</span>
              </div>
            </div>

            <div className="rounded-lg border p-3">
              <div className="font-semibold mb-2">C. Guarantors</div>
              {a.guarantors.length ? (
                <ul className="text-xs list-disc pl-4 space-y-1">
                  {a.guarantors.map((g, i) => <li key={i}>{g.name} {g.phone ? `— ${g.phone}` : ''}</li>)}
                </ul>
              ) : <p className="text-xs text-muted-foreground">No guarantor required for this product.</p>}
            </div>

            <div className="rounded-lg border p-3">
              <div className="font-semibold mb-2">D. Terms & Conditions ({LOAN_TERMS_VERSION})</div>
              <div className="space-y-3 text-xs leading-relaxed">
                {terms.map(t => (
                  <div key={t.title}>
                    <div className="font-semibold">{t.title}</div>
                    <p className="text-muted-foreground">{t.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollArea>

        <div className="border-t pt-3 space-y-3">
          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(!!v)} />
            <span>I have read and accept all the terms and conditions of this {a.loanTypeLabel}, including interest, penalties and default consequences.</span>
          </label>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={deductionOk} onCheckedChange={(v) => setDeductionOk(!!v)} />
            <span>I authorise recovery from my salary, wallet, allowances and terminal benefits, including creation of a wallet overdraft where funds are short.</span>
          </label>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={truthful} onCheckedChange={(v) => setTruthful(!!v)} />
            <span>I confirm the information in this application is true and my guarantor(s) consented to stand for me.</span>
          </label>
          <div className="space-y-1">
            <Label className="text-xs">Type your full name to sign electronically</Label>
            <Input value={signature} onChange={(e) => setSignature(e.target.value)} placeholder={a.borrowerName} />
            {signature && !nameMatches && <p className="text-[11px] text-destructive">Name must match exactly: {a.borrowerName}</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={printForm}>
              <Printer className="mr-2 h-4 w-4" /> Print / Save Form
            </Button>
            <Button
              className="flex-1"
              disabled={!canAccept}
              onClick={() => onAccept({ version: LOAN_TERMS_VERSION, signature: signature.trim(), acceptedAt: new Date().toISOString() })}
            >
              {submitting ? 'Submitting...' : (acceptLabel || 'Accept & Submit Application')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default LoanTermsDialog;

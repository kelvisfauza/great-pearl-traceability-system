import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowRightLeft, PlusCircle, MinusCircle, Send, Wallet, Loader2, Check, X } from "lucide-react";

type OpType = "credit" | "debit" | "transfer" | "withdraw";
type ConfirmMethod = "second_admin" | "user_otp" | "instant";

const SUPER_ADMIN_EMAILS = [
  "fauzakusa@greatpearlcoffee.com",
  "kelvifauza@gmail.com",
  "nickscott@greatpearlcoffee.com",
];

interface Employee { id: string; name: string; email: string; phone: string | null; role?: string; wallet_account_number: string }

interface Operation {
  id: string;
  operation_type: OpType;
  target_email: string; target_name: string | null; target_phone: string | null;
  amount: number; reason: string;
  destination_email: string | null; destination_name: string | null;
  destination_phone: string | null; payout_provider: string | null;
  service_fee: number; overdraft_access_fee: number; allow_overdraft: boolean;
  status: string;
  initiated_by_email: string; initiated_by_name: string | null;
  approved_by_email: string | null; approved_by_name: string | null;
  rejected_reason: string | null; execution_error: string | null;
  ledger_reference: string | null; gateway_reference: string | null;
  created_at: string; executed_at: string | null;
  confirmation_method?: ConfirmMethod;
  otp_expires_at?: string | null;
}

const OP_ICONS: Record<OpType, React.ReactElement> = {
  credit: <PlusCircle className="h-4 w-4 text-emerald-600" />,
  debit: <MinusCircle className="h-4 w-4 text-rose-600" />,
  transfer: <ArrowRightLeft className="h-4 w-4 text-blue-600" />,
  withdraw: <Send className="h-4 w-4 text-amber-600" />,
};

export default function AdminWalletOperations() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // form
  const [opType, setOpType] = useState<OpType>("credit");
  const [targetEmail, setTargetEmail] = useState("");
  const [destinationEmail, setDestinationEmail] = useState("");
  const [destinationPhone, setDestinationPhone] = useState("");
  const [payoutProvider, setPayoutProvider] = useState<"gosentepay" | "yo" | "cash">("gosentepay");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [allowOverdraft, setAllowOverdraft] = useState(false);
  const [confirmMethod, setConfirmMethod] = useState<ConfirmMethod>("second_admin");
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    const [empRes, opsRes] = await Promise.all([
      supabase.from("employees").select("id, name, email, phone, role, wallet_account_number").eq("status", "Active").order("name"),
      supabase.from("admin_wallet_operations").select("*").order("created_at", { ascending: false }).limit(50),
    ]);
    setEmployees((empRes.data || []) as Employee[]);
    setOperations((opsRes.data || []) as Operation[]);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const targetEmp = useMemo(() => employees.find(e => e.email === targetEmail), [employees, targetEmail]);

  const isSuperAdmin = useMemo(() => {
    const email = (user?.email || "").toLowerCase();
    if (SUPER_ADMIN_EMAILS.includes(email)) return true;
    const me = employees.find(e => e.email?.toLowerCase() === email);
    return me?.role === "Super Admin";
  }, [user?.email, employees]);

  const handleSubmit = async () => {
    if (!targetEmail || !amount || !reason.trim()) {
      toast({ title: "Missing fields", description: "Target, amount, and reason are required.", variant: "destructive" });
      return;
    }
    if (opType === "transfer" && !destinationEmail) {
      toast({ title: "Destination required", variant: "destructive" }); return;
    }
    if (opType === "withdraw" && !destinationPhone) {
      toast({ title: "Phone required", variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-wallet-operation", {
        body: {
          action: "create",
          operation_type: opType,
          target_email: targetEmail,
          amount: Number(amount),
          reason: reason.trim(),
          destination_email: opType === "transfer" ? destinationEmail : undefined,
          destination_phone: opType === "withdraw" ? destinationPhone : undefined,
          payout_provider: opType === "withdraw" ? payoutProvider : undefined,
          allow_overdraft: allowOverdraft,
          confirmation_method: confirmMethod,
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Failed");
      if (confirmMethod === "instant" && data?.operation?.id) {
        const { data: execData, error: execErr } = await supabase.functions.invoke("admin-wallet-operation", {
          body: { action: "approve", operation_id: data.operation.id },
        });
        if (execErr) throw execErr;
        if (!execData?.ok) throw new Error(execData?.error || "Execution failed");
        toast({ title: "Executed instantly", description: `Reference: ${execData.reference || "-"}` });
        setAmount(""); setReason(""); setDestinationPhone(""); setDestinationEmail("");
        loadData();
        return;
      }
      toast({
        title: "Request created",
        description: confirmMethod === "user_otp"
          ? "OTP sent to the wallet owner by SMS. Enter the 6-digit code below to confirm."
          : "Awaiting a second administrator to approve.",
      });
      setAmount(""); setReason(""); setDestinationPhone(""); setDestinationEmail("");
      loadData();
    } catch (e: any) {
      toast({ title: "Failed", description: e.message || "Unknown error", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (op: Operation) => {
    setApprovingId(op.id);
    try {
      const { data, error } = await supabase.functions.invoke("admin-wallet-operation", {
        body: { action: "approve", operation_id: op.id },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Failed");
      toast(data.awaiting_finance ? { title: "Approved — awaiting Finance", description: "Finance will release the money." } : { title: "Approved & executed", description: `Reference: ${data.reference || "-"}` });
      loadData();
    } catch (e: any) {
      toast({ title: "Approval failed", description: e.message, variant: "destructive" });
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (op: Operation) => {
    const rejected_reason = window.prompt("Reason for rejection?") || "";
    if (!rejected_reason) return;
    setApprovingId(op.id);
    try {
      const { data, error } = await supabase.functions.invoke("admin-wallet-operation", {
        body: { action: "reject", operation_id: op.id, rejected_reason },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error);
      toast({ title: "Rejected" });
      loadData();
    } catch (e: any) {
      toast({ title: "Reject failed", description: e.message, variant: "destructive" });
    } finally { setApprovingId(null); }
  };

  const handleConfirmOtp = async (op: Operation) => {
    const code = (otpDrafts[op.id] || "").trim();
    if (!/^\d{4,8}$/.test(code)) {
      toast({ title: "Enter the code", description: "6-digit OTP sent to the wallet owner.", variant: "destructive" });
      return;
    }
    setApprovingId(op.id);
    try {
      const { data, error } = await supabase.functions.invoke("admin-wallet-operation", {
        body: { action: "confirm_otp", operation_id: op.id, otp_code: code },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Failed");
      toast(data.awaiting_finance ? { title: "Confirmed — awaiting Finance", description: "Finance will release the money." } : { title: "Confirmed & executed", description: `Reference: ${data.reference || "-"}` });
      setOtpDrafts(d => { const n = { ...d }; delete n[op.id]; return n; });
      loadData();
    } catch (e: any) {
      toast({ title: "Confirmation failed", description: e.message, variant: "destructive" });
    } finally {
      setApprovingId(null);
    }
  };

  const pending = operations.filter(o => o.status === "pending");
  const history = operations.filter(o => o.status !== "pending");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> Wallet Operations</CardTitle>
          <CardDescription>
            Credit, debit, transfer, or withdraw from any user's wallet. Actions need a second
            administrator or an SMS code from the wallet owner — super administrators can execute
            instantly. Users are notified via SMS on completion. Overdraft usage automatically
            applies the 2.75% access fee.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={opType} onValueChange={(v) => setOpType(v as OpType)}>
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="credit"><PlusCircle className="h-4 w-4 mr-1" /> Credit</TabsTrigger>
              <TabsTrigger value="debit"><MinusCircle className="h-4 w-4 mr-1" /> Debit</TabsTrigger>
              <TabsTrigger value="transfer"><ArrowRightLeft className="h-4 w-4 mr-1" /> Transfer</TabsTrigger>
              <TabsTrigger value="withdraw"><Send className="h-4 w-4 mr-1" /> Withdraw</TabsTrigger>
            </TabsList>

            <TabsContent value={opType} className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>{opType === "credit" ? "Beneficiary" : "Source user"}</Label>
                  <Select value={targetEmail} onValueChange={setTargetEmail}>
                    <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                    <SelectContent>
                      {employees.filter(e => !!e.email).map(e => (
                        <SelectItem key={e.email} value={e.email}>{e.name} — {e.wallet_account_number}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {targetEmp?.phone && (
                    <p className="text-xs text-muted-foreground mt-1">SMS to: {targetEmp.phone}</p>
                  )}
                </div>

                <div>
                  <Label>Amount (UGX)</Label>
                  <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
                </div>

                {opType === "transfer" && (
                  <div className="md:col-span-2">
                    <Label>Destination user</Label>
                    <Select value={destinationEmail} onValueChange={setDestinationEmail}>
                      <SelectTrigger><SelectValue placeholder="Select destination" /></SelectTrigger>
                      <SelectContent>
                        {employees.filter(e => !!e.email && e.email !== targetEmail).map(e => (
                          <SelectItem key={e.email} value={e.email}>{e.name} — {e.wallet_account_number}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {opType === "withdraw" && (
                  <>
                    <div>
                      <Label>Destination phone</Label>
                      <Input value={destinationPhone} onChange={(e) => setDestinationPhone(e.target.value)} placeholder="e.g. 0752724165" />
                    </div>
                    <div>
                      <Label>Payout provider</Label>
                      <Select value={payoutProvider} onValueChange={(v) => setPayoutProvider(v as any)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="gosentepay">GosentePay (auto)</SelectItem>
                          <SelectItem value="yo">Yo Payments (manual)</SelectItem>
                          <SelectItem value="cash">Cash (no gateway)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}

                <div className="md:col-span-2">
                  <Label>Reason (required, visible in audit)</Label>
                  <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Business justification..." />
                </div>

                {(opType === "debit" || opType === "transfer" || opType === "withdraw") && (
                  <div className="md:col-span-2 flex items-center justify-between rounded-md border p-3">
                    <div>
                      <p className="text-sm font-medium">Allow overdraft draw</p>
                      <p className="text-xs text-muted-foreground">If enabled and wallet goes negative, a 2.75% access fee is auto-charged.</p>
                    </div>
                    <Switch checked={allowOverdraft} onCheckedChange={setAllowOverdraft} />
                  </div>
                )}

                <div className="md:col-span-2">
                  <Label>Confirmation method</Label>
                  <Select value={confirmMethod} onValueChange={(v) => setConfirmMethod(v as ConfirmMethod)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {isSuperAdmin && (
                        <SelectItem value="instant">Execute now (super admin — no approval)</SelectItem>
                      )}
                      <SelectItem value="second_admin">Second administrator approval</SelectItem>
                      <SelectItem value="user_otp">SMS code to wallet owner (no 2nd admin)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    {confirmMethod === "instant"
                      ? "Executes immediately with your super-admin authority. Fully logged in the audit trail."
                      : confirmMethod === "user_otp"
                      ? "A 6-digit code will be SMS-sent to the wallet owner. Enter it here to execute (valid 15 min)."
                      : "A different administrator approves it, then Finance releases the money."}
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {confirmMethod === "instant"
                    ? "Execute now"
                    : confirmMethod === "user_otp"
                      ? "Send SMS code to wallet owner"
                      : "Submit for second admin approval"}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending approvals ({pending.length})</CardTitle>
          <CardDescription>Requires a different administrator to approve.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && pending.length === 0 && <p className="text-sm text-muted-foreground">No pending requests.</p>}
          {pending.map(op => {
            const isSameAdmin = op.initiated_by_email === user?.email;
            const isOtp = op.confirmation_method === "user_otp";
            return (
              <div key={op.id} className="flex flex-col md:flex-row md:items-center gap-3 border rounded-md p-3">
                <div className="flex items-center gap-2 min-w-[130px]">
                  {OP_ICONS[op.operation_type]}
                  <span className="font-medium capitalize">{op.operation_type}</span>
                  <Badge variant={isOtp ? "secondary" : "outline"} className="ml-1">
                    {isOtp ? "OTP" : "2-admin"}
                  </Badge>
                </div>
                <div className="flex-1 text-sm">
                  <p><b>{op.target_name || op.target_email}</b> — UGX {Number(op.amount).toLocaleString()}
                    {op.operation_type === "transfer" && <> → {op.destination_name || op.destination_email}</>}
                    {op.operation_type === "withdraw" && <> → {op.destination_phone} ({op.payout_provider})</>}
                  </p>
                  <p className="text-xs font-mono text-muted-foreground">{employees.find(e => e.email === op.target_email)?.wallet_account_number}{op.destination_email && <> → {employees.find(e => e.email === op.destination_email)?.wallet_account_number}</>}</p>
                  <p className="text-xs text-muted-foreground">{op.reason}</p>
                  <p className="text-xs text-muted-foreground">Initiated by {op.initiated_by_name || op.initiated_by_email}</p>
                  {isOtp && op.target_phone && (
                    <p className="text-xs text-muted-foreground">Code sent by SMS to {op.target_phone}</p>
                  )}
                </div>
                <div className="flex gap-2 items-center flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => handleReject(op)} disabled={approvingId === op.id}>
                    <X className="h-4 w-4 mr-1" /> Reject
                  </Button>
                  {isOtp ? (
                    <>
                      <Input
                        className="w-28 h-9"
                        inputMode="numeric"
                        placeholder="6-digit"
                        value={otpDrafts[op.id] || ""}
                        onChange={(e) => setOtpDrafts(d => ({ ...d, [op.id]: e.target.value.replace(/\D/g, "").slice(0, 8) }))}
                      />
                      <Button size="sm" onClick={() => handleConfirmOtp(op)} disabled={approvingId === op.id}>
                        {approvingId === op.id ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                        Confirm code
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => handleApprove(op)} disabled={isSameAdmin || approvingId === op.id}
                      title={isSameAdmin ? "You initiated this — another admin must approve" : ""}>
                      {approvingId === op.id ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                      Approve & Execute
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent history</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.slice(0, 3).map(op => (
            <div key={op.id} className="flex items-center gap-3 text-sm border-b py-2">
              {OP_ICONS[op.operation_type]}
              <span className="capitalize font-medium min-w-[80px]">{op.operation_type}</span>
              <span className="flex-1">{op.target_name || op.target_email} — UGX {Number(op.amount).toLocaleString()}</span>
              <Badge variant={
                op.status === "completed" ? "default" :
                ["failed", "uncertain"].includes(op.status) ? "destructive" :
                op.status === "rejected" ? "secondary" : "outline"
              }>{op.status === "awaiting_finance" ? "awaiting finance" : op.status === "uncertain" ? "needs review — do not retry" : op.status}</Badge>
              <span className="text-xs text-muted-foreground">{new Date(op.created_at).toLocaleString()}</span>
            </div>
          ))}
          {history.length === 0 && <p className="text-sm text-muted-foreground">No history yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
import { interpretGosenteTxStatus } from "../_shared/gosentepay.ts";

type Withdrawal = { id: string; amount: number; payout_ref: string };

/** Only a matching final provider outcome can settle or restore a withdrawal. */
export async function reconcileApprovalWithdrawal(
  client: { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> },
  withdrawal: Withdrawal,
  response: { status: number; body: any },
) {
  if (response.status < 200 || response.status >= 300) return { changed: false, outcome: "pending" };
  const outcome = interpretGosenteTxStatus(response.body);
  if (outcome === "pending") return { changed: false, outcome };
  const transaction = response.body?.data ?? response.body;
  if (transaction?.ref !== withdrawal.payout_ref || Number(transaction?.amount) !== Number(withdrawal.amount)) {
    throw new Error("Provider result does not match saved withdrawal");
  }
  const { data, error } = await client.rpc("reconcile_gosente_withdrawal", {
    p_request_id: withdrawal.id,
    p_reference: withdrawal.payout_ref,
    p_outcome: outcome,
    p_evidence: { ref: transaction.ref, amount: Number(transaction.amount), transaction_status: outcome },
  });
  if (error || data?.ok !== true) throw new Error("Withdrawal reconciliation failed; recovery will be retried without sending money");
  return { changed: data.already_reconciled !== true, outcome };
}
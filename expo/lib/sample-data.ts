import { useGlobalSearchParams } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type { GetStaffHomeOutput, ShowMyWalletOutput } from "@/lib/api.gen";
import type { Staff } from "@/lib/staff-session";

/**
 * Sample-data mode, for store screenshots only. A link with `lovable-sample-data=1` turns it on and
 * `lovable-sample-data=0` turns it off. While on, the home screen shows the made-up person and records
 * below in place of the signed-in account and its database reads. Held in memory only, so closing the
 * app turns it off; nothing is written, and the app without the link behaves as before.
 */
let on = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === on) return;
  on = next;
  listeners.forEach((listener) => listener());
}

export function sampleDataOn(): boolean {
  return on;
}

/** True while sample-data mode is on; also reads the link that turns it on or off. */
export function useSampleData(): boolean {
  const params = useGlobalSearchParams<{ "lovable-sample-data"?: string }>();
  const flag = params["lovable-sample-data"];
  const stored = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => on,
  );
  useEffect(() => {
    if (flag === "1") set(true);
    else if (flag === "0") set(false);
  }, [flag]);
  return flag === "1" ? true : flag === "0" ? false : stored;
}

function ago(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export const sampleStaff: Staff = {
  name: "Amara Nsubuga",
  department: "Finance",
  role: "Manager",
  email: "amara.nsubuga@example.com",
};

export const sampleUnread = 3;
export const sampleNotices = 2;

export function sampleHome(): GetStaffHomeOutput {
  return {
    staff: { name: sampleStaff.name, department: sampleStaff.department, photo: null },
    balanceCheck: { nextFee: 0, shownToday: false },
    approvalQueues: [
      { key: "expenses", label: "Expense requests", count: 3 },
      { key: "withdrawals", label: "Withdrawal requests", count: 2 },
      { key: "leave", label: "Leave requests", count: 1 },
    ],
    myRequests: [
      { id: "sample-request-1", title: "Field visit transport", amount: 85_000, stage: "With Admin", createdAt: ago(5) },
      { id: "sample-request-2", title: "Annual leave, 3 days", amount: null, stage: "With HR", createdAt: ago(27) },
    ],
    christmasGifts: null,
  };
}

export function sampleWallet(): ShowMyWalletOutput {
  return {
    balance: 1_245_000,
    pendingWithdrawals: 100_000,
    available: 1_145_000,
    feeCharged: 0,
    transactions: [
      { id: "sample-tx-1", title: "Salary for December", amount: 950_000, createdAt: ago(20) },
      { id: "sample-tx-2", title: "Sent to Mobile Money", amount: -150_000, createdAt: ago(44) },
      { id: "sample-tx-3", title: "Lunch allowance", amount: 3_000, createdAt: ago(49) },
      { id: "sample-tx-4", title: "Per diem, Kampala trip", amount: 120_000, createdAt: ago(96) },
    ],
  };
}

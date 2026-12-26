import { useGlobalSearchParams } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type {
  GetDashboardOutput,
  GetInventoryStockOutput,
  GetQualityDeskOutput,
  GetStaffHomeOutput,
  ListMyWithdrawalsOutput,
  ListStoreDeliveriesOutput,
  ShowMyWalletOutput,
} from "@/lib/api.gen";
import type { Staff } from "@/lib/staff-session";

/**
 * Sample-data mode, for store screenshots only. A link with `lovable-sample-data=1` turns it on and
 * `lovable-sample-data=0` turns it off. While on, the home, Dashboard, Inventory, Quality Control and Store screens show the made-up person and records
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
  // Set while rendering too, so a screen's first read already sees the mode the link asked for.
  if (flag === "1") on = true;
  else if (flag === "0") on = false;
  useEffect(() => {
    listeners.forEach((listener) => listener());
  }, [flag]);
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
  viewOnly: false,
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
      { id: "sample-request-3", title: "Withdrawal Request", amount: 180_000, stage: "With Admin", createdAt: ago(2), withdrawal: true },
      { id: "sample-request-2", title: "Annual leave, 3 days", amount: null, stage: "With HR", createdAt: ago(27) },
    ],
    christmasGifts: null,
  };
}

/** Made-up withdrawals at different stages, so the progress screen can be looked at without a real account. */
export function sampleWithdrawals(): ListMyWithdrawalsOutput {
  return {
    withdrawals: [
      {
        id: "sample-withdrawal-1",
        reference: "WR-SAMPLE-0001",
        amount: 180_000,
        phone: "0772000111",
        requestedAt: ago(2),
        state: "waiting",
        headline: "Waiting for a second Admin",
        detail: "Withdrawals above UGX 150,000 need two different administrators.",
        steps: [
          { label: "Request received", state: "done", note: null, at: ago(2) },
          { label: "Admin approval", state: "done", note: "By Daniel Okello", at: ago(1) },
          { label: "Second Admin approval", state: "now", note: null, at: null },
          { label: "Finance release", state: "later", note: null, at: null },
          { label: "Money sent to your phone", state: "later", note: null, at: null },
        ],
      },
      {
        id: "sample-withdrawal-2",
        reference: "WR-SAMPLE-0002",
        amount: 30_000,
        phone: "0772000111",
        requestedAt: ago(30),
        state: "paid",
        headline: "Sent to your phone",
        detail: null,
        steps: [
          { label: "Request received", state: "done", note: null, at: ago(30) },
          { label: "Admin approval", state: "done", note: "Approved automatically", at: ago(30) },
          { label: "Finance release", state: "done", note: "Approved automatically", at: ago(30) },
          { label: "Money sent to your phone", state: "done", note: null, at: ago(30) },
        ],
      },
      {
        id: "sample-withdrawal-3",
        reference: "WR-SAMPLE-0003",
        amount: 60_000,
        phone: "0772000111",
        requestedAt: ago(75),
        state: "stopped",
        headline: "Rejected",
        detail: "Reason: The number given is not registered in your name.",
        steps: [
          { label: "Request received", state: "done", note: null, at: ago(75) },
          { label: "Admin approval", state: "done", note: "By Daniel Okello", at: ago(74) },
          { label: "Finance release", state: "stopped", note: null, at: null },
          { label: "Money sent to your phone", state: "later", note: null, at: null },
        ],
      },
    ],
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

/** A calendar day in Uganda, `back` days before today, as YYYY-MM-DD. */
function day(back: number): string {
  return new Date(Date.now() + 3 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
}

export function sampleDashboard(): GetDashboardOutput {
  const days = [
    { kg: 18_460, bags: 284, deliveries: 12 },
    { kg: 16_120, bags: 248, deliveries: 10 },
    { kg: 21_340, bags: 328, deliveries: 14 },
    { kg: 14_780, bags: 227, deliveries: 9 },
    { kg: 19_905, bags: 306, deliveries: 13 },
    { kg: 12_650, bags: 195, deliveries: 8 },
    { kg: 17_230, bags: 265, deliveries: 11 },
  ].map((row, index) => ({ ...row, day: day(index) }));
  return {
    day: day(0),
    purchases: {
      today: days[0],
      yesterday: days[1],
      changeOnYesterday: 15,
      days,
      thisMonth: { kg: 386_400, bags: 5_944, deliveries: 241, batches: 46 },
      lastMonth: { kg: 352_100, bags: 5_417, deliveries: 226, batches: 52 },
      changeOnLastMonth: 10,
    },
  };
}

export function sampleInventory(): GetInventoryStockOutput {
  const batch = (n: number, coffeeType: string, back: number, receivedKg: number, remainingKg: number) => ({
    id: `sample-batch-${n}`,
    batchCode: `${coffeeType === "Arabica" ? "ARA" : "ROB"}-${day(back).replace(/-/g, "")}`,
    coffeeType,
    date: day(back),
    receivedKg,
    remainingKg,
    status: remainingKg === receivedKg ? "Not yet sold" : "Partly sold",
    soldOut: false,
  });
  return {
    summary: { activeBatches: 6, soldOutBatches: 38, availableKg: 64_820, robustaKg: 23_370, arabicaKg: 41_450, remainingPercent: 72 },
    active: [
      batch(1, "Arabica", 0, 11_240, 11_240),
      batch(2, "Robusta", 0, 7_220, 7_220),
      batch(3, "Arabica", 1, 9_860, 9_860),
      batch(4, "Robusta", 1, 6_260, 4_150),
      batch(5, "Arabica", 2, 14_400, 9_350),
      batch(6, "Arabica", 3, 12_600, 11_000),
      batch(7, "Robusta", 3, 12_000, 12_000),
    ].slice(0, 6),
    soldOut: [],
  };
}

const sampleSuppliers = [
  "Rwenzori Growers Cooperative",
  "Kyarumba Farmers Group",
  "Bwera Highland Coffee",
  "Mubuku Valley Estates",
  "Nyakabingo Smallholders",
  "Kisinga Women Farmers",
];

export function sampleQuality(): GetQualityDeskOutput {
  const waiting = [
    { kilograms: 3_240, bags: 50, coffeeType: "Arabica", daysWaiting: 0 },
    { kilograms: 1_860, bags: 29, coffeeType: "Robusta", daysWaiting: 0 },
    { kilograms: 4_420, bags: 68, coffeeType: "Arabica", daysWaiting: 1 },
    { kilograms: 2_150, bags: 33, coffeeType: "Arabica", daysWaiting: 1 },
    { kilograms: 2_790, bags: 43, coffeeType: "Robusta", daysWaiting: 4 },
  ].map((row, index) => ({
    ...row,
    id: `sample-waiting-${index}`,
    date: day(row.daysWaiting),
    supplier: sampleSuppliers[index] ?? "",
    batchNumber: `${row.coffeeType === "Arabica" ? "ARA" : "ROB"}-${day(row.daysWaiting).replace(/-/g, "")}`,
    overdue: row.daysWaiting > 3,
  }));
  return { waiting, assessments: [], assessedToday: 7, approvalsWaiting: 2, samplesToReceive: 3 };
}

export function sampleStore(): ListStoreDeliveriesOutput {
  const rows = [
    { kilograms: 3_240, bags: 50, coffeeType: "Arabica", back: 0, stage: "Waiting for Quality" },
    { kilograms: 1_860, bags: 29, coffeeType: "Robusta", back: 0, stage: "Waiting for Quality" },
    { kilograms: 2_480, bags: 38, coffeeType: "Arabica", back: 0, stage: "Assessed" },
    { kilograms: 4_420, bags: 68, coffeeType: "Arabica", back: 1, stage: "In stock" },
    { kilograms: 2_150, bags: 33, coffeeType: "Arabica", back: 1, stage: "In stock" },
    { kilograms: 2_790, bags: 43, coffeeType: "Robusta", back: 2, stage: "In stock" },
  ];
  return {
    today: { deliveries: 12, kilograms: 18_460, bags: 284 },
    deliveries: rows.map((row, index) => ({
      id: `sample-delivery-${index}`,
      date: day(row.back),
      supplier: sampleSuppliers[index] ?? "",
      coffeeType: row.coffeeType,
      kilograms: row.kilograms,
      bags: row.bags,
      batchNumber: `${row.coffeeType === "Arabica" ? "ARA" : "ROB"}-${day(row.back).replace(/-/g, "")}`,
      stage: row.stage,
      sampleTaken: true,
      recordedAt: ago(row.back * 24 + index + 1),
    })),
    nextBefore: null,
  };
}

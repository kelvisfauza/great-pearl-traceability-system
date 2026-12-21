// Vendor accounts on the phone's Procurement screen. Every read goes through the website's own vendor routines
// as the signed-in caller, so they decide who may look (Procurement, Finance and administrators), and the
// statement is built by the website's vendorStatement rules so both show the same totals.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  VendorAccountOutput,
  VendorListOutput,
} from "./api-schemas/vendors";
import { requireProcurementStaff } from "./procurement-desk.server";
import {
  vendorStatementRecords,
  vendorStatementTotals,
} from "./vendorStatement";

type Client = SupabaseClient<Database>;
type Row = Record<string, unknown>;

const LIST_PAGE = 100;
const HISTORY_PAGE = 50;
const MAX_PAGES = 100;
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const ugx = (amount: number) =>
  `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const words = (value: string) => {
  const plain = value.replace(/_/g, " ").trim();
  return plain
    ? plain.charAt(0).toUpperCase() + plain.slice(1)
    : "Not recorded";
};
const iso = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
const KAMPALA = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Kampala",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const when = (value: string) =>
  iso(value) ? KAMPALA.format(new Date(value)) : "Not recorded";

/** The vendor routines answer a refusal or a missing account with a raised message; say which it was. */
function refused(error: { message?: string }): never {
  const message = error.message ?? "";
  if (/Only active/i.test(message))
    throw apiError(403, "You do not have access to vendor accounts.");
  if (/not found/i.test(message))
    throw apiError(404, "Vendor account not found");
  throw error;
}

const vendor = (
  row: Row,
): z.infer<typeof VendorListOutput>["vendors"][number] => ({
  id: String(row["id"]),
  number: String(row["vendor_number"] ?? ""),
  name: String(row["name"] ?? "Unnamed vendor"),
  phone: text(row["phone"]),
  email: text(row["email"]),
  category: words(String(row["service_category"] ?? "services")),
  notes: text(row["notes"]),
});

export async function vendorList(
  supabase: Client,
  userId: string,
): Promise<z.infer<typeof VendorListOutput>> {
  await requireProcurementStaff(supabase, userId);
  const vendors: Row[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await supabase.rpc("vendor_account_action", {
      p_action: "list",
      p_offset: page * LIST_PAGE,
    });
    if (error) refused(error);
    const rows = ((data as Row | null)?.["vendors"] ?? []) as Row[];
    vendors.push(...rows);
    if (rows.length < LIST_PAGE) break;
  }
  return { vendors: vendors.map(vendor) };
}

/** One vendor's account: every saved request and every payment sent outside a request, newest first. */
export async function vendorAccount(
  supabase: Client,
  userId: string,
  id: string,
): Promise<z.infer<typeof VendorAccountOutput>> {
  await requireProcurementStaff(supabase, userId);
  const first = await supabase.rpc("vendor_account_action", {
    p_action: "history",
    p_vendor: id,
  });
  if (first.error) refused(first.error);
  const history = (first.data ?? {}) as Row;
  const requests = [...((history["requests"] ?? []) as Row[])];
  const requestCount =
    Number((history["totals"] as Row | undefined)?.["count"]) || 0;
  for (
    let offset = HISTORY_PAGE;
    offset < requestCount && offset < HISTORY_PAGE * MAX_PAGES;
    offset += HISTORY_PAGE
  ) {
    const page = await supabase.rpc("vendor_account_action", {
      p_action: "history",
      p_vendor: id,
      p_offset: offset,
    });
    if (page.error) refused(page.error);
    requests.push(...((((page.data ?? {}) as Row)["requests"] ?? []) as Row[]));
  }
  const paid = await supabase.rpc("vendor_account_payments", { p_vendor: id });
  if (paid.error) refused(paid.error);
  const payments = [
    ...((((paid.data ?? {}) as Row)["payments"] ?? []) as Row[]),
  ];
  const paymentCount = Number(((paid.data ?? {}) as Row)["count"]) || 0;
  for (
    let offset = HISTORY_PAGE;
    offset < paymentCount && offset < HISTORY_PAGE * MAX_PAGES;
    offset += HISTORY_PAGE
  ) {
    const page = await supabase.rpc("vendor_account_payments", {
      p_vendor: id,
      p_offset: offset,
    });
    if (page.error) refused(page.error);
    payments.push(...((((page.data ?? {}) as Row)["payments"] ?? []) as Row[]));
  }
  const records = vendorStatementRecords(requests, payments);
  return {
    vendor: vendor((history["vendor"] ?? {}) as Row),
    ...vendorStatementTotals(records),
    records: records.map((r) => {
      const request = r.source === "request";
      const none = "Not recorded";
      return {
        id: r.id,
        request,
        at: iso(r.date),
        reference: String(r.reference),
        kind: words(r.type),
        description: r.description || none,
        state: words(r.status),
        requested: r.requested,
        approved: r.approved,
        paid: r.paid,
        outstanding: r.outstanding,
        details: [
          { label: "Record date", value: when(r.date) },
          { label: "Type", value: words(r.type) },
          { label: "Status", value: words(r.status) },
          ...(request
            ? [
                { label: "Requested", value: ugx(r.requested) },
                { label: "Approved, with charges", value: ugx(r.approved) },
              ]
            : []),
          { label: "Recorded paid, with charges", value: ugx(r.paid) },
          ...(request
            ? [
                {
                  label: "Outstanding, with charges",
                  value: ugx(r.outstanding),
                },
                {
                  label: "Procurement reviewed by",
                  value: r.procurementBy || none,
                },
                {
                  label: "Procurement decision",
                  value: words(r.procurementDecision),
                },
                { label: "Procurement date", value: when(r.procurementDate) },
                { label: "Admin approved by", value: r.adminBy || none },
                { label: "Finance released by", value: r.financeBy || none },
              ]
            : [{ label: "Payment started by", value: r.initiatedBy || none }]),
          { label: "Payment method", value: words(r.method) },
          { label: "Payout status", value: words(r.paymentStatus) },
          ...(r.paymentReference
            ? [{ label: "Payment reference", value: r.paymentReference }]
            : []),
          { label: "Items or service", value: r.description || none },
          ...(r.notes ? [{ label: "Review notes", value: r.notes }] : []),
          ...(r.rejection
            ? [{ label: "Rejection reason", value: r.rejection }]
            : []),
        ],
      };
    }),
  };
}

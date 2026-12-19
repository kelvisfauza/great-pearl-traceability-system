// The Procurement follow-up list, shared by the website's Action Center and the phone Procurement screen so
// both list the same suppliers, bookings, contracts and advances for the same reasons.

export type Severity = "critical" | "warning" | "info";

export interface ActionItem {
  id: string;
  group: string;
  title: string;
  detail: string;
  severity: Severity;
  due?: string | undefined;
  supplierId?: string | undefined;
  supplierName?: string | undefined;
  phone?: string | null | undefined;
  smsMessage?: string | undefined;
}

// The website passes these rows as it reads them, so they stay loosely typed here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

export interface ActionSources {
  suppliers: Row[];
  bookings: Row[];
  supContracts: Row[];
  buyContracts: Row[];
  advances: Row[];
  // Each supplier's latest delivery day, keyed by supplier id, or by name for deliveries saved without one.
  lastDelivery: Map<string, string>;
  // Kilograms bought today.
  todayKg: number;
}

export interface ActionOptions {
  now: number;
  formatDay: (date: string) => string;
}

const DAY = 86400000;
const fmt = (n: number) => new Intl.NumberFormat("en-UG").format(Math.round(n || 0));

/**
 * Each supplier's latest delivery day. It needs every saved delivery: with only the newest ones, a supplier
 * whose last delivery is older would wrongly read as never having delivered.
 */
export function lastDeliveries(
  records: { supplier_id?: string | null; supplier_name?: string | null; date: string }[],
): Map<string, string> {
  const last = new Map<string, string>();
  for (const r of records) {
    const key = r.supplier_id || r.supplier_name;
    if (!key) continue;
    const seen = last.get(key);
    if (!seen || r.date > seen) last.set(key, r.date);
  }
  return last;
}

/** Everything Procurement should follow up, most urgent first. */
export function procurementActions(data: ActionSources, { now, formatDay }: ActionOptions): ActionItem[] {
  const days = (d?: string | null) => (d ? Math.floor((now - new Date(d).getTime()) / DAY) : null);
  const until = (d?: string | null) => (d ? Math.ceil((new Date(d).getTime() - now) / DAY) : null);
  const out: ActionItem[] = [];
  const last = data.lastDelivery;

  for (const s of data.suppliers) {
    const lastDay = last.get(s.id) || last.get(s.name) || null;
    const d = days(lastDay);
    if (d === null) {
      const reg = days(s.date_registered);
      if (reg !== null && reg > 14) {
        out.push({
          id: `nodel-${s.id}`, group: "Never delivered — investigate", severity: "critical",
          title: s.name, detail: `Registered ${reg} days ago with no delivery recorded yet — call and confirm intent.`,
          supplierId: s.id, supplierName: s.name, phone: s.phone,
          smsMessage: `Dear ${s.name}, you registered with Great Agro Coffee but we have not yet received any delivery from you. Please contact procurement on 0393101103 to confirm your supply plan.`,
        });
      }
    } else if (d >= 21) {
      out.push({
        id: `inactive-${s.id}`, group: "Dormant suppliers",
        severity: d >= 45 ? "critical" : "warning",
        title: s.name, detail: `No delivery for ${d} days — last supply ${formatDay(lastDay!)}.`,
        supplierId: s.id, supplierName: s.name, phone: s.phone,
        smsMessage: `Dear ${s.name}, we have not received coffee from you in ${d} days. Great Agro Coffee is buying today. Please call procurement on 0393101103 for the current price.`,
      });
    }
    const missing = [
      !s.phone && "phone",
      !s.origin && "origin",
      !s.bank_name && "bank name",
      !s.account_number && "account number",
    ].filter(Boolean);
    if (missing.length) {
      out.push({
        id: `profile-${s.id}`, group: "Incomplete supplier profiles", severity: "info",
        title: s.name, detail: `Missing ${missing.join(", ")} — complete before the next payment run.`,
        supplierId: s.id, supplierName: s.name, phone: s.phone,
        smsMessage: `Dear ${s.name}, please share your ${missing.join(", ")} with Great Agro Coffee procurement on 0393101103 so we can process your payments without delay.`,
      });
    }
  }

  const byName = new Map(data.suppliers.map(s => [String(s.name || "").trim().toLowerCase(), s]));
  const findSupplier = (name?: string) => byName.get(String(name || "").trim().toLowerCase());

  for (const b of data.bookings) {
    const remaining = Number(b.remaining_quantity_kg ?? (Number(b.booked_quantity_kg || 0) - Number(b.delivered_quantity_kg || 0)));
    if (remaining <= 0 || String(b.status).toLowerCase() === "cancelled") continue;
    const dueIn = until(b.expected_delivery_date);
    const expIn = until(b.expiry_date);
    const sup = findSupplier(b.supplier_name);
    if (dueIn !== null && dueIn < 0) {
      out.push({
        id: `bk-late-${b.id}`, group: "Overdue bookings", severity: "critical",
        title: `${b.supplier_name} — ${b.coffee_type}`,
        detail: `${fmt(remaining)} kg undelivered, ${Math.abs(dueIn)} day(s) past the expected delivery date.`,
        due: b.expected_delivery_date,
        supplierId: sup?.id, supplierName: b.supplier_name, phone: sup?.phone,
        smsMessage: `Dear ${b.supplier_name}, your booking of ${fmt(remaining)} kg ${b.coffee_type} is ${Math.abs(dueIn)} day(s) overdue. Please deliver or contact Great Agro Coffee procurement on 0393101103.`,
      });
    } else if (expIn !== null && expIn <= 7) {
      out.push({
        id: `bk-exp-${b.id}`, group: "Bookings expiring soon", severity: expIn <= 2 ? "critical" : "warning",
        title: `${b.supplier_name} — ${b.coffee_type}`,
        detail: `${fmt(remaining)} kg outstanding, booking expires in ${Math.max(expIn, 0)} day(s).`,
        due: b.expiry_date,
        supplierId: sup?.id, supplierName: b.supplier_name, phone: sup?.phone,
        smsMessage: `Dear ${b.supplier_name}, your booking of ${fmt(remaining)} kg ${b.coffee_type} expires in ${Math.max(expIn, 0)} day(s). Please deliver in time or call Great Agro Coffee on 0393101103.`,
      });
    }
  }

  for (const c of data.buyContracts) {
    const total = Number(c.total_quantity || 0);
    if (!total || String(c.status).toLowerCase() === "completed") continue;
    const pct = (Number(c.allocated_quantity || 0) / total) * 100;
    const endIn = until(c.delivery_period_end);
    if (pct < 50 && endIn !== null && endIn <= 21) {
      out.push({
        id: `bc-${c.id}`, group: "Buyer contracts at risk", severity: endIn <= 7 ? "critical" : "warning",
        title: `${c.contract_ref || "Contract"} — ${c.buyer_name}`,
        detail: `Only ${pct.toFixed(0)}% allocated (${fmt(Number(c.allocated_quantity || 0))} / ${fmt(total)} kg) with ${endIn} day(s) of the delivery window left.`,
        due: c.delivery_period_end,
      });
    }
  }

  for (const c of data.supContracts) {
    if (String(c.approval_status || "").toLowerCase() === "pending") {
      const sup = findSupplier(c.supplier_name);
      out.push({
        id: `sc-${c.id}`, group: "Supplier contracts pending approval", severity: "warning",
        title: c.supplier_name,
        detail: `${fmt(Number(c.kilograms_expected || 0))} kg contract awaiting approval since ${c.date ? formatDay(c.date) : "—"}.`,
        supplierId: sup?.id, supplierName: c.supplier_name, phone: sup?.phone,
        smsMessage: `Dear ${c.supplier_name}, your supply contract with Great Agro Coffee is being processed. Our procurement team will contact you shortly on 0393101103.`,
      });
    }
  }

  const supplierById = new Map(data.suppliers.map(s => [s.id, s]));
  for (const a of data.advances) {
    const outstanding = Number(a.outstanding_ugx ?? a.amount_ugx ?? 0);
    const age = days(a.issued_at);
    if (!a.is_closed && outstanding > 0 && age !== null && age >= 30) {
      const sup = supplierById.get(a.supplier_id);
      out.push({
        id: `adv-${a.id}`, group: "Advances due for recovery",
        severity: age >= 60 ? "critical" : "warning",
        title: sup?.name || "Supplier",
        detail: `UGX ${fmt(outstanding)} outstanding for ${age} days — recover through deliveries or enforce the signed undertaking.`,
        supplierId: a.supplier_id, supplierName: sup?.name, phone: sup?.phone,
        smsMessage: `Dear ${sup?.name || "Supplier"}, your advance balance of UGX ${fmt(outstanding)} with Great Agro Coffee has been outstanding for ${age} days. Please deliver coffee or settle it. Procurement: 0393101103.`,
      });
    }
  }

  if (data.todayKg === 0) {
    out.push({
      id: "no-purchase-today", group: "Daily intake", severity: "info",
      title: "No purchases recorded today",
      detail: "Confirm with the stores and field teams before close of business.",
    });
  }

  const order: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** The list split into its groups, in the order each group first appears. */
export function groupActions(items: ActionItem[]): [string, ActionItem[]][] {
  const m = new Map<string, ActionItem[]>();
  for (const i of items) m.set(i.group, [...(m.get(i.group) || []), i]);
  return Array.from(m.entries());
}

export function actionCounts(items: ActionItem[]) {
  return {
    critical: items.filter(i => i.severity === "critical").length,
    warning: items.filter(i => i.severity === "warning").length,
    info: items.filter(i => i.severity === "info").length,
  };
}

export const severityLabel = (severity: Severity) =>
  severity === "critical" ? "Urgent" : severity === "warning" ? "Follow up" : "Info";

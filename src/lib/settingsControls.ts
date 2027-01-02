// The System Settings controls that are plain saved choices, described as data, so the phone shows and saves them
// through one screen and one pair of operations. Each definition names the same saved record its website control
// writes; change a website control and its entry here together. Pure: no network or database.

export type FieldKind = "switch" | "number" | "text" | "time" | "lines" | "notes";
export interface ControlField {
  /** Where the answer lives in the saved record, dots between levels. */
  key: string;
  kind: FieldKind;
  label: string;
  help?: string;
  unit?: string;
  min?: number;
  max?: number;
  whole?: boolean;
  maxLength?: number;
  maxItems?: number;
}
export interface ControlSection {
  title: string;
  intro?: string;
  fields: ControlField[];
}
export type Value = boolean | number | string | string[];
export type Values = Record<string, Value>;
export type Stored = Record<string, unknown>;
export type ControlStore = { kind: "setting"; key: string } | { kind: "tv" } | { kind: "loyalty" };

export interface ControlDef {
  id: string;
  title: string;
  intro: string;
  note?: string;
  store: ControlStore;
  defaults: Stored;
  sections(stored: Stored): ControlSection[];
  /** Answers that are not kept under their own key. */
  read?(stored: Stored): Values;
  write?(stored: Stored, changed: Values, who: { email: string; now: string }): Stored;
  /** A rule across several answers; the words to show, or null. */
  check?(values: Values): string | null;
  /** Extra words to read before confirming this change. */
  warn?(before: Values, after: Values): string | null;
}

const isObject = (value: unknown): value is Stored => typeof value === "object" && value !== null && !Array.isArray(value);

export function getPath(source: unknown, path: string): unknown {
  let at: unknown = source;
  for (const part of path.split(".")) {
    if (Array.isArray(at)) at = at[Number(part)];
    else if (isObject(at)) at = at[part];
    else return undefined;
  }
  return at;
}

/** A copy of `source` with one answer replaced; levels that do not exist yet are made. */
export function setPath(source: Stored, path: string, value: unknown): Stored {
  const parts = path.split(".");
  const walk = (at: unknown, index: number): unknown => {
    const part = parts[index]!;
    const next = index === parts.length - 1 ? value : walk(Array.isArray(at) ? at[Number(part)] : isObject(at) ? at[part] : undefined, index + 1);
    if (Array.isArray(at)) return at.map((item, i) => (i === Number(part) ? next : item));
    return { ...(isObject(at) ? at : {}), [part]: next };
  };
  return walk(source, 0) as Stored;
}

const fieldsOf = (sections: ControlSection[]) => sections.flatMap((section) => section.fields);
const hhmm = (hour: unknown, minute: unknown) => `${String(Number(hour) || 0).padStart(2, "0")}:${String(Number(minute) || 0).padStart(2, "0")}`;
const ugx = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** The saved answers for a control, with the control's own defaults where nothing is saved. */
export function readValues(def: ControlDef, stored: Stored): Values {
  const out: Values = {};
  for (const field of fieldsOf(def.sections(stored))) {
    const saved = getPath(stored, field.key) ?? getPath(def.defaults, field.key);
    if (field.kind === "switch") out[field.key] = saved === true;
    else if (field.kind === "number") {
      const n = Number(saved);
      out[field.key] = Number.isFinite(n) ? n : 0;
    } else if (field.kind === "lines" || field.kind === "notes") out[field.key] = Array.isArray(saved) ? saved.map(String) : [];
    else out[field.key] = typeof saved === "string" ? saved : "";
  }
  return { ...out, ...(def.read ? def.read(stored) : {}) };
}

const same = (a: Value | undefined, b: Value | undefined) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((item, i) => item === b[i]) : a === b);

/** The answers that differ from what is saved. */
export function changedValues(before: Values, after: Values): Values {
  const out: Values = {};
  for (const [key, value] of Object.entries(after)) if (key in before && !same(before[key], value)) out[key] = value;
  return out;
}

/** What is wrong with one answer, or null. */
export function valueProblem(field: ControlField, value: Value | undefined): string | null {
  if (field.kind === "switch") return typeof value === "boolean" ? null : `${field.label}: choose on or off.`;
  if (field.kind === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) return `${field.label}: enter a number.`;
    if (field.whole !== false && !Number.isInteger(value)) return `${field.label}: whole numbers only.`;
    const { min, max } = field;
    if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
      if (min !== undefined && max !== undefined) return `${field.label}: enter ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`;
      return min !== undefined ? `${field.label}: enter ${min.toLocaleString("en-US")} or more.` : `${field.label}: enter ${max!.toLocaleString("en-US")} or less.`;
    }
    return null;
  }
  if (field.kind === "time") return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? null : `${field.label}: enter a time like 23:00.`;
  if (field.kind === "text") {
    if (typeof value !== "string" || !value.trim()) return `${field.label}: this cannot be empty.`;
    return value.length > (field.maxLength ?? 200) ? `${field.label}: keep it under ${field.maxLength ?? 200} characters.` : null;
  }
  if (!Array.isArray(value)) return `${field.label}: this could not be read.`;
  if (value.length > (field.maxItems ?? 20)) return `${field.label}: keep it to ${field.maxItems ?? 20}.`;
  for (const item of value) {
    const [first = ""] = item.split("\n");
    if (!first.trim()) return field.kind === "notes" ? `${field.label}: every slide needs a heading.` : `${field.label}: remove the empty line.`;
    if (item.length > (field.maxLength ?? 300)) return `${field.label}: keep each one under ${field.maxLength ?? 300} characters.`;
  }
  return null;
}

/** The first thing wrong with a set of answers about to be saved, or null. */
export function valuesProblem(def: ControlDef, stored: Stored, changed: Values, all: Values): string | null {
  const fields = fieldsOf(def.sections(stored));
  for (const key of Object.keys(changed)) {
    const field = fields.find((item) => item.key === key);
    if (!field) return "This screen is out of date. Pull down to load it again.";
    const problem = valueProblem(field, changed[key]);
    if (problem) return problem;
  }
  return def.check ? def.check(all) : null;
}

/** The saved record with the changed answers written in; everything else in it is left as it was. */
export function writeValues(def: ControlDef, stored: Stored, changed: Values, who: { email: string; now: string }): Stored {
  if (def.write) return def.write(stored, changed, who);
  let next = stored;
  for (const [key, value] of Object.entries(changed)) next = setPath(next, key, value);
  return next;
}

const sw = (key: string, label: string, help?: string): ControlField => ({ key, kind: "switch", label, ...(help ? { help } : {}) });
const num = (key: string, label: string, unit: string, min: number, max: number, help?: string, whole = true): ControlField => ({ key, kind: "number", label, unit, min, max, whole, ...(help ? { help } : {}) });
const fixed = (sections: ControlSection[]) => () => sections;

const TV_SLIDES = [
  ["brand", "Company opening & closing"],
  ["price-table", "Today's price table"],
  ["journey-overview", "Farm to cup overview"],
  ["staff", "Meet our team"],
  ["suppliers", "Top suppliers"],
  ["journey", "Coffee journey chapters"],
] as const;

const validZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const SETTINGS_CONTROLS: ControlDef[] = [
  {
    id: "automation",
    title: "Automatic actions",
    intro: "Switches and limits for what the system does without a person. Amounts above a limit follow normal approval.",
    store: { kind: "setting", key: "automation_controls" },
    defaults: { withdrawal_auto: true, finance_switch: true, meal_auto: true, outlook_ooo: true, withdrawal_limit: 30000, work_days: 3, max_per_day: 1, source_days: 7, meal_limit: 50000, meal_usual_multiplier: 1.5 },
    sections: fixed([
      {
        title: "Automatic mobile money withdrawals",
        intro: "Pays small mobile money withdrawals without approval after the wallet, source of money, work activity, leave and suspension are checked. When off, every withdrawal follows normal Admin and Finance approval.",
        fields: [
          sw("withdrawal_auto", "Pay small withdrawals automatically"),
          num("withdrawal_limit", "Automatic limit", "UGX", 1000, 500000, "Withdrawals up to this amount can be paid automatically. The service charge is not counted."),
          num("work_days", "Must have worked within", "days", 1, 30, "Staff with no sign-in or clock-in in this many days go to normal approval."),
          num("max_per_day", "Automatic withdrawals per person per day", "per day", 1, 5, "Only automatic approvals count."),
          num("source_days", "Check money received in the last", "days", 1, 60, "Money from fellow employees in this period is always rejected; recent points or rewards go to normal approval."),
        ],
      },
      {
        title: "Finance switch for stuck payouts",
        intro: "When a withdrawal payout is refused because the payout account has no money or is not allowed, new withdrawal requests are refused until it is paid; it is sent again once an account has the money and cancelled after 12 hours. Automatic withdrawals go to Yo Payments when GosentePay is short.",
        fields: [
          sw("finance_switch", "Pause new withdrawals while a payout is stuck", "When off, a refused payout waits for Finance and other staff can still ask."),
          { key: "yo_approvers", kind: "lines", label: "Who approves on Yo Payments", help: "One email address per line. Each must be an active administrator; they take turns getting the text. Leave empty for every administrator.", maxItems: 10, maxLength: 120 },
        ],
      },
      {
        title: "Automatic meal plan Finance approval",
        intro: "After Admin approves, the first itemised mobile money meal plan each day is approved and paid by the system. When off, Finance approves every meal plan by hand.",
        fields: [
          sw("meal_auto", "Approve small meal plans automatically"),
          num("meal_limit", "Automatic limit", "UGX", 1000, 500000, "Meal plans up to this amount, including the charge, can be approved automatically."),
          num("meal_usual_multiplier", "Unusual amount check", "times the usual", 1, 5, "Meal plans above this many times the usual amount are left for Finance.", false),
        ],
      },
      {
        title: "Outlook out-of-office on leave approval",
        fields: [sw("outlook_ooo", "Offer an out-of-office reply when approving leave", "When off, the option is hidden.")],
      },
    ]),
    write: (stored, changed, who) => ({ ...stored, ...changed, changed_by: who.email, changed_at: who.now }),
  },
  {
    id: "sunday",
    title: "Sunday withdrawals",
    intro: "Turn withdrawals on or off for Sundays only. Monday to Saturday is never affected by this switch.",
    store: { kind: "setting", key: "sunday_withdrawals" },
    defaults: { enabled: true },
    sections: fixed([{ title: "Sundays", fields: [sw("enabled", "Allow withdrawals on Sundays", "When off, anyone trying to withdraw on a Sunday is blocked.")] }]),
    // The website reads a missing or unreadable choice as allowed.
    read: (stored) => ({ enabled: stored["enabled"] !== false }),
  },
  {
    id: "loyalty-awards",
    title: "Loyalty rewards",
    intro: "Turn loyalty earning and the daily 8 PM payout on or off for all employees. Turning it off is silent.",
    store: { kind: "loyalty" },
    defaults: {},
    sections: fixed([{ title: "Loyalty", fields: [sw("on", "Loyalty rewards are on")] }]),
    read: (stored) => ({ on: stored["suspended"] !== true && stored["mode"] !== "off" && Object.keys(stored).length > 0 }),
    warn: (before, after) => (before["on"] === false && after["on"] === true ? "Turning loyalty on sends every active employee an email and a text, including any earnings held back while it was off." : null),
  },
  {
    id: "overdraft",
    title: "Overdraft usage rules",
    intro: "What employees may do with their overdraft. Turning a rule off pauses that use; wallet balances are not affected.",
    note: "Only the rule for sending money to fellow employees is enforced today. The other three are saved for later and do not block anything yet.",
    store: { kind: "setting", key: "overdraft_usage_rules" },
    defaults: { allow_wallet_transfer: false, allow_mobile_money: true, allow_withdrawal: true, allow_loan_repayment: true },
    sections: fixed([
      {
        title: "Overdraft may be used for",
        fields: [
          sw("allow_wallet_transfer", "Sending money to fellow employees", "When off, staff can still send from their own wallet balance."),
          sw("allow_withdrawal", "Withdrawals to their own number"),
          sw("allow_mobile_money", "Mobile money to other numbers"),
          sw("allow_loan_repayment", "Loan repayments", "When off, monthly loan recovery uses only real wallet balance."),
        ],
      },
    ]),
  },
  {
    id: "loans",
    title: "Loan policy",
    intro: "The most the Employee Business Loan may award. The evaluation still decides the final amount from guarantor capacity, repayment history and risk.",
    store: { kind: "setting", key: "loan_product_limits" },
    defaults: { business_max: 15_000_000, business_floor: 2_000_000, high_value_threshold: 5_000_000, high_value_coverage: 1 },
    sections: fixed([
      {
        title: "Employee Business Loan",
        fields: [
          num("business_max", "Maximum business loan", "UGX", 100_000, 500_000_000, "Absolute ceiling. Evaluation may award less."),
          num("business_floor", "Base entitlement floor", "UGX", 0, 500_000_000, "Only granted when both guarantors are fully clean."),
          num("high_value_threshold", "High-value threshold", "UGX", 0, 500_000_000, "Above this, stricter security rules apply."),
          num("high_value_coverage", "Required guarantor cover", "times the loan", 0.1, 10, "Combined guarantor capacity must cover the loan this many times.", false),
        ],
      },
    ]),
    check: (v) => {
      const max = Number(v["business_max"]);
      if (Number(v["business_floor"]) > max) return "The base entitlement floor cannot be above the maximum business loan.";
      return Number(v["high_value_threshold"]) > max ? "The high-value threshold cannot be above the maximum business loan." : null;
    },
  },
  {
    id: "reminders",
    title: "Report reminders",
    intro: "Automatic reminder texts to staff about daily reports. Turning one off stops those texts for everyone.",
    store: { kind: "setting", key: "report_reminders" },
    defaults: { daily_report_reminder: true, morning_report_reminder: true, analyst_report_reminder: true },
    sections: fixed([
      {
        title: "Reminders",
        fields: [
          sw("daily_report_reminder", "Evening report reminder", "6 to 7 PM, to staff who have not sent their daily report."),
          sw("morning_report_reminder", "Morning missed report reminder", "7 to 10 AM, to staff who missed yesterday's report."),
          sw("analyst_report_reminder", "Analyst market report reminder", "After 7 PM, to data analysts to create the daily market report."),
        ],
      },
    ]),
  },
  {
    id: "downtime",
    title: "Scheduled downtime",
    intro: "Takes the system offline every day during a fixed window. Staff see the maintenance page and are signed out.",
    store: { kind: "setting", key: "scheduled_downtime" },
    defaults: { enabled: false, start_hour: 23, start_minute: 0, end_hour: 6, end_minute: 0, timezone: "Africa/Kampala", reason: "Nightly system maintenance" },
    sections: fixed([
      {
        title: "Daily window",
        fields: [
          sw("enabled", "Go offline every day in this window"),
          { key: "start", kind: "time", label: "Start time", help: "24-hour time, like 23:00." },
          { key: "end", kind: "time", label: "End time", help: "24-hour time, like 06:00." },
          { key: "timezone", kind: "text", label: "Time zone", help: "For example Africa/Kampala.", maxLength: 60 },
          { key: "reason", kind: "text", label: "Message shown to staff", maxLength: 200 },
        ],
      },
    ]),
    read: (stored) => ({
      start: hhmm(stored["start_hour"] ?? 23, stored["start_minute"]),
      end: hhmm(stored["end_hour"] ?? 6, stored["end_minute"]),
    }),
    write: (stored, changed) => {
      const next: Stored = { ...stored };
      for (const [key, value] of Object.entries(changed)) {
        if (key === "start" || key === "end") {
          const [hour, minute] = String(value).split(":");
          next[`${key}_hour`] = Number(hour);
          next[`${key}_minute`] = Number(minute);
        } else next[key] = typeof value === "string" ? value.trim() : value;
      }
      return next;
    },
    check: (v) => {
      if (!validZone(String(v["timezone"]).trim())) return "That time zone is not known. Use a name like Africa/Kampala.";
      return v["start"] === v["end"] ? "The start and end times cannot be the same." : null;
    },
    warn: (before, after) => (before["enabled"] === false && after["enabled"] === true ? `Everyone is signed out and the system stays closed every day from ${String(after["start"])} to ${String(after["end"])}.` : null),
  },
  {
    id: "providers",
    title: "Payment providers",
    intro: "Which mobile money services pay withdrawals, their limits and the fees recorded for them. Changes apply to the next payment.",
    store: { kind: "setting", key: "provider_settings" },
    defaults: {
      yo: { enabled: true, min_amount: 50000, max_amount: 5000000, service_fee: 0, require_admin_approval: true },
      gosente: {
        enabled: true,
        min_amount: 500,
        routing_threshold: 50000,
        max_amount: 1000000,
        require_admin_approval: true,
        fee_tiers: [
          { up_to: 500, fee: 0 },
          { up_to: 60000, fee: 1600 },
          { up_to: 500000, fee: 2200 },
          { up_to: 1000000, fee: 2500 },
          { up_to: 9007199254740991, fee: 2900 },
        ],
      },
      sms: { yoola_enabled: true, infobip_fallback: true, bulksms_premium: true, dedup_window_seconds: 90 },
    },
    sections: (stored) => {
      const saved = getPath(stored, "gosente.fee_tiers");
      const tiers = (Array.isArray(saved) && saved.length ? saved : [{ up_to: 500 }, { up_to: 60000 }, { up_to: 500000 }, { up_to: 1000000 }, { up_to: 9007199254740991 }]) as { up_to?: unknown }[];
      return [
        {
          title: "GosentePay",
          intro: "Pays the smaller withdrawals.",
          fields: [
            sw("gosente.enabled", "GosentePay is on", "When off, all withdrawals go to Yo Payments."),
            sw("gosente.require_admin_approval", "Require admin approval", "Payouts wait for an administrator before money leaves."),
            num("gosente.routing_threshold", "Routing threshold", "UGX", 0, 100_000_000, "Amounts at or above this go to Yo Payments."),
            num("gosente.min_amount", "Minimum amount", "UGX", 0, 100_000_000),
            num("gosente.max_amount", "Maximum amount", "UGX", 0, 100_000_000),
          ],
        },
        {
          title: "GosentePay fees",
          intro: "The fee for amounts up to each limit. Adding or removing a limit is done on the website.",
          fields: tiers.map((tier, index) => {
            const upTo = Number(tier.up_to);
            return num(`gosente.fee_tiers.${index}.fee`, upTo >= 9_000_000_000 ? "Fee above the last limit" : `Fee up to ${ugx(upTo)}`, "UGX", 0, 1_000_000);
          }),
        },
        {
          title: "Yo Payments",
          intro: "Pays the larger withdrawals, at or above the routing threshold.",
          fields: [
            sw("yo.enabled", "Yo Payments is on", "When off, large withdrawals are rejected."),
            sw("yo.require_admin_approval", "Require admin authorization", "Payouts wait until approved."),
            num("yo.min_amount", "Minimum amount", "UGX", 0, 100_000_000),
            num("yo.max_amount", "Maximum amount", "UGX", 0, 100_000_000),
            num("yo.service_fee", "Service fee", "UGX", 0, 1_000_000, "Flat fee per payout. 0 means free."),
          ],
        },
        {
          title: "Text messages",
          fields: [
            sw("sms.yoola_enabled", "YoolaSMS (main)", "Main service for system texts."),
            sw("sms.infobip_fallback", "Infobip backup", "Tries Infobip when YoolaSMS fails."),
            sw("sms.bulksms_premium", "BulkSMS for money texts", "Uses BulkSMS for money messages and company announcements only."),
            num("sms.dedup_window_seconds", "Ignore an identical text sent again within", "seconds", 0, 3600),
          ],
        },
      ];
    },
    check: (v) => {
      if (Number(v["gosente.min_amount"]) > Number(v["gosente.max_amount"])) return "GosentePay: the minimum amount cannot be above the maximum.";
      return Number(v["yo.min_amount"]) > Number(v["yo.max_amount"]) ? "Yo Payments: the minimum amount cannot be above the maximum." : null;
    },
    warn: (before, after) =>
      (before["gosente.enabled"] === true && after["gosente.enabled"] === false) || (before["yo.enabled"] === true && after["yo.enabled"] === false) ? "Turning a payment service off changes where the next withdrawals are paid from, or rejects them." : null,
  },
  {
    id: "security",
    title: "Security policy",
    intro: "Sign-in and session rules for everyone. Trusted devices, fingerprints and allowed networks are managed on the website.",
    store: { kind: "setting", key: "security_settings" },
    defaults: {
      session_inactivity_minutes: 30,
      tv_mode_inactivity_minutes: 5,
      require_new_device_verification: true,
      require_otp_for_withdrawals: true,
      require_biometric_first_login: true,
      enforce_network_whitelist: false,
      block_disabled_accounts: true,
      max_failed_login_attempts: 5,
      password_min_length: 8,
    },
    sections: fixed([
      {
        title: "Sessions",
        fields: [
          num("session_inactivity_minutes", "Sign out after no activity for", "minutes", 1, 720),
          num("tv_mode_inactivity_minutes", "Switch to the TV display after", "minutes", 1, 720),
        ],
      },
      {
        title: "Sign-in",
        fields: [
          sw("require_new_device_verification", "Verify new devices"),
          sw("require_biometric_first_login", "Ask for fingerprint set-up at first sign-in"),
          sw("block_disabled_accounts", "Block disabled accounts"),
          sw("enforce_network_whitelist", "Allow sign-in from listed networks only", "The list of networks is kept on the website."),
          num("max_failed_login_attempts", "Wrong passwords allowed", "tries", 1, 20),
          num("password_min_length", "Shortest password", "characters", 6, 64),
        ],
      },
      { title: "Money", fields: [sw("require_otp_for_withdrawals", "Ask for a code on withdrawals")] },
    ]),
    warn: (before, after) => (before["enforce_network_whitelist"] === false && after["enforce_network_whitelist"] === true ? "Staff on a network that is not on the list will not be able to sign in. Check the list on the website first." : null),
  },
  {
    id: "display-tv",
    title: "TV display screen",
    intro: "What the reception TV shows and how fast it moves. The TV picks changes up within a minute.",
    store: { kind: "tv" },
    defaults: { speed: 1.5, ticker_items: [], custom_slides: [], hidden_slides: [] },
    sections: fixed([
      { title: "Speed", fields: [num("speed", "Slide speed", "times normal", 0.5, 4, "Higher is faster. At 1.5 a 16-second slide shows for about 11 seconds.", false)] },
      { title: "Slides to show", fields: TV_SLIDES.map(([id, label]) => sw(`show.${id}`, label)) },
      { title: "Announcement slides", fields: [{ key: "custom_slides", kind: "notes", label: "Announcement slides", help: "Each slide has a heading and a message.", maxItems: 12, maxLength: 600 }] },
      { title: "Scrolling words at the bottom", fields: [{ key: "ticker_items", kind: "lines", label: "Scrolling words", help: "For example: We buy coffee every day from 8 AM.", maxItems: 20, maxLength: 160 }] },
    ]),
    read: (stored) => {
      const hidden = Array.isArray(stored["hidden_slides"]) ? stored["hidden_slides"].map(String) : [];
      const slides = Array.isArray(stored["custom_slides"]) ? (stored["custom_slides"] as { title?: unknown; body?: unknown }[]) : [];
      return {
        ...Object.fromEntries(TV_SLIDES.map(([id]) => [`show.${id}`, !hidden.includes(id)])),
        custom_slides: slides.map((slide) => `${String(slide.title ?? "").replace(/\n/g, " ")}\n${String(slide.body ?? "")}`),
      };
    },
    write: (stored, changed) => {
      const next: Stored = { ...stored };
      let hidden = Array.isArray(stored["hidden_slides"]) ? stored["hidden_slides"].map(String) : [];
      for (const [key, value] of Object.entries(changed)) {
        if (key.startsWith("show.")) {
          const id = key.slice(5);
          hidden = value === true ? hidden.filter((item) => item !== id) : hidden.includes(id) ? hidden : [...hidden, id];
        } else if (key === "custom_slides") {
          next[key] = (value as string[]).map((item) => {
            const at = item.indexOf("\n");
            return { title: (at < 0 ? item : item.slice(0, at)).trim(), body: at < 0 ? "" : item.slice(at + 1).trim() };
          });
        } else if (key === "ticker_items") next[key] = (value as string[]).map((item) => item.trim());
        else next[key] = value;
      }
      next["hidden_slides"] = hidden;
      return next;
    },
  },
];

export const settingsControl = (id: string) => SETTINGS_CONTROLS.find((def) => def.id === id) ?? null;

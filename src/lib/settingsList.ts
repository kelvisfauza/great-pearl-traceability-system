// The System Settings controls as plain data, so the phone's server can list them without loading the website's
// screens. src/components/admin/settingsCatalog.ts adds the icon and the control to each; a test keeps the two in step.
export const SETTINGS_CATEGORIES = [
  { id: "people", label: "People & access" },
  { id: "money", label: "Money & loans" },
  { id: "messages", label: "Messages & reminders" },
  { id: "operations", label: "Business operations" },
  { id: "security", label: "Security & history" },
  { id: "maintenance", label: "Maintenance & backup" },
] as const;

export interface SettingsEntry {
  id: string;
  category: (typeof SETTINGS_CATEGORIES)[number]["id"];
  title: string;
  keywords: string;
  /** A page of its own; without it the control opens inside System Settings. */
  path?: string;
  advanced?: boolean;
}

export const SETTINGS_LIST: SettingsEntry[] = [
  { id: "problem-resolution", category: "maintenance", title: "Problems & safe recovery", keywords: "error report escalate resolve retry code support troubleshoot connection red flags" },
  { id: "permissions", category: "people", title: "Staff permissions", keywords: "department modules access rights" },
  { id: "accounts", category: "people", title: "Enable or disable accounts", keywords: "block login staff active" },
  { id: "suspensions", category: "people", title: "Employee suspensions", keywords: "forced leave suspended" },
  { id: "roles", category: "people", title: "Staff roles", keywords: "assign administrator finance manager" },
  { id: "permission-approvals", category: "people", title: "Permission change approvals", keywords: "review access requests" },
  { id: "grn-role", category: "people", title: "GRN input access", keywords: "receipt finance role" },
  { id: "users", category: "people", title: "User permissions directory", keywords: "list employees rights" },
  { id: "overview", category: "people", title: "Permission overview", keywords: "summary access roles" },
  { id: "quick-permission", category: "people", title: "Quick permission assignment", keywords: "grant access staff" },
  { id: "automation", category: "money", title: "Automatic actions on/off", keywords: "auto approval withdrawal meal plan outlook out of office leave microsoft 365 treasury instant" },
  { id: "message-checks", category: "messages", title: "Message checks (repeats & AI review)", keywords: "sms bulk yoola duplicate repeat ai evaluation cost" },
  { id: "providers", category: "money", title: "Payment providers", keywords: "yo gosentepay mobile money routing" },
  { id: "wallet-ops", category: "money", title: "Wallet operations", keywords: "credit debit adjustment balance" },
  { id: "wallet-freeze", category: "money", title: "Freeze or unfreeze wallets", keywords: "withdrawals blocked frozen" },
  { id: "sunday", category: "money", title: "Sunday withdrawal settings", keywords: "weekend withdrawals" },
  { id: "loyalty-awards", category: "money", title: "Loyalty awards on/off", keywords: "loyalty rewards pause resume points" },
  { id: "overdraft", category: "money", title: "Overdraft usage rules", keywords: "borrowing balance penalty" },
  { id: "loans", category: "money", title: "Loan policy", keywords: "business facility limits guarantor security" },
  { id: "treasury", category: "money", title: "Treasury accounts", keywords: "funding bank reconciliation deposits", path: "/admin/treasury" },
  { id: "payouts", category: "money", title: "Payout status", keywords: "failed pending released payments", path: "/admin/payout-status" },
  { id: "budget", category: "money", title: "Budget management", keywords: "allocation budget withdrawal", path: "/admin/budget-management" },
  { id: "messaging", category: "messages", title: "Messaging providers & tests", keywords: "sms bulksms email test messages" },
  { id: "reminders", category: "messages", title: "Report reminders", keywords: "daily morning analyst reports notifications" },
  { id: "staff-notices", category: "messages", title: "Staff notices", keywords: "standard notice text sms airtime sent lunch meeting office closed holiday maintenance chosen staff department" },
  { id: "communications", category: "messages", title: "Staff communications", keywords: "send announcements email sms", path: "/communications" },
  { id: "payroll", category: "operations", title: "Payroll & staff payments", keywords: "salary nssf paye statutory", path: "/v2/hr/payroll" },
  { id: "hr", category: "operations", title: "Staff records & withdrawal limits", keywords: "human resources employee daily transaction limits allowances", path: "/v2/hr" },
  { id: "quality", category: "operations", title: "Coffee quality & pricing", keywords: "prices moisture defects assessments postings", path: "/quality-control" },
  { id: "suppliers", category: "operations", title: "Supplier records", keywords: "names phone bank accounts", path: "/suppliers" },
  { id: "seasonal-greeting", category: "operations", title: "Seasonal greeting", keywords: "christmas new year holiday sign-in login greeting fireworks snow celebration dates" },
  { id: "display-tv", category: "operations", title: "TV display screen", keywords: "display tv slides speed ticker words announcements" },
  { id: "forms", category: "operations", title: "Company forms & expenses", keywords: "paper templates print meal plans agent banking", path: "/expenses" },
  { id: "approvals", category: "operations", title: "Admin approvals", keywords: "loans requests meal plans review", path: "/approvals" },
  { id: "security", category: "security", title: "Security policy", keywords: "login devices authentication sessions" },
  { id: "audit", category: "security", title: "Audit history", keywords: "changes logs actions employee" },
  { id: "deletions", category: "security", title: "Deletion requests", keywords: "remove records review" },
  { id: "super-admin", category: "security", title: "Super administrator setup", keywords: "privileged account create", advanced: true },
  { id: "maintenance", category: "maintenance", title: "Maintenance mode", keywords: "pause system availability" },
  { id: "downtime", category: "maintenance", title: "Scheduled downtime", keywords: "maintenance schedule" },
  { id: "backup", category: "maintenance", title: "Backups", keywords: "recovery restore export" },
  { id: "archive", category: "maintenance", title: "Data archives", keywords: "old history archive" },
  { id: "cleanup", category: "maintenance", title: "Database cleanup", keywords: "delete old data", advanced: true },
  { id: "migration", category: "maintenance", title: "Legacy data migration", keywords: "firebase import migration", advanced: true },
  { id: "supplier-codes", category: "maintenance", title: "Supplier code migration", keywords: "supplier sequential numbers", advanced: true },
  { id: "batch-numbers", category: "maintenance", title: "Batch number migration", keywords: "inventory numbering format", advanced: true },
];

/** Where a control opens on the website. */
export const settingsPath = (entry: Pick<SettingsEntry, "id" | "path">) => entry.path ?? `/admin/system-settings?tool=${entry.id}`;

/** The controls grouped as the website groups them; the rarely needed, risky ones are left to the website. */
export function settingsSections(entries: readonly SettingsEntry[] = SETTINGS_LIST) {
  return SETTINGS_CATEGORIES.map((category) => ({
    title: category.label,
    items: entries.filter((entry) => entry.category === category.id && !entry.advanced),
  })).filter((section) => section.items.length > 0);
}

// The department menu the phone app shows. It mirrors the website's phone menu (MobileNavigation):
// the same entries, the same permission keys and the same admin-only and trainee rules.
import { isTraineeRole, isTraineeRouteAllowed } from "./trainee";

interface MenuEntry {
  name: string;
  path: string;
  permission?: string;
  requiresAdmin?: boolean;
  children?: { name: string; path: string; requiresAdmin?: boolean }[];
}

const MENU: { title: string; items: MenuEntry[] }[] = [
  {
    title: "Operations",
    items: [
      { name: "Dashboard", path: "/", permission: "Reports" },
      { name: "My Vault", path: "/vault" },
      { name: "Quality Control", path: "/quality-control", permission: "Quality Control" },
      { name: "Store Management", path: "/store", permission: "Store Management" },
      { name: "Sampling Orders", path: "/quality-control?tab=sampling-orders", permission: "Store Management" },
      { name: "EUDR Documentation", path: "/eudr-documentation", permission: "EUDR Documentation" },
      { name: "Milling", path: "/milling", permission: "Milling" },
      {
        name: "Procurement",
        path: "/procurement",
        permission: "Procurement",
        children: [
          { name: "Procurement Review", path: "/procurement-review" },
          { name: "Payment Tracker", path: "/payment-tracker" },
        ],
      },
      { name: "Inventory", path: "/inventory", permission: "Inventory" },
      { name: "Field Operations", path: "/field-operations", permission: "Field Operations" },
    ],
  },
  {
    title: "Management",
    items: [
      { name: "Approvals", path: "/approvals", requiresAdmin: true },
      { name: "Treasury Pool", path: "/admin/treasury", requiresAdmin: true },
      { name: "Contact Chats", path: "/admin/contact-chats", requiresAdmin: true },
      { name: "Suppliers", path: "/suppliers" },
      { name: "Sales & Marketing", path: "/sales-marketing", permission: "Sales Marketing" },
      { name: "Finance", path: "/finance", permission: "Finance" },
      { name: "Lunch Allowances", path: "/admin/lunch-allowances", permission: "Finance" },
      { name: "Company Forms", path: "/my-expenses" },
      { name: "Apply for Leave", path: "/apply-leave" },
      { name: "Quick Loans", path: "/quick-loans", requiresAdmin: true },
      {
        name: "Human Resources",
        path: "/human-resources",
        permission: "Human Resources",
        children: [{ name: "Leave Requests", path: "/admin/leave-requests", requiresAdmin: true }],
      },
      {
        name: "Trade",
        path: "/data-analyst",
        permission: "Data Analysis",
        children: [{ name: "Coffee Bookings", path: "/coffee-bookings", requiresAdmin: true }],
      },
      { name: "IT Department", path: "/it-department", permission: "IT Management" },
    ],
  },
  {
    title: "System",
    items: [
      { name: "My Daily Reports", path: "/user-daily-reports" },
      { name: "Work Tasks", path: "/work-tasks" },
      { name: "Christmas Gifts", path: "/christmas-gifts" },
      {
        name: "Reports",
        path: "/reports",
        permission: "Reports",
        children: [{ name: "Excel Reports", path: "/admin/excel-reports", requiresAdmin: true }],
      },
      { name: "Operational Reports", path: "/operational-reports", permission: "Operational Reports" },
      { name: "Settings", path: "/settings" },
      { name: "Logistics", path: "/logistics", permission: "Logistics" },
    ],
  },
  {
    title: "Admin",
    items: [
      { name: "Excel Work Rewards", path: "/excel-loyalty", requiresAdmin: true },
      { name: "Budget Wallet", path: "/budget-wallet" },
      { name: "Budget Management", path: "/admin/budget-management", requiresAdmin: true },
    ],
  },
];

export interface MenuStaff {
  role: string | null | undefined;
  permissions: string[] | null | undefined;
}

/** The website's module-level permission check: the module itself, any "Module:action", or "*". */
export function hasModulePermission(permissions: string[] | null | undefined, permission: string): boolean {
  const list = permissions ?? [];
  if (list.includes("*")) return true;
  if (permission.includes(":")) return list.includes(permission);
  return list.includes(permission) || list.some((p) => p.startsWith(`${permission}:`));
}

export interface StaffMenuSection {
  title: string;
  items: { name: string; path: string }[];
}

/** The departments this person may open, in the website's order. Sub-pages follow their department. */
export function staffMenu(staff: MenuStaff): StaffMenuSection[] {
  const admin = staff.role === "Super Admin" || staff.role === "Administrator";
  const trainee = isTraineeRole(staff.role);

  return MENU.map((section) => ({
    title: section.title,
    items: section.items
      .filter((item) => {
        if (trainee) return !item.requiresAdmin && isTraineeRouteAllowed(item.path);
        if (item.requiresAdmin && !admin) return false;
        if (!item.permission || admin) return true;
        return hasModulePermission(staff.permissions, item.permission);
      })
      .flatMap((item) => [
        { name: item.name, path: item.path },
        ...(item.children ?? [])
          .filter((child) =>
            trainee
              ? !child.requiresAdmin && isTraineeRouteAllowed(child.path) && child.path !== "/procurement-review"
              : !child.requiresAdmin || admin,
          )
          .map((child) => ({ name: child.name, path: child.path })),
      ]),
  })).filter((section) => section.items.length > 0);
}

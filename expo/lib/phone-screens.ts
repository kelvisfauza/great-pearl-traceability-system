// Website pages that have a phone-made screen, by the website's own path: the Departments menu opens them, and the
// universal search sends a found record to the screen its page has here.
export const PHONE_SCREENS: Record<
  string,
  | "/dashboard"
  | "/lunch"
  | "/per-diem"
  | "/sales"
  | "/sampling-orders"
  | "/approvals"
  | "/store"
  | "/quality"
  | "/inventory"
  | "/procurement"
  | "/procurement-review"
  | "/payment-tracker"
  | "/milling"
  | "/eudr"
  | "/vault"
  | "/suppliers"
  | "/leave"
  | "/treasury"
  | "/trade"
  | "/it"
  | "/settings"
  | "/christmas-gifts"
  | "/loan-tracker"
  | "/hr"
> = {
  "/": "/dashboard",
  "/sales-marketing": "/sales",
  "/store": "/store",
  "/quality-control?tab=sampling-orders": "/sampling-orders",
  "/approvals": "/approvals",
  "/quality-control": "/quality",
  "/inventory": "/inventory",
  "/procurement": "/procurement",
  "/procurement-review": "/procurement-review",
  "/payment-tracker": "/payment-tracker",
  "/milling": "/milling",
  "/eudr-documentation": "/eudr",
  "/vault": "/vault",
  "/suppliers": "/suppliers",
  "/apply-leave": "/leave",
  "/admin/treasury": "/treasury",
  "/data-analyst": "/trade",
  "/it-department": "/it",
  "/settings": "/settings",
  "/human-resources": "/hr",
  "/christmas-gifts": "/christmas-gifts",
  "/admin/lunch-allowances": "/lunch",
  "/my-expenses": "/per-diem",
  "/quick-loans": "/loan-tracker",
};

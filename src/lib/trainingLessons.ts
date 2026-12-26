// The guided lessons a new staff member gets once an administrator approves their details: a few for everyone,
// then one for each tool their account may open. `screen` is the phone screen "Try it" opens; `page` the website's.
export interface Lesson {
  id: string;
  title: string;
  steps: string[];
  screen: string | null;
  page: string | null;
  // The permission that gives the tool; null for lessons everyone gets.
  permission: string | null;
  adminOnly?: boolean;
}

export const LESSONS: Lesson[] = [
  { id: "home", title: "Your home screen", permission: null, screen: null, page: "/", steps: ["Home shows your requests in progress and anything waiting for you.", "The bell holds your notifications. Read them every morning.", "Use Search to find a supplier, a delivery or a payment by name or number."] },
  { id: "vault", title: "My Vault and your wallet", permission: null, screen: "/vault", page: "/vault", steps: ["Open My Vault and create your own 6-digit PIN. Never share it.", "Your balance is free to view. The app shows your last 3 transactions.", "Withdraw sends a request for approval; follow it under My withdrawals.", "For a full list, download a statement: UGX 500 per page."] },
  { id: "messages", title: "Messages and calls", permission: null, screen: "/messages", page: "/messages", steps: ["Chat with colleagues and send photos, documents and voice notes.", "Allow notifications so calls and messages reach you when the app is closed.", "Keep work matters in the system so there is a record."] },
  { id: "leave", title: "Asking for leave", permission: null, screen: "/leave", page: "/apply-leave", steps: ["Choose the dates and give a reason.", "Your request goes for approval; you are told the answer.", "Ask early. Leave is not approved after the fact."] },
  { id: "account", title: "Your account and password", permission: null, screen: "/settings", page: "/settings", steps: ["Change the password you were given to one only you know.", "Keep your phone number current: codes and payments use it.", "Forgot your password? Reset it from the sign-in screen; an administrator approves the new one."] },
  { id: "store", title: "Store: receiving coffee", permission: "Store Management", screen: "/store", page: "/store", steps: ["Record every delivery when it arrives: supplier, kilograms, bags and coffee type.", "Answer the sample question; Quality collects samples from Store.", "Never record the same delivery twice. Check the list first."] },
  { id: "quality", title: "Quality: assessing deliveries", permission: "Quality Control", screen: "/quality", page: "/quality-control", steps: ["Deliveries waiting for assessment are listed oldest first.", "Enter moisture, defects and outturn exactly as measured; the system works out the price.", "Lots outside the limits are rejected by the system, not by choice."] },
  { id: "inventory", title: "Inventory: coffee in stock", permission: "Inventory", screen: "/inventory", page: "/inventory", steps: ["See kilograms in stock by coffee type and by batch.", "Open a batch to see its deliveries and sales.", "Report a figure that looks wrong; do not correct stock yourself."] },
  { id: "procurement", title: "Procurement: suppliers and follow-ups", permission: "Procurement", screen: "/procurement", page: "/procurement", steps: ["The Action Center lists suppliers to follow up.", "File your daily report before you leave.", "Money requests are cleared in Procurement Review before Admin sees them."] },
  { id: "finance", title: "Finance: payments", permission: "Finance", screen: "/payment-tracker", page: "/finance", steps: ["Pay only what has been approved; approvals are finished on the phone.", "If a payment's result is not clear, never pay again: check its status first.", "Every payment is recorded with your name."] },
  { id: "sales", title: "Sales: recording a sale", permission: "Sales Marketing", screen: "/sales", page: "/sales-marketing", steps: ["Record each sale with its customer, kilograms and price.", "Stock is taken from batches automatically.", "Attach the sale documents by scanning them in the app."] },
  { id: "eudr", title: "EUDR: documents and dispatch", permission: "EUDR Documentation", screen: "/eudr", page: "/eudr-documentation", steps: ["Each batch needs its traceability documents before sale.", "Record a dispatch with truck, driver, seals and weights.", "Scan signed documents onto the record they belong to."] },
  { id: "milling", title: "Milling: hulling records", permission: "Milling", screen: "/milling", page: "/milling", steps: ["Record each hulling job with kilograms and the amount paid.", "Record payments from customers who owe.", "The charge is worked out by the system."] },
  { id: "trade", title: "Trade: daily buying prices", permission: "Data Analysis", screen: "/trade", page: "/data-analyst", steps: ["Set the day's buying prices and send them for approval.", "An administrator approves before suppliers are told.", "After 7 PM the prices you set are for tomorrow."] },
  { id: "hr", title: "Human Resources", permission: "Human Resources", screen: "/hr", page: "/human-resources", steps: ["Create sign-in details for accepted applicants; they are emailed to the person.", "New staff fill in their details at first sign-in, then an administrator approves.", "Keep staff records and contracts up to date."] },
  { id: "it", title: "IT Department", permission: "IT Management", screen: "/it", page: "/it-department", steps: ["See who is online and review errors.", "Report anything unusual to an administrator at once."] },
  { id: "reports", title: "Dashboard and reports", permission: "Reports", screen: "/dashboard", page: "/", steps: ["The Dashboard shows today's purchases and buying prices.", "Compare today with yesterday and this month with last."] },
  { id: "approvals", title: "Approving requests", permission: null, adminOnly: true, screen: "/approvals", page: "/approvals", steps: ["Requests wait under Approvals; money is approved and released on the phone.", "Never approve your own request.", "Give a reason whenever you reject."] },
];

/** The lessons for one person: everyone's, then those for the tools their account may open. */
export function lessonsFor(who: { permissions: string[]; isAdmin: boolean }): Lesson[] {
  return LESSONS.filter((lesson) => (lesson.adminOnly ? who.isAdmin : lesson.permission === null || who.isAdmin || who.permissions.includes(lesson.permission)));
}

export const trainingDone = (lessons: Lesson[], done: string[]) => lessons.every((lesson) => done.includes(lesson.id));

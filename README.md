# Great Agro Coffee

Great Agro Coffee is a member of **Hello YEDA COFFEE COMPANY LIMITED**. This application supports coffee traceability and daily business operations: receiving coffee, recording quality assessments, managing suppliers and contracts, approving payments, tracking treasury movements, and administering employees and payroll.

The repository contains the React web application, Supabase database migrations and Edge Functions, and a Capacitor Android project. Existing department screens coexist with V2 and V3 routes; access is controlled by authentication, roles, module permissions, and server-side checks.

## Main modules

| Module | Responsibilities | Example entry point |
| --- | --- | --- |
| Store | Coffee receipts, sampling orders, stock verification, damaged bags, reconciliation, clearance forms and delivery notes | `/v2/store` |
| Quality | Batch assessments, sampling, approvals, re-evaluation, analysis documents, daily prices and quality reports | `/v2/quality` |
| Procurement | Supplier records, orders, bookings, buyer/supplier contracts, quotations, pricing analysis, meal plans and clearance confirmations | `/v2/procurement` |
| Finance | Pending payments, individual salary wallet releases, provider payments, receipts, payment history, advances and reconciliation | `/v2/finance` |
| Treasury | Named accounts, transaction history, mobile-money deposits, loans, staff wallets, investments and reconciliation | `/admin/treasury` |
| HR / Payroll | Employee administration, attendance, leave, salary advances, payroll previews, statutory deductions and payroll reports; approved payroll goes to Finance for individual release | `/v2/hr/payroll` |
| Admin | Approval queues, system settings, access management, audit/integrity tools and Microsoft 365 staff/device administration | `/v2/admin` |

Additional areas include inventory, sales, EUDR documentation, milling and business reports. Route definitions and access guards live in `src/App.tsx`; not every signed-in employee can access every module.

## Technology stack

- **Web:** React 18, TypeScript 5, Vite 5 with the React SWC plugin, and React Router 6.
- **Interface:** Tailwind CSS 3, shadcn/ui and Radix UI, Lucide icons, and Recharts.
- **Data and forms:** Supabase JavaScript client, TanStack React Query, React Hook Form and Zod.
- **Backend:** Supabase PostgreSQL, Auth, Storage, database routines/RLS, and Deno Edge Functions under `supabase/functions/`.
- **Offline support:** Dexie/IndexedDB caching and a queued synchronization layer under `src/lib/offline/`.
- **Documents:** jsPDF, jsPDF-AutoTable, pdf-lib, DOCX, spreadsheet and QR-code libraries.
- **Mobile:** Capacitor 8 with a checked-in Android project.

Firebase dependencies and compatibility files remain in the repository. Do not assume older architecture documentation describes the current data path of every screen; inspect the relevant client, hook, function and migration before changing it.

## Local setup

### Prerequisites

- Node.js and npm for the web application.
- Bun to run the TypeScript tests shown below; the repository includes `bun.lock`.
- Deno for Edge Function unit tests.
- Android Studio and the SDK/JDK required by Capacitor 8 when building Android.

### Start the web application

```sh
git clone <repository-url>
cd <repository-directory>
npm install
npm run dev
```

Vite serves the application at **http://localhost:8080** and uses `@` as an alias for `src/`.

**Backend configuration:** `src/integrations/supabase/client.ts` currently initializes the browser client from source-defined Supabase configuration; simply adding `VITE_SUPABASE_*` variables does not redirect that client. Local development still connects to that configured backend unless the client is deliberately changed for a separate development environment. Use an authorized test account and a dedicated test backend for write operations: starting Vite does not create an isolated database or disable payments, notifications, or other live actions.

Keep private provider credentials and service-role credentials in the backend's secret configuration, never in browser code or committed files. This README intentionally contains no keys or credential values.

### Web commands

```sh
npm run lint       # ESLint
npm run build      # Production web assets in dist/
npm run build:dev  # Build using Vite's development mode
npm run preview    # Serve built assets locally
```

A frontend build does not apply database migrations or deploy Edge Functions.

## Tests

There is currently **no `npm test` script**. Tests use Node's `node:test` API in TypeScript and Deno's test API for Edge Function rules.

Run selected local rule tests with Bun:

```sh
bun test src/lib/loanRates.test.ts src/lib/withdrawalServiceCharge.test.ts
```

Run a selected Edge Function rule suite with Deno:

```sh
deno test supabase/functions/daily-finance-report/report_test.ts
```

Deno may download the suite's imported dependencies on the first run. Select tests appropriate to the change rather than blindly running every file: some suites inspect source files or need extra permissions, and `*.integration.test.ts` suites call a configured Supabase endpoint. For example, the Store dispatch integration suite reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the test process environment; these are test inputs, not overrides for the browser client.

SQL regression scripts are in `supabase/tests/`. Inspect their setup, transaction boundaries and cleanup before running them, and use only an explicitly authorized test database. They are not part of the web build or the local rule-test commands above.

## Android build

Capacitor uses the application name **Great Agro Coffee**, app ID `com.greatagrocoffee.traceability`, and `dist/` as its bundled web directory. There is no remote preview URL configured in `capacitor.config.ts`.

```sh
CAPACITOR_BUILD=true npm run build
npx cap sync android
npx cap open android
```

Build and sign the Android package in Android Studio. `CAPACITOR_BUILD=true` makes Vite use the relative asset base `./` required by the bundled app; ordinary web builds retain `/` for web route refreshes. Bundling the frontend does not remove its dependency on configured backend services.

## Repository guide

- `src/pages/`, `src/components/`: department screens and shared UI.
- `src/hooks/`, `src/lib/`, `src/contexts/`: data access, business helpers, session state and offline support.
- `src/integrations/supabase/`: browser client and generated database types.
- `supabase/functions/`: server-side integrations, notifications, payment handling and document generation.
- `supabase/migrations/`, `supabase/tests/`: schema history and SQL regression scripts.
- `android/`: native Android project; `public/`: static web assets.

## Further documentation

- [AGENTS.md](AGENTS.md) — project architecture rules and workflow/security boundaries.
- [DATA_ARCHITECTURE.md](DATA_ARCHITECTURE.md) — data architecture reference, including historical Firebase/Supabase migration context.
- [ROLE_SYSTEM.md](ROLE_SYSTEM.md) — role hierarchy and module/action permission reference.

These reference documents include historical descriptions. Current source code and migrations should be checked before relying on a schema, permission or financial workflow described there.
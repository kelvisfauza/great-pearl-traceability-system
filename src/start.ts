import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { viewOnlyRefused } from "./lib/viewOnly";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// A view-only sign-in is refused everything outside its short list, before any handler runs.
const viewOnlyMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (viewOnlyRefused(request.method, new URL(request.url).pathname, request.headers.get("Authorization"))) {
    return Response.json(
      { error: "This sign-in can only view Dashboard, Inventory, Quality and Store." },
      { status: 403, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }
  return next();
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Enabling Lovable Cloud adds functionMiddleware: [attachSupabaseAuth], the bearer token that
// requireSupabaseAuth server functions need. Add it by hand only if Lovable Cloud or a
// user-managed Supabase project is connected, no middleware here sets Authorization, and the
// project did not intentionally replace it.
export const startInstance = createStart(() => ({
  // Pages render in the browser only, as they did before the move to TanStack Start:
  // sign-in state, location checks and offline queues all need the browser.
  defaultSsr: false,
  requestMiddleware: [errorMiddleware, viewOnlyMiddleware, csrfMiddleware],
}));

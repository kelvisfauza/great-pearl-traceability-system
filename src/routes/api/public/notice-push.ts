import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { fromDatabase, pushSavedNotice } from "@/lib/notices.server";

const Body = z.object({ id: z.uuid() });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Called by the database when a system notification is saved, never by the phone or a browser: it must carry
// the database's internal key. It alerts the phone of the person the saved notification is for.
export const Route = createFileRoute("/api/public/notice-push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await fromDatabase(request))) return json({ ok: false, error: "Unauthorized" }, 401);
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return json({ ok: false, error: "A notification id is required" }, 400);
        const { sent } = await pushSavedNotice(body.data.id);
        return json({ ok: true, sent });
      },
    },
  },
});

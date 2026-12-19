import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { StaffMenuOutput } from "@/lib/api-schemas/staff-menu";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { staffMenu } from "@/lib/staffMenu";

// The department menu for the phone: the same entries the website's phone menu shows this person.
// The website still checks access itself when a screen opens; this list only decides what is offered.
export const Route = createFileRoute("/api/public/staff-menu")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getStaffMenu",
        output: StaffMenuOutput,
        handler: async ({ supabase, userId, request }) => {
          const employee = await requireActiveStaff(supabase, userId);
          const { data, error } = await supabase
            .from("employees")
            .select("permissions")
            .eq("auth_user_id", userId)
            .maybeSingle();
          if (error) throw error;

          const site = (process.env["LOVABLE_SITE_URL"] || new URL(request.url).origin).replace(/\/+$/, "");
          return {
            sections: staffMenu({ role: employee.role, permissions: data?.permissions ?? [] }).map((section) => ({
              title: section.title,
              items: section.items.map((item) => ({ key: item.path, name: item.name, url: `${site}${item.path}` })),
            })),
          };
        },
      }),
    ),
  },
});

import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { StaffSessionInput, StaffSessionOutput } from "@/lib/api-schemas/staff-session";
import { callStaffService, tokenEmail } from "@/lib/staff-session.server";
import { withOnboarding } from "@/lib/onboarding.server";
import { staffAccess } from "@/lib/staffAccess";
import { viewOnlyRequest } from "@/lib/viewOnly";

const APP_URL = "https://greatpearlcoffeesystem.site";
const APP_LABEL = "Great Agro Coffee phone app";

function osLabel(platform: string): string {
  if (platform === "ios") return "iOS";
  if (platform === "android") return "Android";
  return "Phone preview";
}

// Checks the signed-in caller the way the website does: the staff account must be active, and this phone
// must be approved, or else pass the verification code. Runs after the password and whenever the app reopens.
export const Route = createFileRoute("/api/public/staff-session")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "checkStaffSession",
        input: StaffSessionInput,
        output: StaffSessionOutput,
        handler: async (ctx) =>
          withOnboarding(ctx.userId, await (async ({ input, supabase, userId, request }: typeof ctx) => {
          const { data: employee, error: employeeError } = await supabase
            .from("employees")
            .select("name, email, department, role, disabled, status")
            .eq("auth_user_id", userId)
            .maybeSingle();
          if (employeeError) throw employeeError;

          const email = (tokenEmail(request) ?? employee?.email ?? "").trim().toLowerCase();
          const blocked = staffAccess(employee, null);
          if (!employee || !email || blocked === "disabled" || blocked === "no_staff_record") {
            return {
              access: blocked === "disabled" ? ("disabled" as const) : ("no_staff_record" as const),
              name: null,
              department: null,
              role: null,
              email: null,
              deviceApproved: false,
              viewOnly: false,
            };
          }

          // A view-only sign-in has no phone or mailbox to receive a code, so it is let in without one;
          // every request it then makes is held to the view-only list.
          if (viewOnlyRequest(request)) {
            if (input.freshSignIn) {
              try {
                await supabase.from("system_console_logs").insert({
                  level: "info",
                  source: "auth",
                  message: `AUTH: LOGIN_SUCCESS ${email} (phone app, view only)`,
                  user_id: userId,
                  user_name: employee.name || email,
                  user_department: employee.department || "Unknown",
                  user_agent: `${APP_LABEL} ${osLabel(input.platform)}`,
                  metadata: { event: "LOGIN_SUCCESS", email, role: employee.role ?? null, channel: "phone_app", view_only: true },
                });
              } catch {
                // ignore
              }
            }
            return {
              access: "granted" as const,
              name: employee.name ?? null,
              department: employee.department ?? null,
              role: employee.role ?? null,
              email,
              deviceApproved: true,
              viewOnly: true,
            };
          }

          const os = osLabel(input.platform);
          const now = new Date().toISOString();
          const details = {
            ...(input.deviceName ? { device_name: input.deviceName } : {}),
            ...(input.osVersion ? { os_version: `${os} ${input.osVersion}` } : {}),
          };

          // A failed device read never lets a phone skip the code: it is treated as a phone not yet approved.
          const { data: device, error: deviceError } = await supabase
            .from("device_sessions")
            .select("id, is_trusted, rejected_at")
            .eq("user_email", email)
            .eq("device_fingerprint", input.deviceId)
            .maybeSingle();
          if (deviceError) console.error("[staff-session] device read failed", deviceError);

          const access = staffAccess(employee, device ?? null);
          let alertToken: string | null = null;

          if (access === "granted" && device) {
            await supabase
              .from("device_sessions")
              .update({ last_seen_at: now, ...details })
              .eq("id", device.id);
          } else if (access === "code_required" && !deviceError) {
            if (device) {
              // Known but not approved yet: a fresh sign-in renews the approval link.
              if (input.freshSignIn) {
                alertToken = `${crypto.randomUUID()}-${Date.now().toString(36)}`;
                await supabase
                  .from("device_sessions")
                  .update({
                    verification_token: alertToken,
                    token_expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                    token_used_at: null,
                    last_seen_at: now,
                    ...details,
                  })
                  .eq("id", device.id);
              }
            } else {
              const { data: anyDevice } = await supabase
                .from("device_sessions")
                .select("id")
                .eq("user_email", email)
                .limit(1);
              const base = {
                user_email: email,
                auth_user_id: userId,
                device_fingerprint: input.deviceId,
                user_agent: APP_LABEL,
                browser: "Phone app",
                os,
                last_seen_at: now,
                ...details,
              };
              if (!anyDevice || anyDevice.length === 0) {
                // The very first device on an account is trusted, as on the website; the code is still asked once.
                await supabase
                  .from("device_sessions")
                  .upsert(
                    { ...base, is_trusted: true, token_used_at: now },
                    { onConflict: "user_email,device_fingerprint" },
                  );
              } else {
                const token = `${crypto.randomUUID()}-${Date.now().toString(36)}`;
                const { error: insertError } = await supabase.from("device_sessions").insert({
                  ...base,
                  is_trusted: false,
                  verification_token: token,
                  token_expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                });
                if (insertError) console.error("[staff-session] device save failed", insertError);
                else alertToken = token;
              }
            }
          }

          // New phone: it waits in Admin approvals, and the staff member gets the approval link by email.
          if (alertToken) {
            const deviceName = [input.deviceName, details.os_version ?? os].filter(Boolean).join(" — ");
            await callStaffService(
              request,
              "send-transactional-email",
              {
                templateName: "new-device-alert",
                recipientEmail: email,
                idempotencyKey: `new-device-${email}-${alertToken}`,
                templateData: {
                  employeeName: employee.name || email.split("@")[0],
                  browser: "Phone app",
                  os,
                  deviceName: deviceName || APP_LABEL,
                  location: "Unknown location",
                  loginTime: new Date().toLocaleString("en-UG", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Africa/Kampala",
                  }),
                  verifyUrl: `${APP_URL}/verify-device?token=${alertToken}`,
                },
              },
              8000,
            );
          }

          // Keep sign-ins visible to IT, as the website does; monitoring never blocks a sign-in.
          if (input.freshSignIn && access !== "device_blocked") {
            try {
              await supabase.from("system_console_logs").insert({
                level: "info",
                source: "auth",
                message: `AUTH: LOGIN_SUCCESS ${email} (phone app)`,
                user_id: userId,
                user_name: employee.name || email,
                user_department: employee.department || "Unknown",
                user_agent: `${APP_LABEL} ${os}`,
                metadata: { event: "LOGIN_SUCCESS", email, role: employee.role ?? null, channel: "phone_app" },
              });
            } catch {
              // ignore
            }
          }

          return {
            access,
            name: employee.name ?? null,
            department: employee.department ?? null,
            role: employee.role ?? null,
            email,
            deviceApproved: access === "granted",
            viewOnly: false,
          };
        })(ctx)),
      }),
    ),
  },
});

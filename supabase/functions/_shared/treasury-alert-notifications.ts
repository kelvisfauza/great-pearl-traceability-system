import { treasuryAlertPresentation } from "./payout-accounting.ts";

const APP_URL = "https://greatpearlcoffeesystem.site/admin/treasury";
const OWNER_EMAIL = "fauzakusa@greatpearlcoffee.com";

export type TreasuryAlertRecipient = {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  disabled?: boolean | null;
};

export function treasuryAdminRecipients(employees: TreasuryAlertRecipient[]) {
  const seen = new Set<string>();
  return employees.filter((employee) => {
    const email = String(employee.email || "").trim().toLowerCase();
    if (!email || employee.disabled === true || seen.has(email)) return false;
    const isAdmin = String(employee.role || "").toLowerCase().includes("admin") || email === OWNER_EMAIL;
    if (!isAdmin) return false;
    seen.add(email);
    return true;
  });
}

/** Claim once, then make one best-effort delivery attempt. Never retry a payout here. */
export async function dispatchTreasuryAlertNotifications(supabase: any) {
  const { data: employees, error: staffError } = await supabase
    .from("employees")
    .select("name, email, phone, role, disabled")
    .eq("status", "Active")
    .eq("disabled", false);
  if (staffError) throw staffError;

  const recipients = treasuryAdminRecipients(employees || []);
  if (!recipients.length) throw new Error("No active administrators are available for Treasury alerts");

  const { data: pending, error: claimError } = await supabase.rpc("claim_treasury_alert_notifications", { p_limit: 20 });
  if (claimError) throw claimError;
  if (!pending?.length) return { claimed: 0, recipients: [], emailSent: 0, emailFailed: 0, smsSent: 0, smsFailed: 0 };

  const lines = pending.map((alert: any) => `• ${alert.message}`).join("\n");
  const presentation = treasuryAlertPresentation(pending.map((alert: any) => alert.alert_type));
  const summary = `${pending.length} treasury alert${pending.length > 1 ? "s" : ""} need your attention:\n\n${lines}\n\n${presentation.instruction}`;
  const claimKey = pending.map((alert: any) => String(alert.id).slice(0, 8)).join("-");
  const result = {
    claimed: pending.length,
    recipients: recipients.map((recipient) => recipient.email),
    emailSent: 0,
    emailFailed: 0,
    smsSent: 0,
    smsFailed: 0,
  };

  for (const recipient of recipients) {
    try {
      const { data, error } = await supabase.functions.invoke("send-transactional-email", {
        body: {
          templateName: "general-notification",
          recipientEmail: recipient.email,
          skipSms: true,
          idempotencyKey: `treasury-alert-${claimKey}-${recipient.email}`,
          templateData: {
            subject: pending.some((alert: any) => alert.alert_type === "withdrawal_failed")
              ? `Failed withdrawal alert: ${pending.length} item${pending.length > 1 ? "s" : ""}`
              : `Treasury alert: ${pending.length} account issue${pending.length > 1 ? "s" : ""}`,
            title: presentation.title,
            recipientName: recipient.name,
            message: summary,
            ctaUrl: APP_URL,
            ctaLabel: "Open Treasury",
          },
        },
      });
      if (error || data?.ok === false || data?.success === false || data?.email_status === "failed") {
        result.emailFailed++;
        console.error("Treasury alert email was not accepted", recipient.email, error || data?.error || data?.warning || "failed");
      } else {
        result.emailSent++;
      }
    } catch (error) {
      result.emailFailed++;
      console.error("Treasury alert email failed", recipient.email, (error as Error)?.message || "unknown");
    }

    if (recipient.phone) {
      try {
        const { data, error } = await supabase.functions.invoke("send-sms", {
          body: {
            phone: recipient.phone,
            userName: recipient.name,
            recipientEmail: recipient.email,
            messageType: "treasury_alert",
            message: `TREASURY ALERT: ${pending[0].message}${pending.length > 1 ? ` (+${pending.length - 1} more)` : ""} Review ${APP_URL}. - Great Agro Coffee`,
          },
        });
        if (error || data?.ok === false || data?.success === false) {
          result.smsFailed++;
          console.error("Treasury alert SMS was not accepted", recipient.email, error || data?.error || "failed");
        } else {
          result.smsSent++;
        }
      } catch (error) {
        result.smsFailed++;
        console.error("Treasury alert SMS failed", recipient.email, (error as Error)?.message || "unknown");
      }
    }
  }

  const deliveryUpdate = treasuryAlertDeliveryUpdate(result.emailSent, result.smsSent, result.emailFailed, result.smsFailed);
  const { error: completionError } = await supabase
    .from("treasury_alerts")
    .update(deliveryUpdate)
    .in("id", pending.map((alert: any) => alert.id));
  if (completionError) throw completionError;

  return result;
}

export function treasuryAlertDeliveryUpdate(emailSent: number, smsSent: number, emailFailed: number, smsFailed: number) {
  const failures = `${emailFailed} email and ${smsFailed} SMS deliveries were not accepted`;
  return {
    notification_claimed_at: null,
    notification_last_error: emailFailed + smsFailed > 0 ? failures : null,
    ...(emailSent + smsSent > 0 ? { notified_at: new Date().toISOString() } : {}),
  };
}


// Tells staff and suppliers about buying prices an administrator has just approved: the texts and emails the
// website's Price Approval panel sends from the approver's browser, sent here so a phone need not stay open.
// Every text and email goes through send-sms and send-transactional-email as the approver, so their sender
// rules, saved-recipient check, wording and message checker stay the single rule set.
import { createClient } from "npm:@supabase/supabase-js@2";

import { deliveryAccepted } from "../_shared/message-policy.ts";
import { buildStationPriceRows } from "../_shared/station-prices.ts";
import { inTurn, priceRecipients } from "./recipients.ts";

// Only an approval made moments ago is announced; older ones were handled when they were approved.
const FRESH_FOR_MS = 15 * 60 * 1000;
const AT_ONCE = 3;

export async function announceApprovedPrices(req: Request, id: string, corsHeaders: Record<string, string>): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    // Always a signed-in administrator: the texts are sent in their name.
    if (!token || token === serviceKey) return json({ ok: false, error: "Please sign in again." }, 401);
    const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: signedIn, error: signInError } = await asCaller.auth.getUser(token);
    const email = signedIn?.user?.email?.toLowerCase();
    if (signInError || !email) return json({ ok: false, error: "Please sign in again." }, 401);
    const { data: isAdmin } = await asCaller.rpc("is_current_user_admin");
    if (isAdmin !== true) return json({ ok: false, error: "Only administrators can announce approved prices." });

    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: request, error } = await db.from("price_approval_requests").select("*").eq("id", id).maybeSingle();
    if (error || !request) return json({ ok: false, error: "This price request was not found." });
    if (request.status !== "approved") return json({ ok: false, error: "These prices have not been approved." });
    if (String(request.reviewed_by_email ?? "").toLowerCase() !== email) return json({ ok: false, error: "Only the administrator who approved these prices can announce them." });
    if (!request.reviewed_at || Date.now() - Date.parse(request.reviewed_at) > FRESH_FOR_MS) return json({ ok: false, error: "These prices were approved earlier and have already been handled." });

    // The website announces from the browser and leaves its texts in the log: never send a second round.
    const { data: logged } = await db.from("sms_logs").select("id").eq("request_id", id).limit(1);
    if (logged && logged.length > 0) return json({ ok: false, error: "These prices have already been sent out." });
    const { data: claim, error: claimError } = await db.from("price_approval_requests").update({ notify_claimed_at: new Date().toISOString() }).eq("id", id).is("notify_claimed_at", null).select("id");
    if (claimError) return json({ ok: false, error: "The price notices could not be started." });
    if (!claim || claim.length === 0) return json({ ok: false, error: "These prices are already being sent out." });

    const [employees, suppliers, fieldSuppliers, farmers, agents, staffEmails, supplierEmails] = await Promise.all([
      db.from("employees").select("phone, alt_phone, role").eq("status", "Active").not("disabled", "is", true),
      db.from("suppliers").select("phone").not("phone", "is", null),
      db.from("field_assessment_suppliers").select("phone").not("phone", "is", null),
      db.from("farmer_profiles").select("phone").not("phone", "is", null),
      db.from("field_agents").select("phone").not("phone", "is", null),
      db.from("employees").select("email, name").eq("status", "Active").not("email", "is", null),
      db.from("suppliers").select("id, name, email").not("email", "is", null),
    ]);
    const phones = (rows: { data: { phone: string | null }[] | null }) => (rows.data ?? []).map((row) => row.phone);
    const texts = priceRecipients(employees.data ?? [], [...phones(suppliers), ...phones(fieldSuppliers), ...phones(farmers), ...phones(agents)]);

    const correction = request.is_correction === true;
    const counts = { texts_sent: 0, texts_failed: 0, emails_sent: 0, emails_failed: 0 };
    const call = (name: string, body: unknown) => fetch(`${url}/functions/v1/${name}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const text = async (job: { phone: string; type: string }) => {
      try {
        const response = await call("send-sms", { phone: job.phone, requestId: id, messageType: job.type });
        if (deliveryAccepted(response.ok, await response.json().catch(() => null))) counts.texts_sent += 1;
        else counts.texts_failed += 1;
      } catch {
        counts.texts_failed += 1;
      }
    };
    const date = new Date().toLocaleDateString("en-GB", { timeZone: "Africa/Kampala" });
    const stationPrices = buildStationPriceRows(request, request.station_params);
    const mail = async (body: Record<string, unknown>) => {
      try {
        const response = await call("send-transactional-email", body);
        await response.text();
        if (response.ok) counts.emails_sent += 1;
        else counts.emails_failed += 1;
      } catch {
        counts.emails_failed += 1;
      }
    };
    const staffMail = (staffEmails.data ?? []).filter((person) => person.email).map((person) => ({
      templateName: "price-update",
      recipientEmail: person.email,
      idempotencyKey: `price-update-${id}-${person.email}`,
      templateData: {
        date,
        arabicaBuyingPrice: request.arabica_buying_price,
        robustaBuyingPrice: request.robusta_buying_price,
        sortedPrice: request.sorted_price || 0,
        parchmentPrice: request.parchment_price || 0,
        stationPrices,
        arabicaOutturn: request.arabica_outturn,
        arabicaMoisture: request.arabica_moisture,
        arabicaFm: request.arabica_fm,
        robustaOutturn: request.robusta_outturn,
        robustaMoisture: request.robusta_moisture,
        robustaFm: request.robusta_fm,
        iceArabica: request.ice_arabica,
        robustaInternational: request.robusta,
        exchangeRate: request.exchange_rate,
        drugarLocal: request.drugar_local,
        wugarLocal: request.wugar_local,
        robustaFaqLocal: request.robusta_faq_local,
        isCorrection: correction,
        approvedBy: request.reviewed_by || "Admin",
      },
    }));
    const supplierMail = (supplierEmails.data ?? []).filter((supplier) => supplier.email).map((supplier) => ({
      templateName: "supplier-price-notice",
      recipientEmail: supplier.email,
      idempotencyKey: `supplier-price-${id}-${supplier.id}`,
      templateData: {
        supplierName: supplier.name,
        date,
        arabicaBuyingPrice: request.arabica_buying_price,
        robustaBuyingPrice: request.robusta_buying_price,
        sortedPrice: request.sorted_price || 0,
        parchmentPrice: request.parchment_price || 0,
        stationPrices,
        isCorrection: correction,
      },
    }));

    const work = (async () => {
      const type = correction ? "price_correction" : "price_update";
      await inTurn(
        [
          ...texts.staff.map((phone) => ({ phone, type })),
          ...texts.trainees.map((phone) => ({ phone, type: `${type}_intern` })),
          ...texts.suppliers.map((phone) => ({ phone, type })),
        ],
        AT_ONCE,
        text,
      );
      await inTurn([...staffMail, ...supplierMail], AT_ONCE, mail);
      await db.from("price_approval_requests").update({ notify_summary: { ...counts, finished_at: new Date().toISOString() } }).eq("id", id);
    })().catch((failure) => console.error("Price notices stopped:", failure instanceof Error ? failure.message : failure));
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (work: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(work);
    else await work;

    return json({ ok: true, staff: texts.staff.length + texts.trainees.length, suppliers: texts.suppliers.length, emails: staffMail.length + supplierMail.length });
  } catch (failure) {
    console.error("announce prices:", failure instanceof Error ? failure.message : failure);
    return json({ ok: false, error: "The price notices could not be started." });
  }
}

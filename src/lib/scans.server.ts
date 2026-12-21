// Scanned documents from the phone: a photo or PDF attached to a clearance form, a dispatch record, a dispatch
// report or a sale. The file goes to a one-time address inside that record's own folder, and both the upload
// and the link on the record are made as the signed-in person, so the saved files' and records' own access
// rules decide who may attach and who may open (src/lib/dispatchEntry.ts holds the file rules).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  DispatchAnswer,
  OpenScanOutput,
  ScanDeskOutput,
  StartScanOutput,
} from "./api-schemas/dispatch";
import { requireDispatchStaff } from "./dispatch.server";
import {
  SCAN_MAX_BYTES,
  type ScanTarget,
  scanBucket,
  scanKind,
  scanName,
  scanPath,
  scanPathBelongs,
  scanProblem,
} from "./dispatchEntry";
import { requireSalesStaff } from "./sales.server";

type Client = SupabaseClient<Database>;
type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = { from: (table: string) => any };
const loose = (supabase: Client) => supabase as unknown as Loose;
type Answer = z.infer<typeof DispatchAnswer>;
const refused = (message: string): Answer => ({ ok: false, message });
const words = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

interface Found {
  // The record id, or the form number for a dispatch record: what its folder is named after.
  key: string;
  title: string;
  detail: string;
  files: { name: string; path: string }[];
  // Clearance forms keep every signed scan; the others keep one document.
  many: boolean;
  email: string;
}

async function find(
  supabase: Client,
  userId: string,
  target: ScanTarget,
  id: string,
): Promise<Found> {
  const email =
    target === "sale"
      ? (await requireSalesStaff(supabase, userId)).email
      : (await requireDispatchStaff(supabase, userId)).email;
  const db = loose(supabase);
  const one = async (table: string, columns: string) => {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data)
      throw apiError(
        404,
        "This record was not found, or your account cannot see it.",
      );
    return data as Row;
  };
  const single = (path: unknown, name: unknown, fallback: string) =>
    words(path) ? [{ name: words(name) ?? fallback, path: String(path) }] : [];
  if (target === "clearance") {
    const row = await one(
      "store_clearance_forms",
      "id, form_number, destination_buyer, attachments",
    );
    const saved = (
      Array.isArray(row["attachments"]) ? row["attachments"] : []
    ) as Row[];
    return {
      key: id,
      title: `Clearance ${String(row["form_number"] ?? "")}`,
      detail: words(row["destination_buyer"]) ?? "No buyer entered",
      many: true,
      email,
      files: saved
        .filter((file) => words(file["path"]))
        .map((file) => ({
          name: words(file["name"]) ?? "Signed scan",
          path: String(file["path"]),
        })),
    };
  }
  if (target === "monitoring") {
    const row = await one(
      "dispatch_monitoring_forms",
      "id, form_number, vehicle_registrations, attachment_path, attachment_name",
    );
    return {
      key: String(row["form_number"] ?? id),
      title: `Dispatch record ${String(row["form_number"] ?? "")}`,
      detail: words(row["vehicle_registrations"]) ?? "No truck entered",
      many: false,
      email,
      files: single(
        row["attachment_path"],
        row["attachment_name"],
        "Signed form",
      ),
    };
  }
  if (target === "report") {
    const row = await one(
      "eudr_dispatch_reports",
      "id, dispatch_date, destination_buyer, attachment_url, attachment_name",
    );
    return {
      key: id,
      title: `Dispatch report, ${String(row["dispatch_date"] ?? "")}`,
      detail: words(row["destination_buyer"]) ?? "No buyer entered",
      many: false,
      email,
      files: single(
        row["attachment_url"],
        row["attachment_name"],
        "Report document",
      ),
    };
  }
  const row = await one(
    "sales_transactions",
    "id, date, customer, grn_file_url, grn_file_name",
  );
  return {
    key: id,
    title: `Sale to ${String(row["customer"] ?? "")}`,
    detail: String(row["date"] ?? ""),
    many: false,
    email,
    files: single(row["grn_file_url"], row["grn_file_name"], "Sale document"),
  };
}

export async function scanDesk(
  supabase: Client,
  userId: string,
  target: ScanTarget,
  id: string,
): Promise<z.infer<typeof ScanDeskOutput>> {
  const found = await find(supabase, userId, target, id);
  const full = !found.many && found.files.length > 0;
  return {
    title: found.title,
    detail: found.detail,
    files: found.files.map((file) => ({ name: file.name })),
    canAdd: !full,
    note: full
      ? "This record keeps one document. Replacing it is done on the website."
      : null,
  };
}

/** Checks the file and hands the phone a one-time address to upload it to, inside this record's folder. */
export async function startScan(
  supabase: Client,
  userId: string,
  entry: {
    target: ScanTarget;
    id: string;
    name: string;
    mime: string;
    bytes: number;
  },
  now: Date = new Date(),
): Promise<z.infer<typeof StartScanOutput>> {
  const no = (message: string) => ({
    ok: false,
    message,
    uploadUrl: null,
    path: null,
  });
  const problem = scanProblem(entry);
  if (problem) return no(problem);
  const found = await find(supabase, userId, entry.target, entry.id);
  if (!found.many && found.files.length > 0)
    return no(
      "This record already has its document. Replacing it is done on the website.",
    );
  const path = scanPath(entry.target, found.key, entry, now.getTime());
  const { data, error } = await supabase.storage
    .from(scanBucket(entry.target))
    .createSignedUploadUrl(path);
  if (error || !data?.signedUrl)
    return no(
      "Your account cannot attach documents here, or this document was already uploaded. Nothing was saved.",
    );
  return { ok: true, message: "Ready.", uploadUrl: data.signedUrl, path };
}

/** Links the uploaded file to its record, after checking it really arrived and really is a photo or PDF. */
export async function finishScan(
  supabase: Client,
  userId: string,
  entry: { target: ScanTarget; id: string; path: string; name: string },
  now: Date = new Date(),
): Promise<Answer> {
  const found = await find(supabase, userId, entry.target, entry.id);
  if (!scanPathBelongs(entry.target, found.key, entry.path))
    return refused("This file was not found. Scan it again.");
  const bucket = supabase.storage.from(scanBucket(entry.target));
  const discard = async () =>
    void (await bucket.remove([entry.path]).catch(() => undefined));
  const file = await bucket.download(entry.path);
  if (file.error || !file.data)
    return refused("The file did not finish uploading. Scan it again.");
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if (bytes.length > SCAN_MAX_BYTES || !scanKind(bytes)) {
    await discard();
    return refused(
      "That file is not a photo or a PDF of at most 10 MB. It was not attached.",
    );
  }
  const name = scanName(entry.name);
  const db = loose(supabase);
  const at = now.toISOString();
  let saved: { data: unknown[] | null; error: { message: string } | null };
  if (entry.target === "clearance") {
    // Read again so a scan attached a moment ago by someone else is kept.
    const fresh = await db
      .from("store_clearance_forms")
      .select("attachments")
      .eq("id", entry.id)
      .maybeSingle();
    if (fresh.error) throw fresh.error;
    const before = (
      Array.isArray(fresh.data?.attachments) ? fresh.data.attachments : []
    ) as Row[];
    if (before.some((item) => item["path"] === entry.path))
      return {
        ok: true,
        message: "This scan was already attached. It was not attached twice.",
      };
    saved = await db
      .from("store_clearance_forms")
      .update({
        attachments: [
          ...before,
          { name, path: entry.path, uploaded_by: found.email, uploaded_at: at },
        ],
      })
      .eq("id", entry.id)
      .select("id");
  } else if (entry.target === "monitoring") {
    const row = await db
      .from("dispatch_monitoring_forms")
      .select("status")
      .eq("id", entry.id)
      .maybeSingle();
    if (row.error) throw row.error;
    // A record whose report is filed stays filed; otherwise it becomes scanned, as on the website.
    const status = row.data?.status === "filed" ? "filed" : "scanned";
    saved = await db
      .from("dispatch_monitoring_forms")
      .update({
        attachment_path: entry.path,
        attachment_name: name,
        attachment_uploaded_at: at,
        status,
      })
      .eq("id", entry.id)
      .is("attachment_path", null)
      .select("id");
  } else if (entry.target === "report") {
    saved = await db
      .from("eudr_dispatch_reports")
      .update({ attachment_url: entry.path, attachment_name: name })
      .eq("id", entry.id)
      .is("attachment_url", null)
      .select("id");
  } else {
    saved = await db
      .from("sales_transactions")
      .update({ grn_file_url: entry.path, grn_file_name: name })
      .eq("id", entry.id)
      .is("grn_file_url", null)
      .select("id");
  }
  if (saved.error) throw saved.error;
  if (!saved.data?.length) {
    await discard();
    return refused(
      entry.target === "clearance"
        ? "This clearance could not be changed: once a sale is attached only an administrator adds scans, and before that only Store. Nothing was attached."
        : "This record already has its document, or your account cannot change it. Nothing was attached.",
    );
  }
  return { ok: true, message: `${name} attached to ${found.title}.` };
}

/** A link, good for an hour, to open one attached document, made as the caller so the files' own rules apply. */
export async function openScan(
  supabase: Client,
  userId: string,
  target: ScanTarget,
  id: string,
  index: number,
): Promise<z.infer<typeof OpenScanOutput>> {
  const found = await find(supabase, userId, target, id);
  const file = found.files[index];
  if (!file) throw apiError(404, "This document was not found.");
  // Older records hold a full link instead of a place in storage.
  if (/^https?:\/\//i.test(file.path)) return { url: file.path };
  const { data } = await supabase.storage
    .from(scanBucket(target))
    .createSignedUrl(file.path, 3600);
  return { url: data?.signedUrl ?? null };
}

export interface PickedFile {
  name: string;
  mime: string;
  bytes: number;
  blob: Blob;
}

export type PickResult =
  | { kind: "picked"; file: PickedFile }
  | { kind: "cancelled" }
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "failed" };

/** Sends the chosen file to the one-time address the server prepared for it. */
export async function uploadFile(
  uploadUrl: string,
  file: PickedFile,
): Promise<boolean> {
  try {
    const sent = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "content-type": file.mime || "application/octet-stream",
        "x-upsert": "false",
      },
      body: file.blob,
    });
    return sent.ok;
  } catch {
    return false;
  }
}

/** A file's size in words. */
export function fileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

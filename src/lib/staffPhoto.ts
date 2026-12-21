// Staff profile photos. They live in the private profile_pictures bucket, each person's inside a folder named
// with their own sign-in number; older records hold a full address or a picture bundled with the website.

export const PHOTO_BUCKET = "profile_pictures";
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, "jpg" | "png" | "webp"> = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp" };

export type PhotoSource = { kind: "stored"; path: string } | { kind: "link"; url: string } | null;

/** Where a saved photo value points: a file in the photo store, or an address that is shown as it is. */
export function photoSource(value: string | null | undefined): PhotoSource {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  // Pictures bundled with the website are served by the website itself.
  if (raw.startsWith("/")) return { kind: "link", url: raw };
  if (!/^https?:\/\//i.test(raw)) return { kind: "stored", path: raw.replace(new RegExp(`^${PHOTO_BUCKET}/`), "") };
  const stored = raw.match(new RegExp(`/storage/v1/object/(?:public|sign|authenticated)/${PHOTO_BUCKET}/([^?#]+)`, "i"));
  if (stored?.[1]) {
    try {
      return { kind: "stored", path: decodeURIComponent(stored[1]) };
    } catch {
      return null;
    }
  }
  return /^https:\/\//i.test(raw) ? { kind: "link", url: raw } : null;
}

/** Why a chosen picture cannot be used as a profile photo, or null when it can. */
export function photoProblem(file: { mime: string; bytes: number }): string | null {
  if (!TYPES[file.mime.toLowerCase()]) return "Choose a JPG, PNG or WebP picture.";
  if (!(file.bytes > 0)) return "That picture is empty. Choose another one.";
  if (file.bytes > PHOTO_MAX_BYTES) return "That picture is larger than 5 MB. Choose a smaller one.";
  return null;
}

/** A new photo always goes into the person's own folder, which is what the photo store allows. */
export function photoPath(userId: string, mime: string, now: number): string {
  return `${userId}/${now}.${TYPES[mime.toLowerCase()] ?? "jpg"}`;
}

export function photoPathBelongs(userId: string, path: string): boolean {
  return new RegExp(`^${userId}/\\d{10,16}\\.(jpg|png|webp)$`).test(path);
}

/** Whether the bytes really are a picture of the kind its name says. */
export function isPhoto(bytes: Uint8Array, path: string): boolean {
  const starts = (...sig: number[]) => sig.every((byte, i) => bytes[i] === byte);
  if (path.endsWith(".jpg")) return starts(0xff, 0xd8, 0xff);
  if (path.endsWith(".png")) return starts(0x89, 0x50, 0x4e, 0x47);
  if (path.endsWith(".webp")) return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return false;
}

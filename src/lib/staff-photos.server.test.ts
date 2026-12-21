import { describe, expect, it } from "vitest";

import { finishMyPhoto, staffPhotos, startMyPhoto } from "./staff-photos.server";

const ME = "11111111-1111-4111-8111-111111111111";
const BEN = "22222222-2222-4222-8222-222222222222";
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]);

// A stand-in for the database and the photo store: every save, upload address and removal is recorded.
function fake(options: { file?: Uint8Array | null; saved?: boolean } = {}) {
  const saves: unknown[] = [];
  const removed: string[] = [];
  const prepared: string[] = [];
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain["maybeSingle"] = async () => ({ data: { name: "Me", email: "me@x.com", department: "Store", role: "User", disabled: false, status: "Active" }, error: null });
  const rpc = async (name: string, args: unknown) => {
    if (name === "update_own_employee_profile") return (saves.push(args), { data: { success: options.saved ?? true }, error: null });
    if (name === "get_chat_participants_info")
      return {
        data: [
          { auth_user_id: ME, name: "Me", avatar_url: `https://x.supabase.co/storage/v1/object/public/profile_pictures/${ME}/1.jpg` },
          { auth_user_id: BEN, name: "Ben", avatar_url: "/__l5e/assets-v1/a/ben.jpg" },
        ],
        error: null,
      };
    return { data: null, error: null };
  };
  const store = {
    createSignedUploadUrl: async (path: string) => (prepared.push(path), { data: { signedUrl: `https://upload.test/${path}` }, error: null }),
    createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}?token=t`, error: null })), error: null }),
    download: async () => (options.file === null ? { data: null, error: { message: "missing" } } : { data: { arrayBuffer: async () => (options.file ?? JPG).buffer }, error: null }),
    remove: async (paths: string[]) => (removed.push(...paths), { data: null, error: null }),
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/profile_pictures/${path}` } }),
  };
  return { client: { from: () => chain, rpc, storage: { from: () => store } } as never, saves, removed, prepared };
}

describe("profile photos on the phone", () => {
  it("gives each person's saved photo an address the phone can show", async () => {
    const photos = await staffPhotos(fake().client, [ME, BEN]);
    expect(photos.get(ME)).toBe(`https://signed.test/${ME}/1.jpg?token=t`);
    expect(photos.get(BEN)).toBe("/__l5e/assets-v1/a/ben.jpg");
  });

  it("prepares an upload only for a picture, and only inside the person's own folder", async () => {
    const db = fake();
    expect((await startMyPhoto(db.client, ME, { mime: "application/pdf", bytes: 1000 })).ok).toBe(false);
    expect(db.prepared).toEqual([]);
    const ready = await startMyPhoto(db.client, ME, { mime: "image/jpeg", bytes: 1000 }, new Date(1778138470313));
    expect(ready.path).toBe(`${ME}/1778138470313.jpg`);
    expect(db.prepared).toEqual([`${ME}/1778138470313.jpg`]);
  });

  it("saves the uploaded picture as the caller's own photo, once", async () => {
    const db = fake();
    const answer = await finishMyPhoto(db.client, ME, `${ME}/1778138470313.jpg`);
    expect(answer).toMatchObject({ ok: true, photo: `https://signed.test/${ME}/1778138470313.jpg?token=t` });
    expect(db.saves).toEqual([{ _avatar_url: `https://x.supabase.co/storage/v1/object/public/profile_pictures/${ME}/1778138470313.jpg` }]);
  });

  it("never saves another person's picture, a missing upload, or a file that is not a picture", async () => {
    const other = fake();
    expect((await finishMyPhoto(other.client, ME, `${BEN}/1778138470313.jpg`)).ok).toBe(false);
    const missing = fake({ file: null });
    expect((await finishMyPhoto(missing.client, ME, `${ME}/1778138470313.jpg`)).ok).toBe(false);
    const pdf = fake({ file: PDF });
    expect((await finishMyPhoto(pdf.client, ME, `${ME}/1778138470313.jpg`)).ok).toBe(false);
    expect(pdf.removed).toEqual([`${ME}/1778138470313.jpg`]);
    expect([...other.saves, ...missing.saves, ...pdf.saves]).toEqual([]);
  });

  it("removes the upload and says so when the photo could not be saved", async () => {
    const db = fake({ saved: false });
    const answer = await finishMyPhoto(db.client, ME, `${ME}/1778138470313.jpg`);
    expect(answer).toMatchObject({ ok: false, photo: null });
    expect(db.removed).toEqual([`${ME}/1778138470313.jpg`]);
  });
});

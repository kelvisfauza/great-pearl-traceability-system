import { describe, expect, it } from "vitest";

import { isPhoto, photoPath, photoPathBelongs, photoProblem, photoSource } from "./staffPhoto";

const ME = "42f96d36-942d-4d63-8bd3-44f573bb1f37";

describe("staff profile photos", () => {
  it("finds the stored picture behind old addresses and bare paths, and shows website pictures as they are", () => {
    expect(photoSource(`https://x.supabase.co/storage/v1/object/public/profile_pictures/${ME}-1778138470313.jpg`)).toEqual({ kind: "stored", path: `${ME}-1778138470313.jpg` });
    expect(photoSource(`${ME}/1778138470313.png`)).toEqual({ kind: "stored", path: `${ME}/1778138470313.png` });
    expect(photoSource("/__l5e/assets-v1/a/staff.jpg")).toEqual({ kind: "link", url: "/__l5e/assets-v1/a/staff.jpg" });
    expect(photoSource("  ")).toBeNull();
    expect(photoSource("http://insecure.example/x.jpg")).toBeNull();
  });

  it("accepts only pictures of up to 5 MB", () => {
    expect(photoProblem({ mime: "image/jpeg", bytes: 200_000 })).toBeNull();
    expect(photoProblem({ mime: "application/pdf", bytes: 200_000 })).toMatch(/JPG, PNG or WebP/);
    expect(photoProblem({ mime: "image/png", bytes: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
    expect(photoProblem({ mime: "image/png", bytes: 0 })).toMatch(/empty/);
  });

  it("keeps each person's photo in their own folder", () => {
    const path = photoPath(ME, "image/png", 1778138470313);
    expect(path).toBe(`${ME}/1778138470313.png`);
    expect(photoPathBelongs(ME, path)).toBe(true);
    expect(photoPathBelongs("someone-else", path)).toBe(false);
    expect(photoPathBelongs(ME, `${ME}/../other/1778138470313.png`)).toBe(false);
  });

  it("checks the file really is the picture it claims to be", () => {
    expect(isPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "a/1.jpg")).toBe(true);
    expect(isPhoto(new Uint8Array([0x25, 0x50, 0x44, 0x46]), "a/1.jpg")).toBe(false);
    expect(isPhoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a/1.png")).toBe(true);
  });
});

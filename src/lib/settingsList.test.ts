import { describe, expect, it } from "vitest";

import { settingsCategories, settingsTools } from "@/components/admin/settingsCatalog";

import { SETTINGS_CATEGORIES, SETTINGS_LIST, settingsPath, settingsSections } from "./settingsList";

describe("System Settings list", () => {
  it("matches the website's controls one for one", () => {
    expect(SETTINGS_CATEGORIES.map((c) => [c.id, c.label])).toEqual(settingsCategories.map((c) => [c.id, c.label]));
    const plain = (t: { id: string; category: string; title: string; keywords: string; path?: string; advanced?: boolean }) => [t.id, t.category, t.title, t.keywords, t.path ?? null, t.advanced === true];
    expect(SETTINGS_LIST.map(plain)).toEqual(settingsTools.map(plain));
  });
  it("leaves the advanced tools to the website and keeps every other control", () => {
    const shown = settingsSections().flatMap((section) => section.items);
    expect(shown.some((entry) => entry.advanced)).toBe(false);
    expect(shown.length).toBe(SETTINGS_LIST.filter((entry) => !entry.advanced).length);
  });
  it("opens a control inside System Settings unless it has a page of its own", () => {
    expect(settingsPath({ id: "maintenance" })).toBe("/admin/system-settings?tool=maintenance");
    expect(settingsPath({ id: "treasury", path: "/admin/treasury" })).toBe("/admin/treasury");
  });
});

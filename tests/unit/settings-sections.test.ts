import { describe, expect, it } from "vitest";
import { SETTING_GROUPS, SETTING_IDS, SETTING_META, settingMeta } from "../../src/lib/settings-sections";

describe("設定分組", () => {
  it("16 個分頁都有自己的說明，而且網址代碼都還在", () => {
    expect(SETTING_IDS).toHaveLength(16);
    expect(new Set(SETTING_IDS).size).toBe(16);
    for (const id of SETTING_IDS) {
      expect(SETTING_META[id].description.length).toBeGreaterThan(8);
      expect(settingMeta(id).label.length).toBeGreaterThan(0);
    }
    const descriptions = SETTING_IDS.map((id) => SETTING_META[id].description);
    expect(new Set(descriptions).size).toBe(16);
    expect(descriptions.some((text) => text.includes("管理員名單與角色"))).toBe(false);
  });

  it("三組加上更多，涵蓋全部分頁", () => {
    expect(SETTING_GROUPS.map((group) => group.label)).toEqual(["每天會用", "營運資料", "帳號與安全", "更多"]);
    expect(SETTING_GROUPS.flatMap((group) => group.ids).sort()).toEqual([...SETTING_IDS].sort());
  });
});

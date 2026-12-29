import { describe, expect, it } from "vitest";
import { SETTING_GROUPS, SETTING_IDS, SETTING_META, SETTING_OVERVIEW_IDS, resolveSettingQuery, settingGroupFor, settingGroupIds, settingMeta } from "../../src/lib/settings-sections";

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

  it("三個總覽涵蓋全部分頁，前台 API 接在帳號與安全最後", () => {
    expect(SETTING_GROUPS.map((group) => group.label)).toEqual(["常用設定", "營運資料", "帳號與安全"]);
    expect(SETTING_GROUPS.flatMap((group) => settingGroupIds(group)).sort()).toEqual([...SETTING_IDS].sort());
    expect(SETTING_GROUPS.find((group) => group.key === "security")?.trailing).toEqual(["api"]);
    expect(SETTING_OVERVIEW_IDS).toEqual(["daily", "ops", "security"]);
    expect(settingGroupFor("payment")?.label).toBe("常用設定");
    expect(settingGroupFor("api")?.label).toBe("帳號與安全");
  });

  it("沒帶參數或未知參數時維持個人帳號，總覽代碼不會被當成舊分頁", () => {
    expect(resolveSettingQuery(null)).toEqual({ kind: "section", id: "account" });
    expect(resolveSettingQuery("missing")).toEqual({ kind: "section", id: "account" });
    expect(resolveSettingQuery("payment")).toEqual({ kind: "section", id: "payment" });
    expect(resolveSettingQuery("daily")).toEqual({ kind: "overview", id: "daily" });
    expect(resolveSettingQuery("ops")).toEqual({ kind: "overview", id: "ops" });
    expect(resolveSettingQuery("security")).toEqual({ kind: "overview", id: "security" });
  });
});

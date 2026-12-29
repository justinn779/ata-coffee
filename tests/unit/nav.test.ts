import { describe, expect, it } from "vitest";
import { NAV, findNav, groupMenuLinks, isDirectGroup, menuEntryCount, primaryLinks } from "../../src/components/nav";

const SETTINGS = ["account", "roasters", "suppliers", "equipment", "templates", "materials", "locations", "defaults", "notify", "brand", "payment", "replies", "data", "admins", "api", "audit"];

describe("功能選單", () => {
  it("整理後是 7 個分類、14 個入口，沒有更多", () => {
    expect(NAV.map((group) => group.label)).toEqual(["今日", "訂單", "商品與庫存", "官方商城", "烘焙與品質", "報表", "設定"]);
    expect(menuEntryCount()).toBe(14);
    expect(NAV.flatMap((group) => group.more)).toEqual([]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "today")!).map((link) => link.label)).toEqual(["今日待辦"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "orders")!).map((link) => link.label)).toEqual(["訂單列表", "＋ 新增訂單", "顧客"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "stock")!).map((link) => link.label)).toEqual(["商品", "庫存"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "store")!).map((link) => link.label)).toEqual(["商城總覽"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "craft")!).map((link) => link.label)).toEqual(["生豆進貨", "烘豆", "分裝"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "reports")!).map((link) => link.label)).toEqual(["成本與報表"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "settings")!).map((link) => link.label)).toEqual(["常用設定", "營運資料", "帳號與安全"]);
    expect(NAV.filter(isDirectGroup).map((group) => group.label)).toEqual(["今日", "官方商城", "報表"]);
    for (const group of NAV) expect(primaryLinks(group).length).toBeLessThanOrEqual(3);
  });

  it("舊網址各自只屬於一群，被收起的頁面標示來源入口", () => {
    const cases: Array<[string, string, string, string]> = [
      ["/", "", "今日", "今日待辦"],
      ["/orders/", "", "訂單", "訂單列表"],
      ["/orders/new/", "", "訂單", "＋ 新增訂單"],
      ["/orders/view/", "", "訂單", "訂單列表"],
      ["/customers/", "", "訂單", "顧客"],
      ["/customers/view/", "", "訂單", "顧客"],
      ["/products/", "", "商品與庫存", "商品"],
      ["/products/new/", "", "商品與庫存", "商品"],
      ["/inventory/", "", "商品與庫存", "庫存"],
      ["/inventory/count/", "", "商品與庫存", "庫存"],
      ["/inventory/ledger/", "", "商品與庫存", "庫存"],
      ["/inventory/lot/", "", "商品與庫存", "庫存"],
      ["/series/", "", "商品與庫存", "商品"],
      ["/series/view/", "", "商品與庫存", "商品"],
      ["/store/", "", "官方商城", "商城總覽"],
      ["/store/payments/", "", "官方商城", "商城總覽"],
      ["/store/products/", "", "官方商城", "商城總覽"],
      ["/store/preorders/", "", "官方商城", "商城總覽"],
      ["/store/promotions/", "", "官方商城", "商城總覽"],
      ["/store/content/", "", "官方商城", "商城總覽"],
      ["/store/settings/", "", "官方商城", "商城總覽"],
      ["/store/reports/", "", "官方商城", "商城總覽"],
      ["/green/", "", "烘焙與品質", "生豆進貨"],
      ["/green/new/", "", "烘焙與品質", "生豆進貨"],
      ["/roasting/", "", "烘焙與品質", "烘豆"],
      ["/roasting/live/", "", "烘焙與品質", "烘豆"],
      ["/roasting/compare/", "", "烘焙與品質", "烘豆"],
      ["/production/", "", "烘焙與品質", "分裝"],
      ["/cupping/", "", "烘焙與品質", "烘豆"],
      ["/brewing/", "", "烘焙與品質", "烘豆"],
      ["/brewing/recipes/", "", "烘焙與品質", "烘豆"],
      ["/brewing/compare/", "", "烘焙與品質", "烘豆"],
      ["/green/coffee/", "", "烘焙與品質", "生豆進貨"],
      ["/flavors/", "", "烘焙與品質", "烘豆"],
      ["/research/", "", "烘焙與品質", "烘豆"],
      ["/research/new/", "", "烘焙與品質", "烘豆"],
      ["/reports/", "", "報表", "成本與報表"],
      ["/settings/", "", "設定", "帳號與安全"],
      ["/settings/", "s=payment", "設定", "常用設定"],
      ["/settings/", "s=replies", "設定", "常用設定"],
      ["/settings/", "s=daily", "設定", "常用設定"],
      ["/settings/", "s=suppliers", "設定", "營運資料"],
      ["/settings/", "s=ops", "設定", "營運資料"],
      ["/settings/", "s=api", "設定", "帳號與安全"],
      ["/settings/", "s=security", "設定", "帳號與安全"],
    ];
    for (const [path, search, group, link] of cases) {
      const found = findNav(path, search);
      expect(found?.group.label, path).toBe(group);
      expect(found?.link.label, path).toBe(link);
      expect(found?.more, path).toBe(false);
    }
    expect(findNav("/settings/", "")?.link.label).toBe("帳號與安全");
    expect(findNav("/brewing/recipes/", "")?.link.label).toBe("烘豆");
    for (const section of SETTINGS) {
      const found = findNav("/settings/", `s=${section}`);
      expect(found?.group.key, section).toBe("settings");
    }
  });
});

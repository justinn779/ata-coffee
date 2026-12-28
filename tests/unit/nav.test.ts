import { describe, expect, it } from "vitest";
import { NAV, findNav, groupMenuLinks, primaryLinks } from "../../src/components/nav";

const SETTINGS = ["account", "roasters", "suppliers", "equipment", "templates", "materials", "locations", "defaults", "notify", "brand", "payment", "replies", "data", "admins", "api", "audit"];

describe("功能選單", () => {
  it("順序與收進更多的項目跟規格一致", () => {
    expect(NAV.map((group) => group.label)).toEqual(["今日", "訂單", "商品與庫存", "官方商城", "烘焙與品質", "報表", "設定"]);
    const more = NAV.flatMap((group) => group.more.map((link) => `${group.label}/${link.label}`));
    expect(more).toEqual(["商品與庫存/品牌系列與履歷", "官方商城/電商報表", "烘焙與品質/風味描述", "烘焙與品質/研究專案", "設定/前台 API"]);
    for (const group of NAV) {
      if (group.key !== "settings") expect(primaryLinks(group).length).toBeLessThanOrEqual(7);
    }
  });

  it("功能選單右側列出分類全部項目，含原本 more 的連結", () => {
    expect(groupMenuLinks(NAV.find((group) => group.key === "stock")!).map((link) => link.label)).toEqual(["商品", "庫存", "整批盤點", "庫存帳本", "品牌系列與履歷"]);
    expect(groupMenuLinks(NAV.find((group) => group.key === "settings")!).at(-1)?.label).toBe("前台 API");
  });

  it("舊網址各自只屬於一群，從更多進去也高亮那一群", () => {
    const cases: Array<[string, string, string, boolean]> = [
      ["/", "", "今日", false],
      ["/orders/", "", "訂單", false],
      ["/orders/new/", "", "訂單", false],
      ["/orders/view/", "", "訂單", false],
      ["/customers/", "", "訂單", false],
      ["/customers/view/", "", "訂單", false],
      ["/products/", "", "商品與庫存", false],
      ["/products/new/", "", "商品與庫存", false],
      ["/inventory/", "", "商品與庫存", false],
      ["/inventory/count/", "", "商品與庫存", false],
      ["/inventory/ledger/", "", "商品與庫存", false],
      ["/inventory/lot/", "", "商品與庫存", false],
      ["/series/", "", "商品與庫存", true],
      ["/series/view/", "", "商品與庫存", true],
      ["/store/", "", "官方商城", false],
      ["/store/payments/", "", "官方商城", false],
      ["/store/products/", "", "官方商城", false],
      ["/store/preorders/", "", "官方商城", false],
      ["/store/promotions/", "", "官方商城", false],
      ["/store/content/", "", "官方商城", false],
      ["/store/settings/", "", "官方商城", false],
      ["/store/reports/", "", "官方商城", true],
      ["/green/", "", "烘焙與品質", false],
      ["/green/new/", "", "烘焙與品質", false],
      ["/roasting/", "", "烘焙與品質", false],
      ["/roasting/live/", "", "烘焙與品質", false],
      ["/roasting/compare/", "", "烘焙與品質", false],
      ["/production/", "", "烘焙與品質", false],
      ["/cupping/", "", "烘焙與品質", false],
      ["/brewing/", "", "烘焙與品質", false],
      ["/brewing/recipes/", "", "烘焙與品質", false],
      ["/brewing/compare/", "", "烘焙與品質", false],
      ["/coffees/", "", "烘焙與品質", false],
      ["/coffees/new/", "", "烘焙與品質", false],
      ["/flavors/", "", "烘焙與品質", true],
      ["/research/", "", "烘焙與品質", true],
      ["/research/new/", "", "烘焙與品質", true],
      ["/reports/", "", "報表", false],
      ["/settings/", "", "設定", false],
      ["/settings/", "s=payment", "設定", false],
      ["/settings/", "s=api", "設定", true],
    ];
    for (const [path, search, group, more] of cases) {
      const found = findNav(path, search);
      expect(found?.group.label, path).toBe(group);
      expect(found?.more, path).toBe(more);
    }
    expect(findNav("/settings/", "")?.link.label).toBe("個人帳號");
    expect(findNav("/settings/", "s=api")?.link.label).toBe("前台 API");
    expect(findNav("/brewing/recipes/", "")?.link.label).toBe("手沖");
    for (const section of SETTINGS) {
      const found = findNav("/settings/", `s=${section}`);
      expect(found?.group.key, section).toBe("settings");
      expect(found?.link.href, section).toContain(`s=${section}`);
    }
  });
});

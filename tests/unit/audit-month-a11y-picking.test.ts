import { describe, expect, it } from "vitest";
import { displayAuditSummary, formatAuditSummary } from "../../src/lib/audit-summary";
import { fieldDescribedBy } from "../../src/lib/field-describedby";
import { buildCatalog } from "../../src/lib/item-name";
import { DELETED_VARIANT_LABEL, printLineName } from "../../src/lib/print-item-name";
import { zhMonthLabel } from "../../src/lib/zh-date";

describe("操作紀錄摘要日期時間", () => {
  it("舊紀錄完整時間轉成台北時間，其他文字與編號不變", () => {
    expect(formatAuditSummary("已傳收款資訊 2026-12-24T05:29:21.344Z")).toBe("已傳收款資訊 2026/12/24 13:29");
    expect(formatAuditSummary("更正已傳收款資訊時間 2026-12-24T05:29:21.344Z → 2026-12-01T01:00:00.000Z")).toBe(
      "更正已傳收款資訊時間 2026/12/24 13:29 → 2026/12/01 09:00",
    );
    expect(formatAuditSummary("建立訂單 SO-20261224-001，金額 420")).toBe("建立訂單 SO-20261224-001，金額 420");
    expect(formatAuditSummary("已提供交貨便編號給顧客 AB12-2026")).toBe("已提供交貨便編號給顧客 AB12-2026");
  });

  it("只有日期改成斜線，不做時區換算", () => {
    expect(formatAuditSummary("登錄匯款資料 00123 2026-12-24")).toBe("登錄匯款資料 00123 2026/12/24");
    expect(formatAuditSummary("更新預計出貨 2026-01-05")).toBe("更新預計出貨 2026/01/05");
    expect(formatAuditSummary("預購延期：2026-12-24 → 2027-01-15（影響 2 筆訂單）")).toBe("預購延期：2026/12/24 → 2027/01/15（影響 2 筆訂單）");
    expect(formatAuditSummary("刪除杯測 RB-1（2026-12-23）")).toBe("刪除杯測 RB-1（2026/12/23）");
  });

  it("已是新格式的摘要保持不變", () => {
    expect(formatAuditSummary("已傳收款資訊 2026/12/24 13:29")).toBe("已傳收款資訊 2026/12/24 13:29");
    expect(displayAuditSummary(null)).toBe("—");
  });
});

describe("烘焙月份選項", () => {
  it("顯示 YYYY 年 M 月，值仍是 YYYY-MM", () => {
    const months = ["2026-01", "2026-09", "2026-12"];
    const options = months.map((m) => ({ value: m, label: zhMonthLabel(m) }));
    expect(options).toEqual([
      { value: "2026-01", label: "2026 年 1 月" },
      { value: "2026-09", label: "2026 年 9 月" },
      { value: "2026-12", label: "2026 年 12 月" },
    ]);
    expect(zhMonthLabel("2026-01")).not.toContain("01");
  });
});

describe("entity-form 警示 aria-describedby", () => {
  it("三種組合", () => {
    expect(fieldDescribedBy("f-pickupStoreName", { err: true, hint: true, warning: true })).toBe("f-pickupStoreName-err f-pickupStoreName-warn");
    expect(fieldDescribedBy("f-pickupStoreName", { err: false, hint: true, warning: true })).toBe("f-pickupStoreName-hint f-pickupStoreName-warn");
    expect(fieldDescribedBy("f-pickupStoreName", { err: false, hint: false, warning: true })).toBe("f-pickupStoreName-warn");
  });

  it("提醒消失後回到原本的錯誤或提示", () => {
    expect(fieldDescribedBy("f-pickupStoreName", { err: true, hint: true, warning: false })).toBe("f-pickupStoreName-err");
    expect(fieldDescribedBy("f-pickupStoreName", { err: false, hint: true, warning: false })).toBe("f-pickupStoreName-hint");
    expect(fieldDescribedBy("f-pickupStoreName", { err: false, hint: false, warning: false })).toBeUndefined();
  });
});

describe("揀貨單已刪除規格", () => {
  const catalog = buildCatalog({
    products: [{ id: "p", name: "ATA 001 晨光", coffeeId: "c" }],
    variants: [{ id: "v-live", name: "100g 咖啡豆", productName: "ATA 001 晨光", productId: "p", coffeeId: "c" }],
    coffees: [{ id: "c", brandName: "耶加雪菲" }],
  });
  const currentNames = new Map([["v-live", "ATA 001 晨光｜100g 咖啡豆"]]);

  it("規格還在時維持品牌名・規格", () => {
    expect(printLineName({ variantId: "v-live", sku: "ATA001-YRG-100" }, catalog, currentNames)).toBe("耶加雪菲・100g 咖啡豆");
  });

  it("規格已刪除時顯示該列 SKU，不顯示規格 id", () => {
    const name = printLineName({ variantId: "deleted-variant-id", sku: "ATA001-YRG-100" }, catalog, currentNames);
    expect(name).toBe("ATA001-YRG-100");
    expect(name).not.toContain("deleted-variant-id");
  });

  it("規格已刪除且沒有 SKU 時顯示已刪除的規格，不顯示規格 id", () => {
    const name = printLineName({ variantId: "deleted-variant-id", sku: "" }, catalog, currentNames);
    expect(name).toBe(DELETED_VARIANT_LABEL);
    expect(name).not.toContain("deleted-variant-id");
  });
});

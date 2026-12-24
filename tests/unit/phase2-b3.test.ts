import { describe, expect, it } from "vitest";
import { presentExportError, EXPORT_EMPTY, EXPORT_RANGE } from "../../src/lib/export-copy";
import { buildCatalog, itemDetailText, liveItemName } from "../../src/lib/item-name";
import { islandStoreWarning, ISLAND_STORE_WARNING } from "../../src/lib/island-store";
import { marginRateText } from "../../src/lib/margin";
import { detailOpenSections } from "../../src/lib/order-actions";
import { latestRoastHint } from "../../src/lib/roast-hint";
import { clearedTrackingFields, trackingProvidedActive } from "../../src/lib/tracking-provided";
import { fillReplyTemplate } from "../../src/lib/reply";
import { auditActionLabel, auditEntityLabel } from "../../src/lib/audit-labels";
import { paymentCopyView } from "../../src/lib/payment-copy";
import { fmtDate, fmtDateTime, fmtDbDate, fmtIsoDate, fmtIsoDateTime } from "../../src/lib/time";
import { formatInputDate, formatInputDateTime, zhMonthLabel } from "../../src/lib/zh-date";

const catalog = buildCatalog({
  products: [{ id: "p", name: "ATA 001 晨光", coffeeId: "c" }],
  variants: [
    { id: "v", name: "100g 咖啡豆", productName: "ATA 001 晨光", productId: "p", coffeeId: "c", grindable: true },
    { id: "drip", name: "5 入", productName: "濾掛", productId: "p2", grindable: false },
  ],
  coffees: [{ id: "c", brandName: "耶加雪菲" }],
});

describe("品牌名與商品明細", () => {
  it("有品牌名時顯示品牌名・規格，沒有就沿用下單時的名稱", () => {
    expect(liveItemName({ nameSnapshot: "舊名稱", variantId: "v" }, catalog)).toBe("耶加雪菲・100g 咖啡豆");
    expect(liveItemName({ nameSnapshot: "舊名稱", variantId: "missing" }, catalog)).toBe("舊名稱");
    expect(liveItemName({ nameSnapshot: "套組名", variantId: "v", isBundle: true, productName: "套組名" }, catalog)).toBe("ATA 001 晨光");
  });

  it("揀貨單沒有品牌名時沿用商品名｜規格，不把 SKU 當品名", () => {
    const noBrand = buildCatalog({
      products: [{ id: "p", name: "ATA 001 晨光", coffeeId: "c" }],
      variants: [{ id: "v", name: "100g 咖啡豆", productName: "ATA 001 晨光", productId: "p", coffeeId: "c" }],
      coffees: [{ id: "c", brandName: "" }],
    });
    const original = "ATA 001 晨光｜100g 咖啡豆";
    expect(liveItemName({ variantId: "v", nameSnapshot: original }, noBrand)).toBe(original);
    expect(liveItemName({ variantId: "v", nameSnapshot: "ATA001-YRG-100" }, noBrand)).toBe("ATA001-YRG-100");
    expect(liveItemName({ variantId: "v", nameSnapshot: original }, catalog)).toBe("耶加雪菲・100g 咖啡豆");
  });

  it("商品明細一行一個，不磨不加代磨", () => {
    const text = itemDetailText(
      [
        { nameSnapshot: "舊", variantId: "v", quantity: 2, grind: "GROUND" },
        { nameSnapshot: "濾掛組", variantId: "v", isBundle: true, quantity: 1, grind: "GROUND", bundleComponents: [{ variantId: "drip", quantity: 1, name: "濾掛" }, { variantId: "v", quantity: 1 }] },
      ],
      catalog,
    );
    expect(text).toContain("耶加雪菲・100g 咖啡豆 ×2（代磨）");
    expect(text).toContain("濾掛 ×1");
    expect(text).not.toMatch(/濾掛 ×1（代磨）/);
    expect(fillReplyTemplate("明細：\n{{商品明細}}", { itemLines: text })).toContain("耶加雪菲・100g 咖啡豆 ×2（代磨）");
  });
});

describe("離島、烘焙提示、已提供、毛利率", () => {
  it("門市名稱含離島關鍵字才提醒", () => {
    expect(islandStoreWarning("澎湖馬公門市")).toBe(ISLAND_STORE_WARNING);
    expect(islandStoreWarning("信義門市")).toBeNull();
  });

  it("烘焙提示用日期最新的一批", () => {
    expect(latestRoastHint([], "").roast).toBe("尚無烘焙紀錄");
    const hint = latestRoastHint(
      [
        { roastedAt: "2026-11-01T00:00:00.000Z", roastLevel: "中焙", batchNo: "RB-1" },
        { roastedAt: "2026-11-24T00:00:00.000Z", roastLevel: "淺焙", batchNo: "RB-2" },
      ],
      "  ",
    );
    expect(hint.roast).toContain("淺焙");
    expect(hint.roast).toContain("RB-2");
    expect(hint.note).toBe("—");
    expect(latestRoastHint([{ roastedAt: "2026-11-24T00:00:00.000Z", batchNo: "RB-3" }], "兩週內").roast).toBe("最近一批沒有填烘焙程度。");
  });

  it("編號變更後不再算已提供", () => {
    const order = { trackingProvidedAt: "2026-12-01T00:00:00.000Z", trackingProvidedNo: "AB12", shipment: { trackingNo: "AB12" } };
    expect(trackingProvidedActive(order)).toBe(true);
    expect(clearedTrackingFields(order, "ab12")).toEqual({});
    expect(clearedTrackingFields(order, "ZZ99")).toEqual({ trackingProvidedAt: null, trackingProvidedBy: null, trackingProvidedNo: null });
    expect(trackingProvidedActive({ ...order, shipment: { trackingNo: "ZZ99" } })).toBe(false);
  });

  it("負毛利率寫成虧損", () => {
    expect(marginRateText("-12.5")).toBe("虧損 12.5%");
    expect(marginRateText("60")).toBe("毛利率 60%");
    expect(marginRateText(null)).toBe("毛利率 —");
  });

  it("待出貨同時展開品項與出貨", () => {
    expect(detailOpenSections({ paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP", paymentInfoSentAt: "2026-12-01T00:00:00.000Z" })).toEqual(["items", "ship"]);
  });
});

describe("日期與匯出錯誤", () => {
  it("日期疊成斜線", () => {
    expect(formatInputDate("2026-12-18")).toBe("2026/12/18");
    expect(formatInputDateTime("2026-12-18T09:30")).toBe("2026/12/18 09:30");
    expect(zhMonthLabel("2026-12")).toBe("2026 年 12 月");
  });

  it("畫面日期用斜線，匯出仍用 ISO", () => {
    const at = "2026-12-18T05:24:00.000Z";
    expect(fmtDate(at)).toBe("2026/12/18");
    expect(fmtDateTime(at)).toBe("2026/12/18 13:24");
    expect(fmtDbDate("2026-12-18")).toBe("2026/12/18");
    expect(fmtIsoDate(at)).toBe("2026-12-18");
    expect(fmtIsoDateTime(at)).toBe("2026-12-18 13:24");
  });

  it("日期顛倒優先於沒有資料", () => {
    expect(presentExportError(`${EXPORT_RANGE} ${EXPORT_EMPTY}`)).toBe(EXPORT_RANGE);
    expect(presentExportError(EXPORT_EMPTY)).toBe(EXPORT_EMPTY);
  });
});

describe("收款對話框與操作紀錄標籤", () => {
  it("再傳一次與選範本各自有標題，且都只複製", () => {
    expect(paymentCopyView("send")).toMatchObject({ title: "傳收款資訊", copyOnly: false });
    expect(paymentCopyView("resend")).toMatchObject({ title: "再傳一次收款資訊", copyOnly: true });
    expect(paymentCopyView("reply")).toMatchObject({ title: "選範本複製回覆", copyOnly: true });
    expect(paymentCopyView("resend").description).toContain("不會改已傳時間");
  });

  it("操作紀錄有中文就顯示中文，沒有對照就顯示原代碼", () => {
    expect(auditActionLabel("order.create")).toBe("建立訂單");
    expect(auditActionLabel("store.order.create")).toBe("建立商城訂單");
    expect(auditActionLabel("coffees.create")).toBe("新增咖啡豆");
    expect(auditActionLabel("unknown.customAction")).toBe("unknown.customAction");
    expect(auditActionLabel("")).toBe("");
    expect(auditEntityLabel("SalesOrder")).toBe("訂單");
    expect(auditEntityLabel("StoreSettings")).toBe("商城設定");
    expect(auditEntityLabel("MysteryType")).toBe("MysteryType");
    expect(auditEntityLabel("")).toBe("");
  });
});

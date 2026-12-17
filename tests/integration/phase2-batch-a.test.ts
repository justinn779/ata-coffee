/**
 * 第二期 A 批：匯出權限、毛利對帳、物流成本未登錄。只打模擬器。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { runOp, type OpCtx } from "../../functions/src/ops";
import { C } from "../../functions/src/types";
import { EXPORT_DENIED, EXPORT_EMPTY, EXPORT_RANGE } from "../../src/lib/export-copy";
import { marginOf, parseCsv, type ExportOrder } from "../../src/lib/order-export";
import { currentMonthTaipei, lastDayOfMonth } from "../../src/lib/time";
import { D } from "../../src/lib/decimal";
import { baseFixture, ctx, db, docs, op, order, orderDoc, packageUnits, receiveGreen, resetDb, roast } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

const asUser = (userId: string): OpCtx => ({ ...ctx, actor: { userId, name: userId } });

async function seedRole(id: string, role: "ADMIN" | "STAFF" | "VIEWER") {
  await db.collection(C.admins).doc(id).set({ email: `${id}@test.local`, name: id, role, createdAt: "2026-12-01T00:00:00.000Z" });
}

describe("唯讀不能匯出", () => {
  it("伺服器拒絕匯出與備份，訊息不是無法儲存變更；員工可以匯出", async () => {
    await seedRole("viewer-x", "VIEWER");
    await seedRole("staff-x", "STAFF");
    const viewer = asUser("viewer-x");
    const denied = ["export.backup", "export.collection", "export.orders", "export.payments", "export.report", "export.ledger"] as const;
    for (const name of denied) {
      await expect(runOp(name, name === "export.collection" ? { key: "customers" } : name === "export.report" ? { month: "2026-12" } : name.endsWith("orders") || name.endsWith("payments") ? { from: "2026-12-01", to: "2026-12-31", basis: "ordered" } : {}, viewer)).rejects.toThrow(EXPORT_DENIED);
    }
    await expect(runOp("export.orders", { from: "2026-12-31", to: "2026-12-01" }, viewer)).rejects.toThrow(EXPORT_DENIED);
    const file = (await runOp("export.collection", { key: "customers" }, asUser("staff-x"))) as { filename: string; content: string };
    expect(file.filename.endsWith(".csv")).toBe(true);
    expect(file.content.startsWith("\uFEFF")).toBe(true);
  });
});

describe("匯出與月報對帳", () => {
  it("依出貨日的商品毛利、商品成本加總等於月報；空區間與顛倒日期不下載也不記操作", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id);
    const r = await roast(g.id, f.roaster.id, 500, 425);
    await packageUnits(r.roastedLotId, f.v100.id, 4);
    const a = await order(f.v100.id, 1);
    const b = await order(f.v100.id, 1);
    await op("order.setRemittance", { orderId: a.id, remittanceLast5: "00123", remittanceDate: "2026-12-01" });
    await op("order.confirmPayment", { orderId: a.id, reference: "00123" });
    await op("order.confirmPayment", { orderId: b.id });
    await op("order.ship", { orderId: a.id, trackingNo: "SHIP-A", pickupStoreName: "測試門市", pickupStoreNo: "00123" });
    await op("order.ship", { orderId: b.id, trackingNo: "SHIP-B", pickupStoreName: "測試門市", shippingCost: "0" });
    await op("order.refund", { orderId: a.id, amount: "210", note: "部分退款" });

    const month = currentMonthTaipei();
    const from = `${month}-01`;
    const to = lastDayOfMonth(month);
    const auditsBefore = (await docs(C.audit)).length;
    await expect(op("export.orders", { from: "2020-01-01", to: "2020-01-02", basis: "shipped" })).rejects.toThrow(EXPORT_EMPTY);
    await expect(op("export.orders", { from: to, to: from, basis: "shipped" })).rejects.toThrow(EXPORT_RANGE);
    expect(await docs(C.audit)).toHaveLength(auditsBefore);

    const detail = await op<{ filename: string; content: string }>("export.orders", { from, to, basis: "shipped" });
    const payments = await op<{ filename: string; content: string }>("export.payments", { from, to, basis: "shipped" });
    expect(detail.filename).toBe(`ata-訂單明細-${from.replaceAll("-", "")}-${to.replaceAll("-", "")}.csv`);
    expect(payments.filename).toBe(`ata-付款與退款-${from.replaceAll("-", "")}-${to.replaceAll("-", "")}.csv`);
    const rows = parseCsv(detail.content).rows;
    const sum = (key: string) => rows.reduce((t, row) => t.add(row[key] || 0), D(0));
    const report = await op<{ grossProfit: string; cogs: string; refunds: string; missingShippingCount: number; missingShipping: Array<{ id: string }> }>("report.monthly", { month });
    expect(sum("商品毛利").toFixed(2)).toBe(D(report.grossProfit).toFixed(2));
    expect(sum("商品成本").toFixed(2)).toBe(D(report.cogs).toFixed(2));
    expect(D(report.refunds).toFixed(2)).toBe("200.00");
    expect(parseCsv(detail.content).rows.find((row) => row["後五碼"] === "00123")).toBeTruthy();
    expect(parseCsv(payments.content).rows.some((row) => row["類型"] === "退款" && row["金額"] === "210.00")).toBe(true);

    const logs = await docs(C.audit);
    expect(logs.some((l) => l.action === "export" && String(l.summary).includes("訂單明細"))).toBe(true);
    expect(logs.some((l) => l.action === "export" && String(l.summary).includes("付款與退款"))).toBe(true);
    const backup = await op<{ content: string }>("export.backup", {});
    expect(JSON.parse(backup.content).collections.orders.length).toBeGreaterThan(0);
    expect(logs.concat(await docs(C.audit)).some((l) => String(l.data && (l.data as { type?: string }).type) === "完整備份" || String(l.summary).includes("完整備份"))).toBe(true);

    expect(report.missingShipping.map((o) => o.id)).toContain(a.id);
    expect(report.missingShipping.map((o) => o.id)).not.toContain(b.id);
    expect(((await orderDoc(a.id)).shipment as { shippingCost: string }).shippingCost).toBe("0.00");
    const before = report.missingShippingCount;
    await op("order.addCost", { orderId: a.id, category: "SHIPPING", amount: "0", isEstimate: "false", calcNote: "沒有費用" });
    await expect(op("order.addCost", { orderId: a.id, category: "PAYMENT_FEE", amount: "0", isEstimate: "false" })).rejects.toMatchObject({ fieldErrors: { amount: "金額必須大於 0" } });
    const after = await op<{ missingShippingCount: number }>("report.monthly", { month });
    expect(after.missingShippingCount).toBe(before - 1);
  });

  it("小計 999、1000、1001 的訂單毛利與手算相同", async () => {
    const f = await baseFixture();
    const prices = ["999", "1000", "1001"] as const;
    const expected = {
      "999": { grossProfit: "851.43", grossMarginPct: "89.5", shippingInclusiveProfit: null as string | null, contribution: "908.57" },
      "1000": { grossProfit: "804.76", grossMarginPct: "88.9", shippingInclusiveProfit: "804.76", contribution: "804.76" },
      "1001": { grossProfit: "805.71", grossMarginPct: "89", shippingInclusiveProfit: "805.71", contribution: "805.71" },
    };
    for (const price of prices) {
      const variant = await op<{ id: string }>("variant.save", { productId: f.product.id, sku: `T-${price}`, name: price, listPrice: price, salePrice: price, fillWeightG: "100", stockPolicy: "STOCK_ONLY", status: "ACTIVE" });
      const created = await op<{ id: string }>("order.create", { customerName: `邊界${price}`, amountMode: "auto", items: [{ variantId: variant.id, quantity: "1" }], force: true });
      const doc = await orderDoc(created.id);
      const items = await docs(C.orderItems, "orderId", created.id);
      const fact: ExportOrder = {
        id: created.id,
        orderNo: String(doc.orderNo),
        orderedAt: String(doc.orderedAt),
        taxMode: String(doc.taxMode),
        taxRate: String(doc.taxRate),
        subtotal: String(doc.subtotal),
        shippingFee: String(doc.shippingFee),
        orderDiscount: String(doc.orderDiscount ?? 0),
        total: String(doc.total),
        items: items.map((it) => ({ sku: String(it.skuSnapshot), name: String(it.nameSnapshot), quantity: Number(it.quantity), unitPrice: String(it.unitPriceSnapshot), discount: String(it.discount ?? 0), lineTotal: String(it.lineTotal), taxAmount: String(it.taxAmount ?? 0) })),
        productCost: 100,
        shippingCost: 0,
        hasShippingCost: true,
      };
      const margin = marginOf(fact);
      expect(doc.subtotal).toBe(`${price}.00`);
      expect(margin.grossProfit).toBe(expected[price].grossProfit);
      expect(margin.grossMarginPct).toBe(expected[price].grossMarginPct);
      expect(margin.shippingInclusiveProfit).toBe(expected[price].shippingInclusiveProfit);
      expect(margin.contribution).toBe(expected[price].contribution);
    }

    await op("settings.save", { taxMode: "EXCLUSIVE", taxRate: "0.05", requirePaymentBeforeShip: "true", lowGreenG: "3000", lowRoastedG: "500", lowFinishedPcs: "5", expiryWarnDays: "14" });
    const variant = await op<{ id: string }>("variant.save", { productId: f.product.id, sku: "T-EX", name: "外加", listPrice: "999", salePrice: "999", fillWeightG: "100", stockPolicy: "STOCK_ONLY", status: "ACTIVE" });
    const created = await op<{ id: string }>("order.create", { customerName: "外加稅", amountMode: "auto", items: [{ variantId: variant.id, quantity: "1" }], force: true });
    const doc = await orderDoc(created.id);
    const items = await docs(C.orderItems, "orderId", created.id);
    const margin = marginOf({
      id: created.id,
      orderNo: String(doc.orderNo),
      orderedAt: String(doc.orderedAt),
      taxMode: String(doc.taxMode),
      taxRate: String(doc.taxRate),
      shippingFee: String(doc.shippingFee),
      orderDiscount: String(doc.orderDiscount ?? 0),
      items: items.map((it) => ({ sku: String(it.skuSnapshot), name: String(it.nameSnapshot), quantity: 1, unitPrice: String(it.unitPriceSnapshot), discount: 0, lineTotal: String(it.lineTotal) })),
      productCost: 100,
    });
    expect(doc.taxMode).toBe("EXCLUSIVE");
    expect(margin.shippingIncome).toBe("60.00");
    expect(margin.grossProfit).toBe("899.00");
  });
});

/**
 * 未付款訂單即使不追蹤庫存、出貨狀態被寫成可出貨，也不能算進待出貨。
 * fulfillmentStatus 維持資料庫原值，不遷移。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { buildDailySummary } from "../../functions/src/notify/notify";
import { baseFixture, db, op, orderDoc, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

describe("待出貨計數排除未付款", () => {
  it("不追蹤庫存的未付款單仍是 READY_TO_SHIP，但每日彙整寫待出貨 0 筆", async () => {
    const f = await baseFixture();
    const variant = await op<{ id: string }>("variant.save", { productId: f.product.id, name: "不追蹤小樣", salePrice: "100", stockPolicy: "NOT_TRACKED", status: "ACTIVE" });
    const created = await op<{ id: string }>("order.create", { customerName: "未付款不追蹤", items: [{ variantId: variant.id, quantity: "1" }] });
    const stored = await orderDoc(created.id);
    expect(stored.fulfillmentStatus).toBe("READY_TO_SHIP");
    expect(stored.paymentStatus).toBe("UNPAID");

    const before = (await buildDailySummary(db, new Date())).lines.join("\n");
    expect(before).toContain("🚚 待出貨：0 筆");
    expect(before).not.toContain("可出貨");

    await op("order.confirmPayment", { orderId: created.id });
    expect((await orderDoc(created.id)).fulfillmentStatus).toBe("READY_TO_SHIP");
    const after = (await buildDailySummary(db, new Date())).lines.join("\n");
    expect(after).toContain("🚚 待出貨：1 筆");
    expect(after).toContain("未付款不追蹤");
    expect(after).not.toContain("可出貨");
  });
});

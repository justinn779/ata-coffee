/**
 * 已傳收款資訊：第一次寫入、再按不覆寫、更正時間寫稽核；每日彙整的兩段。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { buildDailySummary } from "../../functions/src/notify/notify";
import { C } from "../../functions/src/types";
import { fmtDateTime } from "../../src/lib/time";
import { baseFixture, db, docs, op, orderDoc, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

describe("已傳收款資訊", () => {
  it("按下後才起算；再按不覆寫；更正時間會留下舊值與新值", async () => {
    const f = await baseFixture();
    const created = await op<{ id: string }>("order.create", { customerName: "未付款", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    expect((await orderDoc(created.id)).paymentInfoSentAt ?? null).toBeNull();

    const first = await op<{ already: boolean; paymentInfoSentAt: string }>("order.markPaymentInfoSent", { orderId: created.id });
    expect(first.already).toBe(false);
    const again = await op<{ already: boolean; paymentInfoSentAt: string }>("order.markPaymentInfoSent", { orderId: created.id });
    expect(again.already).toBe(true);
    expect(again.paymentInfoSentAt).toBe(first.paymentInfoSentAt);
    expect((await orderDoc(created.id)).paymentInfoSentBy).toBe("測試管理員");

    await expect(op("order.correctPaymentInfoSentAt", { orderId: created.id, sentAt: "2099-01-01T12:00" })).rejects.toThrow(/不能晚於現在/);
    await op("order.correctPaymentInfoSentAt", { orderId: created.id, sentAt: "2026-12-01T09:00" });
    const corrected = String((await orderDoc(created.id)).paymentInfoSentAt);
    expect(Date.parse(corrected)).toBeLessThan(Date.parse(first.paymentInfoSentAt));

    await op("order.update", { orderId: created.id, customerName: "未付款", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    expect(String((await orderDoc(created.id)).paymentInfoSentAt)).toBe(corrected);

    const audits = await docs(C.audit, "entityId", created.id);
    const marked = audits.find((a) => a.action === "order.markPaymentInfoSent");
    const fixed = audits.find((a) => a.action === "order.correctPaymentInfoSentAt");
    expect(marked?.summary).toBe(`已傳收款資訊 ${fmtDateTime(first.paymentInfoSentAt)}`);
    expect(String(fixed?.summary)).toBe(`更正已傳收款資訊時間 ${fmtDateTime(first.paymentInfoSentAt)} → ${fmtDateTime(corrected)}`);
    expect(String(marked?.summary)).not.toMatch(/T\d{2}:|Z/);
    expect(String(fixed?.summary)).not.toMatch(/T\d{2}:|Z/);
    expect(audits.filter((a) => a.action === "order.markPaymentInfoSent")).toHaveLength(1);

    await op("order.confirmPayment", { orderId: created.id });
    await expect(op("order.markPaymentInfoSent", { orderId: created.id })).rejects.toThrow(/只有未付款/);
  });

  it("顧客回報時寫入回報時間，之後改後五碼不會改掉", async () => {
    const f = await baseFixture();
    const created = await op<{ id: string }>("order.create", { customerName: "回報", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    await op("order.markPending", { orderId: created.id, remittanceLast5: "00123", remittanceDate: "2026-12-14" });
    const reported = String((await orderDoc(created.id)).paymentReportedAt);
    expect(reported).toMatch(/^\d{4}-/);
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00123");
    await op("order.markPending", { orderId: created.id, remittanceLast5: "00999" });
    expect(String((await orderDoc(created.id)).paymentReportedAt)).toBe(reported);
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00999");
    await expect(op("order.confirmPayment", { orderId: created.id, amount: "1" })).rejects.toThrow(/實收 NT\$1 與應付 NT\$\d[\d,]* 不同，仍要確認入帳嗎？/);
  });
});

describe("每日彙整的收款兩段", () => {
  it("列出逾期未匯款，以及建單超過 24 小時還沒記錄已傳收款資訊", async () => {
    const f = await baseFixture();
    const late = await op<{ id: string }>("order.create", { customerName: "逾期顧客", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    const missing = await op<{ id: string }>("order.create", { customerName: "還沒按", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    await op("order.markPaymentInfoSent", { orderId: late.id });
    await op("order.correctPaymentInfoSentAt", { orderId: late.id, sentAt: "2026-12-10T10:00" });
    await db.collection(C.orders).doc(missing.id).update({ orderedAt: "2026-12-10T02:00:00.000Z" });
    const now = new Date("2026-12-15T02:00:00.000Z");
    const msg = await buildDailySummary(db, now);
    const text = msg.lines.join("\n");
    expect(text).toContain("逾期未匯款：1 筆");
    expect(text).toContain("逾期顧客");
    expect(text).toMatch(/已逾期 \d+ 天/);
    expect(text).toContain("建單超過 24 小時尚未記錄已傳收款資訊：1 筆");
    expect(text).toContain("還沒按（建單 12/10）");
    expect(text).not.toContain("逾期顧客（建單");
  });

  it("沒有逾期、也沒有超過 24 小時還沒按的單時，不列出空的段落", async () => {
    const f = await baseFixture();
    await op("order.create", { customerName: "剛建的", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    const msg = await buildDailySummary(db, new Date());
    const text = msg.lines.join("\n");
    expect(text).not.toContain("逾期未匯款");
    expect(text).not.toContain("尚未記錄已傳收款資訊");
  });
});

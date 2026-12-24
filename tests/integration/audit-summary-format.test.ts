/**
 * 新寫入的操作紀錄摘要使用畫面日期格式；日期欄不做時區換算。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { C } from "../../functions/src/types";
import { fmtDate, fmtDateTime } from "../../src/lib/time";
import { baseFixture, docs, op, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

describe("操作紀錄摘要新格式", () => {
  it("已傳收款資訊與更正時間寫入台北時間", async () => {
    const f = await baseFixture();
    const created = await op<{ id: string }>("order.create", { customerName: "摘要時間", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    const first = await op<{ paymentInfoSentAt: string }>("order.markPaymentInfoSent", { orderId: created.id });
    await op("order.correctPaymentInfoSentAt", { orderId: created.id, sentAt: "2026-12-01T09:00" });
    const audits = await docs(C.audit, "entityId", created.id);
    const marked = String(audits.find((a) => a.action === "order.markPaymentInfoSent")?.summary);
    const fixed = String(audits.find((a) => a.action === "order.correctPaymentInfoSentAt")?.summary);
    expect(marked).toBe(`已傳收款資訊 ${fmtDateTime(first.paymentInfoSentAt)}`);
    expect(fixed).toContain("2026/12/01 09:00");
    expect(marked).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(fixed).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it("匯款日期與預計出貨只改斜線，不換時區", async () => {
    const f = await baseFixture();
    const created = await op<{ id: string }>("order.create", { customerName: "摘要日期", items: [{ variantId: f.v100.id, quantity: "1" }], force: true });
    await op("order.setRemittance", { orderId: created.id, remittanceLast5: "00123", remittanceDate: "2026-12-01" });
    await op("order.setPlan", { orderId: created.id, expectedShipOn: "2026-12-24" });
    const audits = await docs(C.audit, "entityId", created.id);
    expect(String(audits.find((a) => a.action === "order.setRemittance")?.summary)).toBe("登錄匯款資料 00123 2026/12/01");
    expect(String(audits.find((a) => a.action === "order.setPlan")?.summary)).toBe("更新預計出貨 2026/12/24");
  });

  it("刪除杯測與手沖用台北日期，清晨不會少一天", async () => {
    const f = await baseFixture();
    const tpl = await op<{ id: string }>("template.create", { name: "模板", scaleMin: "0", scaleMax: "10", step: "0.25", isDefault: "true", attributes: "aroma:香氣" });
    const cup = await op<{ id: string }>("cupping.create", { coffeeId: f.coffee.id, templateId: tpl.id, cuppedAt: "2026-12-24T00:30", scores: { aroma: "8" }, consumedG: "10", deductStock: false });
    const brew = await op<{ id: string }>("brew.create", { coffeeId: f.coffee.id, roastedDate: "2026-12-01", brewedAt: "2026-12-24T00:30", doseG: "15", waterG: "240" });
    const cuppedAt = String((await docs(C.cuppings)).find((x) => x.id === cup.id)?.cuppedAt);
    const brewedAt = String((await docs(C.brews)).find((x) => x.id === brew.id)?.brewedAt);
    expect(cuppedAt.slice(0, 10)).toBe("2026-12-23");
    await op("cupping.delete", { id: cup.id });
    await op("brew.delete", { id: brew.id });
    const audits = await docs(C.audit);
    expect(String(audits.find((a) => a.action === "cupping.delete")?.summary)).toContain(`（${fmtDate(cuppedAt)}）`);
    expect(String(audits.find((a) => a.action === "brew.delete")?.summary)).toContain(`（${fmtDate(brewedAt)}）`);
    expect(fmtDate(cuppedAt)).toBe("2026/12/24");
  });
});

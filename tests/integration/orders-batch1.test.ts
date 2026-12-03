/**
 * 批次 1：通路與 Instagram、匯款後五碼、出貨日期與物流商、收款資訊與回覆範本。
 * 舊訂單沒有新欄位時仍可出貨。只使用模擬器，不含真實帳號。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { runOp, type OpCtx } from "../../functions/src/ops";
import { C } from "../../functions/src/types";
import { baseFixture, ctx, db, docs, op, orderDoc, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

const item = (variantId: string) => [{ variantId, quantity: "1" }];

async function seedRole(id: string, role: "ADMIN" | "STAFF" | "VIEWER") {
  await db.collection(C.admins).doc(id).set({ email: `${id}@test.local`, name: id, role, createdAt: "2026-12-01T00:00:00.000Z" });
}
const asUser = (userId: string): OpCtx => ({ ...ctx, actor: { userId, name: userId } });

describe("訂單通路與 Instagram", () => {
  it("可建立 Instagram 私訊訂單，並從顧客帶入帳號；舊訂單沒有這些欄位仍可讀", async () => {
    const f = await baseFixture();
    const c = await op<{ id: string }>("customer.save", { name: "示範顧客", instagram: "@demo.customer" });
    expect((await docs(C.customers)).find((x) => x.id === c.id)?.instagram).toBe("@demo.customer");

    const created = await op<{ id: string }>("order.create", { customerId: c.id, channel: "INSTAGRAM", items: item(f.v100.id), force: true });
    const o = await orderDoc(created.id);
    expect(o.channel).toBe("INSTAGRAM");
    expect(o.instagram).toBe("@demo.customer");

    const legacy = await op<{ id: string }>("order.create", { customerName: "舊資料顧客", items: item(f.v100.id), force: true });
    const old = await orderDoc(legacy.id);
    expect(old.channel).toBe("MANUAL");
    expect(old.instagram ?? null).toBeNull();
    expect(old.remittanceLast5 ?? null).toBeNull();

    await op("customer.save", { id: c.id, name: "示範顧客", instagram: "@demo.renamed" });
    expect((await orderDoc(created.id)).instagram).toBe("@demo.renamed");
  });
});

describe("匯款後五碼", () => {
  it("只接受 5 位數字，可記在未付款與待確認，已付款不可改", async () => {
    const f = await baseFixture();
    const created = await op<{ id: string }>("order.create", { customerName: "匯款顧客", items: item(f.v100.id), force: true });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "1234", remittanceDate: "2026-12-03" })).rejects.toMatchObject({ fieldErrors: { remittanceLast5: expect.stringMatching(/5 位數字/) } });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "12a45" })).rejects.toMatchObject({ fieldErrors: { remittanceLast5: expect.stringMatching(/5 位數字/) } });
    await op("order.setRemittance", { orderId: created.id, remittanceLast5: "00123", remittanceDate: "2026-12-01" });
    expect((await orderDoc(created.id)).paymentStatus).toBe("UNPAID");
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00123");
    expect((await orderDoc(created.id)).remittanceDate).toBe("2026-12-01");

    await op("order.markPending", { orderId: created.id, reference: "顧客說已匯", remittanceLast5: "00124", remittanceDate: "2026-12-02" });
    const pending = await orderDoc(created.id);
    expect(pending.paymentStatus).toBe("PENDING_CONFIRMATION");
    expect(pending.remittanceLast5).toBe("00124");
    expect(pending.remittanceDate).toBe("2026-12-02");

    await op("order.confirmPayment", { orderId: created.id, reference: "00124" });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "99999" })).rejects.toThrow(/未付款或待確認/);
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00124");
  });
});

describe("出貨日期與物流商", () => {
  it("下拉代碼存中文名稱與日期；其他要自填；舊的自由文字仍可用", async () => {
    const f = await baseFixture();
    const a = await op<{ id: string }>("order.create", { customerName: "出貨甲", items: item(f.v100.id), force: true });
    await op("order.ship", { orderId: a.id, carrierCode: "SEVEN", trackingNo: "A1", shippedOn: "2026-12-03", force: true });
    const sa = (await orderDoc(a.id)).shipment as { carrier: string; carrierCode: string; shippedOn: string; shippedAt: string };
    expect(sa.carrier).toBe("7-11 交貨便");
    expect(sa.carrierCode).toBe("SEVEN");
    expect(sa.shippedOn).toBe("2026-12-03");
    expect(sa.shippedAt.startsWith("2026-12-03")).toBe(true);

    const b = await op<{ id: string }>("order.create", { customerName: "出貨乙", items: item(f.v100.id), force: true });
    await expect(op("order.ship", { orderId: b.id, carrierCode: "OTHER", force: true })).rejects.toThrow(/請填寫物流商/);
    await op("order.ship", { orderId: b.id, carrierCode: "OTHER", carrierOther: "店家自送", shippedOn: "2026-12-04", force: true });
    expect(((await orderDoc(b.id)).shipment as { carrier: string }).carrier).toBe("店家自送");

    const c = await op<{ id: string }>("order.create", { customerName: "出貨丙", items: item(f.v100.id), force: true });
    await db.collection(C.orders).doc(c.id).update({ instagram: null });
    await op("order.ship", { orderId: c.id, carrier: "示範物流", force: true });
    const sc = (await orderDoc(c.id)).shipment as { carrier: string; carrierCode: string | null; shippedOn: string | null };
    expect(sc.carrier).toBe("示範物流");
    expect(sc.carrierCode).toBeNull();
    expect(sc.shippedOn).toBeNull();
  });
});

describe("收款資訊與回覆範本", () => {
  it("只有 ADMIN 可寫；未宣告欄位不會被存進去；STAFF／VIEWER 被拒", async () => {
    await seedRole("admin-a", "ADMIN");
    await seedRole("staff-1", "STAFF");
    await seedRole("viewer-1", "VIEWER");
    const admin = asUser("admin-a");
    const input = { bankName: "示範銀行", accountNumber: "請在設定頁填寫", accountName: "（範例戶名）", note: "開發用範例", qrPath: "brand/qr/11111111-1111-1111-1111-111111111111.png" };
    await expect(runOp("paymentInfo.save", input, asUser("staff-1"))).rejects.toThrow(/只有 ADMIN 可以修改收款資訊/);
    await expect(runOp("replyTemplate.save", { title: "範例", category: "GENERAL", content: "您好" }, asUser("viewer-1"))).rejects.toThrow(/只有 ADMIN 可以管理客服回覆範本/);
    await expect(runOp("paymentInfo.save", { ...input, qrPath: "brand/logo.png" }, admin)).rejects.toMatchObject({ fieldErrors: { qrPath: expect.stringMatching(/QR 圖片路徑無效/) } });

    await runOp("paymentInfo.save", { ...input, extra: "不該留下" }, admin);
    const saved = (await db.collection(C.paymentInfo).doc("default").get()).data()!;
    expect(saved.bankName).toBe("示範銀行");
    expect(saved.accountNumber).toBe("請在設定頁填寫");
    expect(saved.extra).toBeUndefined();

    const tpl = (await runOp("replyTemplate.save", { title: "付款提醒（範例）", category: "PAYMENT_REMINDER", content: "{{顧客名稱}} 訂單 {{訂單編號}}", sort: "10" }, admin)) as { id: string };
    expect((await docs(C.replyTemplates))[0].sort).toBe(10);
    await runOp("replyTemplate.delete", { id: tpl.id }, admin);
    expect(await docs(C.replyTemplates)).toHaveLength(0);
    await expect(runOp("replyTemplate.delete", { id: tpl.id }, asUser("staff-1"))).rejects.toThrow(/只有 ADMIN/);
  });
});

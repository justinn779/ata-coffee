/**
 * 批次 1：通路與 Instagram、匯款後五碼、出貨日期與物流商、收款資訊與回覆範本。
 * 舊訂單沒有新欄位時仍可出貨。只使用模擬器，不含真實帳號。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { runOp, type OpCtx } from "../../functions/src/ops";
import { C } from "../../functions/src/types";
import { todayTaipei } from "../../src/lib/time";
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
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "1234", remittanceDate: "2020-01-01" })).rejects.toMatchObject({ fieldErrors: { remittanceLast5: expect.stringMatching(/5 位數字（例如 00123）/) } });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "12a45" })).rejects.toMatchObject({ fieldErrors: { remittanceLast5: expect.stringMatching(/5 位數字/) } });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "00123", remittanceDate: "2099-01-01" })).rejects.toThrow(/匯款日期不可晚於今天/);
    await op("order.setRemittance", { orderId: created.id, remittanceLast5: "００１２３", remittanceDate: "2020-01-02" });
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00123");
    await op("order.setRemittance", { orderId: created.id, remittanceLast5: "00123", remittanceDate: todayTaipei() });
    expect((await orderDoc(created.id)).paymentStatus).toBe("UNPAID");
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00123");
    expect((await orderDoc(created.id)).remittanceDate).toBe(todayTaipei());

    await op("order.markPending", { orderId: created.id, reference: "顧客說已匯", remittanceLast5: "00124", remittanceDate: "2020-01-03" });
    const pending = await orderDoc(created.id);
    expect(pending.paymentStatus).toBe("PENDING_CONFIRMATION");
    expect(pending.remittanceLast5).toBe("00124");
    expect(pending.remittanceDate).toBe("2020-01-03");

    await op("order.confirmPayment", { orderId: created.id, reference: "00124" });
    await expect(op("order.setRemittance", { orderId: created.id, remittanceLast5: "99999" })).rejects.toThrow(/未付款或待對帳/);
    expect((await orderDoc(created.id)).remittanceLast5).toBe("00124");
  });
});

describe("出貨日期與 7-11", () => {
  it("交貨便編號必填、實際出貨日不能是未來、新出貨固定店到店；舊物流文字不會被清掉", async () => {
    const f = await baseFixture();
    const a = await op<{ id: string }>("order.create", { customerName: "出貨甲", expectedShipOn: "2099-12-15", pickupStoreName: "測試門市", pickupStoreNo: "001", items: item(f.v100.id), force: true });
    const today = todayTaipei();
    expect((await orderDoc(a.id)).expectedShipOn).toBe("2099-12-15");
    expect((await orderDoc(a.id)).pickupStoreName).toBe("測試門市");
    await expect(op("order.ship", { orderId: a.id, trackingNo: "FUT1", shippedOn: "2099-01-01", force: true })).rejects.toThrow(/實際出貨日不能晚於今天/);
    await expect(op("order.ship", { orderId: a.id, trackingNo: "   ", force: true })).rejects.toThrow(/請填寫 7-11 交貨便編號/);
    await expect(op("order.ship", { orderId: a.id, trackingNo: "", force: true })).rejects.toThrow(/請填寫 7-11 交貨便編號/);
    await op("order.ship", { orderId: a.id, carrier: "示範物流", carrierCode: "OTHER", trackingNo: " ab12 ", shippedOn: today, force: true });
    const sa = (await orderDoc(a.id)).shipment as { carrier: string; carrierCode: string; method: string; trackingNo: string; shippedOn: string };
    expect(sa.carrier).toBe("7-11 交貨便（店到店）");
    expect(sa.method).toBe("7-11 交貨便（店到店）");
    expect(sa.carrierCode).toBe("SEVEN");
    expect(sa.trackingNo).toBe("AB12");
    expect(sa.shippedOn).toBe(today);
    expect((await orderDoc(a.id)).expectedShipOn).toBe("2099-12-15");
    await expect(op("order.setPlan", { orderId: a.id, expectedShipOn: "2099-12-20" })).rejects.toThrow(/已出貨/);

    const b = await op<{ id: string }>("order.create", { customerName: "出貨乙", items: item(f.v100.id), force: true });
    await op("order.setPlan", { orderId: b.id, expectedShipOn: "2099-06-01", pickupStoreName: "新門市", pickupStoreNo: "9" });
    expect((await orderDoc(b.id)).pickupStoreName).toBe("新門市");
    await op("order.ship", { orderId: b.id, trackingNo: "past1", shippedOn: "2020-06-01", force: true });
    expect(((await orderDoc(b.id)).shipment as { shippedOn: string }).shippedOn).toBe("2020-06-01");
    expect((await orderDoc(b.id)).pickupStoreName).toBe("新門市");

    const c = await op<{ id: string }>("order.create", { customerName: "出貨丙", items: item(f.v100.id), force: true });
    await expect(op("order.ship", { orderId: c.id, trackingNo: "nostore", force: true })).rejects.toThrow(/請填寫取貨門市/);
    await op("order.ship", { orderId: c.id, trackingNo: "keep1", pickupStoreName: "市府門市", pickupStoreNo: "948", force: true });
    expect((await orderDoc(c.id)).pickupStoreName).toBe("市府門市");
    expect((await orderDoc(c.id)).pickupStoreNo).toBe("948");
    await db.collection(C.orders).doc(c.id).update({ "shipment.carrier": "黑貓宅急便", shippingMethod: "宅配" });
    await op("order.updateInfo", { orderId: c.id, customerName: "出貨丙", trackingNo: "keep2" });
    const sc = (await orderDoc(c.id)).shipment as { carrier: string; trackingNo: string };
    expect(sc.carrier).toBe("黑貓宅急便");
    expect(sc.trackingNo).toBe("KEEP2");
    expect((await orderDoc(c.id)).shippingMethod).toBe("宅配");
  });

  it("實際物流成本可以改成 70，負數不能出貨", async () => {
    const f = await baseFixture();
    const o = await op<{ id: string }>("order.create", { customerName: "運費", items: item(f.v100.id), force: true });
    await expect(op("order.ship", { orderId: o.id, trackingNo: "NEG1", pickupStoreName: "門市", shippingCost: "-1", force: true })).rejects.toMatchObject({ fieldErrors: { shippingCost: expect.stringMatching(/實際物流成本/) } });
    await op("order.ship", { orderId: o.id, trackingNo: "C70", pickupStoreName: "門市", shippingCost: "70", force: true });
    expect(((await orderDoc(o.id)).shipment as { shippingCost: string }).shippingCost).toBe("70.00");
    const costs = await docs(C.costs, "orderId", o.id);
    expect(costs.find((c) => c.category === "SHIPPING")?.amount).toBe("70.00");
  });

  it("只有明確送出我忘記了才接受空白編號；補填後寫操作紀錄", async () => {
    const f = await baseFixture();
    const o = await op<{ id: string }>("order.create", { customerName: "忘記編號", pickupStoreName: "測試門市", items: item(f.v100.id), force: true });
    await expect(op("order.ship", { orderId: o.id, pickupStoreName: "測試門市", force: true })).rejects.toThrow(/請填寫 7-11 交貨便編號/);
    const shipped = await op<{ message?: string }>("order.ship", { orderId: o.id, pickupStoreName: "測試門市", forgotTracking: true, force: true });
    expect(shipped.message).toBe("已標記出貨，記得補填交貨便編號");
    const row = await orderDoc(o.id);
    expect(row.fulfillmentStatus).toBe("SHIPPED");
    expect((row.shipment as { trackingNo: string | null; carrierCode: string }).trackingNo).toBeNull();
    expect((row.shipment as { carrierCode: string }).carrierCode).toBe("SEVEN");
    const shipLogs = await docs(C.audit, "entityId", o.id);
    expect(shipLogs.some((log) => String(log.summary).includes("出貨（編號未填）"))).toBe(true);
    await expect(op("order.setTrackingProvided", { orderId: o.id, provided: true })).rejects.toThrow(/請先填寫 7-11 交貨便編號/);
    await op("order.updateInfo", { orderId: o.id, customerName: "忘記編號", trackingNo: "fill9" });
    expect(((await orderDoc(o.id)).shipment as { trackingNo: string }).trackingNo).toBe("FILL9");
    const fillLogs = await docs(C.audit, "entityId", o.id);
    expect(fillLogs.some((log) => String(log.summary).includes("補填交貨便編號 FILL9"))).toBe(true);
  });
});

describe("Instagram 重複", () => {
  it("比對時去 @、去空白、轉小寫；顧客新增會擋下，同一筆可以改大小寫", async () => {
    await op("customer.save", { name: "甲", instagram: " @Ata_Coffee " });
    expect((await docs(C.customers)).find((x) => x.name === "甲")?.instagram).toBe("@ata_coffee");
    await expect(op("customer.save", { name: "乙", instagram: "ata_coffee" })).rejects.toThrow(/已有這位顧客：甲，請改用既有資料/);
    const id = (await docs(C.customers)).find((x) => x.name === "甲")!.id;
    await op("customer.save", { id, name: "甲", instagram: "ATA_COFFEE" });
    await db.collection(C.customers).doc("dup-b").set({ name: "乙舊", instagram: "@ata_coffee", code: "C-0099" });
    await op("customer.save", { id: "dup-b", name: "乙改名", instagram: "@ata_coffee" });
    expect((await docs(C.customers)).find((x) => x.id === "dup-b")?.name).toBe("乙改名");
    await op("customer.save", { name: "沒有帳號的丙" });
    await op("customer.save", { name: "沒有帳號的丁" });
    await expect(op("customer.save", { name: "錯字", instagram: "咖啡ata" })).rejects.toThrow(/只能有英數字/);
    await expect(op("customer.save", { name: "貼文", instagram: "https://www.instagram.com/p/AbCdEf/" })).rejects.toThrow(/貼文、限動/);
    await expect(op("customer.save", { name: "限動", instagram: "https://instagram.com/stories/ata_coffee/" })).rejects.toThrow(/貼文、限動/);
    expect((await docs(C.customers)).some((x) => x.instagram === "@ata" || x.instagram === "@p" || x.instagram === "@stories")).toBe(false);
    const profile = await op<{ id: string }>("customer.save", { name: "個人頁", instagram: "https://www.instagram.com/profile.only/" });
    expect((await docs(C.customers)).find((x) => x.id === profile.id)?.instagram).toBe("@profile.only");
  });
});

describe("收款資訊與回覆範本", () => {
  it("只有 ADMIN 可寫；未宣告欄位不會被存進去；STAFF／VIEWER 被拒", async () => {
    await seedRole("admin-a", "ADMIN");
    await seedRole("staff-1", "STAFF");
    await seedRole("viewer-1", "VIEWER");
    const admin = asUser("admin-a");
    const input = { bankName: "示範銀行", accountNumber: "請在設定頁填寫", accountName: "（範例戶名）", note: "開發用範例", qrPath: "brand/qr/11111111-1111-1111-1111-111111111111.png" };
    await expect(runOp("paymentInfo.save", input, asUser("staff-1"))).rejects.toThrow(/只有系統管理員可以修改收款資訊/);
    await expect(runOp("replyTemplate.save", { title: "範例", category: "GENERAL", content: "您好" }, asUser("viewer-1"))).rejects.toThrow(/只有系統管理員可以管理客服回覆範本/);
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
    await expect(runOp("replyTemplate.delete", { id: tpl.id }, asUser("staff-1"))).rejects.toThrow(/只有系統管理員/);
  });
});

/**
 * 代磨：同款不磨與代磨分列；修改訂單會刪除並重建明細，研磨與下單價格都要留著。
 */
import { beforeEach, describe, expect, it } from "vitest";
import { C } from "../../functions/src/types";
import { baseFixture, docs, op, orderDoc, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

async function enableGrind(f: Awaited<ReturnType<typeof baseFixture>>) {
  await op("product.save", { id: f.product.id, name: "ATA 001 耶加雪菲", category: "COFFEE_BEAN", coffeeId: f.coffee.id, status: "ACTIVE", grindable: true });
}

const linesOf = (orderId: string) => docs(C.orderItems, "orderId", orderId);

describe("代磨往返", () => {
  it("同款一包不磨一包代磨；修改後研磨、折扣與下單價格都還在", async () => {
    const f = await baseFixture();
    await enableGrind(f);
    const created = await op<{ id: string }>("order.create", {
      customerName: "代磨顧客",
      items: [
        { variantId: f.v100.id, quantity: "1", grind: "NONE", discount: "0" },
        { variantId: f.v100.id, quantity: "1", grind: "GROUND", discount: "20" },
      ],
      force: true,
    });
    let items = await linesOf(created.id);
    expect(items).toHaveLength(2);
    const none = items.find((i) => i.grind === "NONE");
    const ground = items.find((i) => i.grind === "GROUND");
    expect(none?.quantity).toBe(1);
    expect(ground?.quantity).toBe(1);
    expect(none?.unitPriceSnapshot).toBe("420.00");
    expect(ground?.unitPriceSnapshot).toBe("420.00");
    expect(ground?.discount).toBe("20.00");

    await op("variant.save", { id: f.v100.id, productId: f.product.id, name: "100g", salePrice: "999", fillWeightG: "100", stockPolicy: "STOCK_ONLY", status: "ACTIVE" });
    await op("order.update", {
      orderId: created.id,
      customerName: "代磨顧客",
      items: [
        { variantId: f.v100.id, quantity: "1", grind: "NONE", discount: "0" },
        { variantId: f.v100.id, quantity: "2", grind: "GROUND", discount: "10" },
      ],
      force: true,
    });
    items = await linesOf(created.id);
    expect(items).toHaveLength(2);
    const none2 = items.find((i) => i.grind === "NONE");
    const ground2 = items.find((i) => i.grind === "GROUND");
    expect(none2?.quantity).toBe(1);
    expect(none2?.discount).toBe("0.00");
    expect(ground2?.quantity).toBe(2);
    expect(ground2?.discount).toBe("10.00");
    expect(none2?.unitPriceSnapshot).toBe("420.00");
    expect(ground2?.unitPriceSnapshot).toBe("420.00");
    expect(items.every((i) => i.variantId === f.v100.id)).toBe(true);

    await op("order.update", {
      orderId: created.id,
      customerName: "代磨顧客改名",
      items: [
        { variantId: f.v100.id, quantity: "2", grind: "NONE", discount: "0" },
        { variantId: f.v100.id, quantity: "1", grind: "GROUND", discount: "10" },
      ],
      force: true,
    });
    items = await linesOf(created.id);
    expect(items.find((i) => i.grind === "NONE")?.quantity).toBe(2);
    expect(items.find((i) => i.grind === "GROUND")?.quantity).toBe(1);
    expect(items.find((i) => i.grind === "GROUND")?.unitPriceSnapshot).toBe("420.00");
    expect((await orderDoc(created.id)).customerName).toBe("代磨顧客改名");
  });

  it("可代磨沒帶研磨時存不磨；兩列代磨會合併數量", async () => {
    const f = await baseFixture();
    await enableGrind(f);
    const created = await op<{ id: string }>("order.create", {
      customerName: "預設不磨",
      items: [
        { variantId: f.v100.id, quantity: "1" },
        { variantId: f.v100.id, quantity: "1", grind: "GROUND" },
        { variantId: f.v100.id, quantity: "1", grind: "GROUND" },
      ],
      force: true,
    });
    const items = await linesOf(created.id);
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.grind === "NONE")?.quantity).toBe(1);
    expect(items.find((i) => i.grind === "GROUND")?.quantity).toBe(2);
  });

  it("不可代磨的商品拒絕代磨；沒帶或選不磨都不寫研磨", async () => {
    const drip = await op<{ id: string }>("product.save", { name: "濾掛", category: "DRIP_BAG", status: "ACTIVE" });
    const v = await op<{ id: string }>("variant.save", { productId: drip.id, name: "單包", salePrice: "40", stockPolicy: "NOT_TRACKED", status: "ACTIVE" });
    await expect(op("order.create", { customerName: "濾掛", items: [{ variantId: v.id, quantity: "1", grind: "GROUND" }] })).rejects.toThrow(/不能代磨/);
    const plain = await op<{ id: string }>("order.create", { customerName: "濾掛", items: [{ variantId: v.id, quantity: "1" }] });
    expect((await linesOf(plain.id))[0].grind).toBeNull();
    const explicit = await op<{ id: string }>("order.create", { customerName: "濾掛二", items: [{ variantId: v.id, quantity: "1", grind: "NONE" }] });
    expect((await linesOf(explicit.id))[0].grind).toBeNull();
    await op("order.update", { orderId: plain.id, customerName: "濾掛", items: [{ variantId: v.id, quantity: "2" }] });
    const after = await linesOf(plain.id);
    expect(after).toHaveLength(1);
    expect(after[0].grind).toBeNull();
    expect(after[0].quantity).toBe(2);
  });
});

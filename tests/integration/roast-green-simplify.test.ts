import { beforeEach, describe, expect, it } from "vitest";
import { C } from "../../functions/src/types";
import { baseFixture, db, docs, expectReconciled, lotOf, n, op, receiveGreen, resetDb, roast } from "../helpers";

beforeEach(resetDb);

describe("烘豆重量選填與待補資料", () => {
  it("舊前端完整欄位仍可過帳，庫存與失重率不變", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    const r = await roast(g.id, f.roaster.id, 500, 425);
    expect(n(r.batch.weightLossPercent)).toBe(15);
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4500);
    expect(n((await lotOf(r.roastedLotId)).onHand)).toBe(425);
    await expectReconciled();
  });

  it("已選豆子但缺少重量時可保存，只記錄已知庫存，失重率與成本為空", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    const created = await op<{ id: string }>("roast.create", { greenLotId: g.id, coffeeId: f.coffee.id, note: "先記一筆" });
    const b = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(b.status).toBe("POSTED");
    expect(b.greenWeightG).toBeNull();
    expect(b.roastedWeightG).toBeNull();
    expect(b.weightLossPercent).toBeNull();
    expect(b.greenCostTotal).toBeNull();
    expect(b.invLotId).toBe("");
    expect(n((await lotOf(g.lotId)).onHand)).toBe(5000);
    await expectReconciled();
  });

  it("之後補填重量只補記該項庫存，不會重複扣帳或入庫", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    const created = await op<{ id: string }>("roast.create", { greenLotId: g.id, roasterId: f.roaster.id, roastedAt: "2026-11-10T14:00", greenWeightG: "500" });
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4500);
    const mid = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(mid.invLotId).toBe("");
    await op("roast.update", { id: created.id, greenLotId: g.id, roasterId: f.roaster.id, roastedAt: "2026-11-10T14:00", greenWeightG: "500", roastedWeightG: "425" });
    const after = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(n(after.weightLossPercent)).toBe(15);
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4500);
    expect(n((await lotOf(after.invLotId)).onHand)).toBe(425);
    await op("roast.update", { id: created.id, greenLotId: g.id, roasterId: f.roaster.id, roastedAt: "2026-11-10T14:00", greenWeightG: "500", roastedWeightG: "425", note: "再存一次" });
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4500);
    expect(n((await lotOf(after.invLotId)).onHand)).toBe(425);
    await expectReconciled();
  });

  it("未選豆子可只寫備註存成待補資料，不動庫存；補豆子後才記已知異動", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    const created = await op<{ id: string }>("roast.create", { note: "來不及選豆子", greenWeightG: "300" });
    const draft = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(draft.status).toBe("DRAFT");
    expect(draft.coffeeId).toBeNull();
    expect(draft.coffeeName).toBe("來不及選豆子");
    expect(n((await lotOf(g.lotId)).onHand)).toBe(5000);
    await op("roast.update", { id: created.id, note: "改備註仍待補" });
    const again = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(again.status).toBe("DRAFT");
    expect(again.note).toBe("改備註仍待補");
    await op("roast.update", { id: created.id, greenLotId: g.id, greenWeightG: "300", roastedWeightG: "255", note: "改備註仍待補" });
    const posted = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(posted.status).toBe("POSTED");
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4700);
    expect(n((await lotOf(posted.invLotId)).onHand)).toBe(255);
    await expectReconciled();
  });

  it("刪除待補資料不退回庫存；缺重量的已選豆子刪除只退已記錄的異動", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    const pending = await op<{ id: string }>("roast.create", { note: "待刪" });
    await op("roast.delete", { id: pending.id, force: true });
    expect(n((await lotOf(g.lotId)).onHand)).toBe(5000);
    const partial = await op<{ id: string }>("roast.create", { greenLotId: g.id, greenWeightG: "400" });
    expect(n((await lotOf(g.lotId)).onHand)).toBe(4600);
    await op("roast.delete", { id: partial.id, force: true });
    expect(n((await lotOf(g.lotId)).onHand)).toBe(5000);
    await expectReconciled();
  });

  it("成本更正遇到缺重量不會算出 NaN 或除以零", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000, 600);
    const created = await op<{ id: string }>("roast.create", { greenLotId: g.id, roastedWeightG: "400" });
    await op("green.correctCost", { greenLotId: g.id, unitPricePerKg: "700", reason: "發票更正" });
    const b = (await db.collection(C.roastBatches).doc(created.id).get()).data()!;
    expect(b.greenCostTotal).toBeNull();
    expect(String(b.greenCostTotal)).not.toMatch(/NaN|Infinity/);
    await expectReconciled();
  });

  it("報表平均失重率只計算兩個重量都有的批次", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 5000);
    await roast(g.id, f.roaster.id, 500, 425);
    await op("roast.create", { greenLotId: g.id, roastedAt: "2026-11-10T14:00", greenWeightG: "500" });
    const loss = await op<{ avgWeightLossPct: string; excludedCount: number; roastCount: number }>("report.loss", { month: "2026-11" });
    expect(loss.avgWeightLossPct).toBe("15");
    expect(loss.excludedCount).toBe(1);
  });
});

describe("生豆進貨可建立新豆子，複製加貨另開批次", () => {
  it("新豆子可在進貨時建立，同名只提醒不擋", async () => {
    const f = await baseFixture();
    const first = await op<{ id: string; lotId: string; coffeeId: string }>("green.receive", { newCoffee: { nameZh: "新豆款" }, purchaseDate: "2026-11-01", receivedAt: "2026-11-02T10:00", purchasedWeightG: "1000", receivedWeightG: "1000", unitPricePerKg: "500" });
    const lot = (await db.collection(C.greenLots).doc(first.id).get()).data()!;
    expect(lot.coffeeName).toBe("新豆款");
    expect(first.coffeeId).toBe(lot.coffeeId);
    const second = await op<{ id: string; warnings?: string[] }>("green.receive", { newCoffee: { nameZh: "新豆款" }, purchaseDate: "2026-11-03", receivedAt: "2026-11-03T10:00", purchasedWeightG: "800", receivedWeightG: "800", unitPricePerKg: "520" });
    expect(second.id).toBeTruthy();
    const coffees = await docs(C.coffees);
    expect(coffees.filter((c) => c.nameZh === "新豆款")).toHaveLength(2);
    expect(f.coffee.id).toBeTruthy();
  });

  it("加貨另開批次，成本分開，同一支豆子庫存加總", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id, 1000, 600);
    const restock = await op<{ id: string; lotId: string }>("green.receive", { coffeeId: f.coffee.id, restockOfGreenLotId: g.id, purchaseDate: "2026-12-01", receivedAt: "2026-12-01T10:00", purchasedWeightG: "500", receivedWeightG: "500", unitPricePerKg: "800" });
    const a = (await db.collection(C.greenLots).doc(g.id).get()).data()!;
    const b = (await db.collection(C.greenLots).doc(restock.id).get()).data()!;
    expect(b.coffeeId).toBe(a.coffeeId);
    expect(b.costPerG).not.toBe(a.costPerG);
    expect(n((await lotOf(g.lotId)).onHand) + n((await lotOf(restock.lotId)).onHand)).toBe(1500);
    await expectReconciled();
  });
});

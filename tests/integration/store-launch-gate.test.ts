/**
 * 正式環境上線閘門：用 STORE_LAUNCH_GATE=1 在模擬器上模擬正式判斷。
 * 預設測試環境仍是 demo-ata-coffee，既有商城測試不受影響。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { C } from "../../functions/src/types";
import { DEFAULT_STORE } from "../../functions/src/shop/settings";
import { runShopOp, type ShopCtx } from "../../functions/src/shop/ops";
import { baseFixture, db, op, packageUnits, receiveGreen, resetDb, roast } from "../helpers";

const guest: ShopCtx["who"] = { uid: null };
let ipSeq = 0;
const shop = <T = Record<string, unknown>>(name: string, input: unknown) => runShopOp(name, input, { db, who: guest, ip: `g${ipSeq++}`, provider: null, allowMock: true }) as Promise<T>;

const contact = { name: "王小明", phone: "0912345678", email: "buyer@example.test" };
const pickup = { carrier: "SEVEN" as const, storeId: "123456", storeName: "測試門市" };
const officialBank = { bankName: "正式銀行", bankCode: "812", branch: "測試分行", accountNo: "123456789012", accountName: "ATA Coffee", isDemo: false, qrImage: "" };

async function storeFixture() {
  const f = await baseFixture();
  await op("store.product.save", { productId: f.product.id, status: "ACTIVE", slug: "yirgacheffe", flavor: "柑橘、花香", summary: "", images: [{ url: "https://example.test/a.jpg", alt: "" }], details: [], grindable: true, sortOrder: 0 });
  const g = await receiveGreen(f.coffee.id);
  const rb = await roast(g.id, f.roaster.id, 800, 680);
  await packageUnits(rb.roastedLotId, f.v100.id, 3);
  return f;
}

async function place(variantId: string) {
  const lines = [{ variantId, qty: 1 }];
  const q = (await shop<{ quote: { signature: string } }>("cart.quote", { lines })).quote;
  return shop<{ orderNo: string }>("order.create", { lines, contact, pickup, agree: true, signature: q.signature, idempotencyKey: `gate-${Math.random()}-${Date.now()}` });
}

function settingsInput(over: Record<string, unknown> = {}) {
  return {
    open: false,
    maintenance: false,
    maintenanceMessage: "",
    bank: officialBank,
    paymentDeadlineHours: DEFAULT_STORE.paymentDeadlineHours,
    paymentReminderHours: DEFAULT_STORE.paymentReminderHours,
    shipping: { fee: "60", freeThreshold: "1500", freeBasis: "AFTER_ITEM_DISCOUNT", isDemo: false },
    pickupChannels: DEFAULT_STORE.pickupChannels,
    prepDays: DEFAULT_STORE.prepDays,
    nonShipWeekdays: DEFAULT_STORE.nonShipWeekdays,
    nonShipDates: DEFAULT_STORE.nonShipDates,
    grindOptions: DEFAULT_STORE.grindOptions,
    minShelfDaysAtShip: DEFAULT_STORE.minShelfDaysAtShip,
    maxQtyPerLine: DEFAULT_STORE.maxQtyPerLine,
    service: DEFAULT_STORE.service,
    social: DEFAULT_STORE.social,
    business: DEFAULT_STORE.business,
    ...over,
  };
}

beforeEach(async () => {
  await resetDb();
  process.env.STORE_LAUNCH_GATE = "1";
});

afterEach(() => {
  delete process.env.STORE_LAUNCH_GATE;
});

describe("正式環境上線閘門", () => {
  it("沒有 settings/store：前台維護中，後端拒絕下單，後台仍可儲存設定", async () => {
    const f = await storeFixture();
    expect((await db.collection(C.settings).doc("store").get()).exists).toBe(false);
    const boot = await shop<{ settings: { open: boolean; maintenance: boolean; maintenanceMessage: string } }>("store.boot", {});
    expect(boot.settings).toMatchObject({ open: false, maintenance: true, maintenanceMessage: "商城維護中" });
    await expect(place(f.v100.id)).rejects.toMatchObject({ code: "STORE_CLOSED" });
    await expect(op("store.settings.save", settingsInput({ bank: DEFAULT_STORE.bank }))).resolves.toMatchObject({ message: "已儲存商城設定" });
    expect((await db.collection(C.settings).doc("store").get()).exists).toBe(true);
  });

  it("帳戶仍是示範：即使設定寫著開放，仍維護中且不能下單", async () => {
    const f = await storeFixture();
    await db.collection(C.settings).doc("store").set({ ...DEFAULT_STORE, open: true, maintenance: false });
    const boot = await shop<{ settings: { open: boolean; maintenance: boolean } }>("store.boot", {});
    expect(boot.settings).toMatchObject({ open: false, maintenance: true });
    await expect(place(f.v100.id)).rejects.toMatchObject({ code: "STORE_CLOSED" });
  });

  it("已填正式帳戶但尚未開啟：維護中且不能下單", async () => {
    const f = await storeFixture();
    await op("store.settings.save", settingsInput({ open: false, bank: officialBank }));
    const saved = (await db.collection(C.settings).doc("store").get()).data()!;
    expect(saved.bank.isDemo).toBe(false);
    expect(saved.open).toBe(false);
    const boot = await shop<{ settings: { open: boolean; maintenance: boolean } }>("store.boot", {});
    expect(boot.settings).toMatchObject({ open: false, maintenance: true });
    await expect(place(f.v100.id)).rejects.toMatchObject({ code: "STORE_CLOSED" });
  });

  it("正式帳戶且管理員明確開啟後：可以接單", async () => {
    const f = await storeFixture();
    await op("store.settings.save", settingsInput({ open: false, bank: officialBank }));
    await expect(place(f.v100.id)).rejects.toMatchObject({ code: "STORE_CLOSED" });
    await op("store.settings.save", settingsInput({ open: true, bank: officialBank }));
    const boot = await shop<{ settings: { open: boolean; maintenance: boolean } }>("store.boot", {});
    expect(boot.settings).toMatchObject({ open: true, maintenance: false });
    const created = await place(f.v100.id);
    expect(created.orderNo).toMatch(/^SO-/);
  });
});

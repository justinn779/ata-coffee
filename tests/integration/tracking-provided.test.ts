import { beforeEach, describe, expect, it } from "vitest";
import { baseFixture, docs, op, order, orderDoc, packageUnits, receiveGreen, resetDb, roast } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

describe("已提供給顧客", () => {
  it("勾選後記錄時間與操作人；編號變更會清掉", async () => {
    const f = await baseFixture();
    const g = await receiveGreen(f.coffee.id);
    const r = await roast(g.id, f.roaster.id);
    await packageUnits(r.roastedLotId, f.v100.id, 2);
    const o = await order(f.v100.id, 1);
    await op("order.confirmPayment", { orderId: o.id });
    await op("order.ship", { orderId: o.id, trackingNo: "AB12", pickupStoreName: "信義門市", shippingCost: "60" });
    await op("order.setTrackingProvided", { orderId: o.id, provided: true });
    const marked = await orderDoc(o.id);
    expect(marked.trackingProvidedAt).toBeTruthy();
    expect(marked.trackingProvidedBy).toBe("測試管理員");
    expect(marked.trackingProvidedNo).toBe("AB12");
    await op("order.updateInfo", { orderId: o.id, customerName: "測試顧客", trackingNo: "ZZ99" });
    const changed = await orderDoc(o.id);
    expect(changed.trackingProvidedAt).toBeNull();
    expect((changed.shipment as { trackingNo?: string }).trackingNo).toBe("ZZ99");
    const logs = await docs("auditLogs", "action", "order.setTrackingProvided");
    expect(String(logs[0]?.summary ?? "")).toContain("已提供交貨便編號給顧客");
  });
});

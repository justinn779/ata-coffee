import { describe, expect, it } from "vitest";
import { orderActionPlan, orderStepIndex } from "../../src/lib/order-actions";

const now = Date.parse("2026-12-17T04:00:00Z");

describe("訂單主要動作", () => {
  it("待收款還沒傳時，主按鈕是傳收款資訊", () => {
    const plan = orderActionPlan({ paymentStatus: "UNPAID", fulfillmentStatus: "READY_TO_SHIP" }, now);
    expect(plan.primary).toBe("sendPayment");
    expect(plan.secondary).toEqual(["confirmPayment", "markPending"]);
    expect(plan.more).toContain("cancel");
    expect(plan.more).not.toContain("confirmPayment");
  });

  it("待對帳只留確認入帳", () => {
    const plan = orderActionPlan({ paymentStatus: "PENDING_CONFIRMATION", fulfillmentStatus: "READY_TO_SHIP" }, now);
    expect(plan.primary).toBe("confirmPayment");
    expect(plan.secondary).toEqual([]);
  });

  it("待出貨主按鈕是標記出貨", () => {
    const plan = orderActionPlan({ paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP" }, now);
    expect(plan.primary).toBe("ship");
    expect(plan.secondary).toEqual(["print"]);
  });

  it("已出貨有單號時主按鈕是複製編號", () => {
    const plan = orderActionPlan({ paymentStatus: "PAID", fulfillmentStatus: "SHIPPED", shipment: { trackingNo: "ABC" } }, now);
    expect(plan.primary).toBe("copyTracking");
    expect(JSON.stringify(plan)).not.toContain("已提供");
  });

  it("進度條停在已入帳之前的步驟", () => {
    expect(orderStepIndex({ paymentStatus: "UNPAID", fulfillmentStatus: "PENDING" }, now)).toBe(0);
    expect(orderStepIndex({ paymentStatus: "UNPAID", fulfillmentStatus: "PENDING", paymentInfoSentAt: "2026-12-17T01:00:00Z" }, now)).toBe(1);
    expect(orderStepIndex({ paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP" }, now)).toBe(2);
    expect(orderStepIndex({ paymentStatus: "PAID", fulfillmentStatus: "SHIPPED" }, now)).toBe(3);
    expect(orderStepIndex({ paymentStatus: "UNPAID", fulfillmentStatus: "CANCELLED" }, now)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { compareCollect, orderInTab, printSelection, remitInRange, resolveOrderTab } from "../../src/lib/order-tabs";

const NOW = Date.parse("2026-12-17T04:00:00Z");

describe("訂單分頁與匯款日期", () => {
  it("舊網址仍打開對應分頁", () => {
    expect(resolveOrderTab({ pay: "pending" })).toBe("pending");
    expect(resolveOrderTab({ pay: "overdue" })).toBe("collect");
    expect(resolveOrderTab({ ful: "READY_TO_SHIP" })).toBe("ship");
    expect(resolveOrderTab({ ful: "SHIPPED" })).toBe("shipped");
    expect(resolveOrderTab({})).toBe("all");
  });

  it("近 7 天含今天，空白日期只有全部會留著", () => {
    expect(remitInRange("2026-12-17", "today", NOW)).toBe(true);
    expect(remitInRange("2026-12-16", "yesterday", NOW)).toBe(true);
    expect(remitInRange("2026-12-11", "7d", NOW)).toBe(true);
    expect(remitInRange("2026-12-10", "7d", NOW)).toBe(false);
    expect(remitInRange("2026-12-01", "month", NOW)).toBe(true);
    expect(remitInRange("2026-11-30", "month", NOW)).toBe(false);
    expect(remitInRange("", "today", NOW)).toBe(false);
    expect(remitInRange("", "", NOW)).toBe(true);
    expect(remitInRange("00000", "today", NOW)).toBe(false);
  });

  it("待收款把還沒傳的排最前", () => {
    const rows = [
      { paymentStatus: "UNPAID", fulfillmentStatus: "PENDING", paymentInfoSentAt: "2026-12-16T00:00:00Z", orderedAt: "2026-12-01" },
      { paymentStatus: "UNPAID", fulfillmentStatus: "PENDING", paymentInfoSentAt: null, orderedAt: "2026-12-15" },
    ];
    const sorted = [...rows].sort(compareCollect(NOW));
    expect(sorted[0].paymentInfoSentAt).toBeNull();
    expect(orderInTab(rows[0], "collect", NOW)).toBe(true);
  });

  it("未收款不進列印", () => {
    const picked = printSelection([
      { id: "a", paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP" },
      { id: "b", paymentStatus: "UNPAID", fulfillmentStatus: "PENDING" },
      { id: "c", paymentStatus: "PENDING_CONFIRMATION", fulfillmentStatus: "READY_TO_SHIP" },
    ]);
    expect(picked.ids).toEqual(["a"]);
    expect(picked.excluded).toBe(2);
  });
});

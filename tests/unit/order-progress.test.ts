import { describe, expect, it } from "vitest";
import { isPackQueue, isToShipQueue, orderProgress, paymentNote, progressText } from "../../src/lib/order-progress";
import { greetingWord, todayQueues } from "../../src/lib/today-queues";

const PAYMENTS = ["UNPAID", "PENDING_CONFIRMATION", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"] as const;
const FULFILLMENTS = ["PENDING", "AWAITING_PACKAGING", "READY_TO_SHIP", "SHIPPED", "COMPLETED", "RETURN_PROCESSING", "CANCELLED"] as const;

/** 規格 3.1 的 5×7。未付款且未出貨的收款小字，這張表用「尚未傳收款資訊」。 */
const MATRIX: Record<string, string> = {
  "UNPAID|PENDING": "待收款・尚未傳收款資訊・備貨中",
  "UNPAID|AWAITING_PACKAGING": "待收款・尚未傳收款資訊・需分裝",
  "UNPAID|READY_TO_SHIP": "待收款・尚未傳收款資訊",
  "UNPAID|SHIPPED": "已出貨・未收款",
  "UNPAID|COMPLETED": "已完成・未收款",
  "UNPAID|RETURN_PROCESSING": "退貨處理中・未收款",
  "UNPAID|CANCELLED": "已取消",
  "PENDING_CONFIRMATION|PENDING": "待對帳・備貨中",
  "PENDING_CONFIRMATION|AWAITING_PACKAGING": "待對帳・需分裝",
  "PENDING_CONFIRMATION|READY_TO_SHIP": "待對帳",
  "PENDING_CONFIRMATION|SHIPPED": "已出貨・待對帳",
  "PENDING_CONFIRMATION|COMPLETED": "已完成・待對帳",
  "PENDING_CONFIRMATION|RETURN_PROCESSING": "退貨處理中・待對帳",
  "PENDING_CONFIRMATION|CANCELLED": "已取消",
  "PAID|PENDING": "待出貨・備貨中",
  "PAID|AWAITING_PACKAGING": "待出貨・需分裝",
  "PAID|READY_TO_SHIP": "待出貨",
  "PAID|SHIPPED": "已出貨",
  "PAID|COMPLETED": "已完成",
  "PAID|RETURN_PROCESSING": "退貨處理中",
  "PAID|CANCELLED": "已取消・已收款，請確認是否退款",
  "PARTIALLY_REFUNDED|PENDING": "待出貨・部分退款・備貨中",
  "PARTIALLY_REFUNDED|AWAITING_PACKAGING": "待出貨・部分退款・需分裝",
  "PARTIALLY_REFUNDED|READY_TO_SHIP": "待出貨・部分退款",
  "PARTIALLY_REFUNDED|SHIPPED": "已出貨・部分退款",
  "PARTIALLY_REFUNDED|COMPLETED": "已完成・部分退款",
  "PARTIALLY_REFUNDED|RETURN_PROCESSING": "退貨處理中・部分退款",
  "PARTIALLY_REFUNDED|CANCELLED": "已取消・已收款，請確認是否退款",
  "REFUNDED|PENDING": "已退款・請確認是否取消",
  "REFUNDED|AWAITING_PACKAGING": "已退款・請確認是否取消",
  "REFUNDED|READY_TO_SHIP": "已退款・請確認是否取消",
  "REFUNDED|SHIPPED": "已出貨・已退款",
  "REFUNDED|COMPLETED": "已完成・已退款",
  "REFUNDED|RETURN_PROCESSING": "退貨處理中・已退款",
  "REFUNDED|CANCELLED": "已取消",
};

const TONE: Record<string, string> = {
  待收款: "warning",
  待對帳: "info",
  待出貨: "info",
  已出貨: "sage",
  已完成: "sage",
  退貨處理中: "warning",
  已退款: "neutral",
  已取消: "neutral",
};

describe("訂單進度 5×7", () => {
  it("35 格與規格逐格相同，而且不出現可出貨", () => {
    expect(Object.keys(MATRIX)).toHaveLength(35);
    for (const pay of PAYMENTS) {
      for (const ful of FULFILLMENTS) {
        const progress = orderProgress({ paymentStatus: pay, fulfillmentStatus: ful, paymentInfoSentAt: null }, 0);
        const text = progressText(progress);
        expect(text, `${pay} × ${ful}`).toBe(MATRIX[`${pay}|${ful}`]);
        expect(text).not.toContain("可出貨");
        expect(progress.tone).toBe(TONE[progress.label]);
      }
    }
  });

  it("未付款的收款小字：尚未傳、倒數、已逾期", () => {
    const now = Date.parse("2026-12-17T04:00:00.000Z");
    expect(paymentNote(null, now).text).toBe("尚未傳收款資訊");
    expect(paymentNote(new Date(now - 2 * 60 * 60 * 1000).toISOString(), now).text).toBe("剩 22 小時");
    expect(paymentNote(new Date(now - (24 * 60 - 30) * 60 * 1000).toISOString(), now).text).toBe("剩 30 分鐘");
    expect(paymentNote(new Date(now - 26 * 60 * 60 * 1000).toISOString(), now)).toMatchObject({ text: "已逾期", tone: "danger", badge: true });
    expect(paymentNote(new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString(), now)).toMatchObject({ text: "已逾期 3 天", tone: "danger", badge: true });

    const overdue = orderProgress({ paymentStatus: "UNPAID", fulfillmentStatus: "READY_TO_SHIP", paymentInfoSentAt: new Date(now - 26 * 60 * 60 * 1000).toISOString() }, now);
    expect(progressText(overdue)).toBe("待收款・已逾期");
    expect(overdue.label).toBe("待收款");
    expect(overdue.notes[0]?.badge).toBe(true);
  });

  it("未付款或不追蹤庫存的可出貨單不算待出貨，待對帳也不算", () => {
    const unpaidReady = { paymentStatus: "UNPAID", fulfillmentStatus: "READY_TO_SHIP", paymentInfoSentAt: null };
    expect(isToShipQueue(unpaidReady)).toBe(false);
    expect(isPackQueue(unpaidReady)).toBe(false);
    expect(isToShipQueue({ paymentStatus: "PENDING_CONFIRMATION", fulfillmentStatus: "READY_TO_SHIP" })).toBe(false);
    expect(isToShipQueue({ paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP" })).toBe(true);
    expect(isToShipQueue({ paymentStatus: "PARTIALLY_REFUNDED", fulfillmentStatus: "READY_TO_SHIP" })).toBe(true);
    expect(isToShipQueue({ paymentStatus: "PARTIALLY_REFUNDED", fulfillmentStatus: "PENDING" })).toBe(false);
    expect(isToShipQueue({ paymentStatus: "PAID", fulfillmentStatus: "PENDING" })).toBe(false);
    expect(isToShipQueue({ paymentStatus: "PAID", fulfillmentStatus: "AWAITING_PACKAGING" })).toBe(false);
    expect(isPackQueue({ paymentStatus: "PAID", fulfillmentStatus: "AWAITING_PACKAGING" })).toBe(true);
    expect(isPackQueue({ paymentStatus: "UNPAID", fulfillmentStatus: "AWAITING_PACKAGING" })).toBe(false);
    expect(isPackQueue({ paymentStatus: "REFUNDED", fulfillmentStatus: "AWAITING_PACKAGING" })).toBe(false);
  });
});

describe("今日待辦分類", () => {
  const now = Date.parse("2026-12-17T04:00:00.000Z");
  const orders = [
    { id: "a", paymentStatus: "UNPAID", fulfillmentStatus: "READY_TO_SHIP", paymentInfoSentAt: null, orderedAt: "2026-12-17T01:00:00.000Z" },
    { id: "b", paymentStatus: "UNPAID", fulfillmentStatus: "READY_TO_SHIP", paymentInfoSentAt: "2026-12-10T01:00:00.000Z", orderedAt: "2026-12-10T00:00:00.000Z" },
    { id: "c", paymentStatus: "PENDING_CONFIRMATION", fulfillmentStatus: "READY_TO_SHIP", orderedAt: "2026-12-16T00:00:00.000Z" },
    { id: "d", paymentStatus: "PAID", fulfillmentStatus: "READY_TO_SHIP", paidAt: "2026-12-17T02:00:00.000Z", orderedAt: "2026-12-17T00:00:00.000Z" },
    { id: "e", paymentStatus: "PAID", fulfillmentStatus: "AWAITING_PACKAGING", orderedAt: "2026-12-15T00:00:00.000Z" },
    { id: "f", paymentStatus: "UNPAID", fulfillmentStatus: "AWAITING_PACKAGING", paymentInfoSentAt: null, orderedAt: "2026-12-14T00:00:00.000Z" },
  ];

  it("待出貨只算已付款且貨已備妥，未付款的可出貨單改去收款或逾期", () => {
    const queues = todayQueues(orders, now);
    expect(queues.ship.map((o) => o.id)).toEqual(["d"]);
    expect(queues.pack.map((o) => o.id)).toEqual(["e"]);
    expect(queues.reconcile.map((o) => o.id)).toEqual(["c"]);
    expect(queues.collect.map((o) => o.id)).toEqual(["f", "a"]);
    expect(queues.overdue.map((o) => o.id)).toEqual(["b"]);
  });

  it("問候依台北小時", () => {
    expect(greetingWord(4)).toBe("晚安");
    expect(greetingWord(5)).toBe("早安");
    expect(greetingWord(10)).toBe("早安");
    expect(greetingWord(11)).toBe("午安");
    expect(greetingWord(16)).toBe("午安");
    expect(greetingWord(17)).toBe("晚安");
  });
});

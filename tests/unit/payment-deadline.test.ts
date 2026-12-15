import { describe, expect, it } from "vitest";
import { deadlineView, fmtTaipeiClock, isOverdueUnpaid, paymentDueAt } from "../../src/lib/payment-deadline";

/** 2026-12-16 14:30 臺北 = 06:30 UTC */
const sent = "2026-12-16T06:30:00.000Z";

describe("匯款期限", () => {
  it("從已傳收款資訊起算 24 小時", () => {
    expect(paymentDueAt(sent)).toBe(Date.parse("2026-12-17T06:30:00.000Z"));
    expect(fmtTaipeiClock(sent)).toBe("12/16（三）14:30");
    expect(fmtTaipeiClock(paymentDueAt(sent))).toBe("12/17（四）14:30");
  });

  it("08:29 仍是期限內，08:30 起快到期，14:31 起逾期", () => {
    const before = deadlineView(sent, Date.parse("2026-12-17T00:29:00.000Z"));
    expect(before.overdue).toBe(false);
    expect(before.tone).toBe("neutral");
    const warn = deadlineView(sent, Date.parse("2026-12-17T00:30:00.000Z"));
    expect(warn).toMatchObject({ overdue: false, tone: "warning", text: "剩 6 小時" });
    const late = deadlineView(sent, Date.parse("2026-12-17T06:31:00.000Z"));
    expect(late).toMatchObject({ overdue: true, tone: "danger", text: "已逾期 1 小時" });
    const twoDays = deadlineView(sent, Date.parse("2026-12-19T06:30:00.000Z"));
    expect(twoDays.text).toBe("已逾期 2 天");
  });

  it("沒有已傳時間、或已不是未付款，就不算逾期", () => {
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", paymentInfoSentAt: null }, Date.now())).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "PENDING_CONFIRMATION", paymentInfoSentAt: sent }, Date.parse("2026-12-20T00:00:00.000Z"))).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", fulfillmentStatus: "CANCELLED", paymentInfoSentAt: sent }, Date.parse("2026-12-20T00:00:00.000Z"))).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", paymentInfoSentAt: sent }, Date.parse("2026-12-17T06:31:00.000Z"))).toBe(true);
  });
});

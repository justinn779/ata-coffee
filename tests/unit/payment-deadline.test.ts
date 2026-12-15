import { describe, expect, it } from "vitest";
import { deadlineView, fmtTaipeiClock, fmtTaipeiYmd, isOverdueUnpaid, paymentDueAt } from "../../src/lib/payment-deadline";

/** 2026-12-16 14:30 臺北 = 06:30 UTC。台灣沒有日光節約時間。 */
const sent = "2026-12-16T06:30:00.000Z";
/** 2026-12-15 15:43 臺北 */
const afternoon = "2026-12-15T07:43:00.000Z";

describe("匯款期限", () => {
  it("從已傳收款資訊起算 24 小時，日期用台北時間", () => {
    expect(paymentDueAt(sent)).toBe(Date.parse("2026-12-17T06:30:00.000Z"));
    expect(fmtTaipeiClock(sent)).toBe("12/16（三）14:30");
    expect(fmtTaipeiClock(paymentDueAt(sent))).toBe("12/17（四）14:30");
    expect(fmtTaipeiClock(afternoon)).toBe("12/15（二）15:43");
    expect(fmtTaipeiClock(paymentDueAt(afternoon))).toBe("12/16（三）15:43");
    expect(fmtTaipeiYmd("2026-12-14")).toBe("12/14（一）");
  });

  it("剛記下顯示剩 24 小時；不到 1 小時改成分鐘；5 小時 20 分進位成 6 小時", () => {
    expect(deadlineView(afternoon, Date.parse(afternoon) - 30 * 1000).text).toBe("剩 24 小時");
    expect(deadlineView(afternoon, Date.parse(afternoon)).text).toBe("剩 24 小時");
    const ten = deadlineView(afternoon, Date.parse(afternoon) + 10 * 60 * 1000);
    expect(ten).toMatchObject({ overdue: false, tone: "neutral", text: "剩 24 小時" });
    const fifty = deadlineView(afternoon, paymentDueAt(afternoon) - 50 * 60 * 1000);
    expect(fifty).toMatchObject({ overdue: false, tone: "warning", text: "剩 50 分鐘" });
    const fiveTwenty = deadlineView(afternoon, paymentDueAt(afternoon) - (5 * 60 + 20) * 60 * 1000);
    expect(fiveTwenty).toMatchObject({ overdue: false, tone: "warning", text: "剩 6 小時" });
  });

  it("剩超過 6 小時是一般色，6 小時以內是警示色，逾期超過一天才寫天", () => {
    const before = deadlineView(sent, Date.parse("2026-12-17T00:29:00.000Z"));
    expect(before).toMatchObject({ overdue: false, tone: "neutral", text: "剩 7 小時" });
    const warn = deadlineView(sent, Date.parse("2026-12-17T00:30:00.000Z"));
    expect(warn).toMatchObject({ overdue: false, tone: "warning", text: "剩 6 小時" });
    const late = deadlineView(sent, Date.parse("2026-12-17T06:31:00.000Z"));
    expect(late).toMatchObject({ overdue: true, tone: "danger", text: "已逾期 1 分鐘" });
    expect(deadlineView(afternoon, paymentDueAt(afternoon) + 60 * 1000).text).toBe("已逾期 1 分鐘");
  });

  it("把時間改到 12/1 才會逾期 13 天；15:43 記下的單隔天只逾期 1 天，不會是 13 天或 25 小時", () => {
    const backdated = "2026-12-01T02:00:00.000Z";
    expect(fmtTaipeiClock(backdated)).toBe("12/1（二）10:00");
    expect(fmtTaipeiClock(paymentDueAt(backdated))).toBe("12/2（三）10:00");
    expect(deadlineView(backdated, Date.parse("2026-12-15T07:43:00.000Z")).text).toBe("已逾期 13 天");
    expect(deadlineView(afternoon, Date.parse("2026-12-16T07:43:00.000Z")).text).toBe("已逾期 1 分鐘");
    expect(deadlineView(afternoon, Date.parse("2026-12-17T07:43:00.000Z")).text).toBe("已逾期 1 天");
  });

  it("沒有已傳時間、或已不是未付款，就不算逾期", () => {
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", paymentInfoSentAt: null }, Date.now())).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "PENDING_CONFIRMATION", paymentInfoSentAt: sent }, Date.parse("2026-12-20T00:00:00.000Z"))).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", fulfillmentStatus: "CANCELLED", paymentInfoSentAt: sent }, Date.parse("2026-12-20T00:00:00.000Z"))).toBe(false);
    expect(isOverdueUnpaid({ paymentStatus: "UNPAID", paymentInfoSentAt: sent }, Date.parse("2026-12-17T06:31:00.000Z"))).toBe(true);
  });
});

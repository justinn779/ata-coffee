import { describe, expect, it } from "vitest";
import { lineNet, orderMargin } from "../../src/lib/margin";
import { lastDayOfMonth, monthRangeTaipei, taipeiDateRange } from "../../src/lib/time";

const tax = { taxMode: "INCLUSIVE" as const, taxRate: "0.05" };

describe("商品毛利未稅", () => {
  it("含稅 999／1000／1001 與手算一致，折抵只扣一次", () => {
    expect(lineNet(999, "INCLUSIVE", "0.05").toFixed(2)).toBe("951.43");
    expect(lineNet(1000, "INCLUSIVE", "0.05").toFixed(2)).toBe("952.38");
    expect(lineNet(1001, "INCLUSIVE", "0.05").toFixed(2)).toBe("953.33");

    const under = orderMargin({ ...tax, netSales: "951.43", orderDiscount: 0, shippingFee: 60, refunds: 0, productCost: 100, directCosts: 0 });
    expect(under.grossProfit).toBe("851.43");
    expect(under.grossMarginPct).toBe("89.5");
    expect(under.shippingIncome).toBe("57.14");
    expect(under.shippingInclusiveProfit).toBeNull();
    expect(under.belowFloor).toBe(false);
    expect(under.contribution).toBe("908.57");

    const at = orderMargin({ ...tax, netSales: "952.38", orderDiscount: 50, shippingFee: 0, refunds: 0, productCost: 100, shippingCost: 30, directCosts: 30 });
    expect(at.orderDiscount).toBe("47.62");
    expect(at.grossProfit).toBe("804.76");
    expect(at.grossMarginPct).toBe("88.9");
    expect(at.shippingInclusiveProfit).toBe("774.76");
    expect(at.contribution).toBe("774.76");

    const over = orderMargin({ ...tax, netSales: "953.33", orderDiscount: 50, shippingFee: 0, refunds: 0, productCost: 100, directCosts: 0 });
    expect(over.grossProfit).toBe("805.71");
    expect(over.grossMarginPct).toBe("89");
    expect(over.contribution).toBe("805.71");
  });

  it("外加稅與不計稅不把折抵、運費、退款再除一次；含稅退款 210 是未稅 200", () => {
    const exclusive = orderMargin({ taxMode: "EXCLUSIVE", taxRate: "0.05", netSales: 999, orderDiscount: 0, shippingFee: 60, refunds: 0, productCost: 100 });
    expect(exclusive.netSales).toBe("999.00");
    expect(exclusive.shippingIncome).toBe("60.00");
    expect(exclusive.grossProfit).toBe("899.00");
    const none = orderMargin({ taxMode: "NONE", taxRate: 0, netSales: 1000, orderDiscount: 50, shippingFee: 0, refunds: 0, productCost: 100 });
    expect(none.orderDiscount).toBe("50.00");
    expect(none.grossProfit).toBe("850.00");
    const refunded = orderMargin({ ...tax, netSales: "951.43", orderDiscount: 0, shippingFee: 60, refunds: 210, productCost: 100 });
    expect(refunded.refunds).toBe("200.00");
    expect(refunded.grossProfit).toBe("651.43");
  });

  it("整月日期範圍與月報區間相同", () => {
    const month = monthRangeTaipei("2026-12");
    const days = taipeiDateRange("2026-12-01", lastDayOfMonth("2026-12"));
    expect(days.start.toISOString()).toBe(month.start.toISOString());
    expect(days.end.toISOString()).toBe(month.end.toISOString());
    expect(lastDayOfMonth("2026-02")).toBe("2026-02-28");
  });
});

import { describe, expect, it } from "vitest";
import { SAMPLE_REPLY_TEMPLATES } from "../../scripts/reply-templates";
import { renderReplyWithoutOrder } from "../../src/lib/reply";
import {
  DISCOUNT_TOO_BIG,
  INT_AMOUNT_ERROR,
  NEGATIVE_PAYABLE,
  amountHint,
  applySubtotal,
  checkAmountInputs,
  editShippingOrDiscount,
  openAmountState,
  quoteOrderAmounts,
  restoreAutomatic,
  ruleDifferenceLine,
  settleOrderAmounts,
} from "../../src/lib/order-amounts";

describe("運費與折抵規則", () => {
  it("999／1,000／1,001 邊界", () => {
    expect(quoteOrderAmounts(999)).toEqual({ shippingFee: 60, orderDiscount: 0 });
    expect(quoteOrderAmounts(1000)).toEqual({ shippingFee: 0, orderDiscount: 50 });
    expect(quoteOrderAmounts(1001)).toEqual({ shippingFee: 0, orderDiscount: 50 });
    expect(amountHint(999)).toBe("再買 NT$1 就免運，再折 NT$50");
    expect(amountHint(1000)).toBe("已滿 NT$1,000：免運，再折 NT$50");
    expect(amountHint(1001)).toBe("已滿 NT$1,000：免運，再折 NT$50");
    expect(ruleDifferenceLine(999)).toBe("依規則應為：運費 NT$60／折抵 NT$0");
    expect(ruleDifferenceLine(1000)).toBe("依規則應為：運費 NT$0／折抵 NT$50");
  });

  it("手動模式改數量不覆蓋，恢復自動才重算", () => {
    let state = openAmountState(null, 999);
    expect(state).toEqual({ lock: "auto", shippingFee: 60, orderDiscount: 0 });
    state = applySubtotal(state, 1000);
    expect(state).toEqual({ lock: "auto", shippingFee: 0, orderDiscount: 50 });
    state = editShippingOrDiscount(state, { shippingFee: 30 });
    expect(state).toEqual({ lock: "manual", shippingFee: 30, orderDiscount: 50 });
    state = applySubtotal(state, 1001);
    expect(state).toEqual({ lock: "manual", shippingFee: 30, orderDiscount: 50 });
    state = editShippingOrDiscount(state, { orderDiscount: 10 });
    expect(state.lock).toBe("manual");
    expect(state.shippingFee).toBe(30);
    expect(state.orderDiscount).toBe(10);
    expect(applySubtotal(state, 999)).toEqual(state);
    expect(restoreAutomatic(1001)).toEqual({ lock: "auto", shippingFee: 0, orderDiscount: 50 });
    expect(restoreAutomatic(999)).toEqual({ lock: "auto", shippingFee: 60, orderDiscount: 0 });
  });

  it("沒有自動／手動標記的舊訂單，小計再怎麼變都不改運費和折抵", () => {
    const legacy = openAmountState({ shippingFee: "80.00", orderDiscount: "10.00" }, 1500);
    expect(legacy.lock).toBe("legacy");
    expect(applySubtotal(legacy, 999)).toEqual(legacy);
    expect(applySubtotal(legacy, 1000)).toEqual(legacy);
    expect(applySubtotal(legacy, 1001)).toEqual(legacy);
    const missingDiscount = openAmountState({ shippingFee: "60.00" }, 2000);
    expect(missingDiscount).toEqual({ lock: "legacy", shippingFee: 60, orderDiscount: 0 });
    expect(applySubtotal(missingDiscount, 500).shippingFee).toBe(60);
  });

  it("後端結算不信任前端總額", () => {
    const auto = settleOrderAmounts({ subtotal: 999, amountMode: "auto", shippingFee: 0, orderDiscount: 999 });
    expect(auto.amountMode).toBe("auto");
    expect(auto.shippingFee.toNumber()).toBe(60);
    expect(auto.orderDiscount.toNumber()).toBe(0);
    expect(auto.total.toNumber()).toBe(1059);
    expect(settleOrderAmounts({ subtotal: 1000, amountMode: "auto", shippingFee: 60, orderDiscount: 0 }).total.toNumber()).toBe(950);
    expect(settleOrderAmounts({ subtotal: 1001, amountMode: "auto" }).orderDiscount.toNumber()).toBe(50);
    const manual = settleOrderAmounts({ subtotal: 1001, amountMode: "manual", shippingFee: 80, orderDiscount: 10 });
    expect(manual.amountMode).toBe("manual");
    expect(manual.shippingFee.toNumber()).toBe(80);
    expect(manual.orderDiscount.toNumber()).toBe(10);
    expect(manual.total.toNumber()).toBe(1071);
    const legacy = settleOrderAmounts({ subtotal: 1500, shippingFee: "60.00" });
    expect(legacy.amountMode).toBeNull();
    expect(legacy.shippingFee.toNumber()).toBe(60);
    expect(legacy.orderDiscount.toNumber()).toBe(0);
    expect(legacy.total.toNumber()).toBe(1560);
  });

  it("上線前的小數運費，沒改運費和折抵就原值保留", () => {
    const stored = { shippingFee: "60.50", orderDiscount: "0.00" };
    const kept = settleOrderAmounts({ subtotal: 1500, shippingFee: "60.5", orderDiscount: "0", legacyStored: stored });
    expect(kept.fieldErrors).toBeUndefined();
    expect(kept.amountMode).toBeNull();
    expect(kept.shippingFee.toFixed(2)).toBe("60.50");
    expect(kept.orderDiscount.toFixed(2)).toBe("0.00");
    expect(kept.total.toFixed(2)).toBe("1560.50");
    expect(openAmountState({ shippingFee: "60.50" }, 380).shippingFee).toBe(60.5);

    const changedFee = settleOrderAmounts({ subtotal: 1500, shippingFee: "70.50", orderDiscount: 0, legacyStored: stored });
    expect(changedFee.fieldErrors?.shippingFee).toBe(INT_AMOUNT_ERROR);

    const changedDiscount = settleOrderAmounts({ subtotal: 1500, shippingFee: "60.50", orderDiscount: 10, legacyStored: stored });
    expect(changedDiscount.fieldErrors?.shippingFee).toBe(INT_AMOUNT_ERROR);

    const manual = settleOrderAmounts({ subtotal: 1500, amountMode: "manual", shippingFee: "60.50", orderDiscount: 0, legacyStored: stored });
    expect(manual.fieldErrors?.shippingFee).toBe(INT_AMOUNT_ERROR);

    const restored = settleOrderAmounts({ subtotal: 1500, amountMode: "auto", shippingFee: "60.50", orderDiscount: 0, legacyStored: stored });
    expect(restored.amountMode).toBe("auto");
    expect(restored.shippingFee.toNumber()).toBe(0);
    expect(restored.orderDiscount.toNumber()).toBe(50);
    expect(restored.fieldErrors).toBeUndefined();
  });

  it("運費和折抵只能是 0 以上的整數，折抵不可使應付總額為負", () => {
    expect(checkAmountInputs(999, "60.5", "0").issues.shippingFee).toBe(INT_AMOUNT_ERROR);
    expect(checkAmountInputs(999, "-1", "0").issues.shippingFee).toBe(INT_AMOUNT_ERROR);
    expect(checkAmountInputs(999, "", "0").issues.shippingFee).toBe(INT_AMOUNT_ERROR);
    expect(checkAmountInputs(999, "abc", "1.2").issues.orderDiscount).toBe(INT_AMOUNT_ERROR);
    const over = checkAmountInputs(100, 0, 5000);
    expect(over.issues.orderDiscount).toBe(DISCOUNT_TOO_BIG);
    expect(over.issues.total).toBe(NEGATIVE_PAYABLE);
    expect(settleOrderAmounts({ subtotal: 100, amountMode: "manual", shippingFee: "1.5", orderDiscount: 0 }).fieldErrors?.shippingFee).toBe(INT_AMOUNT_ERROR);
  });

  it("候補範本沒有訂單時不出現 undefined 或變數", () => {
    const tpl = SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "售完／候補");
    const text = renderReplyWithoutOrder(tpl?.content ?? "");
    expect(text).not.toContain("undefined");
    expect(text).not.toContain("{{");
    expect(text).toContain("若您願意候補");
    expect(text).not.toContain("不需要先付款");
  });
});

import { describe, expect, it } from "vitest";
import { shouldRecordPaymentSent } from "../../src/lib/clipboard";

describe("複製並開始計時", () => {
  it("只有複製成功而且還沒記過才寫時間", () => {
    expect(shouldRecordPaymentSent("ok", false)).toBe(true);
    expect(shouldRecordPaymentSent("ok", true)).toBe(false);
    expect(shouldRecordPaymentSent("manual", false)).toBe(false);
  });
});

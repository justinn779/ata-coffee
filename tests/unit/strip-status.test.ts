import { describe, expect, it } from "vitest";
import { stripStatusCode } from "../../src/lib/errors";

describe("拿掉錯誤訊息上的 HTTP 狀態碼", () => {
  it("去掉句尾的狀態碼，金額裡的數字留著", () => {
    expect(stripStatusCode("實收 NT$1 與應付 NT$840 不同，仍要確認入帳嗎？ [400]")).toBe("實收 NT$1 與應付 NT$840 不同，仍要確認入帳嗎？");
    expect(stripStatusCode("訂單尚未確認入帳，仍要出貨嗎？ [409]")).toBe("訂單尚未確認入帳，仍要出貨嗎？");
    expect(stripStatusCode("[500] 系統發生錯誤")).toBe("系統發生錯誤");
    expect(stripStatusCode("應付 NT$400")).toBe("應付 NT$400");
  });
});

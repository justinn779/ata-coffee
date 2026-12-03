/**
 * 客服範本變數與物流商顯示。不含任何真實收款資料。
 */
import { describe, expect, it } from "vitest";
import { CARRIERS, REPLY_CATEGORY, carrierLabel } from "../../src/lib/labels";
import { SAMPLE_REPLY_TEMPLATES } from "../../src/lib/reply-samples";
import { fillReplyTemplate, paymentInfoText } from "../../src/lib/reply";

describe("回覆範本", () => {
  it("帶入顧客、訂單、金額與收款資訊；缺欄位時不留下變數", () => {
    const text = fillReplyTemplate("{{顧客名稱}}／{{訂單編號}}／{{應付金額}}\n{{收款資訊}}", {
      customerName: "示範顧客",
      orderNo: "SO-1",
      amount: "NT$ 420",
      paymentInfo: paymentInfoText({ bankName: "示範銀行", accountNumber: "請在設定頁填寫", accountName: "（範例戶名）", note: null }),
    });
    expect(text).toBe("示範顧客／SO-1／NT$ 420\n銀行：示範銀行\n帳號：請在設定頁填寫\n戶名：（範例戶名）");
    expect(fillReplyTemplate("{{顧客名稱}}", {})).toBe("");
    expect(paymentInfoText(null)).toMatch(/尚未設定/);
    expect(paymentInfoText({})).toMatch(/尚未設定/);
  });

  it("範例範本涵蓋每個分類，且沒有看起來像真實帳號的長數字", () => {
    expect(new Set(SAMPLE_REPLY_TEMPLATES.map((t) => t.category))).toEqual(new Set(Object.keys(REPLY_CATEGORY)));
    for (const t of SAMPLE_REPLY_TEMPLATES) {
      expect(t.content).not.toMatch(/\d{6,}/);
      expect(t.title).toMatch(/範例/);
    }
  });

  it("物流商代碼顯示中文；其他與舊的自由文字沿用原文", () => {
    expect(CARRIERS.map((c) => c.label)).toEqual(["黑貓宅急便", "新竹物流", "7-11 交貨便", "全家店到店", "郵局", "其他"]);
    expect(carrierLabel("T_CAT", "黑貓宅急便")).toBe("黑貓宅急便");
    expect(carrierLabel("OTHER", "店家自送")).toBe("店家自送");
    expect(carrierLabel(null, "示範物流")).toBe("示範物流");
    expect(carrierLabel(undefined, undefined)).toBe("—");
  });
});

/**
 * 客服範本變數與物流商顯示。不含任何真實收款資料。
 */
import { describe, expect, it } from "vitest";
import { CARRIERS, carrierLabel, adminRoleLabel } from "../../src/lib/labels";
import { SAMPLE_REPLY_TEMPLATES } from "../../scripts/reply-templates";
import { EXPECTED_SHIP_PLACEHOLDER, EXPECTED_SHIP_REQUIRED, PAYMENT_PLACEHOLDER, PICKUP_PLACEHOLDER, PICKUP_REQUIRED_PREVIEW, TRACKING_PLACEHOLDER, TRACKING_REQUIRED_PREVIEW, REPLY_COPY_IG_LABEL, REPLY_COPY_SOURCE_LABEL, REPLY_TEMPLATES_CARD_DESCRIPTION, REPLY_TEMPLATES_EMPTY_ADMIN, REPLY_TEMPLATES_EMPTY_STAFF, composeReplyPreview, copyPlainReply, fillReplyTemplate, paymentInfoText, QR_PASTE_HINT, renderReplyWithoutOrder, replyDirectIgText, replyTemplateCopyButtons } from "../../src/lib/reply";
import { PLAIN_REPLY_DEMO, PLAIN_REPLY_DEMO_COPY } from "../fixtures/plain-reply-demo";
import { LAST5_ERROR, digitsFieldValue, normalizeLast5 } from "../../src/lib/remittance";
import { IG_CHAR_ERROR, IG_POST_ERROR, IG_URL_ERROR, instagramDisplay, instagramKey, instagramStored, instagramWrite } from "../../src/lib/instagram";
import { DELIVERY_METHOD, normalizeTracking, shipDateShift } from "../../src/lib/shipping";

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
    expect(fillReplyTemplate("運費{{運費}} 折抵{{折抵}} 總額{{總額}}", { shippingFee: "NT$ 60", orderDiscount: "NT$ 0", amount: "NT$ 480" })).toBe("運費NT$ 60 折抵NT$ 0 總額NT$ 480");
    expect(fillReplyTemplate("{{運費}}{{折抵}}{{總額}}{{顧客名稱}}", {})).not.toContain("undefined");
    expect(paymentInfoText(null)).toMatch(/尚未設定/);
    expect(paymentInfoText({})).toMatch(/尚未設定/);
  });

  it("模擬器種子有五則草稿，沒有看起來像真實帳號的長數字", () => {
    expect(SAMPLE_REPLY_TEMPLATES.map((t) => t.title)).toEqual(["匯款說明", "已收到款項", "已收到款項（出貨日未定）", "出貨通知", "售完／候補"]);
    expect(SAMPLE_REPLY_TEMPLATES.some((t) => t.title === PLAIN_REPLY_DEMO.title)).toBe(false);
    for (const t of SAMPLE_REPLY_TEMPLATES) {
      expect(t.content).not.toMatch(/\d{6,}/);
      expect(t.content).toContain("您");
    }
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "出貨通知")?.content).toContain("{{7-11 交貨便編號}}");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "出貨通知")?.content).toContain("{{取貨門市}}");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "已收到款項")?.content).toContain("{{預計出貨日}}");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "已收到款項（出貨日未定）")?.content).toContain("確定出貨日會再通知");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "已收到款項（出貨日未定）")?.content).not.toContain("{{預計出貨日}}");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "出貨通知")?.content).not.toContain("期限");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "售完／候補")?.content).not.toContain("{{預計出貨日}}");
    expect(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "售完／候補")?.content).not.toContain("不需要先付款");
    const pending = renderReplyWithoutOrder(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "售完／候補")?.content ?? "");
    expect(pending).toBe("您詢問的這款豆子這陣子售完了。若您願意候補，我們在下一批烘焙後會再跟您聯絡。");
    expect(pending).not.toContain("undefined");
  });

  it("純文字範本只去掉頭尾空白，中間換行保留", () => {
    const raw = " \n您好。\n\n第二行還在。  \n";
    expect(copyPlainReply(raw)).toBe("您好。\n\n第二行還在。");
    expect(copyPlainReply("  第一行\n  第二行有縮排  \n")).toBe("第一行\n  第二行有縮排");
    expect(copyPlainReply(raw).startsWith(" ") || copyPlainReply(raw).endsWith(" ") || copyPlainReply(raw).startsWith("\n") || copyPlainReply(raw).endsWith("\n")).toBe(false);
    expect(renderReplyWithoutOrder(raw)).toBe("您好。第二行還在。");
    expect(renderReplyWithoutOrder(raw)).not.toContain("\n");

    expect(PLAIN_REPLY_DEMO.content).not.toContain("{{");
    expect(copyPlainReply(PLAIN_REPLY_DEMO.content)).toBe(PLAIN_REPLY_DEMO_COPY);
    expect(replyDirectIgText(PLAIN_REPLY_DEMO.content)).toBe(PLAIN_REPLY_DEMO_COPY);
    expect(PLAIN_REPLY_DEMO_COPY.split("\n")).toEqual(["您好，謝謝您留言。", "烘焙日我們會再跟您說一聲。", "有其他問題直接回這則訊息就好。"]);
    expect(PLAIN_REPLY_DEMO.content).not.toBe(PLAIN_REPLY_DEMO_COPY);
  });

  it("複製按鈕依範本內容決定，含變數的維持原樣", () => {
    const labels = (content: string, category: string, title: string) => replyTemplateCopyButtons({ content, category, title }).map((b) => `${b.label}/${b.variant}/${b.visibleOnMobile ? "手機可見" : "手機隱藏"}`);

    expect(labels(PLAIN_REPLY_DEMO.content, "GENERAL", PLAIN_REPLY_DEMO.title)).toEqual([`${REPLY_COPY_IG_LABEL}/outline/手機可見`]);
    expect(labels("只有一句問候。", "STOCK_DELAY", "售完／候補")).toEqual([`${REPLY_COPY_IG_LABEL}/outline/手機可見`]);
    expect(replyTemplateCopyButtons({ content: "只有一句問候。", category: "STOCK_DELAY", title: "售完／候補" }).some((b) => b.label === REPLY_COPY_SOURCE_LABEL)).toBe(false);

    const stock = "{{顧客名稱}} 您好。\n您詢問的這款豆子這陣子售完了。";
    expect(labels(stock, "STOCK_DELAY", "缺貨說明")).toEqual([`${REPLY_COPY_IG_LABEL}/outline/手機可見`, `${REPLY_COPY_SOURCE_LABEL}/ghost/手機隱藏`]);
    expect(labels(stock, "GENERAL", "售完／候補")).toEqual([`${REPLY_COPY_IG_LABEL}/outline/手機可見`, `${REPLY_COPY_SOURCE_LABEL}/ghost/手機隱藏`]);
    expect(replyDirectIgText(SAMPLE_REPLY_TEMPLATES.find((t) => t.title === "售完／候補")?.content ?? "")).toBe("您詢問的這款豆子這陣子售完了。若您願意候補，我們在下一批烘焙後會再跟您聯絡。");

    expect(labels("{{顧客名稱}} 您好。\n請匯款。", "PAYMENT_REMINDER", "匯款說明")).toEqual([`${REPLY_COPY_SOURCE_LABEL}/ghost/手機可見`]);
    expect(labels("{{顧客名稱}} 您好。", "GENERAL", "已收到款項")).toEqual([`${REPLY_COPY_SOURCE_LABEL}/ghost/手機可見`]);
    expect(labels("編號 {{7-11 交貨便編號}}", "SHIPPING_NOTICE", "出貨通知")).toEqual([`${REPLY_COPY_SOURCE_LABEL}/ghost/手機可見`]);

    expect(REPLY_TEMPLATES_CARD_DESCRIPTION).toBe("內容沒有 {{ }} 的範本，按『複製（可直接貼 IG）』就能直接貼給顧客；含顧客、金額或出貨資料的範本，請到訂單頁選範本。");
    expect(REPLY_TEMPLATES_EMPTY_ADMIN).toBe("還沒有回覆範本。");
    expect(REPLY_TEMPLATES_EMPTY_STAFF).toBe("還沒有回覆範本，請管理員建立。");
    expect(REPLY_TEMPLATES_EMPTY_ADMIN).not.toBe("尚無範本");
    expect(REPLY_TEMPLATES_CARD_DESCRIPTION).not.toContain("「複製」可直接貼到 IG");
  });

  it("收款資訊未填或載入中時，預覽與複製都不含提示句；QR 說明留在框外", () => {
    const loading = composeReplyPreview({ template: "請匯款\n{{收款資訊}}", payment: null, paymentLoading: true, hasQr: false, customerName: "示範", orderNo: "SO-1", amount: "NT$ 1" });
    expect(loading.text).not.toContain("尚未設定");
    expect(loading.canCopy).toBe(false);
    expect(loading.warning).toMatch(/載入中/);

    const empty = composeReplyPreview({ template: "請匯款\n{{收款資訊}}", payment: {}, paymentLoading: false, hasQr: true, customerName: "示範", orderNo: "SO-1", amount: "NT$ 1" });
    expect(empty.text).not.toContain("尚未設定");
    expect(empty.text).toContain(PAYMENT_PLACEHOLDER);
    expect(empty.text).not.toMatch(/QR|後台/);
    expect(empty.canCopy).toBe(false);
    expect(empty.qrHint).toBe(QR_PASTE_HINT);

    const ready = composeReplyPreview({ template: "{{顧客名稱}}\n{{收款資訊}}", payment: { bankName: "示範銀行", accountNumber: "000" }, paymentLoading: false, hasQr: true, customerName: "示範顧客" });
    expect(ready.canCopy).toBe(true);
    expect(ready.text).toContain("銀行：示範銀行");
    expect(ready.text).not.toMatch(/QR|後台|尚未設定/);
    expect(ready.qrHint).toBe(QR_PASTE_HINT);

    const plain = composeReplyPreview({ template: "您好 {{顧客名稱}}", payment: null, paymentLoading: true, hasQr: false, customerName: "示範" });
    expect(plain.canCopy).toBe(true);
    expect(plain.text).toBe("您好 示範");
    expect(plain.warning).toBeNull();
  });

  it("後五碼全形轉半形；錯誤文案含範例；角色有中文名", () => {
    expect(normalizeLast5("００１２３")).toBe("00123");
    expect(normalizeLast5("  ")).toBeNull();
    expect(digitsFieldValue(" 00123", 5)).toBe("00123");
    expect(digitsFieldValue("００１２３ ", 5)).toBe("00123");
    expect(LAST5_ERROR).toBe("匯款後五碼必須是 5 位數字（例如 00123）");
    expect(adminRoleLabel("ADMIN")).toBe("系統管理員");
    expect(adminRoleLabel("STAFF")).toBe("員工");
    expect(adminRoleLabel("VIEWER")).toBe("唯讀");
  });

  it("物流商代碼顯示中文；其他與舊的自由文字沿用原文", () => {
    expect(CARRIERS.map((c) => c.label)).toEqual(["黑貓宅急便", "新竹物流", "7-11 交貨便", "全家店到店", "郵局", "其他"]);
    expect(carrierLabel("T_CAT", "黑貓宅急便")).toBe("黑貓宅急便");
    expect(carrierLabel("OTHER", "店家自送")).toBe("店家自送");
    expect(carrierLabel(null, "示範物流")).toBe("示範物流");
    expect(carrierLabel(undefined, undefined)).toBe("—");
    expect(carrierLabel("SEVEN", "7-11 交貨便")).toBe("7-11 交貨便");
    expect(DELIVERY_METHOD).toBe("7-11 交貨便（店到店）");
  });

  it("預計出貨日沒填時停用複製；交貨便編號與 Instagram 比對", () => {
    const blocked = composeReplyPreview({
      template: "約 {{預計出貨日}} 出貨，編號 {{7-11 交貨便編號}}",
      payment: null,
      paymentLoading: false,
      hasQr: false,
      expectedShipOn: "",
      trackingNo: "ab1",
    });
    expect(blocked.canCopy).toBe(false);
    expect(blocked.warning).toBe(EXPECTED_SHIP_REQUIRED);
    expect(blocked.text).toContain(EXPECTED_SHIP_PLACEHOLDER);
    expect(blocked.text).not.toContain("{{預計出貨日}}");

    const noTracking = composeReplyPreview({
      template: "編號 {{7-11 交貨便編號}}",
      payment: null,
      paymentLoading: false,
      hasQr: false,
      trackingNo: "  ",
    });
    expect(noTracking.canCopy).toBe(false);
    expect(noTracking.warning).toBe(TRACKING_REQUIRED_PREVIEW);
    expect(TRACKING_REQUIRED_PREVIEW).toBe("這筆訂單還沒填 7-11 交貨便編號，請先按『補填編號』再複製通知。");
    expect(noTracking.text).toContain(TRACKING_PLACEHOLDER);

    const noStore = composeReplyPreview({
      template: "門市 {{取貨門市}}",
      payment: null,
      paymentLoading: false,
      hasQr: false,
      pickupStore: "",
    });
    expect(noStore.canCopy).toBe(false);
    expect(noStore.warning).toBe(PICKUP_REQUIRED_PREVIEW);
    expect(noStore.text).toContain(PICKUP_PLACEHOLDER);

    const ready = composeReplyPreview({
      template: "約 {{預計出貨日}}，編號 {{7-11 交貨便編號}}，門市 {{取貨門市}}",
      payment: null,
      paymentLoading: true,
      hasQr: false,
      expectedShipOn: "2026-12-15",
      trackingNo: "AB1",
      pickupStore: "信義門市（123）",
    });
    expect(ready.canCopy).toBe(true);
    expect(ready.text).toBe("約 12/15，編號 AB1，門市 信義門市（123）");
    expect(ready.warning).toBeNull();

    expect(instagramKey(" @Ata Coffee ")).toBe("atacoffee");
    expect(instagramKey("https://www.instagram.com/Ata_Coffee/")).toBe("ata_coffee");
    expect(instagramKey("https://www.instagram.com/p/AbCdEf/")).toBeNull();
    expect(instagramKey("https://instagram.com/stories/ata_coffee/")).toBeNull();
    expect(instagramKey("咖啡ata")).toBeNull();
    expect(instagramKey("https://example.com/ata")).toBeNull();
    expect(instagramStored("https://example.com/ata")).toBeNull();
    expect(instagramStored("咖啡ata")).toBeNull();
    expect(instagramStored("ATA_COFFEE")).toBe("@ata_coffee");
    expect(() => instagramWrite("https://www.instagram.com/p/AbCdEf/")).toThrow(IG_POST_ERROR);
    expect(() => instagramWrite("https://instagram.com/stories/ata_coffee/")).toThrow(IG_POST_ERROR);
    expect(() => instagramWrite("咖啡ata")).toThrow(IG_CHAR_ERROR);
    expect(() => instagramWrite("https://example.com/ata")).toThrow(IG_URL_ERROR);
    expect(instagramWrite("https://www.instagram.com/Ata_Coffee/")).toBe("@ata_coffee");
    expect(instagramDisplay("ata_coffee")).toBe("@ata_coffee");
    expect(normalizeTracking("  ab-12 ")).toBe("AB-12");
    expect(shipDateShift("2026-12-15", "2026-12-16")).toBe("預計 12/15 → 實際 12/16");
    expect(shipDateShift("2026-12-15", "2026-12-15")).toBeNull();
    expect(CARRIERS.some((c) => c.value === "SEVEN")).toBe(true);
  });
});

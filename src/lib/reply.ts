/** 收款資訊與客服範本的純函式（不含真實帳戶；正式資料在 Firestore）。 */

import { shortMd } from "./shipping";

export interface PaymentInfoFields {
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  note?: string | null;
}

export const PAYMENT_UNSET_LABEL = "（尚未設定收款資訊）";
export const PAYMENT_PLACEHOLDER = "【請先填收款資訊】";
export const QR_PASTE_HINT = "請在 Instagram 另外傳圖";

/** 有填的欄位組成純文字；完全空白時回傳 null（不要把提示句寫進剪貼簿）。 */
export function paymentInfoBody(info?: PaymentInfoFields | Record<string, unknown> | null): string | null {
  const src = info as Record<string, unknown> | null | undefined;
  if (!src) return null;
  const line = (label: string, key: string) => (src[key] ? `${label}：${src[key]}` : "");
  const lines = [line("銀行", "bankName"), line("帳號", "accountNumber"), line("戶名", "accountName"), line("備註", "note")].filter((x) => x);
  return lines.length ? lines.join("\n") : null;
}

/** 設定頁顯示用。空白時給一句提示，這句不應進入訂單預覽的複製內容。 */
export function paymentInfoText(info?: PaymentInfoFields | Record<string, unknown> | null): string {
  return paymentInfoBody(info) ?? PAYMENT_UNSET_LABEL;
}

export const EXPECTED_SHIP_REQUIRED = "還沒有預計出貨日。請先到出貨資訊填寫；若日期尚未決定，請改用「已收到款項（出貨日未定）」。";
export const EXPECTED_SHIP_PLACEHOLDER = "【請先填預計出貨日】";
export const TRACKING_REQUIRED_PREVIEW = "這筆訂單還沒有 7-11 交貨便編號。請先按「標記出貨」填寫，再複製這則通知。";
export const TRACKING_PLACEHOLDER = "【請先填 7-11 交貨便編號】";
export const PICKUP_REQUIRED_PREVIEW = "這筆訂單還沒有取貨門市。請先到出貨資訊填寫，再複製這則通知。";
export const PICKUP_PLACEHOLDER = "【請先填取貨門市】";

const blank = (v?: string | null) => (v == null || v === "undefined" ? "" : v);

/** 把範本變數換成這一筆訂單的文字。未提供的變數變成空字串，不留著大括號，也不會出現 undefined。預計出貨日用 12/20。運費、折抵、總額用訂單上存的值。 */
export function fillReplyTemplate(
  content: string,
  vars: {
    customerName?: string | null;
    orderNo?: string | null;
    amount?: string | null;
    shippingFee?: string | null;
    orderDiscount?: string | null;
    paymentInfo?: string | null;
    expectedShipOn?: string | null;
    trackingNo?: string | null;
    pickupStore?: string | null;
    itemLines?: string | null;
  },
) {
  const expected = vars.expectedShipOn?.trim() ? (shortMd(vars.expectedShipOn) ?? vars.expectedShipOn) : "";
  const amount = blank(vars.amount);
  const text = content
    .replaceAll("{{顧客名稱}}", blank(vars.customerName))
    .replaceAll("{{訂單編號}}", blank(vars.orderNo))
    .replaceAll("{{應付金額}}", amount)
    .replaceAll("{{總額}}", amount)
    .replaceAll("{{運費}}", blank(vars.shippingFee))
    .replaceAll("{{折抵}}", blank(vars.orderDiscount))
    .replaceAll("{{收款資訊}}", blank(vars.paymentInfo))
    .replaceAll("{{預計出貨日}}", expected ?? "")
    .replaceAll("{{7-11 交貨便編號}}", blank(vars.trackingNo))
    .replaceAll("{{取貨門市}}", blank(vars.pickupStore))
    .replaceAll("{{商品明細}}", blank(vars.itemLines))
    .replaceAll("undefined", "");
  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+|[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * 沒有訂單時的複製。含 {{變數}} 或 undefined 的句子整句拿掉，不留空白。
 * 句子以句號、驚嘆號、問號或換行切開。每一段都會 trim，所以換行不會留下。
 * 沒有 {{ }} 的純文字範本不要用這個函式。
 */
export function renderReplyWithoutOrder(content: string): string {
  return content
    .split(/(?<=[。！？\n])/)
    .map((part) => part.trim())
    .filter((part) => part && !part.includes("{{") && !/\bundefined\b/.test(part))
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const REPLY_COPY_IG_LABEL = "複製（可直接貼 IG）";
export const REPLY_COPY_SOURCE_LABEL = "複製原文（含變數）";

export const REPLY_TEMPLATES_CARD_DESCRIPTION =
  "內容沒有 {{ }} 的範本，按『複製（可直接貼 IG）』就能直接貼給顧客；含顧客、金額或出貨資料的範本，請到訂單頁選範本。";
export const REPLY_TEMPLATES_EMPTY_ADMIN = "還沒有回覆範本。";
/** 員工與唯讀不能新增。 */
export const REPLY_TEMPLATES_EMPTY_STAFF = "還沒有回覆範本，請管理員建立。";
export const PAYMENT_MISSING_WRITERS = "收款資訊還沒填，含 {{收款資訊}} 的範本暫時不能複製。";
export const PAYMENT_MISSING_VIEWER = "收款資訊還沒填，請系統管理員到「設定 → 收款資訊」填寫。";
export const NOTIFY_MISSING = "通知還沒設定，新訂單和匯款回報不會傳到手機。";

/** 純文字範本：整段只去頭尾空白，中間換行與行內空白原樣保留。 */
export function copyPlainReply(content: string): string {
  return content.trim();
}

export interface ReplyCopyButton {
  label: typeof REPLY_COPY_IG_LABEL | typeof REPLY_COPY_SOURCE_LABEL;
  variant: "outline" | "ghost";
  /** false 時加上 max-md:hidden（缺貨／候補的「複製原文」在手機不顯示）。 */
  visibleOnMobile: boolean;
}

/**
 * 設定頁每一則範本要顯示的複製鈕。
 * 內容沒有 {{ ：只有一顆「複製（可直接貼 IG）」，桌機與手機都看得到。
 * 內容有 {{ 且是缺貨／候補（分類 STOCK_DELAY 或標題「售完／候補」）：可直接貼 IG，再加上手機隱藏的原文鈕。
 * 其他含 {{ 的範本：只有「複製原文（含變數）」。
 */
export function replyTemplateCopyButtons(input: { content: string; category?: string | null; title?: string | null }): ReplyCopyButton[] {
  if (!input.content.includes("{{")) {
    return [{ label: REPLY_COPY_IG_LABEL, variant: "outline", visibleOnMobile: true }];
  }
  const direct = input.category === "STOCK_DELAY" || input.title === "售完／候補";
  const buttons: ReplyCopyButton[] = [];
  if (direct) buttons.push({ label: REPLY_COPY_IG_LABEL, variant: "outline", visibleOnMobile: true });
  buttons.push({ label: REPLY_COPY_SOURCE_LABEL, variant: "ghost", visibleOnMobile: !direct });
  return buttons;
}

/** 「複製（可直接貼 IG）」寫入剪貼簿的文字。純文字走 copyPlainReply；含變數仍走沒有訂單的句子過濾。 */
export function replyDirectIgText(content: string): string {
  if (!content.includes("{{")) return copyPlainReply(content);
  return renderReplyWithoutOrder(content);
}

export interface ReplyPreview {
  /** 預覽文字。不含「尚未設定」提示，也不含 QR 說明。 */
  text: string;
  canCopy: boolean;
  warning: string | null;
  /** 顯示在預覽框外面。有 QR 時提醒另外傳圖，不進剪貼簿。 */
  qrHint: string | null;
}

/**
 * 訂單頁客服預覽。
 * 範本含 {{收款資訊}} 且收款資料還在載入或完全沒填時，停用複製，預覽也不寫入提示句。
 */
export function composeReplyPreview(args: {
  template: string | null;
  payment?: PaymentInfoFields | Record<string, unknown> | null;
  paymentLoading: boolean;
  hasQr: boolean;
  customerName?: string | null;
  orderNo?: string | null;
  amount?: string | null;
  shippingFee?: string | null;
  orderDiscount?: string | null;
  expectedShipOn?: string | null;
  trackingNo?: string | null;
  pickupStore?: string | null;
  itemLines?: string | null;
  itemsLoading?: boolean;
}): ReplyPreview {
  const qrHint = args.hasQr && !args.paymentLoading ? QR_PASTE_HINT : null;
  if (!args.template) return { text: "", canCopy: false, warning: null, qrHint };
  const usesPayment = args.template.includes("{{收款資訊}}");
  const usesExpected = args.template.includes("{{預計出貨日}}");
  const usesTracking = args.template.includes("{{7-11 交貨便編號}}");
  const usesPickup = args.template.includes("{{取貨門市}}");
  const usesItems = args.template.includes("{{商品明細}}");
  const body = paymentInfoBody(args.payment);
  const paymentBlocked = usesPayment && (args.paymentLoading || !body);
  const expectedBlocked = usesExpected && !args.expectedShipOn?.trim();
  const trackingBlocked = usesTracking && !args.trackingNo?.trim();
  const pickupBlocked = usesPickup && !args.pickupStore?.trim();
  const itemsBlocked = usesItems && !!args.itemsLoading;
  const text = fillReplyTemplate(args.template, {
    customerName: args.customerName,
    orderNo: args.orderNo,
    amount: args.amount,
    shippingFee: args.shippingFee,
    orderDiscount: args.orderDiscount,
    paymentInfo: paymentBlocked ? (args.paymentLoading ? "" : PAYMENT_PLACEHOLDER) : (body ?? ""),
    expectedShipOn: expectedBlocked ? EXPECTED_SHIP_PLACEHOLDER : args.expectedShipOn,
    trackingNo: trackingBlocked ? TRACKING_PLACEHOLDER : args.trackingNo,
    pickupStore: pickupBlocked ? PICKUP_PLACEHOLDER : args.pickupStore,
    itemLines: itemsBlocked ? "" : args.itemLines,
  });
  const warnings: string[] = [];
  if (usesPayment && args.paymentLoading) warnings.push("收款資訊載入中，請稍候再複製。");
  else if (usesPayment && !body) warnings.push("尚未設定收款資訊，無法複製。請先到系統設定填寫。");
  if (expectedBlocked) warnings.push(EXPECTED_SHIP_REQUIRED);
  if (trackingBlocked) warnings.push(TRACKING_REQUIRED_PREVIEW);
  if (pickupBlocked) warnings.push(PICKUP_REQUIRED_PREVIEW);
  if (itemsBlocked) warnings.push("商品明細載入中，請稍候再複製。");
  return { text, canCopy: warnings.length === 0 && text.trim().length > 0, warning: warnings.length ? warnings.join(" ") : null, qrHint };
}

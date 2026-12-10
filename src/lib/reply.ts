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
 * 句子以句號、驚嘆號、問號或換行切開。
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
}): ReplyPreview {
  const qrHint = args.hasQr && !args.paymentLoading ? QR_PASTE_HINT : null;
  if (!args.template) return { text: "", canCopy: false, warning: null, qrHint };
  const usesPayment = args.template.includes("{{收款資訊}}");
  const usesExpected = args.template.includes("{{預計出貨日}}");
  const usesTracking = args.template.includes("{{7-11 交貨便編號}}");
  const usesPickup = args.template.includes("{{取貨門市}}");
  const body = paymentInfoBody(args.payment);
  const paymentBlocked = usesPayment && (args.paymentLoading || !body);
  const expectedBlocked = usesExpected && !args.expectedShipOn?.trim();
  const trackingBlocked = usesTracking && !args.trackingNo?.trim();
  const pickupBlocked = usesPickup && !args.pickupStore?.trim();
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
  });
  const warnings: string[] = [];
  if (usesPayment && args.paymentLoading) warnings.push("收款資訊載入中，請稍候再複製。");
  else if (usesPayment && !body) warnings.push("尚未設定收款資訊，無法複製。請先到系統設定填寫。");
  if (expectedBlocked) warnings.push(EXPECTED_SHIP_REQUIRED);
  if (trackingBlocked) warnings.push(TRACKING_REQUIRED_PREVIEW);
  if (pickupBlocked) warnings.push(PICKUP_REQUIRED_PREVIEW);
  return { text, canCopy: warnings.length === 0 && text.trim().length > 0, warning: warnings.length ? warnings.join(" ") : null, qrHint };
}

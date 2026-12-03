/** 收款資訊與客服範本的純函式（不含真實帳戶；正式資料在 Firestore）。 */

export interface PaymentInfoFields {
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  note?: string | null;
}

export const PAYMENT_UNSET_LABEL = "（尚未設定收款資訊）";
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

export const EXPECTED_SHIP_REQUIRED = "這則範本需要預計出貨日，請先填寫";

/** 把範本變數換成這一筆訂單的文字。未提供的變數變成空字串，不留著大括號。 */
export function fillReplyTemplate(
  content: string,
  vars: { customerName?: string | null; orderNo?: string | null; amount?: string | null; paymentInfo?: string | null; expectedShipOn?: string | null; trackingNo?: string | null },
) {
  return content
    .replaceAll("{{顧客名稱}}", vars.customerName ?? "")
    .replaceAll("{{訂單編號}}", vars.orderNo ?? "")
    .replaceAll("{{應付金額}}", vars.amount ?? "")
    .replaceAll("{{收款資訊}}", vars.paymentInfo ?? "")
    .replaceAll("{{預計出貨日}}", vars.expectedShipOn ?? "")
    .replaceAll("{{7-11 交貨便編號}}", vars.trackingNo ?? "");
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
  expectedShipOn?: string | null;
  trackingNo?: string | null;
}): ReplyPreview {
  const qrHint = args.hasQr && !args.paymentLoading ? QR_PASTE_HINT : null;
  if (!args.template) return { text: "", canCopy: false, warning: null, qrHint };
  const usesPayment = args.template.includes("{{收款資訊}}");
  const usesExpected = args.template.includes("{{預計出貨日}}");
  const body = paymentInfoBody(args.payment);
  const paymentBlocked = usesPayment && (args.paymentLoading || !body);
  const expectedBlocked = usesExpected && !args.expectedShipOn?.trim();
  const text = fillReplyTemplate(args.template, {
    customerName: args.customerName,
    orderNo: args.orderNo,
    amount: args.amount,
    paymentInfo: paymentBlocked ? "" : (body ?? ""),
    expectedShipOn: expectedBlocked ? "" : args.expectedShipOn,
    trackingNo: args.trackingNo,
  });
  const warnings: string[] = [];
  if (usesPayment && args.paymentLoading) warnings.push("收款資訊載入中，請稍候再複製。");
  else if (usesPayment && !body) warnings.push("尚未設定收款資訊，無法複製。請先到系統設定填寫。");
  if (expectedBlocked) warnings.push(EXPECTED_SHIP_REQUIRED);
  return { text, canCopy: warnings.length === 0 && text.trim().length > 0, warning: warnings.length ? warnings.join(" ") : null, qrHint };
}

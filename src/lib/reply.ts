/** 收款資訊與客服範本的純函式（不含真實帳戶；正式資料在 Firestore）。 */

export interface PaymentInfoFields {
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  note?: string | null;
}

/** 組成 {{收款資訊}} 的純文字。沒填的欄位略過；完全空白時給一句提示。 */
export function paymentInfoText(info?: PaymentInfoFields | Record<string, unknown> | null): string {
  const src = info as Record<string, unknown> | null | undefined;
  if (!src) return "（尚未設定收款資訊）";
  const line = (label: string, key: string) => (src[key] ? `${label}：${src[key]}` : "");
  const lines = [line("銀行", "bankName"), line("帳號", "accountNumber"), line("戶名", "accountName"), line("備註", "note")].filter((x) => x);
  return lines.length ? lines.join("\n") : "（尚未設定收款資訊）";
}

/** 把範本變數換成這一筆訂單的文字。未提供的變數變成空字串，不留著大括號。 */
export function fillReplyTemplate(content: string, vars: { customerName?: string | null; orderNo?: string | null; amount?: string | null; paymentInfo?: string | null }) {
  return content.replaceAll("{{顧客名稱}}", vars.customerName ?? "").replaceAll("{{訂單編號}}", vars.orderNo ?? "").replaceAll("{{應付金額}}", vars.amount ?? "").replaceAll("{{收款資訊}}", vars.paymentInfo ?? "");
}

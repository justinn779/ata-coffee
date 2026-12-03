/** 匯款後五碼：全形數字轉半形，空白視為未填。不含任何真實帳號。 */

export const LAST5_EXAMPLE = "00123";
export const LAST5_ERROR = `匯款後五碼必須是 5 位數字（例如 ${LAST5_EXAMPLE}）`;

/** ０-９ → 0-9。其他字元保留，交給長度與數字檢查。 */
export function toHalfWidthDigits(input: string): string {
  return input.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

/**
 * 對話框輸入：先轉半形、去掉前後空白，再依長度截斷。
 * 瀏覽器的 maxLength 會把前面的空白算進去，貼上「 00123」會變成 4 碼。
 */
export function digitsFieldValue(raw: string, maxLength?: number): string {
  const s = toHalfWidthDigits(raw).trim();
  return maxLength ? s.slice(0, maxLength) : s;
}

/** 空白 → null。數字會先轉成半形再 trim。 */
export function normalizeLast5(v: unknown): string | null {
  if (v == null) return null;
  const raw = typeof v === "number" ? String(v) : String(v);
  const s = toHalfWidthDigits(raw).trim();
  return s === "" ? null : s;
}

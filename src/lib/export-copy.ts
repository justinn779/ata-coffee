/** 匯出相關文案。伺服器拒絕與畫面說明用同一句。 */
export const EXPORT_DENIED = "唯讀帳號不能匯出資料。";
export const EXPORT_EMPTY = "這段期間沒有訂單，沒有東西可以匯出。";
export const EXPORT_RANGE = "開始日期不能晚於結束日期。";
export const EXPORT_FAILED = "匯出沒有成功，請稍後再試一次。";
export const EXPORT_PRIVACY = "這份檔案含顧客姓名、IG 等個人資料，請只用於對帳，不要轉傳到公開群組。";
export const EXPORT_BASIS_HINT = "要和報表比對時，請選「依出貨日」。";
export const MARGIN_RECALC_NOTICE = "本期更新後，商品毛利會扣除滿額折抵，12 月以前的月份也會用新算法重算，所以數字可能比之前看到的低。";
export const SKU_MARGIN_NOTE = "未含滿額折抵";
export const MISSING_SHIPPING_LABEL = "物流成本未登錄";

export const EXPORT_KNOWN_ERRORS = [EXPORT_DENIED, EXPORT_EMPTY, EXPORT_RANGE];

export function presentExportError(message: string | null | undefined): string {
  const text = message ?? "";
  if (text.includes(EXPORT_RANGE)) return EXPORT_RANGE;
  for (const known of EXPORT_KNOWN_ERRORS) if (text.includes(known)) return known;
  return EXPORT_FAILED;
}

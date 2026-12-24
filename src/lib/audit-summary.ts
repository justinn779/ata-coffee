import { fmtDateTime, parseTaipeiLocal } from "./time";

/** 摘要裡的完整時間：ISO（可帶 Z／位移）或無時區的日期時間。 */
const ISO_DATE_TIME = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
/** 摘要裡只有日期的 YYYY-MM-DD。完整時間會先被換掉，避免誤拆。 */
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/g;

function formatAuditDateTime(raw: string): string {
  if (/Z$|[+-]\d{2}:?\d{2}$/.test(raw)) return fmtDateTime(raw);
  try {
    return fmtDateTime(parseTaipeiLocal(raw.length >= 16 ? raw.slice(0, 16) : raw));
  } catch {
    return fmtDateTime(raw);
  }
}

/**
 * 操作紀錄摘要的畫面顯示：完整時間轉台北「2026/12/24 13:29」，
 * 只有日期改成「2026/12/24」且不做時區換算。不改寫已存資料。
 */
export function formatAuditSummary(summary: string | null | undefined): string {
  if (summary == null) return "";
  const text = String(summary);
  if (!text) return "";
  return text.replace(ISO_DATE_TIME, formatAuditDateTime).replace(ISO_DATE, (raw) => raw.replaceAll("-", "/"));
}

/** 畫面用：有摘要就轉換，沒有就用後備文字。 */
export function displayAuditSummary(summary: unknown, fallback = "—"): string {
  if (summary == null || summary === "") return fallback;
  return formatAuditSummary(String(summary)) || fallback;
}

import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TZ } from "./time";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export type DeadlineTone = "neutral" | "warning" | "danger";

export interface DeadlineView {
  text: string;
  tone: DeadlineTone;
  overdue: boolean;
  /** 匯款期限（paymentInfoSentAt + 24 小時）的 epoch ms */
  dueAt: number;
}

/** 匯款期限 = 按下「已傳收款資訊」的時間 + 24 小時。用絕對時間，不看瀏覽器時區。 */
export function paymentDueAt(sentAt: string): number {
  return Date.parse(sentAt) + DAY;
}

/**
 * 剩餘時間無條件捨去，而且最多顯示 24 小時。
 * 5 小時 20 分 → 剩 5 小時；23 小時 59 分 → 剩 23 小時；不到 1 小時 → 剩 n 分鐘。
 * 逾期同樣捨去。時鐘比伺服器慢時也不會出現「剩 25 小時」。
 */
export function deadlineView(sentAt: string, now: number): DeadlineView {
  const dueAt = paymentDueAt(sentAt);
  const diff = dueAt - now;
  if (diff > 0) {
    const capped = Math.min(diff, DAY);
    const text = capped >= HOUR ? `剩 ${Math.floor(capped / HOUR)} 小時` : `剩 ${Math.floor(capped / MIN)} 分鐘`;
    return { text, tone: diff <= 6 * HOUR ? "warning" : "neutral", overdue: false, dueAt };
  }
  const late = -diff;
  if (late >= DAY) return { text: `已逾期 ${Math.floor(late / DAY)} 天`, tone: "danger", overdue: true, dueAt };
  if (late >= HOUR) return { text: `已逾期 ${Math.floor(late / HOUR)} 小時`, tone: "danger", overdue: true, dueAt };
  return { text: `已逾期 ${Math.floor(late / MIN)} 分鐘`, tone: "danger", overdue: true, dueAt };
}

/** 畫面顯示日期 2026/12/18。只吃 YYYY-MM-DD。 */
export function fmtTaipeiYmd(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  if (!m) return "—";
  return `${m[1]}/${m[2]}/${m[3]}`;
}

export function isOverdueUnpaid(order: { paymentStatus?: string | null; fulfillmentStatus?: string | null; paymentInfoSentAt?: string | null }, now: number): boolean {
  if (order.paymentStatus !== "UNPAID" || order.fulfillmentStatus === "CANCELLED" || !order.paymentInfoSentAt) return false;
  return paymentDueAt(order.paymentInfoSentAt) <= now;
}

/** 畫面顯示日期時間 2026/12/18 13:24，臺北時間、24 小時。傳入的是 UTC 時間點。 */
export function fmtTaipeiClock(d: Date | string | number | null | undefined): string {
  if (d == null || d === "") return "—";
  return format(new TZDate(new Date(d), TZ), "yyyy/MM/dd HH:mm");
}

/** 12/16，臺北時間。 */
export function fmtTaipeiMd(d: Date | string | number | null | undefined): string {
  if (d == null || d === "") return "—";
  return format(new TZDate(new Date(d), TZ), "M/d");
}

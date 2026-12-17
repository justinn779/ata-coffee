import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TZ } from "./time";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const WEEK = "日一二三四五六";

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

/** 匯款日期 12/14（一）。只吃 YYYY-MM-DD，用台北中午算星期，避免 UTC 午夜把日期往前推。 */
export function fmtTaipeiYmd(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  if (!m) return "—";
  const z = new TZDate(new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00+08:00`), TZ);
  return `${Number(m[2])}/${Number(m[3])}（${WEEK[z.getDay()]}）`;
}

export function isOverdueUnpaid(order: { paymentStatus?: string | null; fulfillmentStatus?: string | null; paymentInfoSentAt?: string | null }, now: number): boolean {
  if (order.paymentStatus !== "UNPAID" || order.fulfillmentStatus === "CANCELLED" || !order.paymentInfoSentAt) return false;
  return paymentDueAt(order.paymentInfoSentAt) <= now;
}

/** 12/16（三）14:30，臺北時間。傳入的是 UTC 時間點。 */
export function fmtTaipeiClock(d: Date | string | number | null | undefined): string {
  if (d == null || d === "") return "—";
  const z = new TZDate(new Date(d), TZ);
  return `${format(z, "M/d")}（${WEEK[z.getDay()]}）${format(z, "HH:mm")}`;
}

/** 12/16，臺北時間。 */
export function fmtTaipeiMd(d: Date | string | number | null | undefined): string {
  if (d == null || d === "") return "—";
  return format(new TZDate(new Date(d), TZ), "M/d");
}

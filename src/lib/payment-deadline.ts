import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TZ } from "./time";

const HOUR = 60 * 60 * 1000;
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

/** 匯款期限 = 按下「已傳收款資訊」的時間 + 24 小時。沒有時間就不倒數。 */
export function paymentDueAt(sentAt: string): number {
  return Date.parse(sentAt) + DAY;
}

/**
 * 剩超過 6 小時：neutral。剩 6 小時以內：warning。超過期限：danger。
 * 不滿 1 小時仍寫 1 小時，避免出現「剩 0 小時」。超過 24 小時改用天。
 */
export function deadlineView(sentAt: string, now: number): DeadlineView {
  const dueAt = paymentDueAt(sentAt);
  const diff = dueAt - now;
  if (diff > 0) {
    const hours = Math.max(1, Math.ceil(diff / HOUR));
    return { text: `剩 ${hours} 小時`, tone: diff <= 6 * HOUR ? "warning" : "neutral", overdue: false, dueAt };
  }
  const late = now - dueAt;
  if (late >= DAY) {
    const days = Math.max(1, Math.floor(late / DAY));
    return { text: `已逾期 ${days} 天`, tone: "danger", overdue: true, dueAt };
  }
  const hours = Math.max(1, Math.ceil(late / HOUR));
  return { text: `已逾期 ${hours} 小時`, tone: "danger", overdue: true, dueAt };
}

export function isOverdueUnpaid(order: { paymentStatus?: string; fulfillmentStatus?: string; paymentInfoSentAt?: string | null }, now: number): boolean {
  if (order.paymentStatus !== "UNPAID" || order.fulfillmentStatus === "CANCELLED" || !order.paymentInfoSentAt) return false;
  return paymentDueAt(order.paymentInfoSentAt) <= now;
}

/** 12/16（三）14:30，臺北時間。 */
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

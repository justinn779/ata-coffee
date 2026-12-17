import { format } from "date-fns";
import { TZDate } from "@date-fns/tz";
import { isOverdueUnpaid } from "./payment-deadline";
import { excludedFromShipPrint, isPackQueue, isToShipQueue, orderProgress, type OrderProgressInput } from "./order-progress";
import { TZ } from "./time";

export const ORDER_TABS = ["collect", "pending", "ship", "shipped", "all"] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

export const TAB_LABEL: Record<OrderTab, string> = {
  collect: "待收款",
  pending: "待對帳",
  ship: "待出貨",
  shipped: "已出貨",
  all: "全部",
};

export const TAB_EMPTY: Record<OrderTab, string> = {
  collect: "目前沒有等待匯款的訂單。",
  pending: "目前沒有待對帳的訂單。顧客回報匯款後會出現在這裡。",
  ship: "目前沒有待出貨的訂單。",
  shipped: "還沒有已出貨的訂單。",
  all: "還沒有訂單。收到 IG 私訊下單後，按「新增訂單」建立第一筆。",
};

/** 舊的 ?pay=、?ful= 書籤仍打開對應的新分頁。 */
export function resolveOrderTab(input: { tab?: string | null; pay?: string | null; ful?: string | null }): OrderTab {
  if (input.tab && (ORDER_TABS as readonly string[]).includes(input.tab)) return input.tab as OrderTab;
  if (input.pay === "pending") return "pending";
  if (input.pay === "collect" || input.pay === "unpaid" || input.pay === "overdue" || input.pay === "open") return "collect";
  if (input.ful === "READY_TO_SHIP" || input.ful === "AWAITING_PACKAGING") return "ship";
  if (input.ful === "SHIPPED" || input.ful === "COMPLETED") return "shipped";
  return "all";
}

export interface ListedOrder extends OrderProgressInput {
  orderedAt?: string | null;
  paidAt?: string | null;
  paymentReportedAt?: string | null;
}

export function orderInTab(order: ListedOrder, tab: OrderTab, now: number): boolean {
  if (tab === "all") return true;
  const label = orderProgress(order, now).label;
  if (tab === "collect") return label === "待收款";
  if (tab === "pending") return label === "待對帳";
  if (tab === "ship") return isToShipQueue(order) || isPackQueue(order);
  if (tab === "shipped") return label === "已出貨" || label === "已完成";
  return false;
}

/** 尚未傳收款資訊排最前，其次逾期最久，其餘依已傳時間。 */
export function compareCollect<T extends ListedOrder>(now: number) {
  return (a: T, b: T) => {
    const aSent = a.paymentInfoSentAt ? 1 : 0;
    const bSent = b.paymentInfoSentAt ? 1 : 0;
    if (aSent !== bSent) return aSent - bSent;
    if (!a.paymentInfoSentAt && !b.paymentInfoSentAt) return String(a.orderedAt ?? "").localeCompare(String(b.orderedAt ?? ""));
    const aLate = isOverdueUnpaid(a, now) ? 0 : 1;
    const bLate = isOverdueUnpaid(b, now) ? 0 : 1;
    if (aLate !== bLate) return aLate - bLate;
    return String(a.paymentInfoSentAt ?? "").localeCompare(String(b.paymentInfoSentAt ?? ""));
  };
}

/** 待出貨：已可出貨的排前面（已付款較早在前），待分裝接在後面。 */
export function compareShip<T extends ListedOrder>(a: T, b: T) {
  const aPack = isPackQueue(a) ? 1 : 0;
  const bPack = isPackQueue(b) ? 1 : 0;
  if (aPack !== bPack) return aPack - bPack;
  return String(a.paidAt ?? a.orderedAt ?? "").localeCompare(String(b.paidAt ?? b.orderedAt ?? ""));
}

export function taipeiYmdFromNow(now: number): string {
  return format(new TZDate(now, TZ), "yyyy-MM-dd");
}

export function shiftYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 匯款日期篩選。近 7 天含今天，月份與今天都用台北時間。空白日期只有「全部」會留著。 */
export function remitInRange(ymd: string | null | undefined, preset: string, now: number): boolean {
  if (!preset) return true;
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(ymd ?? "")?.[1];
  if (!day) return false;
  const today = taipeiYmdFromNow(now);
  if (preset === "today") return day === today;
  if (preset === "yesterday") return day === shiftYmd(today, -1);
  if (preset === "7d") return day >= shiftYmd(today, -6) && day <= today;
  if (preset === "month") return day.slice(0, 7) === today.slice(0, 7);
  return true;
}

export function excludedPrintNotice(count: number): string {
  return `已排除 ${count} 筆未付款或待對帳的訂單。`;
}

export function printSelection<T extends OrderProgressInput & { id: string }>(orders: T[]) {
  const printable = orders.filter((order) => !excludedFromShipPrint(order));
  return { ids: printable.map((order) => order.id), excluded: orders.length - printable.length };
}

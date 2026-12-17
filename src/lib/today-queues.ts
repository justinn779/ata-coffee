import { isOverdueUnpaid } from "./payment-deadline";
import { isPackQueue, isToShipQueue, orderProgress, type OrderProgressInput } from "./order-progress";

export type TodayOrder = OrderProgressInput & {
  orderNo?: string | null;
  customerName?: string | null;
  total?: string | number | null;
  note?: string | null;
  orderedAt?: string | null;
  paidAt?: string | null;
  paymentReportedAt?: string | null;
};

export const QUEUE_KEYS = ["collect", "reconcile", "overdue", "ship", "pack"] as const;
export type QueueKey = (typeof QUEUE_KEYS)[number];

export const QUEUE_LABEL: Record<QueueKey, string> = {
  collect: "要傳收款資訊",
  reconcile: "待對帳",
  overdue: "已逾期",
  ship: "待出貨",
  pack: "待分裝",
};

/** 看全部時連到訂單列表上同一批資料。 */
export const QUEUE_HREF: Record<QueueKey, string> = {
  collect: "/orders/?pay=collect",
  reconcile: "/orders/?pay=pending",
  overdue: "/orders/?pay=overdue",
  ship: "/orders/?ful=READY_TO_SHIP",
  pack: "/orders/?ful=AWAITING_PACKAGING",
};

export const QUEUE_ACTION: Record<QueueKey, string> = {
  collect: "傳收款資訊",
  reconcile: "確認入帳",
  overdue: "傳收款資訊",
  ship: "標記出貨",
  pack: "前往分裝",
};

const byText = (pick: (o: TodayOrder) => string | null | undefined) => (a: TodayOrder, b: TodayOrder) => String(pick(a) ?? "").localeCompare(String(pick(b) ?? ""));

/** 五張待辦卡與下方清單共用這一份分類，避免首頁和訂單列表各算各的。 */
export function todayQueues<T extends TodayOrder>(orders: T[], now: number): Record<QueueKey, T[]> {
  const collect = orders
    .filter((o) => orderProgress(o, now).label === "待收款" && !o.paymentInfoSentAt)
    .sort(byText((o) => o.orderedAt));
  const reconcile = orders.filter((o) => orderProgress(o, now).label === "待對帳").sort(byText((o) => o.paymentReportedAt ?? o.orderedAt));
  const overdue = orders
    .filter((o) => orderProgress(o, now).label === "待收款" && isOverdueUnpaid(o, now))
    .sort(byText((o) => o.paymentInfoSentAt));
  const ship = orders.filter((o) => isToShipQueue(o)).sort(byText((o) => o.paidAt ?? o.orderedAt));
  const pack = orders.filter((o) => isPackQueue(o)).sort(byText((o) => o.orderedAt));
  return { collect, reconcile, overdue, ship, pack };
}

/** 預設打開第一個有數字的分類；全部是 0 時沒有分類可開。 */
export function firstOpenQueue(queues: Record<QueueKey, unknown[]>): QueueKey | null {
  return QUEUE_KEYS.find((key) => queues[key].length > 0) ?? null;
}

/** 5–11 點早安、11–17 點午安，其餘晚安。小時用台北時間。 */
export function greetingWord(hour: number): "早安" | "午安" | "晚安" {
  if (hour >= 5 && hour < 11) return "早安";
  if (hour >= 11 && hour < 17) return "午安";
  return "晚安";
}

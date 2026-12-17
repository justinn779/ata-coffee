import { orderProgress, type OrderProgressInput } from "./order-progress";

export type OrderActionId =
  | "sendPayment"
  | "resendPayment"
  | "confirmPayment"
  | "markPending"
  | "recordRemittance"
  | "ship"
  | "print"
  | "copyTracking"
  | "edit"
  | "editInfo"
  | "cancel"
  | "delete"
  | "refund"
  | "returnGoods"
  | "complete"
  | "correctSent";

export interface OrderActionPlan {
  primary: OrderActionId | null;
  secondary: OrderActionId[];
  more: OrderActionId[];
}

export interface OrderActionSource extends OrderProgressInput {
  shipment?: { trackingNo?: string | null } | null;
  canReturn?: boolean;
}

const NONE: OrderActionPlan = { primary: null, secondary: [], more: [] };

/**
 * 每個進度只留 1 顆主要按鈕。取消、刪除收進「更多」。
 * 「已提供給顧客」留到下一支，這裡不排進去。
 */
export function orderActionPlan(order: OrderActionSource, now = Date.now()): OrderActionPlan {
  const progress = orderProgress(order, now);
  const pay = String(order.paymentStatus ?? "");
  const ful = String(order.fulfillmentStatus ?? "");
  const preShip = ful === "PENDING" || ful === "AWAITING_PACKAGING" || ful === "READY_TO_SHIP";
  const paidLike = pay === "PAID" || pay === "PARTIALLY_REFUNDED";
  const edit: OrderActionId = preShip || ful === "CANCELLED" ? "edit" : "editInfo";

  if (progress.label === "待收款") {
    const housekeeping: OrderActionId[] = ["recordRemittance", edit, "print", "cancel", "delete"];
    if (!order.paymentInfoSentAt) return { primary: "sendPayment", secondary: ["confirmPayment", "markPending"], more: housekeeping };
    return { primary: "confirmPayment", secondary: ["resendPayment", "markPending"], more: ["correctSent", ...housekeeping] };
  }
  if (progress.label === "待對帳") {
    return { primary: "confirmPayment", secondary: [], more: ["recordRemittance", edit, "print", "cancel", "delete"] };
  }
  if (progress.label === "待出貨") {
    const more: OrderActionId[] = [edit, "cancel", "delete"];
    if (paidLike) more.push("refund");
    return { primary: "ship", secondary: ["print"], more };
  }
  if (progress.label === "已出貨" || progress.label === "已完成") {
    const more: OrderActionId[] = ["editInfo"];
    if (order.canReturn) more.push("returnGoods");
    if (paidLike) more.push("refund");
    more.push("delete");
    if (ful === "SHIPPED") more.push("complete");
    return { primary: order.shipment?.trackingNo ? "copyTracking" : null, secondary: ["print"], more };
  }
  if (progress.label === "退貨處理中") {
    const pool: OrderActionId[] = [];
    if (order.canReturn) pool.push("returnGoods");
    if (paidLike) pool.push("refund");
    pool.push("editInfo", "delete");
    const [primary, ...more] = pool;
    return { primary: primary ?? null, secondary: [], more };
  }
  if (progress.label === "已退款") {
    const more: OrderActionId[] = [];
    if (order.canReturn) more.push("returnGoods");
    more.push("editInfo", "delete");
    if (progress.notes.some((note) => note.text === "請確認是否取消")) return { primary: "cancel", secondary: [], more };
    return { primary: null, secondary: [], more };
  }
  if (progress.label === "已取消") {
    const more: OrderActionId[] = [];
    if (paidLike) more.push("refund");
    more.push("edit", "delete");
    return { primary: null, secondary: [], more };
  }
  return NONE;
}

/** 進度條只給還在往出貨走的訂單。已取消、已退款、退貨處理中不畫。 */
export function orderStepIndex(order: OrderProgressInput, now = Date.now()): number | null {
  const label = orderProgress(order, now).label;
  if (label === "已取消" || label === "已退款" || label === "退貨處理中") return null;
  if (label === "已出貨" || label === "已完成") return 3;
  if (label === "待出貨") return 2;
  if (label === "待對帳" || order.paymentInfoSentAt) return 1;
  return 0;
}

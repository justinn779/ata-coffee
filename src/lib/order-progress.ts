import { paymentDueAt } from "./payment-deadline";

/** 主標籤只有這 8 種。小字另外附在 notes。 */
export const PROGRESS_LABELS = ["待收款", "待對帳", "待出貨", "已出貨", "已完成", "退貨處理中", "已退款", "已取消"] as const;
export type ProgressLabel = (typeof PROGRESS_LABELS)[number];
export type ProgressTone = "warning" | "info" | "sage" | "neutral";

export interface ProgressNote {
  text: string;
  /** 未收款是紅色小字；已逾期是紅色徽章。 */
  tone?: "danger";
  badge?: boolean;
}

export interface OrderProgressInput {
  /** 與資料列的 id 重疊，讓 Firestore 的 Row 可以直接傳進來。 */
  id?: string;
  paymentStatus?: string | null;
  fulfillmentStatus?: string | null;
  paymentInfoSentAt?: string | null;
}

export interface OrderProgress {
  label: ProgressLabel;
  tone: ProgressTone;
  notes: ProgressNote[];
}

const TONE: Record<ProgressLabel, ProgressTone> = {
  待收款: "warning",
  待對帳: "info",
  待出貨: "info",
  已出貨: "sage",
  已完成: "sage",
  退貨處理中: "warning",
  已退款: "neutral",
  已取消: "neutral",
};

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MIN = 60 * 1000;

/** 未付款、尚未出貨時的收款小字。逾期未滿 1 天只寫「已逾期」。 */
export function paymentNote(sentAt: string | null | undefined, now: number): ProgressNote {
  if (!sentAt) return { text: "尚未傳收款資訊" };
  const diff = paymentDueAt(sentAt) - now;
  if (diff > 0) {
    const capped = Math.min(diff, DAY);
    const text = capped >= HOUR ? `剩 ${Math.floor(capped / HOUR)} 小時` : `剩 ${Math.floor(capped / MIN)} 分鐘`;
    return { text };
  }
  const late = -diff;
  if (late >= DAY) return { text: `已逾期 ${Math.floor(late / DAY)} 天`, tone: "danger", badge: true };
  return { text: "已逾期", tone: "danger", badge: true };
}

function labelOf(pay: string, ful: string): ProgressLabel {
  if (ful === "CANCELLED") return "已取消";
  if (ful === "RETURN_PROCESSING") return "退貨處理中";
  if (ful === "SHIPPED") return "已出貨";
  if (ful === "COMPLETED") return "已完成";
  if (pay === "REFUNDED") return "已退款";
  if (pay === "UNPAID") return "待收款";
  if (pay === "PENDING_CONFIRMATION") return "待對帳";
  return "待出貨";
}

/**
 * 由付款狀態與出貨狀態推出唯一進度。只供畫面與計數使用，不寫回 fulfillmentStatus。
 * 判斷由上往下，第一個符合的主標籤就是結果。
 */
export function orderProgress(order: OrderProgressInput, now = Date.now()): OrderProgress {
  const pay = String(order.paymentStatus ?? "");
  const ful = String(order.fulfillmentStatus ?? "");
  const label = labelOf(pay, ful);
  const preShip = ful === "PENDING" || ful === "AWAITING_PACKAGING" || ful === "READY_TO_SHIP";
  const after = ful === "SHIPPED" || ful === "COMPLETED" || ful === "RETURN_PROCESSING";
  const notes: ProgressNote[] = [];

  if (pay === "UNPAID" && preShip) notes.push(paymentNote(order.paymentInfoSentAt, now));
  if (pay === "PARTIALLY_REFUNDED" && ful !== "CANCELLED") notes.push({ text: "部分退款" });
  if (ful === "AWAITING_PACKAGING" && preShip && pay !== "REFUNDED") notes.push({ text: "需分裝" });
  if (ful === "PENDING" && pay !== "REFUNDED") notes.push({ text: "備貨中" });
  if (after && pay === "REFUNDED") notes.push({ text: "已退款" });
  if (after && pay === "UNPAID") notes.push({ text: "未收款", tone: "danger" });
  if (after && pay === "PENDING_CONFIRMATION") notes.push({ text: "待對帳" });
  if (ful === "CANCELLED" && (pay === "PAID" || pay === "PARTIALLY_REFUNDED")) notes.push({ text: "已收款，請確認是否退款" });
  if (pay === "REFUNDED" && preShip) notes.push({ text: "請確認是否取消" });

  return { label, tone: TONE[label], notes };
}

/** 「待收款・尚未傳收款資訊・備貨中」這種完整句子，測試與無障礙用。 */
export function progressText(progress: OrderProgress): string {
  const extra = progress.notes.map((n) => n.text);
  return extra.length ? `${progress.label}・${extra.join("・")}` : progress.label;
}

/** 進度是「待出貨」，而且貨已備妥。待分裝、備貨中、未付款、待對帳都不算。 */
export function isToShipQueue(order: OrderProgressInput): boolean {
  const progress = orderProgress(order, 0);
  const side = progress.notes.some((n) => n.text === "需分裝" || n.text === "備貨中");
  return progress.label === "待出貨" && !side;
}

/** 已付款或部分退款，而且還要分裝。未付款的待分裝留在收款清單。 */
export function isPackQueue(order: OrderProgressInput): boolean {
  const progress = orderProgress(order, 0);
  return progress.label === "待出貨" && progress.notes.some((n) => n.text === "需分裝");
}

/** 待出貨列印預設要拿掉的未收款訂單。 */
export function excludedFromShipPrint(order: OrderProgressInput): boolean {
  const pay = String(order.paymentStatus ?? "");
  return pay === "UNPAID" || pay === "PENDING_CONFIRMATION";
}

/**
 * 訂單運費與折抵。門檻和金額只改這裡。
 * 小計是商品明細合計（已扣各品項折扣，不含運費、不含這筆訂單折抵）。
 * 應付總額 = 小計 + 外加稅 + 運費 − 折抵。售價含稅時外加稅為 0，畫面就是小計 + 運費 − 折抵。
 */
import { D, Decimal, money, type Num } from "./decimal";

export const FREE_SHIPPING_AT = 1000;
export const SHIPPING_UNDER_THRESHOLD = 60;
export const DISCOUNT_AT_THRESHOLD = 50;

export const INT_AMOUNT_ERROR = "請輸入 0 以上的整數";
export const DISCOUNT_TOO_BIG = "折抵不可大於小計加運費";
export const NEGATIVE_PAYABLE = "應付總額不可為負";

export type AmountMode = "auto" | "manual";
export type AmountLock = AmountMode | "legacy";

export interface AmountPair {
  shippingFee: number;
  orderDiscount: number;
}

export interface AmountFormState extends AmountPair {
  lock: AmountLock;
}

/** 小計 < 1,000：運費 60、折抵 0。小計 ≥ 1,000：運費 0、折抵 50。 */
export function quoteOrderAmounts(subtotal: Num): AmountPair {
  if (D(subtotal).gte(FREE_SHIPPING_AT)) return { shippingFee: 0, orderDiscount: DISCOUNT_AT_THRESHOLD };
  return { shippingFee: SHIPPING_UNDER_THRESHOLD, orderDiscount: 0 };
}

export function amountLockOf(mode: unknown): AmountLock {
  return mode === "auto" || mode === "manual" ? mode : "legacy";
}

/** 0 以上的整數。60、60.00、"1,000" 可以；空白、小數、負數不行。 */
export function wholeNumber(v: unknown): number | null {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v)) return null;
    return v;
  }
  if (v == null) return null;
  const s = String(v).trim().replaceAll(",", "");
  if (!/^(?:0|[1-9]\d*)(?:\.0+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n)) return null;
  return n;
}

/** 表單欄位顯示用。能看成整數就去掉小數；不行就留原字，讓錯誤提示對得上。 */
export function moneyFieldValue(v: unknown): string {
  const n = wholeNumber(v);
  if (n != null) return String(n);
  if (v == null) return "";
  return String(v);
}

export function ntLabel(n: number): string {
  return `NT$${n.toLocaleString("zh-TW")}`;
}

export function amountHint(subtotal: Num): string {
  const s = D(subtotal);
  if (s.gte(FREE_SHIPPING_AT)) return "已滿 NT$1,000：免運，再折 NT$50";
  const gap = Decimal.max(D(FREE_SHIPPING_AT).sub(s), 0).toDecimalPlaces(0, Decimal.ROUND_UP).toNumber();
  return `再買 ${ntLabel(gap)} 就免運，再折 NT$50`;
}

export function ruleDifferenceLine(subtotal: Num): string {
  const q = quoteOrderAmounts(subtotal);
  return `依規則應為：運費 ${ntLabel(q.shippingFee)}／折抵 ${ntLabel(q.orderDiscount)}`;
}

export interface AmountIssues {
  shippingFee?: string;
  orderDiscount?: string;
  total?: string;
}

export function payableOf(subtotal: Num, shippingFee: number, orderDiscount: number, taxExtra: Num = 0): Decimal {
  return money(D(subtotal).add(taxExtra).add(shippingFee).sub(orderDiscount));
}

export function checkAmountInputs(subtotal: Num, shippingRaw: unknown, discountRaw: unknown, taxExtra: Num = 0): {
  issues: AmountIssues;
  shippingFee: number | null;
  orderDiscount: number | null;
  payable: Decimal | null;
} {
  const issues: AmountIssues = {};
  const shippingFee = wholeNumber(shippingRaw);
  const orderDiscount = wholeNumber(discountRaw);
  if (shippingFee == null) issues.shippingFee = INT_AMOUNT_ERROR;
  if (orderDiscount == null) issues.orderDiscount = INT_AMOUNT_ERROR;
  if (shippingFee == null || orderDiscount == null) return { issues, shippingFee, orderDiscount, payable: null };
  if (D(orderDiscount).gt(D(subtotal).add(shippingFee))) issues.orderDiscount = DISCOUNT_TOO_BIG;
  const payable = payableOf(subtotal, shippingFee, orderDiscount, taxExtra);
  if (payable.isNegative()) issues.total = NEGATIVE_PAYABLE;
  return { issues, shippingFee, orderDiscount, payable };
}

export interface SettleInput {
  subtotal: Num;
  taxExtra?: Num;
  amountMode?: AmountMode | null;
  shippingFee?: unknown;
  orderDiscount?: unknown;
}

export interface SettleResult {
  amountMode: AmountMode | null;
  shippingFee: Decimal;
  orderDiscount: Decimal;
  total: Decimal;
  fieldErrors?: AmountIssues;
}

/**
 * 後端結算。自動模式依小計重算，不採用前端送來的運費、折抵、總額。
 * 手動模式採用前端的運費與折抵，總額仍在這裡重算。
 * 沒有模式（上線前訂單或未帶標記的 API）維持傳來的運費與折抵，不套規則。
 */
export function settleOrderAmounts(input: SettleInput): SettleResult {
  const subtotal = D(input.subtotal);
  const taxExtra = D(input.taxExtra ?? 0);
  if (input.amountMode === "auto") {
    const q = quoteOrderAmounts(subtotal);
    const shippingFee = money(q.shippingFee);
    const orderDiscount = money(q.orderDiscount);
    return { amountMode: "auto", shippingFee, orderDiscount, total: money(subtotal.add(taxExtra).add(shippingFee).sub(orderDiscount)) };
  }
  const checked = checkAmountInputs(subtotal, input.shippingFee ?? 0, input.orderDiscount ?? 0, taxExtra);
  const amountMode = input.amountMode === "manual" ? "manual" : null;
  if (checked.shippingFee == null || checked.orderDiscount == null || checked.payable == null || checked.issues.shippingFee || checked.issues.orderDiscount || checked.issues.total) {
    return { amountMode, shippingFee: money(0), orderDiscount: money(0), total: money(0), fieldErrors: checked.issues };
  }
  return { amountMode, shippingFee: money(checked.shippingFee), orderDiscount: money(checked.orderDiscount), total: checked.payable };
}

/** 新訂單從自動開始。已有訂單：有標記就照標記，沒有就當上線前訂單，金額不動。 */
export function openAmountState(order: { amountMode?: unknown; shippingFee?: unknown; orderDiscount?: unknown } | null, subtotal: Num): AmountFormState {
  if (!order) return { lock: "auto", ...quoteOrderAmounts(subtotal) };
  const lock = amountLockOf(order.amountMode);
  if (lock === "auto") return { lock: "auto", ...quoteOrderAmounts(subtotal) };
  return { lock, shippingFee: wholeNumber(order.shippingFee) ?? 0, orderDiscount: wholeNumber(order.orderDiscount) ?? 0 };
}

/** 手動與上線前訂單改數量時，不覆蓋運費和折抵。 */
export function applySubtotal(state: AmountFormState, subtotal: Num): AmountFormState {
  if (state.lock !== "auto") return state;
  return { ...state, ...quoteOrderAmounts(subtotal) };
}

/** 改運費或折抵的任一欄，兩欄一起改為手動。沒改到的那欄維持目前的值。 */
export function editShippingOrDiscount(state: AmountFormState, patch: Partial<AmountPair>): AmountFormState {
  return { lock: "manual", shippingFee: patch.shippingFee ?? state.shippingFee, orderDiscount: patch.orderDiscount ?? state.orderDiscount };
}

export function restoreAutomatic(subtotal: Num): AmountFormState {
  return { lock: "auto", ...quoteOrderAmounts(subtotal) };
}

export interface PreviewLine {
  key: string;
  unitPrice: Num;
  quantity: unknown;
  discount?: unknown;
}

function positiveInt(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function nonNegDiscount(v: unknown): Decimal {
  if (v == null || v === "") return D(0);
  const s = String(v).trim().replaceAll(",", "");
  if (!/^\d+(\.\d+)?$/.test(s)) return D(0);
  return D(s);
}

/** 與後端計價相同的合併方式：同一品項數量與折扣加總，單價沿用呼叫端給的快照或售價。 */
export function previewMerchandise(lines: PreviewLine[], tax: { mode?: string | null; rate?: Num | null } = {}): { subtotal: Decimal; taxExtra: Decimal } {
  const merged = new Map<string, { quantity: number; discount: Decimal; unitPrice: Decimal }>();
  for (const line of lines) {
    const quantity = positiveInt(line.quantity);
    if (!line.key || quantity == null) continue;
    const prev = merged.get(line.key);
    const discount = nonNegDiscount(line.discount);
    if (prev) {
      prev.quantity += quantity;
      prev.discount = prev.discount.add(discount);
    } else merged.set(line.key, { quantity, discount, unitPrice: D(line.unitPrice) });
  }
  const rate = D(tax.rate ?? 0);
  let subtotal = D(0);
  let taxTotal = D(0);
  for (const m of merged.values()) {
    const gross = m.unitPrice.mul(m.quantity);
    const discount = m.discount.isNegative() ? D(0) : Decimal.min(m.discount, Decimal.max(gross, 0));
    const lineTotal = money(gross.sub(discount));
    subtotal = subtotal.add(lineTotal);
    if (tax.mode === "EXCLUSIVE") taxTotal = taxTotal.add(money(lineTotal.mul(rate)));
  }
  return { subtotal, taxExtra: tax.mode === "EXCLUSIVE" ? taxTotal : D(0) };
}

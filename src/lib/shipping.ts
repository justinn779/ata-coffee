/** 出貨顯示。新出貨固定 7-11；舊單上的其他物流文字照原樣顯示。 */

export const DELIVERY_METHOD = "7-11 交貨便（店到店）";
export const TRACKING_REQUIRED = "請填寫 7-11 交貨便編號";
export const ACTUAL_SHIP_FUTURE = "實際出貨日不能晚於今天";
export const PICKUP_STORE_REQUIRED = "請填寫取貨門市（門市名稱或店號）";
/**
 * 出貨對話框「實際物流成本」的預設。這是付給 7-11 的成本，不是向顧客收的運費
 * （那個在 order-amounts 的 SHIPPING_UNDER_THRESHOLD）。
 * 放程式常數、不寫進 settings：settings.save 會整份覆寫設定文件，新欄位若沒一起寫進去會被清掉。
 */
export const DEFAULT_ACTUAL_SHIPPING_COST = 60;
export const SHIPPING_COST_HINT = "寄件時實際付給 7-11 的費用，用來算毛利，不會給顧客看。包裹價值超過 NT$1,000 時，可改成 70。沒有費用請填 0。";

/** 只去前後空白並轉大寫，中間字元保留。 */
export function normalizeTracking(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim().toUpperCase();
  return s || null;
}

export function pickupStoreLabel(name?: string | null, no?: string | null): string | null {
  const n = name?.trim() ?? "";
  const s = no?.trim() ?? "";
  if (!n && !s) return null;
  if (n && s) return `${n}（${s}）`;
  return n || `（${s}）`;
}

/** 12/15，不含前導 0。格式不對就回 null。 */
export function shortMd(ymd?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd ?? "");
  if (!m) return null;
  return `${Number(m[2])}/${Number(m[3])}`;
}

/** 兩個日期都有、而且不一樣時：預計 12/15 → 實際 12/16 */
export function shipDateShift(expected?: string | null, actual?: string | null): string | null {
  if (!expected || !actual || expected === actual) return null;
  const a = shortMd(expected);
  const b = shortMd(actual);
  if (!a || !b) return null;
  return `預計 ${a} → 實際 ${b}`;
}

/** 舊單上跟現行固定方式不同的文字。不要拿來覆蓋新出貨。 */
export function legacyShipmentText(order: {
  shippingMethod?: string | null;
  shipment?: { carrier?: string | null; method?: string | null } | null;
}): string | null {
  const bits = [order.shipment?.carrier, order.shipment?.method, order.shippingMethod]
    .map((x) => (typeof x === "string" ? x.trim() : ""))
    .filter((x) => x && x !== DELIVERY_METHOD);
  const unique = [...new Set(bits)];
  return unique.length ? unique.join("、") : null;
}

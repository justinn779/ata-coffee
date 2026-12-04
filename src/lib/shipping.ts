/** 出貨顯示。新出貨固定 7-11；舊單上的其他物流文字照原樣顯示。 */

export const DELIVERY_METHOD = "7-11 交貨便（店到店）";
export const TRACKING_REQUIRED = "請填寫 7-11 交貨便編號";
export const ACTUAL_SHIP_FUTURE = "實際出貨日不能晚於今天";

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

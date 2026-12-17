import { normalizeTracking } from "./shipping";

export interface TrackingProvidedOrder {
  trackingProvidedAt?: string | null;
  trackingProvidedNo?: string | null;
  shipment?: { trackingNo?: string | null } | null;
  [key: string]: unknown;
}

/** 編號變更後視為尚未提供。比對時忽略大小寫與空白。 */
export function trackingProvidedActive(order: TrackingProvidedOrder): boolean {
  const current = normalizeTracking(order.shipment?.trackingNo);
  const marked = normalizeTracking(order.trackingProvidedNo);
  return !!order.trackingProvidedAt && !!current && current === marked;
}

/** 編號跟當初勾選時不同，就清掉「已提供給顧客」。沒勾過則不動。 */
export function clearedTrackingFields(order: TrackingProvidedOrder, nextTracking: string | null): Record<string, null> | Record<string, never> {
  if (!order.trackingProvidedAt) return {};
  const marked = normalizeTracking(order.trackingProvidedNo);
  const next = normalizeTracking(nextTracking);
  if (next && next === marked) return {};
  return { trackingProvidedAt: null, trackingProvidedBy: null, trackingProvidedNo: null };
}

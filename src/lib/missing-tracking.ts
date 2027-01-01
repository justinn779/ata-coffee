import { normalizeTracking } from "./shipping";

/** 已出貨之後的狀態。已送達、完成、退貨處理中只要還沒編號，仍算編號未填。 */
export const AFTER_SHIP_STATUSES = ["SHIPPED", "ARRIVED", "PICKED_UP", "LOGISTICS_ISSUE", "RETURNED_UNCLAIMED", "COMPLETED", "RETURN_PROCESSING"] as const;

/** 7-11 交貨便、已出貨（含後續狀態）且沒有編號。不另存欄位。 */
export function missingTracking(order: object): boolean {
  const row = order as { fulfillmentStatus?: unknown; shipment?: unknown };
  if (!(AFTER_SHIP_STATUSES as readonly string[]).includes(String(row.fulfillmentStatus ?? ""))) return false;
  const shipment = row.shipment && typeof row.shipment === "object" ? (row.shipment as { carrierCode?: unknown; trackingNo?: unknown }) : null;
  if (String(shipment?.carrierCode ?? "") !== "SEVEN") return false;
  return !normalizeTracking(shipment?.trackingNo);
}

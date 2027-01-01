import { describe, expect, it } from "vitest";
import { missingTracking } from "../../src/lib/missing-tracking";

describe("編號未填", () => {
  it("只標 7-11 交貨便、已出貨且沒有編號的訂單", () => {
    expect(missingTracking({ fulfillmentStatus: "SHIPPED", shipment: { carrierCode: "SEVEN", trackingNo: null } })).toBe(true);
    expect(missingTracking({ fulfillmentStatus: "SHIPPED", shipment: { carrierCode: "SEVEN", trackingNo: "  " } })).toBe(true);
    expect(missingTracking({ fulfillmentStatus: "COMPLETED", shipment: { carrierCode: "SEVEN", trackingNo: "" } })).toBe(true);
    expect(missingTracking({ fulfillmentStatus: "ARRIVED", shipment: { carrierCode: "SEVEN" } })).toBe(true);
  });

  it("有編號、未出貨、或不是 SEVEN 都不標", () => {
    expect(missingTracking({ fulfillmentStatus: "SHIPPED", shipment: { carrierCode: "SEVEN", trackingNo: "AB12" } })).toBe(false);
    expect(missingTracking({ fulfillmentStatus: "READY_TO_SHIP", shipment: { carrierCode: "SEVEN", trackingNo: null } })).toBe(false);
    expect(missingTracking({ fulfillmentStatus: "SHIPPED", shipment: { carrierCode: "OTHER", trackingNo: null } })).toBe(false);
    expect(missingTracking({ fulfillmentStatus: "SHIPPED", shipment: { trackingNo: null } })).toBe(false);
  });
});

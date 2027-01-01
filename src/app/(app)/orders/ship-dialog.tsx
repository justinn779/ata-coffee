"use client";

import { opAction } from "@/lib/api";
import type { Row } from "@/lib/data";
import { islandStoreWarning } from "@/lib/island-store";
import { DEFAULT_ACTUAL_SHIPPING_COST, DELIVERY_METHOD, PICKUP_STORE_REQUIRED, SHIPPING_COST_HINT, legacyShipmentText } from "@/lib/shipping";
import { todayTaipei } from "@/lib/time";
import { ActionDialog } from "@/components/action-dialog";
import { Notice } from "@/components/ui";

/** 明細、列表、今日待辦共用的出貨對話框。 */
export function ShipButton({ order, label = "標記出貨", className, variant = "primary", size = "md" }: { order: Row; label?: string; className?: string; variant?: "primary" | "outline" | "ghost"; size?: "sm" | "md" }) {
  const legacy = legacyShipmentText({ shippingMethod: order.shippingMethod, shipment: order.shipment });
  return (
    <ActionDialog
      label={label}
      variant={variant}
      size={size}
      className={className}
      title="標記出貨"
      confirmLabel="確認出貨"
      description={order.fulfillmentStatus !== "READY_TO_SHIP" ? "還有商品沒備妥，出貨時只會扣已保留的部分，送出前會再提醒一次。" : order.paymentStatus !== "PAID" ? "訂單尚未確認入帳，送出前會再提醒一次。" : "將扣除已保留的成品庫存（出貨扣帳）。"}
      payload={{ orderId: order.id }}
      notice={
        <>
          <p>出貨方式：{DELIVERY_METHOD}</p>
          {(String(order.shippingMethod ?? "").includes("宅配") || (legacy ?? "").includes("宅配")) && <Notice tone="warning">這筆訂單原本是宅配，系統現在只能以 7-11 交貨便出貨</Notice>}
        </>
      }
      fields={[
        { name: "trackingNo", label: "7-11 交貨便編號", required: true, requiredMessage: "請填寫 7-11 交貨便編號", normalize: "upper", allowForgot: true },
        { name: "pickupStoreName", label: "取貨門市名稱 *", defaultValue: order.pickupStoreName ?? "", watchWarning: islandStoreWarning },
        { name: "pickupStoreNo", label: "取貨門市店號", defaultValue: order.pickupStoreNo ?? "", hint: "必填。門市名稱或店號擇一即可。" },
        { name: "shippedOn", label: "實際出貨日", type: "date", defaultValue: todayTaipei(), max: todayTaipei(), maxError: "實際出貨日不能晚於今天" },
        { name: "shippingCost", label: "實際物流成本（7-11 交貨便）", type: "number", defaultValue: String(DEFAULT_ACTUAL_SHIPPING_COST), hint: SHIPPING_COST_HINT },
        { name: "note", label: "出貨備註", type: "textarea" },
      ]}
      validate={(values) => {
        const msg: Record<string, string> = {};
        if (!values.pickupStoreName?.trim() && !values.pickupStoreNo?.trim()) msg.pickupStoreName = PICKUP_STORE_REQUIRED;
        const cost = values.shippingCost?.trim() ?? "";
        if (!cost || Number.isNaN(Number(cost))) msg.shippingCost = "請填實際物流成本；沒有費用請填 0。";
        else if (Number(cost) < 0) msg.shippingCost = "實際物流成本不可小於 0";
        return Object.keys(msg).length ? msg : null;
      }}
      action={opAction("order.ship")}
    />
  );
}

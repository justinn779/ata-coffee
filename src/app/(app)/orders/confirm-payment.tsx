"use client";

import { fmtMoney } from "@/lib/decimal";
import { PAYMENT_METHOD } from "@/lib/labels";
import { opAction } from "@/lib/api";
import type { Row } from "@/lib/data";
import { ActionDialog } from "@/components/action-dialog";

/** 確認入帳。實收金額預設等於應付；不一樣時伺服器會再問一次。 */
export function ConfirmPaymentButton({ order, label = "確認入帳", className, size = "md", variant = "primary" }: { order: Row; label?: string; className?: string; size?: "sm" | "md"; variant?: "primary" | "outline" | "ghost" }) {
  return (
    <ActionDialog
      label={label}
      variant={variant}
      size={size}
      className={className}
      confirmLabel="確認入帳"
      title={`確認收到 ${fmtMoney(order.total)}`}
      description="確認後只改付款狀態，不會寄訊息給顧客。重複確認不會重複記錄。"
      successMessage={`${order.orderNo} 已確認入帳`}
      payload={{ orderId: order.id }}
      fields={[
        { name: "method", label: "付款方式", type: "select", defaultValue: "BANK_TRANSFER", options: Object.entries(PAYMENT_METHOD).map(([value, text]) => ({ value, label: text })) },
        { name: "amount", label: "實收金額", type: "number", defaultValue: order.total == null ? "" : String(order.total), hint: "預設帶入應付金額。和應付不同時會再確認一次。" },
        { name: "reference", label: "後五碼", type: "digits", maxLength: 5, defaultValue: order.remittanceLast5 ?? "", hint: "須為 5 位數字，可含前導 0。例如 00123" },
        { name: "note", label: "備註" },
      ]}
      action={opAction("order.confirmPayment")}
    />
  );
}

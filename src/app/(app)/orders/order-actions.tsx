"use client";

import { useEffect, useRef, useState } from "react";
import { callOp, opAction } from "@/lib/api";
import { instagramKey } from "@/lib/instagram";
import type { Row } from "@/lib/data";
import { orderActionPlan, type OrderActionId } from "@/lib/order-actions";
import { fmtIsoDate, nowTaipeiLocal, toTaipeiLocalInput, todayTaipei } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { ActionDialog } from "@/components/action-dialog";
import { DeleteButton } from "@/components/delete-button";
import { toast } from "@/components/toast";
import { Button, LinkButton, cn } from "@/components/ui";
import { ConfirmPaymentButton } from "./confirm-payment";
import { PaymentCopyDialog } from "./payment-copy-dialog";
import { ShipButton } from "./ship-dialog";

/** 明細的整排動作，或列表上的那一顆主要按鈕。唯讀什麼都不渲染。 */
export function OrderActions({
  order,
  canWrite,
  mode,
  canReturn = false,
  returnable = [],
  className,
}: {
  order: Row;
  canWrite: boolean;
  mode: "bar" | "primary" | "secondary";
  canReturn?: boolean;
  returnable?: Row[];
  className?: string;
}) {
  const now = useNow();
  if (!canWrite) return null;
  const plan = orderActionPlan({ ...order, canReturn }, now);
  const primary = mode === "secondary" ? null : plan.primary;
  const secondary = mode === "primary" ? [] : plan.secondary;
  const more = mode === "primary" ? [] : plan.more;
  if (!primary && !secondary.length && !more.length) return null;
  return (
    <div className={cn("flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center", className)}>
      {primary && <ActionControl id={primary} order={order} emphasis="primary" returnable={returnable} />}
      {secondary.map((id) => (
        <ActionControl key={id} id={id} order={order} emphasis="secondary" returnable={returnable} />
      ))}
      {more.length > 0 && <MoreMenu order={order} ids={more} returnable={returnable} />}
    </div>
  );
}

function ActionControl({ id, order, emphasis, returnable }: { id: OrderActionId; order: Row; emphasis: "primary" | "secondary" | "more"; returnable: Row[] }) {
  const wide = emphasis === "more" ? "h-11 w-full justify-start" : "h-11 w-full md:w-auto";
  const variant = emphasis === "primary" ? "primary" : emphasis === "secondary" ? "outline" : "ghost";
  const control = (() => {
    if (id === "sendPayment" || id === "resendPayment") return <PaymentCopyDialog order={order} label={id === "sendPayment" ? "傳收款資訊" : "再傳一次收款資訊"} mode={id === "sendPayment" ? "send" : "resend"} variant={variant} className={wide} />;
    if (id === "confirmPayment") return <ConfirmPaymentButton order={order} className={wide} variant={variant} />;
    if (id === "ship") return <ShipButton order={order} className={wide} variant={variant} />;
    if (id === "copyTracking" && order.shipment?.trackingNo) return <CopyTrackingButton value={String(order.shipment.trackingNo)} className={wide} />;
    if (id === "print") return <LinkButton href={`/print/orders/?ids=${order.id}`} variant="outline" className={wide}>列印出貨單</LinkButton>;
    if (id === "edit") return <LinkButton href={`/orders/new/?edit=${order.id}`} variant={variant === "primary" ? "primary" : "outline"} className={wide}>修改訂單</LinkButton>;
    if (id === "markPending") return <MarkPendingButton order={order} className={wide} />;
    if (id === "recordRemittance") return <RemittanceButton order={order} className={cn(wide, "justify-start")} />;
    if (id === "correctSent") return <CorrectSentButton order={order} className={cn(wide, "justify-start")} />;
    if (id === "editInfo") return <EditInfoButton order={order} className={cn(wide, "justify-start")} />;
    if (id === "cancel") return <CancelButton order={order} className={cn(wide, emphasis === "more" ? "justify-start" : undefined)} variant={emphasis === "primary" ? "primary" : "ghost"} />;
    if (id === "delete") return <DeleteButton inline={false} what="訂單" name={order.orderNo} id={order.id} op="order.delete" redirectTo="/orders/" description="保留的成品會釋放回庫存，未完成的接單後分裝單會一起刪除。已出貨、已收款或有退貨時，會先提醒你確認。" />;
    if (id === "refund") return <RefundButton order={order} className={cn(wide, "justify-start")} />;
    if (id === "returnGoods") return <ReturnButton order={order} returnable={returnable} className={cn(wide, "justify-start")} />;
    if (id === "complete") return <ActionDialog label="標記完成" variant="ghost" className={cn(wide, "justify-start")} title="標記訂單完成？" payload={{ orderId: order.id }} action={opAction("order.complete")} confirmLabel="標記完成" />;
    return null;
  })();
  return control;
}

function MoreMenu({ order, ids, returnable }: { order: Row; ids: OrderActionId[]; returnable: Row[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);
  if (!ids.length) return null;
  return (
    <span ref={wrap} className="relative block md:inline-block">
      <button type="button" aria-label="更多動作" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((value) => !value)} className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium md:w-auto">
        ⋯ 更多
      </button>
      {open && (
        <span role="menu" className="absolute right-0 z-30 mt-1 flex w-full min-w-52 flex-col gap-1 rounded-xl border border-border bg-surface p-2 shadow-lg md:w-56">
          {ids.map((id) => (
            <ActionControl key={id} id={id} order={order} emphasis="more" returnable={returnable} />
          ))}
        </span>
      )}
    </span>
  );
}

function CopyTrackingButton({ value, className }: { value: string; className?: string }) {
  return (
    <Button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.trim());
          toast("已複製交貨便編號");
        } catch {
          toast("複製失敗，請手動選取編號", "error");
        }
      }}
    >
      複製交貨便編號
    </Button>
  );
}

function MarkPendingButton({ order, className }: { order: Row; className?: string }) {
  return (
    <ActionDialog
      label="標記待對帳"
      variant="outline"
      className={className}
      title="顧客已回報匯款"
      confirmLabel="標記待對帳"
      payload={{ orderId: order.id }}
      fields={[
        { name: "reference", label: "匯款備註" },
        { name: "remittanceLast5", label: "匯款後五碼", type: "digits", maxLength: 5, hint: "須為 5 位數字，可含前導 0。例如 00123" },
        { name: "remittanceDate", label: "匯款日期", type: "date", defaultValue: todayTaipei(), max: todayTaipei(), hint: "不可晚於今天" },
      ]}
      action={opAction("order.markPending")}
    />
  );
}

function RemittanceButton({ order, className }: { order: Row; className?: string }) {
  return (
    <ActionDialog
      label="登錄匯款資料"
      variant="ghost"
      className={className}
      title="登錄匯款後五碼"
      confirmLabel="登錄匯款資料"
      description="只記錄顧客回報的匯款資訊，不會自動確認入帳，也不會寄出訊息。"
      payload={{ orderId: order.id }}
      fields={[
        { name: "remittanceLast5", label: "匯款後五碼", type: "digits", maxLength: 5, defaultValue: order.remittanceLast5 ?? "", hint: "須為 5 位數字，可含前導 0。例如 00123。留空表示清除" },
        { name: "remittanceDate", label: "匯款日期", type: "date", defaultValue: order.remittanceDate || todayTaipei(), max: todayTaipei(), hint: "不可晚於今天" },
      ]}
      action={opAction("order.setRemittance")}
    />
  );
}

function CorrectSentButton({ order, className }: { order: Row; className?: string }) {
  return (
    <ActionDialog
      label="更正時間"
      variant="ghost"
      className={className}
      title="更正已傳收款資訊的時間"
      confirmLabel="更正時間"
      description="不能填未來的時間。早於建單時間只會提醒，不會擋住。"
      payload={{ orderId: order.id }}
      fields={[{ name: "sentAt", label: "已傳收款資訊時間", type: "datetime", required: true, requiredMessage: "請填寫時間", defaultValue: toTaipeiLocalInput(new Date(String(order.paymentInfoSentAt))) }]}
      validate={(values) => (!values.sentAt ? { sentAt: "請填寫時間" } : values.sentAt > nowTaipeiLocal() ? { sentAt: "更正時間不能晚於現在" } : null)}
      action={opAction("order.correctPaymentInfoSentAt")}
    />
  );
}

export function FillTrackingButton({ order, className }: { order: Row; className?: string }) {
  return <EditInfoButton order={order} className={className} label="補填編號" variant="outline" />;
}

function EditInfoButton({ order, className, label = "修改資訊", variant = "ghost" }: { order: Row; className?: string; label?: string; variant?: "ghost" | "outline" | "primary" }) {
  return (
    <ActionDialog
      label={label}
      variant={variant}
      className={className}
      title="修改訂單資訊"
      confirmLabel="儲存修改"
      description="已出貨的訂單在這裡修改顧客、收件與出貨單號等資訊；品項與數量請用退貨處理。"
      payload={{ orderId: order.id }}
      fields={[
        { name: "customerName", label: "顧客名稱", required: true, defaultValue: order.customerName ?? "" },
        { name: "customerPhone", label: "電話", defaultValue: order.customerPhone ?? "" },
        { name: "customerEmail", label: "Email", defaultValue: order.customerEmail ?? "" },
        { name: "instagram", label: "Instagram 帳號", defaultValue: instagramKey(order.instagram) ?? "", hint: "選填，例如 @ata_coffee" },
        { name: "shippingAddress", label: "收件地址", type: "textarea", defaultValue: order.shippingAddress ?? "" },
        { name: "pickupStoreName", label: "取貨門市名稱", defaultValue: order.pickupStoreName ?? "" },
        { name: "pickupStoreNo", label: "取貨門市店號（選填）", defaultValue: order.pickupStoreNo ?? "" },
        ...(order.shipment
          ? [
              { name: "trackingNo", label: "7-11 交貨便編號", normalize: "upper" as const, defaultValue: order.shipment.trackingNo ?? "" },
              { name: "shippedOn", label: "實際出貨日", type: "date" as const, defaultValue: order.shipment.shippedOn ?? fmtIsoDate(order.shipment.shippedAt).replace("—", ""), max: todayTaipei(), maxError: "實際出貨日不能晚於今天" },
            ]
          : []),
        { name: "note", label: "備註", type: "textarea", defaultValue: order.note ?? "" },
      ]}
      action={opAction("order.updateInfo")}
    />
  );
}

function CancelButton({ order, className, variant }: { order: Row; className?: string; variant: "primary" | "ghost" }) {
  const preShip = ["PENDING", "AWAITING_PACKAGING", "READY_TO_SHIP"].includes(String(order.fulfillmentStatus));
  return (
    <ActionDialog
      label="取消訂單"
      variant={variant}
      confirmVariant="danger"
      className={className}
      title="取消訂單？"
      confirmLabel="取消訂單"
      description={preShip ? "將釋放所有保留量、取消未完成的接單後分裝單；歷史紀錄保留。" : "這筆訂單已出貨，取消不會把商品退回庫存（要退回請用「辦理退貨」）。"}
      payload={{ orderId: order.id }}
      fields={[{ name: "reason", label: "取消原因" }, ...(order.paymentStatus === "PAID" ? [{ name: "refundAmount", label: "同時記錄退款金額", type: "number" as const, defaultValue: order.total }] : [])]}
      action={opAction("order.cancel")}
    />
  );
}

function RefundButton({ order, className }: { order: Row; className?: string }) {
  return <ActionDialog label="記錄退款" variant="ghost" className={className} title="記錄退款" confirmLabel="記錄退款" payload={{ orderId: order.id }} fields={[{ name: "amount", label: "退款金額", type: "number", required: true }, { name: "reference", label: "參考資訊" }, { name: "note", label: "備註" }]} action={opAction("order.refund")} />;
}

function ReturnButton({ order, returnable, className }: { order: Row; returnable: Row[]; className?: string }) {
  if (!returnable.length) return null;
  return (
    <ActionDialog
      label="辦理退貨"
      variant="ghost"
      className={className}
      title="建立退貨"
      confirmLabel="建立退貨"
      description="退回商品先進入待檢庫存，不會直接恢復可售。請填寫各批次退貨數量（0 表示不退）。"
      fields={[...returnable.map((item) => ({ name: `q_${item.id}`, label: `${item.sku}／${item.lotCode}（最多 ${Number(item.quantity) - Number(item.returnedQty ?? 0)}）`, type: "number" as const, defaultValue: String(Number(item.quantity) - Number(item.returnedQty ?? 0)) })), { name: "reason", label: "退貨原因" }]}
      action={async (values) => callOp("order.return", { orderId: order.id, reason: values.reason, items: returnable.map((item) => ({ allocationId: item.id, quantity: String(values[`q_${item.id}`] ?? "0") })).filter((item) => Number(item.quantity) > 0) })}
    />
  );
}

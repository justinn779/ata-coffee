"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { callOp } from "@/lib/api";
import { MANUAL_COPY_HINT, copyText, shouldRecordPaymentSent } from "@/lib/clipboard";
import { fmtMoney } from "@/lib/decimal";
import { useCol, useDocument, type Row } from "@/lib/data";
import { REPLY_CATEGORY } from "@/lib/labels";
import { fmtTaipeiClock } from "@/lib/payment-deadline";
import { composeReplyPreview } from "@/lib/reply";
import { buildCatalog, itemDetailText } from "@/lib/item-name";
import { paymentCopyView, type PaymentCopyMode } from "@/lib/payment-copy";
import { pickupStoreLabel } from "@/lib/shipping";
import { toast } from "@/components/toast";
import { Button, Notice, buttonClass, cn } from "@/components/ui";

/** 選範本、複製、記錄已傳收款資訊，收成同一個對話框。 */
export function PaymentCopyDialog({ order, label = "傳收款資訊", mode = "send", className, variant = "primary", preferCategory }: { order: Row; label?: string; mode?: PaymentCopyMode; className?: string; variant?: "primary" | "outline" | "ghost"; preferCategory?: string }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [manual, setManual] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const templates = useCol(open ? "replyTemplates" : null);
  const pay = useDocument("paymentInfo", open ? "default" : null);
  const items = useCol(open ? "orderItems" : null, [["orderId", order.id]]);
  const variants = useCol(open ? "variants" : null);
  const products = useCol(open ? "products" : null);
  const coffees = useCol(open ? "coffees" : null);
  const canRecord = order.paymentStatus === "UNPAID" && order.fulfillmentStatus !== "CANCELLED";
  const copy = paymentCopyView(mode);
  const replyOnly = copy.copyOnly;
  const list = [...templates.data].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0) || String(a.title).localeCompare(String(b.title), "zh-Hant"));
  const tpl = list.find((item) => item.id === id);
  const catalog = buildCatalog({ variants: variants.data, products: products.data, coffees: coffees.data });
  const preview = composeReplyPreview({
    template: tpl ? String(tpl.content ?? "") : null,
    payment: pay.data,
    paymentLoading: pay.loading,
    hasQr: !!pay.data?.qrPath,
    customerName: order.customerName,
    orderNo: order.orderNo,
    amount: fmtMoney(order.total),
    shippingFee: fmtMoney(order.shippingFee ?? 0),
    orderDiscount: fmtMoney(order.orderDiscount ?? 0),
    expectedShipOn: order.expectedShipOn,
    trackingNo: order.shipment?.trackingNo,
    pickupStore: pickupStoreLabel(order.pickupStoreName, order.pickupStoreNo),
    itemLines: itemDetailText(items.data, catalog),
    itemsLoading: items.loading || variants.loading || products.loading || coffees.loading,
  });
  useEffect(() => {
    if (!open || id || !preferCategory) return;
    const hit = templates.data.find((item) => item.category === preferCategory);
    if (hit) setId(String(hit.id));
  }, [open, id, preferCategory, templates.data]);

  const record = async () => {
    const result = await callOp<{ paymentInfoSentAt?: string; already?: boolean }>("order.markPaymentInfoSent", { orderId: order.id });
    if (!result.ok || !result.data?.paymentInfoSentAt) {
      toast(result.ok ? "沒有記錄到時間" : result.error, "error");
      return null;
    }
    return { at: fmtTaipeiClock(String(result.data.paymentInfoSentAt)), already: !!result.data.already };
  };

  const copyAndStart = async () => {
    if (!preview.canCopy) return;
    setBusy(true);
    setManual(false);
    setNote(null);
    const copied = await copyText(preview.text);
    if (!shouldRecordPaymentSent(copied, !!order.paymentInfoSentAt)) {
      setBusy(false);
      if (copied === "manual") {
        setManual(true);
        return;
      }
      toast("已複製");
      setNote("已複製");
      return;
    }
    const saved = await record();
    setBusy(false);
    if (!saved) return;
    const message = saved.already ? "已複製" : `已複製，並記錄 ${saved.at} 已傳收款資訊。`;
    toast(message);
    setNote(message);
  };

  const recordOnly = async () => {
    setBusy(true);
    const saved = await record();
    setBusy(false);
    if (!saved) return;
    const message = saved.already ? "先前已記錄已傳收款資訊，沒有覆寫" : `已記錄 ${saved.at} 已傳收款資訊。`;
    toast(message);
    setNote(message);
  };

  return (
    <>
      <button type="button" className={cn(buttonClass(variant), className)} onClick={() => { setOpen(true); setManual(false); setNote(null); }}>
        {label}
      </button>
      {open && (
        <CopyFrame onClose={() => setOpen(false)}>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <h2 className="text-base font-semibold">{copy.title}</h2>
            <p className="mt-1 text-sm text-muted">{copy.description}</p>
            {templates.error && <div className="mt-3"><Notice tone="warning">{templates.error}</Notice></div>}
            {preview.warning && <div className="mt-3"><Notice tone="warning">{preview.warning}</Notice></div>}
            <label className="mt-4 block text-[13px] text-muted">
              範本
              <select value={id} onChange={(e) => setId(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg">
                <option value="">選擇範本</option>
                {list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {REPLY_CATEGORY[item.category] ?? item.category}・{item.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block text-[13px] text-muted">
              預覽
              <textarea readOnly value={preview.text} rows={6} className="mt-1 w-full break-words rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg" placeholder={list.length ? "選擇範本後顯示預覽" : "尚未建立範本。請到設定 → 客服回覆範本。"} />
            </label>
            {preview.qrHint && <p className="mt-2 text-[13px] text-muted">{preview.qrHint}</p>}
            {manual && <p className="mt-3 text-sm text-danger">{MANUAL_COPY_HINT}</p>}
            {note && <p role="status" className="mt-3 text-sm text-fg">{note}</p>}
          </div>
          <div className="flex flex-col gap-2 border-t border-border p-4">
            <Button type="button" variant="ghost" className="h-11 w-full" onClick={() => setOpen(false)}>
              關閉
            </Button>
            {canRecord && !replyOnly && (
              <Button type="button" variant="outline" className="h-11 w-full" disabled={busy} onClick={recordOnly}>
                只記錄時間
              </Button>
            )}
            <Button type="button" className="h-11 w-full" disabled={busy || !preview.canCopy} onClick={copyAndStart}>
              {busy ? "處理中…" : canRecord && !replyOnly ? "複製並開始計時" : "複製"}
            </Button>
          </div>
        </CopyFrame>
      )}
    </>
  );
}

function CopyFrame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const close = () => closeRef.current();
    el.addEventListener("close", close);
    return () => el.removeEventListener("close", close);
  }, []);
  return (
    <dialog ref={ref} className="m-auto flex max-h-[min(90dvh,40rem)] w-[calc(100%-1rem)] max-w-md flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface p-0 text-fg backdrop:bg-black/40">
      {children}
    </dialog>
  );
}

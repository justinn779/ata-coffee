"use client";

import { useAuth } from "@/components/auth";
import { toast } from "@/components/toast";
import { Button, Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { fmtMoney } from "@/lib/decimal";
import { useCol, useDocument, type Row } from "@/lib/data";
import { REPLY_CATEGORY } from "@/lib/labels";
import { composeReplyPreview } from "@/lib/reply";
import { pickupStoreLabel } from "@/lib/shipping";
import { useState } from "react";

/** 選範本、帶入這筆訂單的變數、複製。不會寄出任何訊息。 */
export function ReplyBox({ order }: { order: Row }) {
  const { admin, loading } = useAuth();
  const canRead = !loading && admin?.role !== "VIEWER";
  const templates = useCol(canRead ? "replyTemplates" : null);
  const pay = useDocument("paymentInfo", canRead ? "default" : null);
  const [id, setId] = useState("");
  if (loading) return <p className="text-sm text-muted">載入中…</p>;
  if (admin?.role === "VIEWER") return <Notice>客服回覆範本僅系統管理員與員工可讀取，以便複製。</Notice>;
  const list = [...templates.data].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0) || String(a.title).localeCompare(String(b.title), "zh-Hant"));
  const tpl = list.find((t) => t.id === id);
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
  });
  const copy = async () => {
    if (!preview.canCopy) return;
    try {
      await navigator.clipboard.writeText(preview.text);
      toast("已複製到剪貼簿，不會自動寄出");
    } catch {
      toast("複製失敗，請手動選取文字", "error");
    }
  };
  return (
    <Card>
      <CardHeader title="客服回覆" description="選擇範本後帶入這筆訂單的顧客、編號、金額與收款資訊。只複製到剪貼簿，不會自動傳送。" />
      <CardBody className="grid min-w-0 gap-3 [&>*]:min-w-0">
        {templates.error && <Notice tone="warning">{templates.error}</Notice>}
        {preview.warning && <Notice tone="warning">{preview.warning}</Notice>}
        <label className="text-xs text-muted">
          範本
          <select value={id} onChange={(e) => setId(e.target.value)} className="mt-1 h-10 w-full min-w-0 max-w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg">
            <option value="">選擇範本</option>
            {list.map((t) => (
              <option key={t.id} value={t.id}>
                {REPLY_CATEGORY[t.category] ?? t.category}・{t.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          預覽
          <textarea readOnly value={preview.text} rows={6} className="mt-1 w-full max-w-full break-words rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg" placeholder={list.length ? "選擇範本後顯示預覽" : "尚未建立範本。請到系統設定 → 客服回覆範本。"} />
        </label>
        {preview.qrHint && <p className="text-xs text-muted">{preview.qrHint}</p>}
        <Button type="button" variant="outline" className="w-fit" disabled={!preview.canCopy} onClick={copy}>
          複製
        </Button>
      </CardBody>
    </Card>
  );
}

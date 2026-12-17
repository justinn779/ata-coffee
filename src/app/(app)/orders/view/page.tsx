"use client";

import { useState } from "react";
import { D, fmtMoney, fmtMoney2, fmtNum, fmtPct } from "@/lib/decimal";
import { orderMargin } from "@/lib/margin";
import { MISSING_SHIPPING_LABEL } from "@/lib/export-copy";
import { fmtDate, fmtDateTime, fmtDbDate, nowTaipeiLocal, toTaipeiLocalInput, todayTaipei } from "@/lib/time";
import { deadlineView, fmtTaipeiClock, fmtTaipeiMd, fmtTaipeiYmd, paymentDueAt } from "@/lib/payment-deadline";
import { useNow } from "@/lib/use-now";
import { ConfirmPaymentButton } from "../confirm-payment";
import { COST_CATEGORY, ORDER_CHANNEL, PAYMENT, PAYMENT_METHOD, PROD_STATUS } from "@/lib/labels";
import { instagramDisplay, instagramKey } from "@/lib/instagram";
import { grindMark } from "@/lib/grind";
import { DEFAULT_ACTUAL_SHIPPING_COST, DELIVERY_METHOD, PICKUP_STORE_REQUIRED, SHIPPING_COST_HINT, legacyShipmentText, pickupStoreLabel, shipDateShift } from "@/lib/shipping";
import { ReplyBox } from "./reply-box";
import { callOp, opAction } from "@/lib/api";
import { useCol, useDocument, useOp, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { ActionDialog } from "@/components/action-dialog";
import { toast } from "@/components/toast";
import { DeleteButton } from "@/components/delete-button";
import { OrderProgressView } from "@/components/order-progress";
import { StatusBadge } from "@/components/status";
import { A, Badge, Button, Card, CardBody, CardHeader, KV, LinkButton, Notice, PageHeader, SimpleTable } from "@/components/ui";

interface Trace {
  chains: Array<{ sku: string; quantity: string; unitCost: string; packaging: Row | null; roast: Row | null; green: Row | null }>;
  checks: Array<{ sku: string; ordered: number; allocated: string; isBundle: boolean }>;
}

export default function OrderDetail() {
  const { admin } = useAuth();
  const canWrite = admin?.role !== "VIEWER";
  const id = useQS("id");
  const now = useNow();
  const o = useDocument("orders", id);
  const items = useCol("orderItems", [["orderId", id]]);
  const allocs = useCol("allocations", [["orderId", id]], "createdAt", false);
  const pays = useCol("payments", [["orderId", id]], "occurredAt", false);
  const rets = useCol("returns", [["orderId", id]], "createdAt");
  const pos = useCol("productionOrders", [["orderId", id]]);
  const costs = useCol("costEntries", [["orderId", id]]);
  const trace = useOp<Trace>(o.data ? "order.trace" : null, { orderId: id, v: `${o.data?.fulfillmentStatus}-${allocs.data.length}` });
  return (
    <Guard loading={o.loading || items.loading} error={o.error ?? items.error} missing={!o.data}>
      {() => {
        const x = o.data!;
        const preShip = ["PENDING", "AWAITING_PACKAGING", "READY_TO_SHIP"].includes(x.fulfillmentStatus);
        const returnable = allocs.data.filter((a) => a.status === "SHIPPED" && D(a.quantity).gt(a.returnedQty ?? 0));
        const cogs = items.data.reduce((s, it) => s.add(it.costSnapshot ?? 0), D(0));
        const direct = costs.data.reduce((s, c) => s.add(c.amount), D(0));
        const shippingCost = costs.data.filter((c) => c.category === "SHIPPING").reduce((s, c) => s.add(c.amount), D(0));
        const missingShipping = ["SHIPPED", "COMPLETED"].includes(String(x.fulfillmentStatus)) && !costs.data.some((c) => c.category === "SHIPPING");
        const netSales = items.data.reduce((s, it) => s.add(x.taxMode === "INCLUSIVE" ? D(it.lineTotal).sub(it.taxAmount) : D(it.lineTotal)), D(0));
        const margin = orderMargin({ taxMode: x.taxMode, taxRate: x.taxRate ?? 0, netSales, orderDiscount: x.orderDiscount ?? 0, shippingFee: x.shippingFee ?? 0, refunds: x.refundedTotal ?? 0, productCost: cogs, shippingCost, directCosts: direct });
        return (
          <>
            <PageHeader
              title={`訂單 ${x.orderNo}`}
              description={
                <span className="flex flex-wrap items-center gap-2">
                  <OrderProgressView order={x} now={now} />
                  <span>{fmtDateTime(x.orderedAt)}</span>
                  <Badge tone="info">{ORDER_CHANNEL[x.channel] ?? x.channel ?? "手動建立"}</Badge>
                </span>
              }
              back={{ href: "/orders/", label: "訂單管理" }}
              actions={
                <>
                  {canWrite && x.paymentStatus === "UNPAID" && x.fulfillmentStatus !== "CANCELLED" && <ActionDialog label="標記待對帳" variant="outline" title="顧客已回報匯款" payload={{ orderId: x.id }} fields={[{ name: "reference", label: "匯款備註" }, { name: "remittanceLast5", label: "匯款後五碼", type: "digits", maxLength: 5, hint: "須為 5 位數字，可含前導 0。例如 00123" }, { name: "remittanceDate", label: "匯款日期", type: "date", defaultValue: todayTaipei(), max: todayTaipei(), hint: "不可晚於今天" }]} action={opAction("order.markPending")} />}
                  {canWrite && ["UNPAID", "PENDING_CONFIRMATION"].includes(x.paymentStatus) && x.fulfillmentStatus !== "CANCELLED" && <ActionDialog label="登錄匯款資料" variant="outline" title="登錄匯款後五碼" description="只記錄顧客回報的匯款資訊，不會自動確認入帳，也不會寄出訊息。" payload={{ orderId: x.id }} fields={[{ name: "remittanceLast5", label: "匯款後五碼", type: "digits", maxLength: 5, defaultValue: x.remittanceLast5 ?? "", hint: "須為 5 位數字，可含前導 0。例如 00123。留空表示清除" }, { name: "remittanceDate", label: "匯款日期", type: "date", defaultValue: x.remittanceDate || todayTaipei(), max: todayTaipei(), hint: "不可晚於今天" }]} action={opAction("order.setRemittance")} />}
                  {canWrite && ["UNPAID", "PENDING_CONFIRMATION"].includes(x.paymentStatus) && x.fulfillmentStatus !== "CANCELLED" && <ConfirmPaymentButton order={x} label="確認入帳" />}
                  {canWrite && preShip && (
                    <ActionDialog
                      label="標記出貨"
                      title="標記出貨"
                      confirmLabel="確認出貨"
                      description={x.fulfillmentStatus !== "READY_TO_SHIP" ? "⚠ 還有商品沒備妥，出貨時只會扣已保留的部分，送出前會再提醒一次。" : x.paymentStatus !== "PAID" ? "⚠ 訂單尚未確認付款，送出前會再提醒一次。" : "將扣除已保留的成品庫存（出貨扣帳）。"}
                      payload={{ orderId: x.id }}
                      notice={
                        <>
                          <p>出貨方式：{DELIVERY_METHOD}</p>
                          {(String(x.shippingMethod ?? "").includes("宅配") || (legacyShipmentText({ shippingMethod: x.shippingMethod, shipment: x.shipment }) ?? "").includes("宅配")) && <Notice tone="warning">這筆訂單原本是宅配，系統現在只能以 7-11 交貨便出貨</Notice>}
                        </>
                      }
                      fields={[
                        { name: "trackingNo", label: "7-11 交貨便編號", required: true, requiredMessage: "請填寫 7-11 交貨便編號", normalize: "upper" as const },
                        { name: "pickupStoreName", label: "取貨門市名稱 *", defaultValue: x.pickupStoreName ?? "" },
                        { name: "pickupStoreNo", label: "取貨門市店號", defaultValue: x.pickupStoreNo ?? "", hint: "必填。門市名稱或店號擇一即可。" },
                        { name: "shippedOn", label: "實際出貨日", type: "date" as const, defaultValue: todayTaipei(), max: todayTaipei(), maxError: "實際出貨日不能晚於今天" },
                        { name: "shippingCost", label: "實際物流成本（7-11 交貨便）", type: "number" as const, defaultValue: String(DEFAULT_ACTUAL_SHIPPING_COST), hint: SHIPPING_COST_HINT },
                        { name: "note", label: "出貨備註", type: "textarea" as const },
                      ]}
                      validate={(v) => {
                        const msg: Record<string, string> = {};
                        if (!v.pickupStoreName?.trim() && !v.pickupStoreNo?.trim()) msg.pickupStoreName = PICKUP_STORE_REQUIRED;
                        const cost = v.shippingCost?.trim() ?? "";
                        if (!cost || Number.isNaN(Number(cost))) msg.shippingCost = "請填實際物流成本；沒有費用請填 0。";
                        else if (Number(cost) < 0) msg.shippingCost = "實際物流成本不可小於 0";
                        return Object.keys(msg).length ? msg : null;
                      }}
                      action={opAction("order.ship")}
                    />
                  )}
                  {canWrite && x.fulfillmentStatus === "SHIPPED" && <ActionDialog label="標記完成" variant="outline" title="標記訂單完成？" payload={{ orderId: x.id }} action={opAction("order.complete")} />}
                  {canWrite && returnable.length > 0 && (
                    <ActionDialog
                      label="辦理退貨"
                      variant="outline"
                      title="建立退貨"
                      description="退回商品先進入待檢庫存，不會直接恢復可售。請填寫各批次退貨數量（0 表示不退）。"
                      payload={{ orderId: x.id }}
                      fields={[...returnable.map((a) => ({ name: `q_${a.id}`, label: `${a.sku}／${a.lotCode}（最多 ${D(a.quantity).sub(a.returnedQty ?? 0)}）`, type: "number" as const, defaultValue: D(a.quantity).sub(a.returnedQty ?? 0).toString() })), { name: "reason", label: "退貨原因" }]}
                      action={async (v) => callOp("order.return", { orderId: x.id, reason: v.reason, items: returnable.map((a) => ({ allocationId: a.id, quantity: String(v[`q_${a.id}`] ?? "0") })).filter((i) => Number(i.quantity) > 0) })}
                    />
                  )}
                  {canWrite && ["PAID", "PARTIALLY_REFUNDED"].includes(x.paymentStatus) && <ActionDialog label="記錄退款" variant="ghost" title="記錄退款" payload={{ orderId: x.id }} fields={[{ name: "amount", label: "退款金額", type: "number", required: true }, { name: "reference", label: "參考資訊" }, { name: "note", label: "備註" }]} action={opAction("order.refund")} />}
                  {x.fulfillmentStatus !== "CANCELLED" && (
                    <LinkButton href={`/print/orders/?ids=${x.id}`} variant="outline">
                      列印出貨單
                    </LinkButton>
                  )}
                  {canWrite && (preShip || x.fulfillmentStatus === "CANCELLED") && (
                    <LinkButton href={`/orders/new/?edit=${x.id}`} variant="secondary">
                      修改訂單
                    </LinkButton>
                  )}
                  {canWrite && !(preShip || x.fulfillmentStatus === "CANCELLED") && (
                    <ActionDialog
                      label="修改資訊"
                      variant="secondary"
                      title="修改訂單資訊"
                      description="已出貨的訂單在這裡修改顧客、收件與出貨單號等資訊；品項與數量請用退貨處理。"
                      payload={{ orderId: x.id }}
                      fields={[
                        { name: "customerName", label: "顧客名稱", required: true, defaultValue: x.customerName ?? "" },
                        { name: "customerPhone", label: "電話", defaultValue: x.customerPhone ?? "" },
                        { name: "customerEmail", label: "Email", defaultValue: x.customerEmail ?? "" },
                        { name: "instagram", label: "Instagram 帳號", defaultValue: instagramKey(x.instagram) ?? "", hint: "選填，例如 @ata_coffee" },
                        { name: "shippingAddress", label: "收件地址", type: "textarea", defaultValue: x.shippingAddress ?? "" },
                        { name: "pickupStoreName", label: "取貨門市名稱", defaultValue: x.pickupStoreName ?? "" },
                        { name: "pickupStoreNo", label: "取貨門市店號（選填）", defaultValue: x.pickupStoreNo ?? "" },
                        ...(x.shipment
                          ? [
                              { name: "trackingNo", label: "7-11 交貨便編號", normalize: "upper" as const, defaultValue: x.shipment.trackingNo ?? "" },
                              { name: "shippedOn", label: "實際出貨日", type: "date" as const, defaultValue: x.shipment.shippedOn ?? fmtDate(x.shipment.shippedAt).replace("—", ""), max: todayTaipei(), maxError: "實際出貨日不能晚於今天" },
                            ]
                          : []),
                        { name: "note", label: "備註", type: "textarea", defaultValue: x.note ?? "" },
                      ]}
                      action={opAction("order.updateInfo")}
                    />
                  )}
                  {canWrite && x.fulfillmentStatus !== "CANCELLED" && <ActionDialog label="取消訂單" variant="danger" title="取消訂單？" description={preShip ? "將釋放所有保留量、取消未完成的接單後分裝單；歷史紀錄保留。" : "這筆訂單已出貨，取消不會把商品退回庫存（要退回請用「辦理退貨」）。"} payload={{ orderId: x.id }} fields={[{ name: "reason", label: "取消原因" }, ...(x.paymentStatus === "PAID" ? [{ name: "refundAmount", label: "同時記錄退款金額", type: "number" as const, defaultValue: x.total }] : [])]} action={opAction("order.cancel")} />}
                  {canWrite && <DeleteButton inline={false} what="訂單" name={x.orderNo} id={x.id} op="order.delete" redirectTo="/orders/" description="保留的成品會釋放回庫存，未完成的接單後分裝單會一起刪除。已出貨、已收款或有退貨時，會先提醒你確認。" />}
                </>
              }
            />
            <PaymentBanner order={x} canWrite={canWrite} now={now} />
            <div className="grid min-w-0 gap-6 [&>*]:min-w-0">
              {x.fulfillmentStatus === "AWAITING_PACKAGING" && (
                <Notice tone="warning">
                  此訂單有接單後分裝的品項：{pos.data.filter((p) => p.status === "PLANNED").map((p) => <A key={p.id} href={`/production/view/?id=${p.id}`}>{` ${p.orderNo}`}</A>)}，完成分裝後會自動分配並轉為待出貨。
                </Notice>
              )}
              <div className="grid min-w-0 gap-6 [&>*]:min-w-0 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="訂單明細" description="單價、商品名稱與成本均為快照，不隨日後價格變動" />
                  <ul className="divide-y divide-border md:hidden">
                    {items.data.map((it) => (
                      <li key={it.id} className="px-5 py-3 text-sm">
                        <p className="break-words">{it.nameSnapshot}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                          <span>數量 {it.quantity}</span>
                          {it.grind === "GROUND" ? <Badge tone="info">代磨</Badge> : <span>不磨</span>}
                          <span>{fmtMoney(it.lineTotal)}</span>
                        </p>
                      </li>
                    ))}
                    {!items.data.length && <li className="px-5 py-6 text-sm text-muted">尚無資料</li>}
                  </ul>
                  <div className="hidden md:block">
                    <p className="px-5 pt-3 text-xs text-muted">欄位較多時可左右滑動，查看稅額、成本快照與履約方式。</p>
                    <SimpleTable wide head={["品項編號", "商品", "研磨", "數量", "單價", "折扣", "小計", "稅額", "成本快照", "履約方式"]} rows={items.data.map((it) => [it.skuSnapshot, <span key="n" className="inline-block min-w-48 whitespace-normal">{it.nameSnapshot}{grindMark(it.grind) && <b>{grindMark(it.grind)}</b>}</span>, it.grind === "GROUND" ? <Badge key="g" tone="info">代磨</Badge> : "—", it.quantity, fmtMoney(it.unitPriceSnapshot), fmtMoney(it.discount), fmtMoney(it.lineTotal), fmtMoney2(it.taxAmount), fmtMoney2(it.costSnapshot), it.fulfillmentMode === "MADE_TO_ORDER" ? <Badge key="m" tone="warning">接單後分裝</Badge> : it.fulfillmentMode === "NOT_TRACKED" ? "不追蹤" : it.isBundle ? "套組現貨" : "現貨"])} wrap={[1]} />
                  </div>
                  <CardBody className="border-t border-border">
                    <KV cols={4} items={[["商品小計", fmtMoney(x.subtotal)], ["單品折扣合計", fmtMoney(x.discountTotal)], ["折抵", fmtMoney(x.orderDiscount ?? 0)], [`稅額（${x.taxMode === "INCLUSIVE" ? "內含" : x.taxMode === "EXCLUSIVE" ? "外加" : "不計"} ${fmtNum(D(x.taxRate).mul(100), 1)}%）`, fmtMoney2(x.taxTotal)], ["運費", fmtMoney(x.shippingFee)], ["應付總額", <b key="t">{fmtMoney(x.total)}</b>], ["已退款", fmtMoney(x.refundedTotal)]]} />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="顧客與配送" />
                  <CardBody>
                    <KV cols={2} items={[["顧客", x.customerId ? <A key="c" href={`/customers/view/?id=${x.customerId}`}>{x.customerName}</A> : x.customerName], ["電話", x.customerPhone], ["Email", x.customerEmail], ["Instagram", instagramDisplay(x.instagram) || "—"], ["地址", x.shippingAddress], ["通路", ORDER_CHANNEL[x.channel] ?? x.channel ?? "手動建立"], ["匯款後五碼", x.remittanceLast5], ["匯款日期", fmtTaipeiYmd(x.remittanceDate)], ...(x.paymentInfoSentAt ? [["已傳收款資訊", `${fmtTaipeiClock(String(x.paymentInfoSentAt))} · ${x.paymentInfoSentBy || "—"}`] as [string, string]] : []), ["備註", <span key="n" className="whitespace-pre-line">{[x.note, x.cancelReason && `取消原因：${x.cancelReason}`].filter(Boolean).join("\n") || "—"}</span>]]} />
                  </CardBody>
                </Card>
              </div>
              <ShipInfo order={x} canWrite={canWrite} missingShipping={missingShipping} />
              <Card>
                <CardHeader title="庫存批次分配" description="出貨時依此明確分配的批次扣帳" />
                <SimpleTable head={["品項編號", "成品批次", "數量", "每件成本", "狀態"]} rows={allocs.data.map((a) => [a.sku, <A key="l" href={`/inventory/lot/?id=${a.lotId}`}>{a.lotCode}</A>, fmtNum(a.quantity, 0), fmtMoney2(a.unitCost), a.status === "RESERVED" ? <Badge key="s" tone="warning">已保留</Badge> : a.status === "SHIPPED" ? <Badge key="s" tone="sage">已出貨</Badge> : <Badge key="s">已釋放</Badge>])} empty="尚未分配批次" />
              </Card>
              <ReplyBox order={x} />
              <div className="grid min-w-0 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
                <Card>
                  <CardHeader title="付款紀錄" />
                  <SimpleTable head={["時間", "類型", "方式", "金額", "參考"]} rows={pays.data.map((p) => [fmtDateTime(p.occurredAt), p.type === "PAYMENT" ? "付款" : "退款", PAYMENT_METHOD[p.method], fmtMoney(p.amount), p.reference ?? "—"])} empty="尚無付款紀錄" />
                </Card>
                <Card>
                  <CardHeader
                    title="訂單損益（管理用）"
                    description="商品毛利 = 商品淨額 − 滿額折抵 − 退款 − 商品成本（不含運費）。折抵只扣一次。"
                    action={canWrite ? <ActionDialog label="＋ 直接成本" size="sm" variant="ghost" title="新增訂單直接成本" payload={{ orderId: x.id }} fields={[{ name: "category", label: "類別", type: "select", options: ["SHIPPING", "PLATFORM_FEE", "PAYMENT_FEE", "ORDER_OTHER"].map((c) => ({ value: c, label: COST_CATEGORY[c] })) }, { name: "amount", label: "金額", type: "number", required: true }, { name: "isEstimate", label: "成本性質", type: "select", options: [{ value: "false", label: "實際" }, { value: "true", label: "估計" }] }, { name: "calcNote", label: "計算方式" }]} action={opAction("order.addCost")} /> : undefined}
                  />
                  <SimpleTable
                    head={["項目", "金額"]}
                    rows={[
                      ["商品銷售淨額（未稅）", fmtMoney2(margin.netSales)],
                      ["滿額折抵（未稅）", `− ${fmtMoney2(margin.orderDiscount)}`],
                      ["退款（未稅）", `− ${fmtMoney2(margin.refunds)}`],
                      ["商品成本", fmtMoney2(margin.productCost)],
                      [<b key="g">商品毛利（未稅）</b>, <b key="v" className={margin.belowFloor ? "text-danger" : undefined}>{fmtMoney2(margin.grossProfit)}{margin.grossMarginPct != null ? `　毛利率 ${fmtPct(margin.grossMarginPct)}` : ""}{margin.belowFloor ? "　低於 55% 底線" : ""}</b>],
                      ...(margin.shippingInclusiveProfit != null ? [["含運毛利（只算免運單）", fmtMoney2(margin.shippingInclusiveProfit)] as [string, string]] : []),
                      ["運費收入（未稅）", fmtMoney2(margin.shippingIncome)],
                      ...costs.data.map((c) => [`${COST_CATEGORY[c.category]}${c.isEstimate ? "（估計）" : ""}`, `− ${fmtMoney2(c.amount)}`]),
                      [<b key="c">訂單貢獻利益</b>, <b key="v">{fmtMoney2(margin.contribution)}</b>],
                    ]}
                  />
                </Card>
              </div>
              {rets.data.length > 0 && (
                <Card>
                  <CardHeader title="退貨" description="待檢庫存不計入可售；檢查後選擇重新入庫或報廢" />
                  <SimpleTable
                    head={["退貨單", "品項編號／原批次", "數量", "原因", "狀態", ""]}
                    rows={rets.data.flatMap((r) =>
                      (r.items as Row[]).map((ri) => [
                        r.returnNo,
                        `${ri.sku}／${ri.lotCode}`,
                        fmtNum(ri.quantity, 0),
                        r.reason ?? "—",
                        ri.disposition === "RESTOCK" ? <Badge key="s" tone="sage">已重新入庫</Badge> : ri.disposition === "SCRAP" ? <Badge key="s">已報廢</Badge> : <Badge key="s" tone="danger">待檢</Badge>,
                        canWrite && !ri.disposition ? (
                          <span key="a" className="flex gap-1">
                            <ActionDialog label="合格入庫" size="sm" variant="outline" title="檢查合格，重新入庫？" payload={{ returnId: r.id, itemId: ri.id, disposition: "RESTOCK" }} fields={[{ name: "note", label: "檢查備註" }]} action={opAction("order.inspectReturn")} />
                            <ActionDialog label="報廢" size="sm" variant="ghost" title="檢查不合格，報廢？" payload={{ returnId: r.id, itemId: ri.id, disposition: "SCRAP" }} fields={[{ name: "note", label: "原因" }]} action={opAction("order.inspectReturn")} />
                          </span>
                        ) : (
                          fmtDateTime(ri.inspectedAt)
                        ),
                      ]),
                    )}
                  />
                </Card>
              )}
              <Card>
                <CardHeader title="批次追溯" description="訂單 → 品項 → 包裝批次 → 烘焙批次 → 生豆採購批次（不含顧客個資）" />
                <CardBody className="space-y-3">
                  {trace.loading && <p className="text-sm text-muted">追溯計算中…</p>}
                  {trace.data?.chains.map((c, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-3 text-sm">
                      <Badge tone="primary">{c.sku} × {fmtNum(c.quantity, 0)}</Badge>→<span>包裝 {c.packaging?.batchNo ?? "—"}（{fmtDateTime(c.packaging?.packagedAt)}，每件 {fmtMoney2(c.unitCost)}）</span>→<span>烘焙 {c.roast?.batchNo ?? "—"}（失重 {fmtNum(c.roast?.weightLossPercent, 1)}%）</span>→
                      <span>生豆 {c.green?.lotCode ?? "—"}（{c.green?.coffeeName}，採購 {c.green?.purchaseNo}／{fmtDbDate(c.green?.purchaseDate)}，{fmtMoney2(c.green?.costPerG)}/g）</span>
                    </div>
                  ))}
                  {trace.data?.checks.map((c) => (
                    <p key={c.sku} className="text-xs text-muted">
                      {c.sku}：訂購 {c.ordered}、已分配 {c.allocated} {Number(c.allocated) === c.ordered || c.isBundle ? "✓" : "（尚未全數分配）"}
                    </p>
                  ))}
                  {pos.data.length > 0 && (
                    <p className="text-xs text-muted">
                      接單後分裝單：
                      {pos.data.map((p) => (
                        <span key={p.id} className="ml-2">
                          <A href={`/production/view/?id=${p.id}`}>{p.orderNo}</A> <StatusBadge map={PROD_STATUS} value={p.status} />
                        </span>
                      ))}
                    </p>
                  )}
                </CardBody>
              </Card>
              <details className="rounded-[var(--radius-card)] border border-border bg-surface">
                <summary className="cursor-pointer px-5 py-4 text-sm font-medium">管理資料</summary>
                <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 text-sm">
                  <span className="text-muted">付款狀態</span>
                  <StatusBadge map={PAYMENT} value={x.paymentStatus} />
                  <span className="text-muted">出貨狀態</span>
                  <span className="font-mono text-xs">{x.fulfillmentStatus}</span>
                </div>
              </details>
            </div>
          </>
        );
      }}
    </Guard>
  );
}

function PaymentBanner({ order, canWrite, now }: { order: Row; canWrite: boolean; now: number }) {
  if (order.fulfillmentStatus === "CANCELLED" || !["UNPAID", "PENDING_CONFIRMATION"].includes(String(order.paymentStatus))) return null;
  if (order.paymentStatus === "PENDING_CONFIRMATION") {
    return <Notice>顧客已回報匯款{order.paymentReportedAt ? `（${fmtTaipeiMd(String(order.paymentReportedAt))}）` : ""}。倒數已停止，請對照網銀後確認入帳。</Notice>;
  }
  if (!order.paymentInfoSentAt) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <Notice>還沒記錄傳送收款資訊。私訊收款資訊給顧客後，請按「已傳收款資訊」，24 小時從這裡開始算。</Notice>
        </div>
        {canWrite && (
          <ActionDialog
            label="已傳收款資訊"
            className="h-11 w-full sm:w-auto"
            title="記錄已傳收款資訊？"
            description="只記錄時間，不會寄出任何訊息。匯款期限從現在起算 24 小時。"
            payload={{ orderId: order.id }}
            action={async () => {
              const r = await callOp<{ paymentInfoSentAt?: string; already?: boolean }>("order.markPaymentInfoSent", { orderId: order.id });
              if (!r.ok || !r.data?.paymentInfoSentAt) return r;
              const at = fmtTaipeiClock(r.data.paymentInfoSentAt);
              const due = fmtTaipeiClock(paymentDueAt(String(r.data.paymentInfoSentAt)));
              return { ...r, message: `已記錄：${at} 已傳收款資訊，匯款期限 ${due}` };
            }}
          />
        )}
      </div>
    );
  }
  const view = deadlineView(String(order.paymentInfoSentAt), now);
  const due = fmtTaipeiClock(view.dueAt);
  const text = view.overdue
    ? `已超過匯款期限 ${view.text.replace(/^已逾期 /, "")}（期限 ${due}）。系統不會自動取消，要提醒顧客或取消訂單，請由 ATA 決定。`
    : `匯款期限：${due}，還${view.text}。`;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <Notice tone={view.overdue ? "danger" : view.tone === "warning" ? "warning" : "info"}>{text}</Notice>
      </div>
      {canWrite && (
        <ActionDialog
          label="更正時間"
          variant="outline"
          className="h-11 w-full sm:w-auto"
          title="更正已傳收款資訊的時間"
          description="不能填未來的時間。早於建單時間只會提醒，不會擋住。"
          payload={{ orderId: order.id }}
          fields={[{ name: "sentAt", label: "已傳收款資訊時間", type: "datetime", required: true, requiredMessage: "請填寫時間", defaultValue: toTaipeiLocalInput(new Date(String(order.paymentInfoSentAt))) }]}
          validate={(v) => (!v.sentAt ? { sentAt: "請填寫時間" } : v.sentAt > nowTaipeiLocal() ? { sentAt: "更正時間不能晚於現在" } : null)}
          action={opAction("order.correctPaymentInfoSentAt")}
        />
      )}
    </div>
  );
}

function CopyTrackingButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        className="h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg hover:bg-surface-2"
        onClick={async () => {
          const text = value.trim();
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        }}
      >
        複製編號
      </button>
      {copied && (
        <span role="status" aria-live="polite" className="mt-1 text-xs text-fg">
          已複製
        </span>
      )}
    </span>
  );
}

function ShipInfo({ order, canWrite, missingShipping }: { order: Row; canWrite: boolean; missingShipping: boolean }) {
  const shipped = ["SHIPPED", "COMPLETED"].includes(String(order.fulfillmentStatus));
  const pickup = pickupStoreLabel(order.pickupStoreName, order.pickupStoreNo);
  const actual = order.shipment?.shippedOn ?? (order.shipment?.shippedAt ? fmtDate(order.shipment.shippedAt) : "");
  const shift = shipDateShift(order.expectedShipOn, order.shipment?.shippedOn);
  const legacy = legacyShipmentText({ shippingMethod: order.shippingMethod, shipment: order.shipment });
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card>
      <CardHeader title="出貨資訊" description="新出貨一律使用 7-11 交貨便（店到店）。舊訂單上的其他物流文字會留著。" />
      <CardBody className="grid min-w-0 gap-3 text-sm [&>*]:min-w-0">
        <p>配送方式：{DELIVERY_METHOD}</p>
        {legacy && <p className="text-xs text-muted">原紀錄：{legacy}</p>}
        <p>
          取貨門市：{pickup ?? <span className="font-medium text-warning">未填</span>}
        </p>
        <p>
          預計出貨日：{order.expectedShipOn || "未設定"}
          {shipped && <Badge className="ml-2">已出貨</Badge>}
        </p>
        <p className="flex flex-wrap items-center gap-2">
          <span>實際出貨日：{actual || "—"}</span>
          {missingShipping && <Badge tone="warning">{MISSING_SHIPPING_LABEL}</Badge>}
        </p>
        {order.shipment?.trackingNo && (
          <p className="flex flex-wrap items-center gap-2">
            <span>
              7-11 交貨便編號：<span className="font-mono">{order.shipment.trackingNo}</span>
            </span>
            <CopyTrackingButton value={String(order.shipment.trackingNo)} />
          </p>
        )}
        {shift && <p className="text-xs text-muted">{shift}</p>}
        {canWrite && !shipped && order.fulfillmentStatus !== "CANCELLED" && (
          <form
            className="mt-2 grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              setPending(true);
              setErr(null);
              const r = await callOp("order.setPlan", {
                orderId: order.id,
                expectedShipOn: String(fd.get("expectedShipOn") ?? ""),
                pickupStoreName: String(fd.get("pickupStoreName") ?? ""),
                pickupStoreNo: String(fd.get("pickupStoreNo") ?? ""),
              });
              setPending(false);
              if (!r.ok) {
                setErr(r.error);
                return;
              }
              toast("已更新出貨資訊");
            }}
          >
            <label className="text-xs text-muted sm:col-span-2">
              預計出貨日（選填）
              <input name="expectedShipOn" type="date" defaultValue={order.expectedShipOn ?? ""} className="mt-1 h-10 w-full min-w-0 max-w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
              <span className="mt-1 block">預購商品請填大約出貨日</span>
            </label>
            <label className="text-xs text-muted">
              取貨門市名稱
              <input name="pickupStoreName" defaultValue={order.pickupStoreName ?? ""} className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
            </label>
            <label className="text-xs text-muted">
              取貨門市店號（選填）
              <input name="pickupStoreNo" defaultValue={order.pickupStoreNo ?? ""} className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
            </label>
            {err && <p className="text-sm text-danger sm:col-span-2">{err}</p>}
            <Button type="submit" disabled={pending} className="w-fit">
              {pending ? "儲存中…" : "儲存出貨資訊"}
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

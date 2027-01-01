"use client";

import { useEffect, useState, type ReactNode } from "react";
import { D, fmtMoney, fmtMoney2, fmtNum } from "@/lib/decimal";
import { marginRateText, orderMargin } from "@/lib/margin";
import { MISSING_SHIPPING_LABEL } from "@/lib/export-copy";
import { fmtDate, fmtDateTime, fmtDbDate } from "@/lib/time";
import { displayAuditSummary } from "@/lib/audit-summary";
import { deadlineView, fmtTaipeiClock, fmtTaipeiYmd } from "@/lib/payment-deadline";
import { detailOpenSections, orderActionPlan, orderStepIndex } from "@/lib/order-actions";
import { buildCatalog, liveItemName } from "@/lib/item-name";
import { islandStoreWarning } from "@/lib/island-store";
import { trackingProvidedActive } from "@/lib/tracking-provided";
import { missingTracking } from "@/lib/missing-tracking";
import { MissingTrackingBadge } from "@/components/missing-tracking-badge";
import { FillTrackingButton } from "../order-actions";
import { useNow } from "@/lib/use-now";
import { COST_CATEGORY, ORDER_CHANNEL, PAYMENT, PAYMENT_METHOD, PROD_STATUS } from "@/lib/labels";
import { instagramDisplay } from "@/lib/instagram";
import { grindMark } from "@/lib/grind";
import { DELIVERY_METHOD, legacyShipmentText, pickupStoreLabel, shipDateShift } from "@/lib/shipping";
import { callOp, opAction } from "@/lib/api";
import { useCol, useDocument, useOp, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { ActionDialog } from "@/components/action-dialog";
import { toast } from "@/components/toast";
import { OrderProgressView } from "@/components/order-progress";
import { StorePanel } from "./store-panel";
import { StatusBadge } from "@/components/status";
import { A, Badge, Button, Card, CardBody, CardHeader, KV, Notice, PageHeader, SimpleTable, cn, type Tone } from "@/components/ui";
import { ZhDateInput } from "@/components/zh-inputs";
import { OrderActions } from "../order-actions";
import { PaymentCopyDialog } from "../payment-copy-dialog";

const STEPS = ["已建立", "已傳收款資訊", "已入帳", "已出貨"];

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
  const logs = useCol(id ? "auditLogs" : null, [["entityId", id]]);
  const variants = useCol("variants");
  const products = useCol("products");
  const coffees = useCol("coffees");
  const trace = useOp<Trace>(o.data ? "order.trace" : null, { orderId: id, v: `${o.data?.fulfillmentStatus}-${allocs.data.length}` });
  return (
    <Guard loading={o.loading || items.loading} error={o.error ?? items.error} missing={!o.data}>
      {() => {
        const x = o.data!;
        const progressLabel = x.fulfillmentStatus;
        const openSections = detailOpenSections(x, now);
        const catalog = buildCatalog({ variants: variants.data, products: products.data, coffees: coffees.data });
        const copyLabel = orderActionPlan(x, now).primary === "sendPayment" ? null : "選範本複製回覆";
        const itemName = (it: Row) => liveItemName(it, catalog);
        const returnable = allocs.data.filter((a) => a.status === "SHIPPED" && D(a.quantity).gt(a.returnedQty ?? 0));
        const cogs = items.data.reduce((s, it) => s.add(it.costSnapshot ?? 0), D(0));
        const direct = costs.data.reduce((s, c) => s.add(c.amount), D(0));
        const shippingCost = costs.data.filter((c) => c.category === "SHIPPING").reduce((s, c) => s.add(c.amount), D(0));
        const missingShipping = ["SHIPPED", "COMPLETED"].includes(String(x.fulfillmentStatus)) && !costs.data.some((c) => c.category === "SHIPPING");
        const netSales = items.data.reduce((s, it) => s.add(x.taxMode === "INCLUSIVE" ? D(it.lineTotal).sub(it.taxAmount) : D(it.lineTotal)), D(0));
        const margin = orderMargin({ taxMode: x.taxMode, taxRate: x.taxRate ?? 0, netSales, orderDiscount: x.orderDiscount ?? 0, shippingFee: x.shippingFee ?? 0, refunds: x.refundedTotal ?? 0, productCost: cogs, shippingCost, directCosts: direct });
        const reserved = allocs.data.some((a) => a.status === "RESERVED");
        return (
          <div className="min-w-0">
            <div className="sticky top-16 z-20 -mx-4 mb-4 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:mb-6 md:border-0 md:bg-transparent md:p-0">
              <PageHeader
                title={`訂單 ${x.orderNo}`}
                description={
                  <span className="flex flex-wrap items-center gap-2">
                    <OrderProgressView order={x} now={now} />
                    <span>{fmtDateTime(x.orderedAt)}</span>
                    <Badge tone="info">{ORDER_CHANNEL[x.channel] ?? x.channel ?? "手動建立"}</Badge>
                    {missingTracking(x) && <MissingTrackingBadge />}
                  </span>
                }
                back={{ href: "/orders/", label: "訂單管理" }}
                actions={<div className="hidden md:block"><OrderActions order={x} canWrite={canWrite} mode="bar" canReturn={returnable.length > 0} returnable={returnable} /></div>}
              />
              <div className="md:hidden">
                <OrderActions order={x} canWrite={canWrite} mode="primary" canReturn={returnable.length > 0} returnable={returnable} />
              </div>
              <OrderSteps order={x} now={now} />
            </div>
            {x.channel === "STORE" && (
              <div className="mb-4">
                <StorePanel order={x} />
              </div>
            )}
            <div className="mb-4 md:hidden">
              <OrderActions order={x} canWrite={canWrite} mode="secondary" canReturn={returnable.length > 0} returnable={returnable} />
            </div>
            {x.fulfillmentStatus === "AWAITING_PACKAGING" && (
              <div className="mb-4">
                <Notice tone="warning">
                  此訂單有接單後分裝的品項：{pos.data.filter((p) => p.status === "PLANNED").map((p) => <A key={p.id} href={`/production/view/?id=${p.id}`}>{` ${p.orderNo}`}</A>)}，完成分裝後會自動分配並轉為待出貨。
                </Notice>
              </div>
            )}
            <div className="grid min-w-0 gap-4 lg:grid-cols-3">
              <div className="grid min-w-0 gap-4 lg:col-span-2">
                <DeskSection title="品項" initialOpen={openSections.includes("items")}>
                  <Card className="border-0">
                    <CardHeader title="品項與金額" description="單價是下單時的快照" action={reserved ? <Badge tone="warning">已保留</Badge> : undefined} />
                    <ul className="divide-y divide-border md:hidden">
                      {items.data.map((it) => (
                        <li key={it.id} className="px-5 py-3 text-sm">
                          <p className="break-words">{itemName(it)}</p>
                          <p className="mt-1 text-[13px] text-muted">{it.skuSnapshot}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
                            <span>數量 {it.quantity}</span>
                            {it.grind === "GROUND" ? <Badge tone="info">代磨</Badge> : <span>不磨</span>}
                            <span>{fmtMoney(it.lineTotal)}</span>
                          </p>
                        </li>
                      ))}
                      {!items.data.length && <li className="px-5 py-6 text-sm text-muted">尚無品項</li>}
                    </ul>
                    <div className="hidden md:block">
                      <SimpleTable wide head={["品項編號", "商品", "研磨", "數量", "單價", "折扣", "小計", "稅額", "成本快照", "出貨方式"]} rows={items.data.map((it) => [it.skuSnapshot, <span key="n" className="inline-block min-w-48 whitespace-normal">{itemName(it)}{grindMark(it.grind) && <b>{grindMark(it.grind)}</b>}</span>, it.grind === "GROUND" ? <Badge key="g" tone="info">代磨</Badge> : "—", it.quantity, fmtMoney(it.unitPriceSnapshot), fmtMoney(it.discount), fmtMoney(it.lineTotal), fmtMoney2(it.taxAmount), fmtMoney2(it.costSnapshot), it.fulfillmentMode === "MADE_TO_ORDER" ? <Badge key="m" tone="warning">接單後分裝</Badge> : it.fulfillmentMode === "NOT_TRACKED" ? "不追蹤" : it.isBundle ? "套組現貨" : "現貨"])} wrap={[1]} />
                    </div>
                    <CardBody className="border-t border-border">
                      <KV cols={4} items={[["商品小計", fmtMoney(x.subtotal)], ["單品折扣合計", fmtMoney(x.discountTotal)], ["折抵", fmtMoney(x.orderDiscount ?? 0)], [`稅額（${x.taxMode === "INCLUSIVE" ? "內含" : x.taxMode === "EXCLUSIVE" ? "外加" : "不計"} ${fmtNum(D(x.taxRate).mul(100), 1)}%）`, fmtMoney2(x.taxTotal)], ["運費", fmtMoney(x.shippingFee)], ["應付總額", <b key="t">{fmtMoney(x.total)}</b>], ["已退款", fmtMoney(x.refundedTotal)]]} />
                    </CardBody>
                  </Card>
                </DeskSection>
                <DeskSection title="收款" initialOpen={openSections.includes("pay")}>
                  <Card className="border-0">
                    <CardHeader hideTitle title="收款" action={canWrite && copyLabel ? <PaymentCopyDialog order={x} label={copyLabel} mode="reply" variant="outline" className="h-11" /> : undefined} />
                    <CardBody className="grid gap-3">
                      <PaymentNote order={x} now={now} />
                      <KV cols={2} items={[["匯款後五碼", x.remittanceLast5 ? <span key="l" className="font-mono tracking-wide">{x.remittanceLast5}</span> : "—"], ["匯款日期", fmtTaipeiYmd(x.remittanceDate)], ...(x.paymentInfoSentAt ? [["已傳收款資訊", `${fmtTaipeiClock(String(x.paymentInfoSentAt))} · ${x.paymentInfoSentBy || "—"}`] as [string, string]] : [])]} />
                      <SimpleTable head={["時間", "類型", "方式", "金額", "參考"]} rows={pays.data.map((p) => [fmtDateTime(p.occurredAt), p.type === "PAYMENT" ? "付款" : "退款", PAYMENT_METHOD[p.method], fmtMoney(p.amount), p.reference ?? "—"])} empty="尚無付款紀錄" />
                    </CardBody>
                  </Card>
                </DeskSection>
                <DeskSection title="出貨" initialOpen={openSections.includes("ship")}>
                  <ShipInfo order={x} canWrite={canWrite} missingShipping={missingShipping} />
                </DeskSection>
              </div>
              <DeskSection title="顧客" initialOpen={openSections.includes("customer")}>
                <Card className="border-0">
                  <CardHeader hideTitle title="顧客與備註" />
                  <CardBody>
                    <KV cols={2} items={[["顧客", x.customerId ? <A key="c" href={`/customers/view/?id=${x.customerId}`}>{x.customerName}</A> : x.customerName], ["電話", x.customerPhone], ["Email", x.customerEmail], ["Instagram", instagramDisplay(x.instagram) || "—"], ["地址", x.shippingAddress], ["通路", ORDER_CHANNEL[x.channel] ?? x.channel ?? "手動建立"], ["取貨門市", pickupStoreLabel(x.pickupStoreName, x.pickupStoreNo) ?? "—"], ["備註", <span key="n" className="whitespace-pre-line">{[x.note, x.cancelReason && `取消原因：${x.cancelReason}`].filter(Boolean).join("\n") || "—"}</span>]]} />
                  </CardBody>
                </Card>
              </DeskSection>
            </div>
            <details className="mt-4 min-w-0 rounded-[var(--radius-card)] border border-border bg-surface">
              <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 py-3 text-base font-semibold">管理資料</summary>
              <div className="grid min-w-0 gap-4 border-t border-border p-4">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-muted">付款狀態</span>
                  <StatusBadge map={PAYMENT} value={x.paymentStatus} />
                  <span className="text-muted">出貨狀態</span>
                  <StatusBadge map={FULFILL_LABEL} value={String(progressLabel)} />
                </div>
                <Card>
                  <CardHeader title="訂單損益（管理用）" description="商品毛利會扣除滿額折抵，折抵只扣一次。" action={canWrite ? <ActionDialog label="＋ 直接成本" size="sm" variant="ghost" title="新增訂單直接成本" confirmLabel="新增成本" payload={{ orderId: x.id }} fields={[{ name: "category", label: "類別", type: "select", options: ["SHIPPING", "PLATFORM_FEE", "PAYMENT_FEE", "ORDER_OTHER"].map((c) => ({ value: c, label: COST_CATEGORY[c] })) }, { name: "amount", label: "金額", type: "number", required: true }, { name: "isEstimate", label: "成本性質", type: "select", options: [{ value: "false", label: "實際" }, { value: "true", label: "估計" }] }, { name: "calcNote", label: "計算方式" }]} action={opAction("order.addCost")} /> : undefined} />
                  <SimpleTable
                    head={["項目", "金額"]}
                    rows={[
                      ["商品銷售淨額（未稅）", fmtMoney2(margin.netSales)],
                      ["滿額折抵（未稅）", `− ${fmtMoney2(margin.orderDiscount)}`],
                      ["退款（未稅）", `− ${fmtMoney2(margin.refunds)}`],
                      ["商品成本", fmtMoney2(margin.productCost)],
                      [<b key="g">商品毛利（未稅）</b>, <b key="v" className={margin.belowFloor || (margin.grossMarginPct != null && D(margin.grossMarginPct).isNegative()) ? "text-danger" : undefined}>{fmtMoney2(margin.grossProfit)}　{marginRateText(margin.grossMarginPct)}{margin.belowFloor ? "　低於 55% 底線" : ""}</b>],
                      ...(margin.shippingInclusiveProfit != null ? [["含運毛利（只算免運單）", fmtMoney2(margin.shippingInclusiveProfit)] as [string, string]] : []),
                      ["運費收入（未稅）", fmtMoney2(margin.shippingIncome)],
                      ...costs.data.map((c) => [`${COST_CATEGORY[c.category]}${c.isEstimate ? "（估計）" : ""}`, `− ${fmtMoney2(c.amount)}`]),
                      [<b key="c">訂單利潤</b>, <b key="v">{fmtMoney2(margin.contribution)}</b>],
                    ]}
                  />
                </Card>
                <Card>
                  <CardHeader title="庫存批次分配" />
                  <SimpleTable head={["品項編號", "成品批次", "數量", "每件成本", "狀態"]} rows={allocs.data.map((a) => [a.sku, <A key="l" href={`/inventory/lot/?id=${a.lotId}`}>{a.lotCode}</A>, fmtNum(a.quantity, 0), fmtMoney2(a.unitCost), a.status === "RESERVED" ? <Badge key="s" tone="warning">已保留</Badge> : a.status === "SHIPPED" ? <Badge key="s" tone="sage">已出貨</Badge> : <Badge key="s">已釋放</Badge>])} empty="尚未分配批次" />
                </Card>
                <Card>
                  <CardHeader title="批次追溯" description="訂單 → 品項 → 包裝批次 → 烘焙批次 → 生豆採購批次（不含顧客個資）" />
                  <CardBody className="space-y-3">
                    {trace.loading && <p className="text-sm text-muted">追溯計算中…</p>}
                    {trace.data?.chains.map((c, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-3 text-sm">
                        <Badge tone="primary">{c.sku} × {fmtNum(c.quantity, 0)}</Badge>→<span>包裝 {c.packaging?.batchNo ?? "—"}（{fmtDateTime(c.packaging?.packagedAt)}，每件 {fmtMoney2(c.unitCost)}）</span>→<span>烘焙 {c.roast?.batchNo ?? "—"}（失重 {c.roast?.weightLossPercent == null ? "—" : `${fmtNum(c.roast.weightLossPercent, 1)}%`}）</span>→
                        <span>生豆 {c.green?.lotCode ?? "—"}（{c.green?.coffeeName}，採購 {c.green?.purchaseNo}／{fmtDbDate(c.green?.purchaseDate)}，{fmtMoney2(c.green?.costPerG)}/g）</span>
                      </div>
                    ))}
                    {trace.data?.checks.map((c) => (
                      <p key={c.sku} className="text-[13px] text-muted">
                        {c.sku}：訂購 {c.ordered}、已分配 {c.allocated} {Number(c.allocated) === c.ordered || c.isBundle ? "✓" : "（尚未全數分配）"}
                      </p>
                    ))}
                    {pos.data.length > 0 && (
                      <p className="text-[13px] text-muted">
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
                            <span key="a" className="flex flex-wrap gap-1">
                              <ActionDialog label="合格入庫" size="sm" variant="outline" title="檢查合格，重新入庫？" confirmLabel="重新入庫" payload={{ returnId: r.id, itemId: ri.id, disposition: "RESTOCK" }} fields={[{ name: "note", label: "檢查備註" }]} action={opAction("order.inspectReturn")} />
                              <ActionDialog label="報廢" size="sm" variant="ghost" title="檢查不合格，報廢？" confirmLabel="報廢" payload={{ returnId: r.id, itemId: ri.id, disposition: "SCRAP" }} fields={[{ name: "note", label: "原因" }]} action={opAction("order.inspectReturn")} />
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
                  <CardHeader title="操作紀錄" />
                  <SimpleTable head={["時間", "誰", "摘要"]} rows={logs.data.slice(0, 12).map((log) => [fmtDateTime(log.createdAt), log.actorName ?? "—", displayAuditSummary(log.summary, log.action)])} empty={logs.loading ? "載入中…" : "尚無操作紀錄"} />
                </Card>
              </div>
            </details>
          </div>
        );
      }}
    </Guard>
  );
}

const FULFILL_LABEL: Record<string, [string, Tone]> = {
  PENDING: ["備貨中", "neutral"],
  AWAITING_PACKAGING: ["待分裝", "warning"],
  READY_TO_SHIP: ["已備妥", "info"],
  SHIPPED: ["已出貨", "sage"],
  ARRIVED: ["已到店", "info"],
  PICKED_UP: ["已取貨", "sage"],
  LOGISTICS_ISSUE: ["物流異常", "danger"],
  RETURNED_UNCLAIMED: ["未取退回", "danger"],
  COMPLETED: ["已完成", "sage"],
  CANCELLED: ["已取消", "neutral"],
  RETURN_PROCESSING: ["退貨處理中", "warning"],
};

function DeskSection({ title, initialOpen, children }: { title: string; initialOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return (
    <details
      open={wide || open}
      onToggle={(event) => {
        if (window.matchMedia("(min-width: 768px)").matches) return;
        setOpen(event.currentTarget.open);
      }}
      className="desk-section min-w-0 rounded-[var(--radius-card)] border border-border bg-surface"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 py-3 text-base font-semibold md:hidden">{title}</summary>
      <div className="desk-body min-w-0">{children}</div>
    </details>
  );
}

function OrderSteps({ order, now }: { order: Row; now: number }) {
  const index = orderStepIndex(order, now);
  if (index == null) return null;
  return (
    <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-[13px]" aria-label="訂單進度">
      {STEPS.map((label, step) => (
        <li key={label} className={step <= index ? "font-medium text-primary" : "text-muted"}>
          <span className={cn("mx-auto mb-1 block h-1.5 rounded-full", step <= index ? "bg-primary" : "bg-border")} aria-hidden />
          {label}
        </li>
      ))}
    </ol>
  );
}

function PaymentNote({ order, now }: { order: Row; now: number }) {
  if (order.fulfillmentStatus === "CANCELLED" || !["UNPAID", "PENDING_CONFIRMATION"].includes(String(order.paymentStatus))) return null;
  if (order.paymentStatus === "PENDING_CONFIRMATION") return <Notice>顧客已回報匯款{order.paymentReportedAt ? `（${fmtDateTime(String(order.paymentReportedAt))}）` : ""}。倒數已停止，請對照網銀後確認入帳。</Notice>;
  if (!order.paymentInfoSentAt) return <Notice>還沒記錄傳送收款資訊。複製收款資訊給顧客後，按「複製並開始計時」，24 小時從這裡開始算。</Notice>;
  const view = deadlineView(String(order.paymentInfoSentAt), now);
  const due = fmtTaipeiClock(view.dueAt);
  const text = view.overdue ? `已超過匯款期限（期限 ${due}）。系統不會自動取消。` : `匯款期限：${due}，還${view.text}。`;
  return <Notice tone={view.overdue ? "danger" : view.tone === "warning" ? "warning" : "info"}>{text}</Notice>;
}

function ShipInfo({ order, canWrite, missingShipping }: { order: Row; canWrite: boolean; missingShipping: boolean }) {
  const shipped = ["SHIPPED", "COMPLETED"].includes(String(order.fulfillmentStatus));
  const pickup = pickupStoreLabel(order.pickupStoreName, order.pickupStoreNo);
  const actual = order.shipment?.shippedOn ? fmtDbDate(order.shipment.shippedOn) : order.shipment?.shippedAt ? fmtDate(order.shipment.shippedAt) : "";
  const shift = shipDateShift(order.expectedShipOn, order.shipment?.shippedOn);
  const legacy = legacyShipmentText({ shippingMethod: order.shippingMethod, shipment: order.shipment });
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [storeName, setStoreName] = useState(String(order.pickupStoreName ?? ""));
  const storeWarn = islandStoreWarning(storeName);
  return (
    <Card className="border-0">
      <CardHeader hideTitle title="出貨" description="新出貨一律使用 7-11 交貨便（店到店）。" />
      <CardBody className="grid min-w-0 gap-3 text-sm [&>*]:min-w-0">
        <p>配送方式：{DELIVERY_METHOD}</p>
        {legacy && <p className="text-[13px] text-muted">原紀錄：{legacy}</p>}
        <p>取貨門市：{pickup ?? <span className="font-medium text-warning">未填</span>}</p>
        {islandStoreWarning(order.pickupStoreName) && <p className="text-[13px] text-warning" role="status">{islandStoreWarning(order.pickupStoreName)}</p>}
        <p>預計出貨日：{order.expectedShipOn ? fmtDbDate(order.expectedShipOn) : "未設定"}</p>
        <p className="flex flex-wrap items-center gap-2">
          <span>實際出貨日：{actual || "—"}</span>
          {missingShipping && <Badge tone="warning">{MISSING_SHIPPING_LABEL}</Badge>}
        </p>
        {order.shipment?.trackingNo ? (
          <p>
            7-11 交貨便編號：<span className="font-mono">{order.shipment.trackingNo}</span>
          </p>
        ) : missingTracking(order) ? (
          <p className="flex flex-wrap items-center gap-2">
            <span>7-11 交貨便編號：尚未填寫</span>
            <MissingTrackingBadge />
            {canWrite && <FillTrackingButton order={order} className="h-11" />}
          </p>
        ) : null}
        {shipped && order.shipment?.trackingNo && <ProvidedCheck order={order} canWrite={canWrite} />}
        {shift && <p className="text-[13px] text-muted">{shift}</p>}
        {canWrite && !shipped && order.fulfillmentStatus !== "CANCELLED" && (
          <form
            className="mt-2 grid min-w-0 gap-3 [&>*]:min-w-0"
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
            <label className="text-[13px] text-muted">
              預計出貨日（選填）
              <ZhDateInput name="expectedShipOn" type="date" defaultValue={order.expectedShipOn ?? ""} className="mt-1 h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-3 text-sm" />
            </label>
            <label className="text-[13px] text-muted">
              取貨門市名稱
              <input name="pickupStoreName" value={storeName} onChange={(event) => setStoreName(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
              {storeWarn && <span className="mt-1 block text-[13px] text-warning" role="status">{storeWarn}</span>}
            </label>
            <label className="text-[13px] text-muted">
              取貨門市店號（選填）
              <input name="pickupStoreNo" defaultValue={order.pickupStoreNo ?? ""} className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
            </label>
            {err && <p className="text-sm text-danger">{err}</p>}
            <Button type="submit" disabled={pending} className="w-full sm:w-fit">
              {pending ? "儲存中…" : "儲存出貨資訊"}
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

function ProvidedCheck({ order, canWrite }: { order: Row; canWrite: boolean }) {
  const active = trackingProvidedActive(order);
  const [pending, setPending] = useState(false);
  return (
    <label className="flex min-h-11 items-start gap-2">
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 accent-[var(--primary)]"
        checked={active}
        disabled={!canWrite || pending}
        onChange={async (event) => {
          setPending(true);
          const result = await callOp("order.setTrackingProvided", { orderId: order.id, provided: event.target.checked });
          setPending(false);
          if (!result.ok) toast(result.error, "error");
        }}
      />
      <span>
        已提供給顧客
        {active && order.trackingProvidedAt ? <span className="mt-0.5 block text-[13px] text-muted">{fmtDateTime(String(order.trackingProvidedAt))}{order.trackingProvidedBy ? ` · ${order.trackingProvidedBy}` : ""}</span> : null}
      </span>
    </label>
  );
}

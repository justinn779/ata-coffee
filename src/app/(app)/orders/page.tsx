"use client";

import { useEffect, useState } from "react";
import { fmtMoney } from "@/lib/decimal";
import { instagramDisplay } from "@/lib/instagram";
import { FULFILL, ORDER_CHANNEL, PAYMENT, opts } from "@/lib/labels";
import { fmtTaipeiYmd } from "@/lib/payment-deadline";
import { TAB_EMPTY, TAB_LABEL, compareCollect, compareShip, excludedPrintNotice, orderInTab, printSelection, remitInRange, resolveOrderTab, type OrderTab } from "@/lib/order-tabs";
import { trackingProvidedActive } from "@/lib/tracking-provided";
import { missingTracking } from "@/lib/missing-tracking";
import { fmtDateTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useCol, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { DataTable } from "@/components/data-table";
import { MobileRecordCard } from "@/components/mobile-record";
import { OrderProgressView } from "@/components/order-progress";
import { EmptyAtoNoOrders } from "@/components/empty-mascots/empty-ato-no-orders";
import { LinkButton, Notice, PageHeader, Tabs } from "@/components/ui";
import { ExportOrdersButton } from "./export-dialog";
import { FillTrackingButton, OrderActions } from "./order-actions";
import { MissingTrackingBadge } from "@/components/missing-tracking-badge";

export default function OrdersPage() {
  const { admin } = useAuth();
  const canWrite = admin?.role !== "VIEWER";
  const now = useNow();
  const tab = resolveOrderTab({ tab: useQS("tab"), pay: useQS("pay"), ful: useQS("ful") });
  const missingOnly = useQS("missing") === "1";
  const orders = useCol("orders", [], "orderedAt");
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => setPicked([]), [tab]);

  const rows = orders.data.filter((order) => orderInTab(order, tab, now)).sort(tab === "collect" ? compareCollect(now) : tab === "ship" ? compareShip : () => 0);
  const chosen = rows.filter((order) => picked.includes(order.id));
  const printed = printSelection(chosen);
  const selectable = tab === "ship" || tab === "all";

  return (
    <>
      <PageHeader
        title="訂單管理"
        description="待收款、待對帳、待出貨、已出貨。退貨、取消與已退款在「全部」用篩選看。"
        actions={
          <>
            {canWrite && <ExportOrdersButton />}
            {canWrite && <LinkButton href="/orders/new/">＋ 新增訂單</LinkButton>}
          </>
        }
      />
      <Tabs
        active={tab}
        tabs={(["collect", "pending", "ship", "shipped", "all"] as OrderTab[]).map((key) => ({
          key,
          label: TAB_LABEL[key],
          href: key === "all" ? "/orders/" : `/orders/?tab=${key}`,
          count: key === "all" ? orders.data.length : orders.data.filter((order) => orderInTab(order, key, now)).length,
        }))}
      />
      <Guard loading={orders.loading} error={orders.error}>
        {() => (
          <div className="min-w-0 space-y-3">
            {selectable && picked.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-center">
                {printed.excluded > 0 && <Notice>{excludedPrintNotice(printed.excluded)}</Notice>}
                {printed.ids.length > 0 && (
                  <>
                    <LinkButton href={`/print/orders/?ids=${printed.ids.join(",")}&type=picking`} variant="outline" className="h-11 w-full sm:w-auto">
                      列印揀貨單 ({printed.ids.length})
                    </LinkButton>
                    <LinkButton href={`/print/orders/?ids=${printed.ids.join(",")}`} variant="outline" className="h-11 w-full sm:w-auto">
                      列印出貨單 ({printed.ids.length})
                    </LinkButton>
                  </>
                )}
              </div>
            )}
            <DataTable
              empty={rows.length ? "沒有符合條件的訂單。" : TAB_EMPTY[tab]}
              emptyIcon={tab === "all" && orders.data.length === 0 ? <EmptyAtoNoOrders /> : undefined}
              filtersLayout="menu"
              selectable={selectable}
              selected={picked}
              onSelectedChange={setPicked}
              columns={[
                { key: "no", label: "訂單編號", sortable: true },
                { key: "date", label: "下單時間", sortable: true, hideOnMobile: true },
                { key: "customer", label: "顧客", wrap: true },
                { key: "total", label: "金額", align: "right", sortable: true },
                { key: "progress", label: "進度", wrap: true },
                { key: "last5", label: "後五碼" },
                { key: "remit", label: "匯款日期" },
                ...(canWrite ? [{ key: "op", label: "操作" }] : []),
              ]}
              initialFilters={missingOnly ? { missing: "yes" } : undefined}
              filters={[
                { key: "pay", label: "付款狀態", options: Object.entries(PAYMENT).map(([value, [label]]) => ({ value, label })) },
                { key: "ful", label: "出貨狀態", options: Object.entries(FULFILL).map(([value, [label]]) => ({ value, label: value === "READY_TO_SHIP" ? "待出貨" : label })) },
                { key: "missing", label: "編號未填", options: [{ value: "yes", label: "編號未填" }] },
                ...(tab === "shipped"
                  ? [{ key: "handed", label: "交貨便編號", options: [{ value: "yes", label: "已提供給顧客" }, { value: "no", label: "尚未提供" }] }]
                  : []),
                { key: "ch", label: "通路", options: opts(ORDER_CHANNEL) },
                {
                  key: "remit",
                  label: "匯款日期",
                  options: [
                    { value: "today", label: "今天" },
                    { value: "yesterday", label: "昨天" },
                    { value: "7d", label: "近 7 天" },
                    { value: "month", label: "本月" },
                  ],
                  match: (value, selected) => remitInRange(value, selected, now),
                },
              ]}
              renderMobile={(row) => <OrderMobile row={orders.data.find((order) => order.id === row.id)!} now={now} canWrite={canWrite} />}
              rows={rows.map((order) => ({
                id: order.id,
                href: `/orders/view/?id=${order.id}`,
                selectLabel: `勾選 ${order.orderNo}`,
                search: [order.orderNo, order.customerName, order.customerPhone, order.instagram, order.externalRef, order.shipment?.trackingNo, order.remittanceLast5].join(" "),
                filters: { pay: order.paymentStatus, ful: order.fulfillmentStatus, ch: order.channel ?? "MANUAL", remit: order.remittanceDate ?? "", handed: trackingProvidedActive(order) ? "yes" : "no", missing: missingTracking(order) ? "yes" : "no" },
                sort: { no: order.orderNo, date: order.orderedAt, total: Number(order.total) },
                cells: {
                  no: (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {order.orderNo}
                      {missingTracking(order) && <MissingTrackingBadge />}
                    </span>
                  ),
                  date: fmtDateTime(order.orderedAt),
                  customer: (
                    <span>
                      <span className="block">{order.customerName}</span>
                      {customerSub(order) && <span className="block text-[13px] text-muted">{customerSub(order)}</span>}
                    </span>
                  ),
                  total: fmtMoney(order.total),
                  progress: <OrderProgressView order={order} now={now} />,
                  last5: <Last5 value={order.remittanceLast5} />,
                  remit: order.remittanceDate ? fmtTaipeiYmd(order.remittanceDate) : "—",
                  op: (
                    <span className="flex flex-col items-stretch gap-2">
                      {canWrite && missingTracking(order) && <FillTrackingButton order={order} className="h-11" />}
                      <OrderActions order={order} canWrite={canWrite} mode="primary" />
                    </span>
                  ),
                },
              }))}
            />
          </div>
        )}
      </Guard>
    </>
  );
}

function OrderMobile({ row, now, canWrite }: { row: Row; now: number; canWrite: boolean }) {
  const ig = instagramDisplay(row.instagram);
  return (
    <MobileRecordCard
      href={`/orders/view/?id=${row.id}`}
      title={row.orderNo}
      trailing={fmtMoney(row.total)}
      subtitle={ig ? `${row.customerName} · ${ig}` : row.customerName}
      meta={
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <OrderProgressView order={row} now={now} />
            {missingTracking(row) && <MissingTrackingBadge />}
          </div>
          <p className="text-sm text-fg">
            後五碼 <span className="font-mono tabular-nums tracking-wide">{row.remittanceLast5 || "—"}</span>
            {" · "}匯款 {row.remittanceDate ? fmtTaipeiYmd(row.remittanceDate) : "—"}
          </p>
        </div>
      }
      footer={
        <div className="flex flex-col gap-2">
          {canWrite && missingTracking(row) && <FillTrackingButton order={row} className="h-11 w-full" />}
          <OrderActions order={row} canWrite={canWrite} mode="primary" />
        </div>
      }
    />
  );
}

function Last5({ value }: { value?: string | null }) {
  if (!value) return <>—</>;
  return <span className="font-mono tabular-nums tracking-wide">{value}</span>;
}

function customerSub(order: Row) {
  return instagramDisplay(order.instagram);
}

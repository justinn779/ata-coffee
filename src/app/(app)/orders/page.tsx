"use client";

import { fmtMoney } from "@/lib/decimal";
import { instagramDisplay } from "@/lib/instagram";
import { FULFILL, ORDER_CHANNEL, PAYMENT, opts } from "@/lib/labels";
import { shortMd } from "@/lib/shipping";
import { todayQueues } from "@/lib/today-queues";
import { fmtDateTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useCol, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { DataTable } from "@/components/data-table";
import { OrderProgressView } from "@/components/order-progress";
import { LinkButton, Notice, PageHeader, Tabs } from "@/components/ui";
import { ExportOrdersButton } from "./export-dialog";
import { ReconcileList } from "./reconcile-list";

export default function OrdersPage() {
  const { admin } = useAuth();
  const canWrite = admin?.role !== "VIEWER";
  const pay = useQS("pay");
  const ful = useQS("ful");
  const now = useNow();
  const o = useCol("orders", [], "orderedAt");
  const open = o.data.filter((x) => x.fulfillmentStatus !== "CANCELLED");
  const queues = todayQueues(o.data, now);
  const unpaid = open.filter((x) => x.paymentStatus === "UNPAID").sort(unpaidFirst);
  const rows = pay === "collect"
    ? queues.collect
    : pay === "open"
      ? open.filter((x) => ["UNPAID", "PENDING_CONFIRMATION"].includes(x.paymentStatus))
      : pay === "unpaid"
        ? unpaid
        : pay === "pending"
          ? queues.reconcile
          : pay === "overdue"
            ? queues.overdue
            : ful === "READY_TO_SHIP"
              ? queues.ship
              : ful === "AWAITING_PACKAGING"
                ? queues.pack
                : ful
                  ? o.data.filter((x) => x.fulfillmentStatus === ful)
                  : o.data;
  const active = pay === "unpaid" || pay === "pending" || pay === "overdue" || pay === "collect" ? pay : (ful ?? "all");
  return (
    <>
      <PageHeader title="訂單管理" description="每張訂單只顯示一個進度；未付款與待對帳不會出現在待出貨" actions={<><LinkButton href="/print/orders/?status=READY_TO_SHIP&type=picking" variant="outline">列印揀貨單</LinkButton><LinkButton href="/print/orders/?status=READY_TO_SHIP" variant="outline">列印待出貨訂單</LinkButton>{canWrite && <ExportOrdersButton />}{canWrite && <LinkButton href="/orders/new/">＋ 建立手動訂單</LinkButton>}</>} />
      <div className="-mx-1 overflow-x-auto px-1">
        <Tabs
          active={active}
          tabs={[
            { key: "all", label: "全部", href: "/orders/" },
            { key: "unpaid", label: "未付款", href: "/orders/?pay=unpaid", count: unpaid.length },
            { key: "pending", label: "待對帳", href: "/orders/?pay=pending", count: queues.reconcile.length },
            { key: "overdue", label: "逾期未匯款", href: "/orders/?pay=overdue", count: queues.overdue.length },
            { key: "AWAITING_PACKAGING", label: "待分裝", href: "/orders/?ful=AWAITING_PACKAGING", count: queues.pack.length },
            { key: "READY_TO_SHIP", label: "待出貨", href: "/orders/?ful=READY_TO_SHIP", count: queues.ship.length },
            { key: "SHIPPED", label: "已出貨", href: "/orders/?ful=SHIPPED" },
            { key: "RETURN_PROCESSING", label: "退貨處理中", href: "/orders/?ful=RETURN_PROCESSING" },
          ]}
        />
      </div>
      <Guard loading={o.loading} error={o.error}>
        {() => pay === "pending" ? (
          <div className="space-y-3">
            <Notice>顧客回報匯款後，請對照網銀入帳的後五碼與金額，再按「確認入帳」。確認後不會寄訊息給顧客。</Notice>
            <ReconcileList rows={queues.reconcile} canWrite={canWrite} />
          </div>
        ) : (
          <DataTable
            empty={pay === "unpaid" ? "目前沒有等待匯款的訂單。" : pay === "overdue" ? "目前沒有逾期未匯款的訂單 ☕" : "沒有符合條件的資料"}
            columns={[
              { key: "no", label: "訂單編號", sortable: true },
              { key: "date", label: "下單時間", sortable: true, hideOnMobile: true },
              { key: "customer", label: "顧客", wrap: true },
              { key: "channel", label: "通路", hideOnMobile: true },
              { key: "total", label: "金額", align: "right", sortable: true },
              { key: "progress", label: "進度", wrap: true },
              { key: "track", label: "交貨便編號", hideOnMobile: true },
            ]}
            filters={[
              { key: "pay", label: "付款狀態", options: Object.entries(PAYMENT).map(([value, [label]]) => ({ value, label })) },
              { key: "ful", label: "出貨狀態", options: Object.entries(FULFILL).map(([value, [label]]) => ({ value, label })) },
              { key: "ch", label: "通路", options: opts(ORDER_CHANNEL) },
            ]}
            rows={rows.map((x) => ({
              id: x.id,
              href: `/orders/view/?id=${x.id}`,
              search: [x.orderNo, x.customerName, x.customerPhone, x.instagram, x.externalRef, x.shipment?.trackingNo, x.remittanceLast5].join(" "),
              filters: { pay: x.paymentStatus, ful: x.fulfillmentStatus, ch: x.channel ?? "MANUAL" },
              sort: { no: x.orderNo, date: x.orderedAt, total: Number(x.total) },
              cells: {
                no: x.orderNo,
                date: fmtDateTime(x.orderedAt),
                customer: (
                  <span>
                    <span className="block">{x.customerName}</span>
                    {customerSub(x) && <span className="block text-xs text-muted">{customerSub(x)}</span>}
                  </span>
                ),
                channel: ORDER_CHANNEL[x.channel] ?? x.channel ?? "手動建立",
                total: fmtMoney(x.total),
                progress: <OrderProgressView order={x} now={now} />,
                track: x.shipment?.trackingNo ?? "—",
              },
            }))}
          />
        )}
      </Guard>
    </>
  );
}

/** 還沒按「已傳收款資訊」的未付款單排最前面。 */
function unpaidFirst(a: Row, b: Row) {
  const am = a.paymentInfoSentAt ? 1 : 0;
  const bm = b.paymentInfoSentAt ? 1 : 0;
  if (am !== bm) return am - bm;
  return String(a.orderedAt).localeCompare(String(b.orderedAt));
}

/** 顧客欄第二行。已出貨不顯示預計日；沒有預計日要寫明「預計出貨：未設定」。 */
function customerSub(x: Row) {
  const ig = instagramDisplay(x.instagram);
  const shipped = ["SHIPPED", "COMPLETED"].includes(String(x.fulfillmentStatus)) || !!x.shipment?.shippedOn;
  if (shipped) return ig;
  const plan = x.expectedShipOn ? `預計 ${shortMd(x.expectedShipOn) ?? x.expectedShipOn}` : "預計出貨：未設定";
  return ig ? `${ig} · ${plan}` : plan;
}

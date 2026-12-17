"use client";

import { fmtMoney } from "@/lib/decimal";
import { instagramDisplay } from "@/lib/instagram";
import { FULFILL, ORDER_CHANNEL, PAYMENT, opts } from "@/lib/labels";
import { deadlineView, fmtTaipeiMd, isOverdueUnpaid } from "@/lib/payment-deadline";
import { shortMd } from "@/lib/shipping";
import { fmtDateTime } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useCol, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status";
import { Badge, LinkButton, Notice, PageHeader, Tabs } from "@/components/ui";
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
  const unpaid = open.filter((x) => x.paymentStatus === "UNPAID").sort(unpaidFirst);
  const pending = open.filter((x) => x.paymentStatus === "PENDING_CONFIRMATION");
  const overdue = unpaid.filter((x) => isOverdueUnpaid({ paymentStatus: x.paymentStatus, fulfillmentStatus: x.fulfillmentStatus, paymentInfoSentAt: x.paymentInfoSentAt }, now)).sort((a, b) => String(a.paymentInfoSentAt).localeCompare(String(b.paymentInfoSentAt)));
  const rows = pay === "open"
    ? open.filter((x) => ["UNPAID", "PENDING_CONFIRMATION"].includes(x.paymentStatus))
    : pay === "unpaid"
      ? unpaid
      : pay === "pending"
        ? pending
        : pay === "overdue"
          ? overdue
          : ful
            ? o.data.filter((x) => x.fulfillmentStatus === ful)
            : o.data;
  const active = pay === "unpaid" || pay === "pending" || pay === "overdue" ? pay : (ful ?? "all");
  return (
    <>
      <PageHeader title="訂單管理" description="付款狀態與出貨狀態分開管理；建立訂單時即保留成品（庫存不足會先提醒）" actions={<><LinkButton href="/print/orders/?status=READY_TO_SHIP&type=picking" variant="outline">列印揀貨單</LinkButton><LinkButton href="/print/orders/?status=READY_TO_SHIP" variant="outline">列印可出貨訂單</LinkButton>{canWrite && <ExportOrdersButton />}{canWrite && <LinkButton href="/orders/new/">＋ 建立手動訂單</LinkButton>}</>} />
      <div className="-mx-1 overflow-x-auto px-1">
        <Tabs
          active={active}
          tabs={[
            { key: "all", label: "全部", href: "/orders/" },
            { key: "unpaid", label: "未付款", href: "/orders/?pay=unpaid", count: unpaid.length },
            { key: "pending", label: "待對帳", href: "/orders/?pay=pending", count: pending.length },
            { key: "overdue", label: "逾期未匯款", href: "/orders/?pay=overdue", count: overdue.length },
            { key: "AWAITING_PACKAGING", label: "待分裝", href: "/orders/?ful=AWAITING_PACKAGING" },
            { key: "READY_TO_SHIP", label: "可出貨", href: "/orders/?ful=READY_TO_SHIP" },
            { key: "SHIPPED", label: "已出貨", href: "/orders/?ful=SHIPPED" },
            { key: "RETURN_PROCESSING", label: "退貨處理中", href: "/orders/?ful=RETURN_PROCESSING" },
          ]}
        />
      </div>
      <Guard loading={o.loading} error={o.error}>
        {() => pay === "pending" ? (
          <div className="space-y-3">
            <Notice>顧客回報匯款後，請對照網銀入帳的後五碼與金額，再按「確認入帳」。確認後不會寄訊息給顧客。</Notice>
            <ReconcileList rows={pending} canWrite={canWrite} />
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
              { key: "pay", label: "付款" },
              { key: "ful", label: "出貨" },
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
                pay: <PayCell order={x} now={now} />,
                ful: <StatusBadge map={FULFILL} value={x.fulfillmentStatus} />,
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

function PayCell({ order: x, now }: { order: Row; now: number }) {
  const open = x.fulfillmentStatus !== "CANCELLED";
  let extra = null;
  if (open && x.paymentStatus === "UNPAID" && !x.paymentInfoSentAt) extra = <span className="text-xs text-muted">尚未傳收款資訊</span>;
  else if (open && x.paymentStatus === "UNPAID" && x.paymentInfoSentAt) {
    const view = deadlineView(String(x.paymentInfoSentAt), now);
    extra = view.overdue ? (
      <span className="inline-flex flex-wrap items-center gap-1">
        <Badge tone="danger">已逾期</Badge>
        <span className="text-xs text-danger">{view.text.replace(/^已逾期 /, "")}</span>
      </span>
    ) : (
      <span className={view.tone === "warning" ? "text-xs text-warning" : "text-xs text-muted"}>{view.text}</span>
    );
  } else if (open && x.paymentStatus === "PENDING_CONFIRMATION") extra = <span className="text-xs text-muted">已回報{x.paymentReportedAt ? ` ${fmtTaipeiMd(String(x.paymentReportedAt))}` : ""}</span>;
  else if (x.remittanceLast5) extra = <Badge tone="info">已回報後五碼</Badge>;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <StatusBadge map={PAYMENT} value={x.paymentStatus} />
      {extra}
    </span>
  );
}

/** 顧客欄第二行。已出貨不顯示預計日；沒有預計日要寫明「預計出貨：未設定」。 */
function customerSub(x: Row) {
  const ig = instagramDisplay(x.instagram);
  const shipped = ["SHIPPED", "COMPLETED"].includes(String(x.fulfillmentStatus)) || !!x.shipment?.shippedOn;
  if (shipped) return ig;
  const plan = x.expectedShipOn ? `預計 ${shortMd(x.expectedShipOn) ?? x.expectedShipOn}` : "預計出貨：未設定";
  return ig ? `${ig} · ${plan}` : plan;
}

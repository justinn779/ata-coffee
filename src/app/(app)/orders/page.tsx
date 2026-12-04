"use client";

import { fmtMoney } from "@/lib/decimal";
import { instagramDisplay } from "@/lib/instagram";
import { shortMd } from "@/lib/shipping";
import { fmtDateTime } from "@/lib/time";
import { FULFILL, ORDER_CHANNEL, PAYMENT, opts } from "@/lib/labels";
import { useCol, type Row } from "@/lib/data";
import { Guard, useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status";
import { Badge, LinkButton, PageHeader, Tabs } from "@/components/ui";

export default function OrdersPage() {
  const { admin } = useAuth();
  const canWrite = admin?.role !== "VIEWER";
  const pay = useQS("pay");
  const ful = useQS("ful");
  const o = useCol("orders", [], "orderedAt");
  const rows = o.data.filter((x) => (pay === "open" ? ["UNPAID", "PENDING_CONFIRMATION"].includes(x.paymentStatus) && x.fulfillmentStatus !== "CANCELLED" : ful ? x.fulfillmentStatus === ful : true));
  return (
    <>
      <PageHeader title="訂單管理" description="付款狀態與履約狀態分開管理；建立訂單時即保留成品（庫存不足會先提醒）" actions={<><LinkButton href="/print/orders/?status=READY_TO_SHIP&type=picking" variant="outline">列印揀貨單</LinkButton><LinkButton href="/print/orders/?status=READY_TO_SHIP" variant="outline">列印可出貨訂單</LinkButton>{canWrite && <LinkButton href="/orders/new/">＋ 建立手動訂單</LinkButton>}</>} />
      <Tabs
        active={pay === "open" ? "pay" : (ful ?? "all")}
        tabs={[
          { key: "all", label: "全部", href: "/orders/" },
          { key: "pay", label: "未付款／待確認", href: "/orders/?pay=open" },
          { key: "AWAITING_PACKAGING", label: "待分裝", href: "/orders/?ful=AWAITING_PACKAGING" },
          { key: "READY_TO_SHIP", label: "可出貨", href: "/orders/?ful=READY_TO_SHIP" },
          { key: "SHIPPED", label: "已出貨", href: "/orders/?ful=SHIPPED" },
          { key: "RETURN_PROCESSING", label: "退貨處理中", href: "/orders/?ful=RETURN_PROCESSING" },
        ]}
      />
      <Guard loading={o.loading} error={o.error}>
        {() => (
          <DataTable
            columns={[
              { key: "no", label: "訂單編號", sortable: true },
              { key: "date", label: "下單時間", sortable: true, hideOnMobile: true },
              { key: "customer", label: "顧客", wrap: true },
              { key: "channel", label: "通路", hideOnMobile: true },
              { key: "total", label: "金額", align: "right", sortable: true },
              { key: "pay", label: "付款" },
              { key: "ful", label: "履約" },
              { key: "track", label: "物流", hideOnMobile: true },
            ]}
            filters={[
              { key: "pay", label: "付款狀態", options: Object.entries(PAYMENT).map(([value, [label]]) => ({ value, label })) },
              { key: "ful", label: "履約狀態", options: Object.entries(FULFILL).map(([value, [label]]) => ({ value, label })) },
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
                pay: (
                  <span className="inline-flex flex-col items-start gap-1">
                    <StatusBadge map={PAYMENT} value={x.paymentStatus} />
                    {x.remittanceLast5 ? <Badge tone="info">已回報後五碼</Badge> : null}
                  </span>
                ),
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

/** 顧客欄第二行。已出貨不顯示預計日；沒有預計日要寫明「預計出貨：未設定」。 */
function customerSub(x: Row) {
  const ig = instagramDisplay(x.instagram);
  const shipped = ["SHIPPED", "COMPLETED"].includes(String(x.fulfillmentStatus)) || !!x.shipment?.shippedOn;
  if (shipped) return ig;
  const plan = x.expectedShipOn ? `預計 ${shortMd(x.expectedShipOn) ?? x.expectedShipOn}` : "預計出貨：未設定";
  return ig ? `${ig} · ${plan}` : plan;
}

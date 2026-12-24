"use client";

import Link from "next/link";
import { D, fmtMoney } from "@/lib/decimal";
import { componentGrind, grindMark } from "@/lib/grind";
import { excludedFromShipPrint, isToShipQueue } from "@/lib/order-progress";
import { buildCatalog, liveItemName, type NamedLine } from "@/lib/item-name";
import { excludedPrintNotice } from "@/lib/order-tabs";
import { pickupStoreLabel } from "@/lib/shipping";
import { fmtDate, fmtDateTime, fmtDbDate } from "@/lib/time";
import { useCol, useWhereIn, type Row } from "@/lib/data";
import { Guard, useQS, useQSList } from "@/lib/page";

/**
 * 出貨單／揀貨單列印。
 *   /print/orders/?ids=<id,id>        指定訂單
 *   /print/orders/?status=READY_TO_SHIP  待出貨訂單（排除未付款、待對帳）
 *   &type=picking 揀貨單（依 SKU＋批號彙總）；預設 packing 出貨單（每張訂單一頁）
 *   &price=1 出貨單顯示金額
 */
export default function PrintOrders() {
  const ids = useQSList("ids");
  const status = useQS("status");
  const type = useQS("type") === "picking" ? "picking" : "packing";
  const showPrice = useQS("price") === "1";
  const byStatus = useCol(status ? "orders" : null, [["fulfillmentStatus", status]], "orderNo", false);
  const byIds = useWhereIn(status ? null : "orders", "__id", ids);
  const fetched = (status ? byStatus.data : byIds.data).filter((o) => o.fulfillmentStatus !== "CANCELLED");
  const shipQueue = status === "READY_TO_SHIP";
  const excluded = shipQueue ? fetched.filter((o) => excludedFromShipPrint(o)).length : 0;
  const orders = (shipQueue ? fetched.filter((o) => isToShipQueue(o)) : fetched).sort((a, b) => (a.orderNo < b.orderNo ? -1 : 1));
  const orderIds = orders.map((o) => o.id);
  const items = useWhereIn(orderIds.length ? "orderItems" : null, "orderId", orderIds);
  const allocs = useWhereIn(orderIds.length ? "allocations" : null, "orderId", orderIds);
  const variants = useCol("variants");
  const products = useCol("products");
  const coffees = useCol("coffees");
  const loading = byStatus.loading || byIds.loading || items.loading || allocs.loading || variants.loading || products.loading || coffees.loading;
  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    else p.set("ids", ids.join(","));
    p.set("type", type);
    if (showPrice) p.set("price", "1");
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) p.delete(k);
      else p.set(k, v);
    }
    return `/print/orders/?${p.toString()}`;
  };
  return (
    <Guard loading={loading} error={byStatus.error ?? byIds.error ?? items.error ?? allocs.error}>
      {() => {
        const activeAllocs = allocs.data.filter((a) => a.status !== "RELEASED");
        const catalog = buildCatalog({ variants: variants.data, products: products.data, coffees: coffees.data });
        const vname = new Map(variants.data.map((v) => [v.id, `${v.productName}｜${v.name}`]));
        const grindable = new Map(variants.data.map((v) => [v.id, !!v.grindable]));
        const named = (line: NamedLine) => liveItemName({ ...line, nameSnapshot: String(line.nameSnapshot || vname.get(String(line.variantId ?? "")) || line.variantId || "") }, catalog);
        return (
          <>
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-3 text-sm print:hidden">
              <Link href={orders.length === 1 ? `/orders/view/?id=${orders[0].id}` : "/orders/?ful=READY_TO_SHIP"} className="text-neutral-600 underline">
                ← 返回
              </Link>
              <span className="mx-2 text-neutral-300">|</span>
              <Link href={qs({ type: "packing" })} className={type === "packing" ? "font-semibold" : "text-neutral-600 underline"}>
                出貨單
              </Link>
              <Link href={qs({ type: "picking" })} className={type === "picking" ? "font-semibold" : "text-neutral-600 underline"}>
                揀貨單
              </Link>
              {type === "packing" && (
                <Link href={qs({ price: showPrice ? null : "1" })} className="text-neutral-600 underline">
                  {showPrice ? "隱藏金額" : "顯示金額"}
                </Link>
              )}
              <span className="w-full text-[13px] text-neutral-500 md:hidden">請用電腦列印效果最佳</span>
              <span className="ml-auto text-neutral-500">共 {orders.length} 張訂單{excluded > 0 ? `。${excludedPrintNotice(excluded)}` : ""}</span>
              <button type="button" onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-4 py-2 font-medium text-white">
                列印
              </button>
            </div>
            {!orders.length ? (
              <p className="p-8 text-center text-neutral-500">沒有可列印的訂單</p>
            ) : type === "picking" ? (
              <PickingList orders={orders} items={items.data} allocs={activeAllocs} named={named} grindable={grindable} />
            ) : (
              orders.map((o) => <PackingSlip key={o.id} order={o} items={items.data.filter((i) => i.orderId === o.id)} allocs={activeAllocs.filter((a) => a.orderId === o.id)} showPrice={showPrice} named={named} grindable={grindable} />)
            )}
          </>
        );
      }}
    </Guard>
  );
}

const th = "border-b-2 border-black px-2 py-1.5 text-left text-xs font-semibold whitespace-nowrap";
const td = "border-b border-neutral-300 px-2 py-1.5 align-top";
const tdNowrap = td + " whitespace-nowrap";
const Box = () => <span className="inline-block h-4 w-4 border border-black" aria-hidden />;

function Header({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-5 flex items-end justify-between border-b-2 border-black pb-2">
      <div>
        <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/brand/logo.png`} alt="ATA Coffee" className="h-12 w-auto" />
        <div className="text-xs text-neutral-600">{sub}</div>
      </div>
      <div className="text-2xl font-semibold tracking-widest">{title}</div>
    </div>
  );
}

function PackingSlip({ order: o, items, allocs, showPrice, named, grindable }: { order: Row; items: Row[]; allocs: Row[]; showPrice: boolean; named: (line: NamedLine) => string; grindable: Map<string, boolean> }) {
  return (
    <section className="print-page mx-auto max-w-[190mm] px-6 py-8 text-[13px] leading-relaxed">
      <Header title="出貨單" sub={`列印時間 ${fmtDateTime(new Date())}`} />
      <div className="mb-5 grid grid-cols-2 gap-x-8 gap-y-1">
        <Field k="訂單編號" v={<b className="text-base">{o.orderNo}</b>} />
        <Field k="下單日期" v={fmtDate(o.orderedAt)} />
        <Field k="收件人" v={<b>{o.customerName}</b>} />
        <Field k="電話" v={o.customerPhone ?? "—"} />
        <Field k="Instagram" v={o.instagram ?? "—"} />
        <div className="col-span-2">
          <Field k="地址" v={o.shippingAddress ?? "—"} />
        </div>
        <Field k="配送方式" v={o.shipment?.method ?? o.shippingMethod ?? "—"} />
        <Field k="取貨門市" v={pickupStoreLabel(o.pickupStoreName, o.pickupStoreNo) ?? "—"} />
        <Field k="出貨日期" v={o.shipment?.shippedOn ? fmtDbDate(o.shipment.shippedOn) : o.shippedAt ? fmtDate(o.shippedAt) : "—"} />
        <Field k="7-11 交貨便編號" v={o.shipment?.trackingNo ?? "＿＿＿＿＿＿＿＿"} />
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th + " w-8"}>✓</th>
            <th className={th}>品項編號</th>
            <th className={th}>品名</th>
            <th className={th}>批號</th>
            <th className={th + " text-right"}>數量</th>
            {showPrice && <th className={th + " text-right"}>小計</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const lots = allocs.filter((a) => a.orderItemId === it.id);
            const mark = (variantId: string) => grindMark(componentGrind(it.grind, grindable.get(variantId) ?? false));
            return (
              <tr key={it.id}>
                <td className={td}>
                  <Box />
                </td>
                <td className={tdNowrap + " font-mono text-xs"}>{it.skuSnapshot}</td>
                <td className={td}>
                  {named(it)}
                  {!it.isBundle && mark(String(it.variantId)) && <b className="text-sm">{mark(String(it.variantId))}</b>}
                  {it.isBundle && (
                    <div className="text-xs text-neutral-600">
                      套組內容：
                      {((it.bundleComponents as Row[]) ?? [])
                        .map((c) => `${named({ variantId: c.variantId, nameSnapshot: c.name })}×${c.quantity * it.quantity}${mark(String(c.variantId))}`)
                        .join("、")}
                    </div>
                  )}
                </td>
                <td className={tdNowrap + " font-mono text-xs"}>{lots.length ? lots.map((a) => <div key={a.id} className="whitespace-nowrap">{a.lotCode}{lots.length > 1 || it.isBundle ? ` ×${D(a.quantity).toString()}` : ""}</div>) : "—"}</td>
                <td className={tdNowrap + " text-right text-base font-semibold"}>{it.quantity}</td>
                {showPrice && <td className={td + " text-right"}>{fmtMoney(it.lineTotal)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-3 flex justify-between text-sm">
        <span>合計 {items.reduce((s, i) => s + Number(i.quantity), 0)} 件</span>
        {showPrice && (
          <span>
            {Number(o.orderDiscount) > 0 && <>折抵 {fmtMoney(o.orderDiscount)}　</>}
            運費 {fmtMoney(o.shippingFee)}　<b>應付總額 {fmtMoney(o.total)}</b>
          </span>
        )}
      </div>
      {String(o.note ?? "").trim() && (
        <div className="mt-4 rounded border border-neutral-400 p-2 text-sm font-bold">
          <span className="whitespace-pre-line">備註：{o.note}</span>
        </div>
      )}
      <div className="mt-10 grid grid-cols-2 gap-8 text-sm">
        <div className="border-t border-black pt-1">揀貨人</div>
        <div className="border-t border-black pt-1">包裝確認</div>
      </div>
      <p className="mt-8 text-center text-xs text-neutral-500">感謝您的支持，祝您享用愉快 ☕</p>
    </section>
  );
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-neutral-600">{k}</span>
      <span>{v}</span>
    </div>
  );
}

/** 揀貨單：所有選取訂單的品項，依 SKU＋批號彙總。可代磨的品項再拆不磨／代磨。 */
function PickingList({ orders, items, allocs, named, grindable }: { orders: Row[]; items: Row[]; allocs: Row[]; named: (line: NamedLine) => string; grindable: Map<string, boolean> }) {
  const no = new Map(orders.map((o) => [o.id, o.orderNo as string]));
  const itemById = new Map(items.map((it) => [it.id, it]));
  const grindOf = (orderItemId: string | undefined, variantId: string) => {
    const line = orderItemId ? itemById.get(orderItemId) : undefined;
    return componentGrind(line?.grind, grindable.get(variantId) ?? false);
  };
  const rows = new Map<string, { sku: string; name: string; lot: string; qty: number; none: number; ground: number; orders: Map<string, number> }>();
  const add = (sku: string, name: string, lot: string, qty: number, orderId: string, grind: "NONE" | "GROUND" | null) => {
    const k = `${sku}|${lot}`;
    const r = rows.get(k) ?? { sku, name, lot, qty: 0, none: 0, ground: 0, orders: new Map() };
    r.qty += qty;
    if (grind === "NONE") r.none += qty;
    if (grind === "GROUND") r.ground += qty;
    r.orders.set(no.get(orderId) ?? "", (r.orders.get(no.get(orderId) ?? "") ?? 0) + qty);
    rows.set(k, r);
  };
  for (const a of allocs) add(a.sku, named({ variantId: a.variantId }), a.lotCode, Number(a.quantity), a.orderId, grindOf(a.orderItemId, String(a.variantId)));
  for (const it of items.filter((i) => i.fulfillmentMode === "NOT_TRACKED")) add(it.skuSnapshot, named(it), "—", Number(it.quantity), it.orderId, grindOf(it.id, String(it.variantId)));
  for (const it of items.filter((i) => i.fulfillmentMode !== "NOT_TRACKED" && !i.isBundle)) {
    const got = allocs.filter((a) => a.orderItemId === it.id).reduce((s, a) => s + Number(a.quantity), 0);
    if (got < it.quantity) add(it.skuSnapshot, named(it), "（待分裝）", it.quantity - got, it.orderId, grindOf(it.id, String(it.variantId)));
  }
  const list = [...rows.values()].sort((a, b) => (a.sku === b.sku ? (a.lot < b.lot ? -1 : 1) : a.sku < b.sku ? -1 : 1));
  const groundTotal = list.reduce((s, r) => s + r.ground, 0);
  const noted = orders.filter((o) => String(o.note ?? "").trim());
  return (
    <section className="print-page mx-auto max-w-[190mm] px-6 py-8 text-[13px]">
      <p className="print-mark">揀貨單</p>
      <Header title="揀貨單" sub={`${orders.length} 張訂單 · 列印時間 ${fmtDateTime(new Date())}`} />
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th + " w-8"}>✓</th>
            <th className={th}>品項編號</th>
            <th className={th}>品名</th>
            <th className={th}>批號</th>
            <th className={th + " text-right"}>數量</th>
            <th className={th}>訂單</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={`${r.sku}|${r.lot}`}>
              <td className={td}>
                <Box />
              </td>
              <td className={tdNowrap + " font-mono text-xs"}>{r.sku}</td>
              <td className={td + " [word-break:keep-all]"}>
                {r.name}
                {(r.none > 0 || r.ground > 0) && (
                  <div className="mt-0.5">
                    {r.none > 0 && <div>不磨 {r.none} 包</div>}
                    {r.ground > 0 && <div className="font-bold">代磨 {r.ground} 包</div>}
                  </div>
                )}
              </td>
              <td className={tdNowrap + " font-mono text-xs"}>{r.lot}</td>
              <td className={tdNowrap + " text-right text-base font-semibold"}>{r.qty}</td>
              <td className={td + " text-xs"}>{[...r.orders].map(([n, q]) => `${n}×${q}`).join("、")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm">合計 {list.reduce((s, r) => s + r.qty, 0)} 件（套組已展開為組件）</p>
      <p className="mt-1 text-sm font-semibold">本單代磨合計 {groundTotal} 包</p>
      {noted.length > 0 && (
        <div className="mt-4 text-sm font-bold">
          <p>訂單備註</p>
          {noted.map((o) => (
            <p key={o.id} className="mt-1 whitespace-pre-line">
              {o.orderNo} {o.customerName}：{o.note}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

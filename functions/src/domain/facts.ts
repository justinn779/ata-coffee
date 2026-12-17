import type { Firestore } from "firebase-admin/firestore";
import { D } from "../../../src/lib/decimal";
import type { ExportOrder } from "../../../src/lib/order-export";
import { C } from "../types";
import { byIn, type Row } from "./read";

export interface OrderFact extends ExportOrder {
  returnedCost: string;
}

function num(v: unknown): string {
  return D(v as string | number | null | undefined).toString();
}

/** 依出貨訂單組出與報表、匯出共用的訂單事實。物流成本只看配送成本紀錄。 */
export async function orderFacts(db: Firestore, orders: Row[]): Promise<OrderFact[]> {
  const ids = orders.map((o) => o.id);
  if (!ids.length) return [];
  const [items, allocs, payments, costs, returns] = await Promise.all([
    byIn(db, C.orderItems, "orderId", ids),
    byIn(db, C.allocations, "orderId", ids),
    byIn(db, C.payments, "orderId", ids),
    byIn(db, C.costs, "orderId", ids),
    byIn(db, C.returns, "orderId", ids),
  ]);
  return orders.map((o) => {
    const shipment = (o.shipment ?? null) as Record<string, unknown> | null;
    const lines = items
      .filter((it) => it.orderId === o.id)
      .sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")) || String(a.skuSnapshot).localeCompare(String(b.skuSnapshot)));
    let product = D(0);
    let returned = D(0);
    for (const a of allocs) {
      if (a.orderId === o.id && a.status === "SHIPPED") product = product.add(D(a.quantity as string).mul(a.unitCost as string));
    }
    for (const r of returns) {
      if (r.orderId !== o.id) continue;
      for (const it of (r.items as Array<Record<string, string>> | undefined) ?? []) {
        if (it.disposition === "RESTOCK") {
          const part = D(it.quantity).mul(it.unitCost);
          returned = returned.add(part);
          product = product.sub(part);
        }
      }
    }
    const refunds = payments.filter((p) => p.orderId === o.id && p.type === "REFUND").reduce((t, p) => t.add(p.amount as string), D(0));
    const shipEntries = costs.filter((c) => c.orderId === o.id && c.category === "SHIPPING");
    const shippingCost = shipEntries.reduce((t, c) => t.add(c.amount as string), D(0));
    return {
      id: o.id,
      orderNo: String(o.orderNo ?? ""),
      orderedAt: String(o.orderedAt ?? ""),
      paymentInfoSentAt: (o.paymentInfoSentAt as string | null) ?? null,
      customerName: (o.customerName as string | null) ?? "",
      customerPhone: (o.customerPhone as string | null) ?? "",
      instagram: (o.instagram as string | null) ?? null,
      channel: (o.channel as string | null) ?? null,
      taxMode: (o.taxMode as string | null) ?? "NONE",
      taxRate: num(o.taxRate),
      subtotal: num(o.subtotal),
      shippingFee: num(o.shippingFee),
      orderDiscount: num(o.orderDiscount),
      total: num(o.total),
      paymentStatus: (o.paymentStatus as string | null) ?? null,
      remittanceLast5: (o.remittanceLast5 as string | null) ?? "",
      remittanceDate: (o.remittanceDate as string | null) ?? "",
      paidAt: (o.paidAt as string | null) ?? null,
      shippedAt: (o.shippedAt as string | null) ?? (shipment?.shippedAt as string | null) ?? null,
      shippedOn: (shipment?.shippedOn as string | null) ?? null,
      trackingNo: (shipment?.trackingNo as string | null) ?? "",
      pickupStoreNo: (o.pickupStoreNo as string | null) ?? "",
      items: lines.map((it) => ({
        sku: String(it.skuSnapshot ?? ""),
        name: String(it.nameSnapshot ?? ""),
        grind: (it.grind as string | null) ?? null,
        quantity: it.quantity as number,
        unitPrice: num(it.unitPriceSnapshot),
        discount: num(it.discount),
        lineTotal: num(it.lineTotal),
        taxAmount: num(it.taxAmount),
      })),
      refunds: refunds.toString(),
      productCost: product.toString(),
      shippingCost: shippingCost.toString(),
      hasShippingCost: shipEntries.length > 0,
      returnedCost: returned.toString(),
    };
  });
}

/**
 * 管理會計報表（非稅務申報系統）。營收於出貨時認列，採訂單快照。
 *  商品銷售淨額 = Σ 明細小計（含稅價時扣除內含稅額）
 *  商品成本 = Σ 已出貨分配 數量 × 批次單位成本 − 這些訂單的退貨重新入庫成本
 *  商品毛利 = 商品淨額 − 滿額折抵（未稅）− 退款（未稅）− 商品成本
 *  毛利率 = 商品毛利 ÷（商品淨額 − 滿額折抵 − 退款）
 *  訂單貢獻利益 = 商品毛利 + 運費收入（未稅）− 訂單直接成本（折抵不重複扣）
 *  含運毛利只加總免運單：商品毛利 − 配送成本
 */
import type { Firestore } from "firebase-admin/firestore";
import { D, Decimal } from "../../../src/lib/decimal";
import { marginOf } from "../../../src/lib/order-export";
import { monthRangeTaipei } from "../../../src/lib/time";
import { C } from "../types";
import { orderFacts } from "./facts";
import { q, byIn } from "./read";

const s = (v: Decimal) => v.toDecimalPlaces(2).toString();

export interface MissingShippingOrder {
  id: string;
  orderNo: string;
  customerName: string;
  shippedOn: string;
}

export async function monthlyReport(db: Firestore, month: string) {
  const { start, end } = monthRangeTaipei(month);
  const orders = await q(db, C.orders, "shippedAt", start.toISOString(), end.toISOString());
  const facts = await orderFacts(db, orders);
  let netSales = D(0), tax = D(0), itemDiscounts = D(0), orderDiscount = D(0), shippingIncome = D(0), refunds = D(0), cogs = D(0), returnedCost = D(0), grossProfit = D(0), base = D(0), shippingInclusive = D(0);
  let freeShipCount = 0;
  const missingShipping: MissingShippingOrder[] = [];
  for (const fact of facts) {
    const margin = marginOf(fact);
    netSales = netSales.add(margin.netSales);
    orderDiscount = orderDiscount.add(margin.orderDiscount);
    shippingIncome = shippingIncome.add(margin.shippingIncome);
    refunds = refunds.add(margin.refunds);
    cogs = cogs.add(margin.productCost);
    returnedCost = returnedCost.add(fact.returnedCost);
    grossProfit = grossProfit.add(margin.grossProfit);
    base = base.add(D(margin.netSales).sub(margin.orderDiscount).sub(margin.refunds));
    if (margin.shippingInclusiveProfit != null) {
      shippingInclusive = shippingInclusive.add(margin.shippingInclusiveProfit);
      freeShipCount += 1;
    }
    for (const it of fact.items) {
      tax = tax.add(it.taxAmount ?? 0);
      itemDiscounts = itemDiscounts.add(it.discount);
    }
    if (!fact.hasShippingCost) {
      missingShipping.push({
        id: fact.id,
        orderNo: fact.orderNo,
        customerName: fact.customerName ?? "",
        shippedOn: fact.shippedOn || (fact.shippedAt ? String(fact.shippedAt).slice(0, 10) : ""),
      });
    }
  }
  missingShipping.sort((a, b) => a.shippedOn.localeCompare(b.shippedOn) || a.orderNo.localeCompare(b.orderNo));
  const [y, m] = month.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const costs = await q(db, C.costs, "occurredOn", `${month}-01`, `${nextMonth}-01`);
  const orderDirectCosts = costs.filter((c) => c.target === "SALES_ORDER").reduce((t, c) => t.add(c.amount as string), D(0));
  const operatingExpenses = costs.filter((c) => c.target === "PERIOD").reduce((t, c) => t.add(c.amount as string), D(0));
  const estimatedCostShare = costs.filter((c) => c.isEstimate).reduce((t, c) => t.add(c.amount as string), D(0));
  const contribution = grossProfit.add(shippingIncome).sub(orderDirectCosts);
  const grossMarginPct = base.gt(0) ? grossProfit.div(base).mul(100).toDecimalPlaces(1).toString() : null;
  return {
    month,
    orderCount: orders.length,
    netSales: s(netSales),
    taxCollected: s(tax),
    discounts: s(itemDiscounts),
    orderDiscount: s(orderDiscount),
    shippingIncome: s(shippingIncome),
    refunds: s(refunds),
    cogs: s(cogs),
    returnedCost: s(returnedCost),
    grossProfit: s(grossProfit),
    grossMarginPct,
    belowFloor: grossMarginPct != null && D(grossMarginPct).lt(55),
    shippingInclusiveProfit: freeShipCount ? s(shippingInclusive) : null,
    orderDirectCosts: s(orderDirectCosts),
    contribution: s(contribution),
    operatingExpenses: s(operatingExpenses),
    netOperatingProfit: s(contribution.sub(operatingExpenses)),
    estimatedCostShare: s(estimatedCostShare),
    missingShippingCount: missingShipping.length,
    missingShipping,
  };
}
export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;

export async function skuPerformance(db: Firestore, month: string) {
  const { start, end } = monthRangeTaipei(month);
  const orders = await q(db, C.orders, "shippedAt", start.toISOString(), end.toISOString());
  const ids = orders.map((o) => o.id);
  if (!ids.length) return [];
  const [items, allocs] = await Promise.all([byIn(db, C.orderItems, "orderId", ids), byIn(db, C.allocations, "orderId", ids)]);
  const taxMode = new Map(orders.map((o) => [o.id, o.taxMode as string]));
  const map = new Map<string, { sku: string; name: string; qty: number; revenue: Decimal; cogs: Decimal }>();
  for (const it of items) {
    const row = map.get(it.skuSnapshot as string) ?? { sku: it.skuSnapshot as string, name: it.nameSnapshot as string, qty: 0, revenue: D(0), cogs: D(0) };
    row.qty += it.quantity as number;
    row.revenue = row.revenue.add(taxMode.get(it.orderId as string) === "INCLUSIVE" ? D(it.lineTotal as string).sub(it.taxAmount as string) : (it.lineTotal as string));
    row.cogs = row.cogs.add(allocs.filter((a) => a.orderItemId === it.id && a.status === "SHIPPED").reduce((t, a) => t.add(D(a.quantity as string).mul(a.unitCost as string)), D(0)));
    map.set(row.sku, row);
  }
  return [...map.values()]
    .sort((a, b) => b.revenue.cmp(a.revenue))
    .map((r) => ({ sku: r.sku, name: r.name, qty: r.qty, revenue: s(r.revenue), cogs: s(r.cogs), margin: s(r.revenue.sub(r.cogs)), marginPct: r.revenue.gt(0) ? r.revenue.sub(r.cogs).div(r.revenue).mul(100).toDecimalPlaces(1).toString() : null }));
}

export async function lossStats(db: Firestore, month: string) {
  const { start, end } = monthRangeTaipei(month);
  const roasts = await q(db, C.roastBatches, "roastedAt", start.toISOString(), end.toISOString());
  const complete = roasts.filter((r) => r.greenWeightG != null && r.greenWeightG !== "" && r.roastedWeightG != null && r.roastedWeightG !== "");
  const excludedCount = roasts.length - complete.length;
  const green = complete.reduce((t, r) => t.add(r.greenWeightG as string), D(0));
  const roasted = complete.reduce((t, r) => t.add(r.roastedWeightG as string), D(0));
  const txs = (await q(db, C.txs, "occurredAt", start.toISOString(), end.toISOString())).filter((t) => t.unit === "G");
  const sum = (type: string) => txs.filter((t) => t.type === type).reduce((a, t) => a.add(t.quantity as string), D(0)).abs().toString();
  return {
    roastCount: roasts.length,
    greenIn: green.toString(),
    roastedOut: roasted.toString(),
    avgWeightLossPct: green.gt(0) ? green.sub(roasted).div(green).mul(100).toDecimalPlaces(2).toString() : null,
    excludedCount,
    packagingLossG: sum("PACKAGING_LOSS"),
    scrapG: sum("SCRAP"),
    cuppingG: sum("CUPPING_USE"),
    tastingG: sum("TASTING_USE"),
    sampleG: sum("SAMPLE_GIFT"),
  };
}

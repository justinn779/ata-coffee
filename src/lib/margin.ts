/**
 * 商品毛利（管理用，非正式稅務申報）。
 * 商品毛利＝商品淨額 − 滿額折抵 − 退款 − 商品成本（不含運費）。
 * 含稅時，折抵、運費收入、退款先除以（1＋該筆訂單稅率）換成未稅；外加稅、不計稅維持原金額。
 * 毛利率＝商品毛利 ÷（商品淨額 − 滿額折抵 − 退款）。
 * 折抵放進商品毛利後，訂單利潤不再扣一次。
 */
import { D, fmtPct, money, type Num } from "./decimal";

export const GROSS_MARGIN_FLOOR_PCT = 55;
export const MARGIN_FLOOR_LABEL = "低於 55% 底線";

/** 負毛利寫成「虧損」，避免只看到一個負的百分比。 */
export function marginRateText(pct: string | null | undefined): string {
  if (pct == null || pct === "") return "毛利率 —";
  const n = D(pct);
  if (n.isNegative()) return `虧損 ${fmtPct(n.abs())}`;
  return `毛利率 ${fmtPct(pct)}`;
}

export function toPreTax(amount: Num, taxMode: string | null | undefined, taxRate: Num): ReturnType<typeof D> {
  const v = D(amount);
  if (taxMode === "INCLUSIVE") return v.div(D(taxRate).add(1));
  return v;
}

/** 與訂單計價相同：含稅時先把內含稅四捨五入到分，再從售價扣掉。 */
export function lineNet(lineTotal: Num, taxMode: string | null | undefined, taxRate: Num): ReturnType<typeof D> {
  const line = D(lineTotal);
  if (taxMode !== "INCLUSIVE") return line;
  const tax = money(line.sub(line.div(D(taxRate).add(1))));
  return line.sub(tax);
}

export interface MarginInput {
  taxMode: string | null | undefined;
  taxRate: Num;
  /** 商品淨額，已經是未稅 */
  netSales: Num;
  /** 滿額折抵（訂單上的原金額） */
  orderDiscount: Num;
  /** 向顧客收的運費（原金額） */
  shippingFee: Num;
  /** 退款（原金額，正數） */
  refunds: Num;
  /** 商品成本，不含運費 */
  productCost: Num;
  /** 成本紀錄的配送成本。只有免運單用來算含運毛利。 */
  shippingCost?: Num;
  /** 訂單直接成本合計（含配送）。算訂單利潤時整筆扣除。 */
  directCosts?: Num;
}

export interface MarginResult {
  netSales: string;
  orderDiscount: string;
  shippingIncome: string;
  refunds: string;
  productCost: string;
  grossProfit: string;
  /** 分母 ≤ 0 時沒有毛利率 */
  grossMarginPct: string | null;
  belowFloor: boolean;
  /** 只算免運單；有向顧客收運費則為 null */
  shippingInclusiveProfit: string | null;
  contribution: string;
}

const fixed = (v: Num) => money(v).toFixed(2);

export function orderMargin(input: MarginInput): MarginResult {
  const netSales = money(input.netSales);
  const orderDiscount = money(toPreTax(input.orderDiscount, input.taxMode, input.taxRate));
  const shippingIncome = money(toPreTax(input.shippingFee, input.taxMode, input.taxRate));
  const refunds = money(toPreTax(input.refunds, input.taxMode, input.taxRate));
  const productCost = money(input.productCost);
  const shippingCost = money(input.shippingCost ?? 0);
  const directCosts = money(input.directCosts ?? 0);
  const grossProfit = money(netSales.sub(orderDiscount).sub(refunds).sub(productCost));
  const base = money(netSales.sub(orderDiscount).sub(refunds));
  const grossMarginPct = base.gt(0) ? grossProfit.div(base).mul(100).toDecimalPlaces(1).toString() : null;
  const freeShipping = money(input.shippingFee).eq(0);
  return {
    netSales: fixed(netSales),
    orderDiscount: fixed(orderDiscount),
    shippingIncome: fixed(shippingIncome),
    refunds: fixed(refunds),
    productCost: fixed(productCost),
    grossProfit: fixed(grossProfit),
    grossMarginPct,
    belowFloor: grossMarginPct != null && D(grossMarginPct).lt(GROSS_MARGIN_FLOOR_PCT),
    shippingInclusiveProfit: freeShipping ? fixed(grossProfit.sub(shippingCost)) : null,
    contribution: fixed(grossProfit.add(shippingIncome).sub(directCosts)),
  };
}

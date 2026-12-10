"use client";

import { useEffect } from "react";
import { fmtMoney } from "@/lib/decimal";
import {
  amountHint,
  amountLockOf,
  checkAmountInputs,
  checkDecimalAmounts,
  previewMerchandise,
  quoteOrderAmounts,
  restoreAutomatic,
  ruleDifferenceLine,
  wholeNumber,
  type PreviewLine,
} from "@/lib/order-amounts";
import type { FormApi } from "./entity-form";

const inputCls =
  "h-10 w-full rounded-lg border border-border bg-bg px-3 text-right text-sm tabular-nums text-fg aria-[invalid=true]:border-danger";
const figureCls = "flex h-10 items-center justify-end pr-[13px] text-right text-sm tabular-nums";

type ItemRow = { variantId?: string; quantity?: string; discount?: string };

function linesOf(items: unknown, prices: Record<string, string>): PreviewLine[] {
  if (!Array.isArray(items)) return [];
  return (items as ItemRow[])
    .filter((it) => it?.variantId && prices[it.variantId] != null)
    .map((it) => ({ key: String(it.variantId), unitPrice: prices[String(it.variantId)], quantity: it.quantity, discount: it.discount }));
}

export function orderAmountIssues(values: Record<string, unknown>, prices: Record<string, string>, tax: { mode?: string | null; rate?: string | number | null }): Record<string, string> {
  const priced = previewMerchandise(linesOf(values.items, prices), tax);
  const quote = quoteOrderAmounts(priced.subtotal);
  const legacy = values.amountMode !== "auto" && values.amountMode !== "manual";
  const checked = values.amountMode === "auto" ? checkAmountInputs(priced.subtotal, quote.shippingFee, quote.orderDiscount, priced.taxExtra) : legacy ? checkDecimalAmounts(priced.subtotal, values.shippingFee, values.orderDiscount, priced.taxExtra) : checkAmountInputs(priced.subtotal, values.shippingFee, values.orderDiscount, priced.taxExtra);
  const out: Record<string, string> = {};
  if (checked.issues.shippingFee) out.shippingFee = checked.issues.shippingFee;
  if (checked.issues.orderDiscount) out.orderDiscount = checked.issues.orderDiscount;
  else if (checked.issues.total) out.total = checked.issues.total;
  return out;
}

/** 訂單金額四行：小計、運費、折抵、應付總額。自動規則、手動鎖定、上線前訂單都在這裡。 */
export function OrderAmountFields({ api, prices, tax }: { api: FormApi; prices: Record<string, string>; tax: { mode?: string | null; rate?: string | number | null } }) {
  const { register, watch, setValue, getValues } = api;
  const items = watch("items");
  const mode = watch("amountMode");
  const shippingRaw = watch("shippingFee");
  const discountRaw = watch("orderDiscount");
  // watch("items") 會改同一個陣列，不能用 useMemo 盯參考。
  const priced = previewMerchandise(linesOf(items, prices), tax);
  const subtotalKey = priced.subtotal.toFixed(2);
  const lock = amountLockOf(mode);

  useEffect(() => {
    if (getValues("amountMode") !== "auto") return;
    const q = quoteOrderAmounts(subtotalKey);
    if (String(getValues("shippingFee") ?? "") !== String(q.shippingFee)) setValue("shippingFee", String(q.shippingFee), { shouldDirty: false });
    if (String(getValues("orderDiscount") ?? "") !== String(q.orderDiscount)) setValue("orderDiscount", String(q.orderDiscount), { shouldDirty: false });
  }, [subtotalKey, mode, getValues, setValue]);

  const checked = lock === "legacy" ? checkDecimalAmounts(priced.subtotal, shippingRaw, discountRaw, priced.taxExtra) : checkAmountInputs(priced.subtotal, shippingRaw, discountRaw, priced.taxExtra);
  const hasIssue = !!(checked.issues.shippingFee || checked.issues.orderDiscount || checked.issues.total);
  const quote = quoteOrderAmounts(priced.subtotal);
  const shipN = wholeNumber(shippingRaw);
  const discN = wholeNumber(discountRaw);
  const differs = lock !== "auto" && (shipN == null || discN == null || shipN !== quote.shippingFee || discN !== quote.orderDiscount);
  const shipReg = register("shippingFee");
  const discountReg = register("orderDiscount");
  const lockManual = () => {
    if (getValues("amountMode") !== "manual") setValue("amountMode", "manual", { shouldDirty: true });
  };
  const restore = () => {
    const next = restoreAutomatic(priced.subtotal);
    setValue("amountMode", next.lock, { shouldDirty: true });
    setValue("shippingFee", String(next.shippingFee), { shouldDirty: true });
    setValue("orderDiscount", String(next.orderDiscount), { shouldDirty: true });
  };

  return (
    <div data-testid="order-amounts" data-subtotal={priced.subtotal.toFixed(0)} className="mt-4 w-full sm:ml-auto sm:max-w-sm">
      <input type="hidden" {...register("amountMode")} />
      <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] items-start gap-x-3 gap-y-2">
        <span className="pt-2 text-sm">商品小計</span>
        <span className={figureCls}>{fmtMoney(priced.subtotal)}</span>

        <label htmlFor="f-shippingFee" className="pt-2 text-sm">
          運費
        </label>
        <div>
          <input
            {...shipReg}
            id="f-shippingFee"
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={!!checked.issues.shippingFee}
            aria-describedby={checked.issues.shippingFee ? "f-shippingFee-err" : undefined}
            className={inputCls}
            onChange={(e) => {
              void shipReg.onChange(e);
              lockManual();
            }}
          />
        </div>
        {checked.issues.shippingFee && (
          <p id="f-shippingFee-err" className="col-span-2 text-right text-xs text-danger whitespace-nowrap">
            {checked.issues.shippingFee}
          </p>
        )}

        <label htmlFor="f-orderDiscount" className="pt-2 text-sm">
          折抵
        </label>
        <div>
          <input
            {...discountReg}
            id="f-orderDiscount"
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={!!checked.issues.orderDiscount}
            aria-describedby={checked.issues.orderDiscount ? "f-orderDiscount-err" : undefined}
            className={inputCls}
            onChange={(e) => {
              void discountReg.onChange(e);
              lockManual();
            }}
          />
        </div>
        {checked.issues.orderDiscount && (
          <p id="f-orderDiscount-err" className="col-span-2 text-right text-xs text-danger whitespace-nowrap">
            {checked.issues.orderDiscount}
          </p>
        )}

        <span className="pt-2 text-sm font-medium">應付總額</span>
        <div>
          <span className={`${figureCls} font-semibold`}>{hasIssue || checked.payable == null ? "—" : fmtMoney(checked.payable)}</span>
        </div>
        {!checked.issues.orderDiscount && checked.issues.total && (
          <p className="col-span-2 text-right text-xs text-danger whitespace-nowrap">{checked.issues.total}</p>
        )}
      </div>

      <p className="mt-3 text-sm text-muted">{amountHint(priced.subtotal)}</p>
      {differs && <p className="mt-1 text-sm text-muted">{ruleDifferenceLine(priced.subtotal)}</p>}

      {lock !== "auto" && (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
          <span className="text-xs text-muted">{lock === "manual" ? "已手動調整" : "上線前訂單，金額不會自動更改"}</span>
          <button type="button" onClick={restore} className="inline-flex h-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium">
            恢復自動
          </button>
        </div>
      )}
    </div>
  );
}

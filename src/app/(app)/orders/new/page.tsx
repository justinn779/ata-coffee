"use client";

import { useMemo, useState } from "react";
import { useWatch, type Control } from "react-hook-form";
import { opAction } from "@/lib/api";
import { useCol, useDocument } from "@/lib/data";
import { Guard, useQS, useVariantOptions } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { EntityForm, type FormApi } from "@/components/entity-form";
import { OrderAmountFields, orderAmountIssues } from "@/components/order-amounts";
import { Notice, PageHeader } from "@/components/ui";
import { instagramKey } from "@/lib/instagram";
import { GRIND_HINT } from "@/lib/grind";
import { ORDER_CHANNEL, opts } from "@/lib/labels";
import { moneyFieldValue, quoteOrderAmounts } from "@/lib/order-amounts";
import { islandStoreWarning } from "@/lib/island-store";
import { DELIVERY_METHOD } from "@/lib/shipping";

const s = (v: unknown) => (v == null ? "" : String(v));

/** 新增訂單；帶 ?edit=<id> 時為出貨前修改（限尚未確認入帳） */
export default function NewOrderPage() {
  const { admin } = useAuth();
  const canWrite = admin?.role !== "VIEWER";
  const customer = useQS("customer");
  const editId = useQS("edit");
  const variants = useVariantOptions({ activeOnly: !editId, nameFirst: true, includeBundles: true });
  const variantRows = useCol("variants");
  const customers = useCol("customers", [], "name", false);
  const tax = useDocument("settings", "tax");
  const cur = useDocument("orders", editId);
  const curItems = useCol(editId ? "orderItems" : null, [["orderId", editId]]);
  const [idem] = useState(() => crypto.randomUUID());
  const mode = tax.data?.mode ?? "INCLUSIVE";
  const customerLookup = useMemo(() => Object.fromEntries(customers.data.map((c) => [c.id, { instagram: s(c.instagram) }])), [customers.data]);
  const igCustomers = useMemo(() => customers.data.map((c) => ({ id: c.id, name: s(c.name), instagram: s(c.instagram), phone: s(c.phone), email: s(c.email), address: s(c.address) })), [customers.data]);
  const grindable = useMemo(() => {
    const ids = new Set<string>();
    for (const v of variantRows.data) if (v.grindable) ids.add(v.id);
    return ids;
  }, [variantRows.data]);
  const prices = useMemo(() => {
    const map: Record<string, string> = {};
    for (const v of variantRows.data) map[v.id] = s(v.salePrice);
    for (const it of curItems.data) if (it.unitPriceSnapshot != null) map[String(it.variantId)] = s(it.unitPriceSnapshot);
    return map;
  }, [variantRows.data, curItems.data]);
  const taxInfo = useMemo(() => ({ mode: s(tax.data?.mode ?? "INCLUSIVE"), rate: s(tax.data?.rate ?? "0.05") }), [tax.data]);
  const opened = quoteOrderAmounts(0);
  return (
    <Guard loading={!!editId && (cur.loading || curItems.loading)} error={cur.error ?? curItems.error} missing={!!editId && !cur.data}>
      {() => {
        const x = cur.data;
        // 已出貨的品項請用退貨處理；已付款、已取消仍可修改（儲存時會先提醒）
        const editable = x && ["PENDING", "AWAITING_PACKAGING", "READY_TO_SHIP", "CANCELLED"].includes(x.fulfillmentStatus);
        if (!canWrite) return <Notice>你的角色只能查看，無法建立或修改訂單。</Notice>;
        if (x && !editable) return <Notice tone="warning">此訂單已出貨，品項與數量請用「辦理退貨」處理；顧客與收件資料可在訂單頁按「修改資訊」。</Notice>;
        const defaults = x
          ? {
              customerId: s(x.customerId),
              customerName: s(x.customerName),
              customerPhone: s(x.customerPhone),
              customerEmail: s(x.customerEmail),
              instagram: instagramKey(s(x.instagram)) ?? "",
              channel: s(x.channel) || "MANUAL",
              shippingAddress: s(x.shippingAddress),
              expectedShipOn: s(x.expectedShipOn),
              pickupStoreName: s(x.pickupStoreName),
              pickupStoreNo: s(x.pickupStoreNo),
              shippingFee: moneyFieldValue(x.shippingFee),
              orderDiscount: moneyFieldValue(x.orderDiscount ?? 0),
              amountMode: x.amountMode === "auto" || x.amountMode === "manual" ? s(x.amountMode) : "",
              note: s(x.note),
              items: curItems.data.map((it) => ({ variantId: it.variantId, quantity: s(it.quantity), discount: Number(it.discount) ? s(it.discount) : "", grind: it.grind === "GROUND" ? "GROUND" : "NONE" })),
            }
          : { customerId: customer ?? "", items: [{ variantId: "", quantity: "1", discount: "", grind: "NONE" }], shippingFee: String(opened.shippingFee), orderDiscount: String(opened.orderDiscount), amountMode: "auto", channel: "INSTAGRAM", idempotencyKey: idem };
        return (
          <>
            <PageHeader
              title={x ? `修改訂單 ${x.orderNo}` : "新增訂單"}
              description={`價格與成本由系統讀取（不接受前端價格）；稅務方式：${mode === "INCLUSIVE" ? "售價含稅" : mode === "EXCLUSIVE" ? "售價外加稅" : "不計稅"}（稅率 ${Number(tax.data?.rate ?? 0.05) * 100}%）`}
              back={x ? { href: `/orders/view/?id=${x.id}`, label: `訂單 ${x.orderNo}` } : { href: "/orders/", label: "訂單管理" }}
            />
            <div className="mb-4">
              {x ? (
                <Notice>
                  儲存時會先釋放原本的庫存，再依新內容重新保留。
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[13px]">怎麼保留？</summary>
                    <p className="mt-1 text-[13px]">原有品項沿用下單時單價，新增品項使用目前售價。庫存不足或已收款時，會先提醒你確認。</p>
                  </details>
                </Notice>
              ) : (
                <Notice>
                  建立時會依效期先保留現貨。庫存不夠會先提醒，確認後仍可建立。
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[13px]">現貨不夠時？</summary>
                    <p className="mt-1 text-[13px]">可接單後分裝的品項，會自動建立分裝單。缺的件數補貨後，再按修改重新保留。</p>
                  </details>
                </Notice>
              )}
            </div>
            <EntityForm
              key={`${variants.length}-${customers.data.length}-${x?.id ?? ""}-${curItems.data.length}`}
              draftKey={x ? undefined : "order-new"}
              submitLabel={x ? "儲存修改並重新保留庫存" : "建立訂單並保留庫存"}
              successMessage={x ? "訂單已修改" : "訂單已建立"}
              defaultValues={defaults}
              sections={[
                { key: "a", title: "顧客", description: "選擇既有顧客，或直接填寫名稱（留空則帶入顧客資料）" },
                { key: "b", title: "商品" },
                { key: "c", title: "配送與備註", description: `配送方式：${DELIVERY_METHOD}${x?.shippingMethod && x.shippingMethod !== DELIVERY_METHOD ? `。此訂單原紀錄「${x.shippingMethod}」會保留` : ""}` },
              ]}
              fields={[
                ...(x ? [] : [{ name: "idempotencyKey", label: "", type: "hidden" as const }]),
                { name: "customerId", label: "既有顧客", type: "select", options: customers.data.map((c) => ({ value: c.id, label: `${c.name}（${c.code}）` })), section: "a" },
                { name: "customerName", label: "顧客名稱", section: "a" },
                { name: "customerPhone", label: "電話", section: "a" },
                { name: "customerEmail", label: "Email", type: "email", section: "a" },
                { name: "channel", label: "通路", type: "select", required: true, options: opts(ORDER_CHANNEL), section: "a", wide: true },
                { name: "instagram", label: "Instagram 帳號", type: "ig", section: "a", wide: true, showWhen: { field: "channel", equals: "INSTAGRAM" }, hint: "選填，例如 @ata_coffee。選了顧客會自動帶入。" },
                { name: "items", label: "訂購品項", type: "array", section: "b", addLabel: "新增品項", newItem: { quantity: "1", grind: "NONE" }, itemFields: [{ name: "variantId", label: "商品品項", type: "select", required: true, full: true, lines: true, options: variants }, { name: "quantity", label: "數量", type: "number", required: true }, { name: "discount", label: "單品折扣", type: "number", unit: "TWD" }, { name: "grind", label: "研磨", type: "segment", full: true, options: [{ value: "NONE", label: "不磨" }, { value: "GROUND", label: "代磨" }], hint: GRIND_HINT, showIfRow: (row) => grindable.has(String(row.variantId ?? "")) }] },
                { name: "pickupStoreName", label: "取貨門市（選填）", section: "c", hint: "顧客還沒給門市可以先空白，出貨前再補。" },
                { name: "pickupStoreNo", label: "取貨門市店號（選填）", section: "c", hint: "選填。私訊通常只問店名。" },
                { name: "expectedShipOn", label: "預計出貨日（選填）", type: "date", section: "c", wide: true, hint: "預購商品請填大約出貨日" },
                { name: "note", label: "訂單備註", type: "textarea", wide: true, section: "c" },
              ]}
              igMode="order"
              igCustomers={igCustomers}
              customerLookup={customerLookup}
              extras={{
                a: (api) => <AddressFold api={api} />,
                b: (api) => <OrderAmountFields api={api} prices={prices} tax={taxInfo} />,
                c: (api) => <IslandHint control={api.control} />,
              }}
              validate={(values) => {
                const fieldErrors = orderAmountIssues(values, prices, taxInfo);
                return Object.keys(fieldErrors).length ? { fieldErrors, sectionKey: "b" } : null;
              }}
              action={(values) => {
                const items = Array.isArray(values.items)
                  ? (values.items as Array<Record<string, unknown>>).map((it) => ({
                      ...it,
                      grind: grindable.has(String(it.variantId ?? "")) ? (it.grind === "GROUND" ? "GROUND" : "NONE") : "NONE",
                    }))
                  : values.items;
                const run = x ? opAction("order.update", { orderId: x.id }, (d) => `/orders/view/?id=${d.id}`) : opAction("order.create", undefined, (d) => `/orders/view/?id=${d.id}`);
                return run({ ...values, items });
              }}
            />
          </>
        );
      }}
    </Guard>
  );
}

function AddressFold({ api }: { api: FormApi }) {
  return (
    <details className="rounded-lg border border-border bg-bg px-3 py-2 sm:col-span-2 lg:col-span-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm">收件地址（交貨便通常不用填）</summary>
      <input {...api.register("shippingAddress")} aria-label="收件地址" className="mb-2 h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm" />
    </details>
  );
}

function IslandHint({ control }: { control: Control<Record<string, unknown>> }) {
  const name = useWatch({ control, name: "pickupStoreName" });
  const text = islandStoreWarning(typeof name === "string" ? name : "");
  if (!text) return null;
  return (
    <p className="text-[13px] text-warning sm:col-span-2 lg:col-span-3" role="status">
      {text}
    </p>
  );
}

"use client";

import { fmtMoney } from "@/lib/decimal";
import { instagramDisplay } from "@/lib/instagram";
import { fmtTaipeiClock, fmtTaipeiYmd } from "@/lib/payment-deadline";
import { todayTaipei } from "@/lib/time";
import { opAction } from "@/lib/api";
import type { Row } from "@/lib/data";
import { ActionDialog } from "@/components/action-dialog";
import { A, Badge } from "@/components/ui";
import { ConfirmPaymentButton } from "./confirm-payment";

/** 待對帳。不用整列都是連結的表格，確認入帳才不會跳走。 */
export function ReconcileList({ rows, canWrite }: { rows: Row[]; canWrite: boolean }) {
  if (!rows.length) return <p className="rounded-[var(--radius-card)] border border-dashed border-border-strong px-6 py-12 text-center text-sm text-muted">目前沒有待對帳的訂單。顧客回報匯款後會出現在這裡。</p>;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted">
              {["訂單編號", "顧客", "IG", "應付金額", "後五碼", "匯款日期", "回報時間", "操作"].map((h) => (
                <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3"><A href={`/orders/view/?id=${x.id}`}>{x.orderNo}</A></td>
                <td className="px-4 py-3">{x.customerName}</td>
                <td className="px-4 py-3">{instagramDisplay(x.instagram) || "—"}</td>
                <td className="num px-4 py-3 font-medium">{fmtMoney(x.total)}</td>
                <td className="px-4 py-3"><Last5 order={x} canWrite={canWrite} /></td>
                <td className="px-4 py-3">{fmtTaipeiYmd(x.remittanceDate)}</td>
                <td className="px-4 py-3">{x.paymentReportedAt ? fmtTaipeiClock(String(x.paymentReportedAt)) : "—"}</td>
                <td className="px-4 py-3">{canWrite && <ConfirmPaymentButton order={x} label="確認入帳" size="sm" className="h-11" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((x) => (
          <li key={x.id} className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <A href={`/orders/view/?id=${x.id}`}>{x.orderNo}</A>
              <span className="num text-base font-semibold">{fmtMoney(x.total)}</span>
            </div>
            <p className="mt-1 text-sm text-muted">{x.customerName}{instagramDisplay(x.instagram) ? ` · ${instagramDisplay(x.instagram)}` : ""}</p>
            <p className="mt-3 font-mono text-2xl tracking-widest text-fg">{x.remittanceLast5 || "—"}</p>
            <Last5 order={x} canWrite={canWrite} compact />
            <p className="mt-2 text-sm">匯款日期：{fmtTaipeiYmd(x.remittanceDate)}</p>
            <p className="text-sm text-muted">回報時間：{x.paymentReportedAt ? fmtTaipeiClock(String(x.paymentReportedAt)) : "—"}</p>
            {canWrite && <div className="mt-3"><ConfirmPaymentButton order={x} label="確認入帳" className="h-11 w-full" /></div>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Last5({ order, canWrite, compact }: { order: Row; canWrite: boolean; compact?: boolean }) {
  if (order.remittanceLast5) return compact ? null : <span className="font-mono tracking-widest">{order.remittanceLast5}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge tone="warning">未提供後五碼</Badge>
      {canWrite && (
        <ActionDialog
          label="補登後五碼"
          variant="outline"
          className="h-11"
          title="補登匯款後五碼"
          description="只補登錄，不會確認入帳，也不會寄出訊息。"
          payload={{ orderId: order.id }}
          fields={[
            { name: "remittanceLast5", label: "匯款後五碼", type: "digits", maxLength: 5, required: true, requiredMessage: "請填寫 5 位數字的後五碼", hint: "須為 5 位數字，可含前導 0。例如 00123" },
            { name: "remittanceDate", label: "匯款日期", type: "date", defaultValue: order.remittanceDate || todayTaipei(), max: todayTaipei(), maxError: "匯款日期不可晚於今天" },
          ]}
          action={opAction("order.setRemittance")}
        />
      )}
    </span>
  );
}

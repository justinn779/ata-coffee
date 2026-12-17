"use client";

import { useId, useState } from "react";
import { downloadFromOp } from "@/lib/export-download";
import { EXPORT_BASIS_HINT, EXPORT_PRIVACY } from "@/lib/export-copy";
import { currentMonthTaipei, lastDayOfMonth } from "@/lib/time";
import { Button } from "@/components/ui";
import { ZhDateInput } from "@/components/zh-inputs";

export function ExportOrdersButton() {
  const titleId = useId();
  const month = currentMonthTaipei();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(`${month}-01`);
  const [to, setTo] = useState(lastDayOfMonth(month));
  const [basis, setBasis] = useState<"ordered" | "shipped">("ordered");
  const [kind, setKind] = useState<"orders" | "payments">("orders");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    const r = await downloadFromOp(kind === "orders" ? "export.orders" : "export.payments", { from, to, basis });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setOpen(false);
  }

  return (
    <>
      <Button type="button" variant="outline" className="h-11 min-h-11 sm:h-10" onClick={() => { setError(null); setOpen(true); }}>
        匯出
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="presentation" onMouseDown={() => !busy && setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex max-h-[100dvh] w-full flex-col rounded-t-[var(--radius-card)] border border-border bg-surface text-fg sm:max-w-md sm:rounded-[var(--radius-card)]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <h2 id={titleId} className="text-base font-semibold">匯出</h2>
              <div className="mt-4 grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">
                    開始日期
                    <ZhDateInput type="date" value={from} onChange={(e) => { setFrom(e.target.value); setError(null); }} className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm" />
                  </label>
                  <label className="text-sm">
                    結束日期
                    <ZhDateInput type="date" value={to} onChange={(e) => { setTo(e.target.value); setError(null); }} className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm" />
                  </label>
                </div>
                <fieldset className="grid gap-2">
                  <legend className="text-sm">日期基準</legend>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="basis" checked={basis === "ordered"} onChange={() => setBasis("ordered")} />
                    依下單日
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="basis" checked={basis === "shipped"} onChange={() => setBasis("shipped")} />
                    依出貨日
                  </label>
                  <p className="text-[13px] text-muted">{EXPORT_BASIS_HINT}</p>
                </fieldset>
                <fieldset className="grid gap-2">
                  <legend className="text-sm">類型</legend>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="kind" checked={kind === "orders"} onChange={() => setKind("orders")} />
                    訂單明細（一列一品項）
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="kind" checked={kind === "payments"} onChange={() => setKind("payments")} />
                    付款與退款紀錄
                  </label>
                </fieldset>
                <p className="text-[13px] text-muted">{EXPORT_PRIVACY}</p>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              </div>
            </div>
            <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2">
              <Button type="button" className="h-11 min-h-11 w-full sm:order-2" disabled={busy} onClick={() => void download()}>
                {busy ? "產生中…" : "下載 CSV"}
              </Button>
              <Button type="button" variant="outline" className="h-11 min-h-11 w-full sm:order-1" disabled={busy} onClick={() => setOpen(false)}>
                取消
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

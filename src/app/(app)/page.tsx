"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { TZDate } from "@date-fns/tz";
import { D, fmtMoney, fmtPct } from "@/lib/decimal";
import { paymentInfoBody } from "@/lib/reply";
import { missingTracking } from "@/lib/missing-tracking";
import { TZ, addDaysYmd, currentMonthTaipei, monthRangeTaipei } from "@/lib/time";
import { fmtTaipeiYmd } from "@/lib/payment-deadline";
import { QUEUE_ACTION, QUEUE_HREF, QUEUE_KEYS, QUEUE_LABEL, firstOpenQueue, greetingWord, todayQueues, type QueueKey } from "@/lib/today-queues";
import { useNow } from "@/lib/use-now";
import { useCol, useDocument, useOp, type Row } from "@/lib/data";
import { useQS } from "@/lib/page";
import { useAuth } from "@/components/auth";
import { OrderProgressView } from "@/components/order-progress";
import { EmptyAtiDone } from "@/components/empty-mascots/empty-ati-done";
import { A, LinkButton, Notice } from "@/components/ui";
import { ConfirmPaymentButton } from "./orders/confirm-payment";
import { PaymentCopyDialog } from "./orders/payment-copy-dialog";
import { ShipButton } from "./orders/ship-dialog";
import { loadLive } from "./roasting/live-draft";
import type { MonthlyReport } from "../../../functions/src/domain/reports";

const QUEUE_TONE: Record<QueueKey, string> = {
  collect: "text-warning",
  reconcile: "text-info",
  overdue: "text-danger",
  ship: "text-info",
  pack: "text-info",
};

export default function Dashboard() {
  const { admin } = useAuth();
  const role = admin?.role ?? "";
  const canWrite = role === "ADMIN" || role === "STAFF";
  const canSeeMoney = canWrite;
  const now = useNow();
  const asked = useQS("q");
  const month = currentMonthTaipei();
  const orders = useCol("orders", [], "orderedAt", false);
  const lots = useCol("invLots");
  const items = useCol("invItems");
  const inv = useDocument("settings", "inventory");
  const costs = useCol("costEntries");
  const pos = useCol("productionOrders", [["status", "PLANNED"]], "plannedDate", false);
  const watchReplies = role === "ADMIN" || role === "STAFF" || role === "VIEWER";
  const payment = useDocument("paymentInfo", canWrite ? "default" : null);
  const replies = useCol(watchReplies ? "replyTemplates" : null);
  const notify = useDocument("settings", role === "ADMIN" ? "notify" : null);
  const report = useOp<MonthlyReport>(canSeeMoney ? "report.monthly" : null, { month });
  const [picked, setPicked] = useState<string[]>([]);
  const [liveHomeLabel, setLiveHomeLabel] = useState("平板烘豆");
  useEffect(() => {
    const sync = () => setLiveHomeLabel(loadLive() ? "繼續上次紀錄" : "平板烘豆");
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const queues = todayQueues(orders.data, now);
  const todosPending = orders.loading && orders.data.length === 0;
  const active: QueueKey | null = QUEUE_KEYS.includes(asked as QueueKey) ? (asked as QueueKey) : firstOpenQueue(queues);
  const activeRows = active ? queues[active] : [];
  const allClear = QUEUE_KEYS.every((key) => queues[key].length === 0);
  const z = new TZDate(now, TZ);
  const name = admin?.name?.trim() || "ATA";

  const s = { lowGreenG: 3000, lowRoastedG: 500, lowFinishedPcs: 5, expiryWarnDays: 14, ...(inv.data ?? {}) };
  const avail = lots.data.filter((lot) => lot.status === "AVAILABLE");
  const defLow: Record<string, number> = { GREEN: s.lowGreenG, ROASTED: s.lowRoastedG, FINISHED: s.lowFinishedPcs, MATERIAL: 0 };
  const low = items.data.filter((item) => {
    const available = avail.filter((lot) => lot.itemId === item.id).reduce((sum, lot) => sum.add(D(lot.onHand).sub(lot.reserved)), D(0));
    const threshold = item.lowStockThreshold != null ? D(item.lowStockThreshold) : D(defLow[item.kind] ?? 0);
    return threshold.gt(0) && available.lt(threshold);
  });
  const warnBefore = addDaysYmd(new Date(now), Number(s.expiryWarnDays));
  const expiring = avail.filter((lot) => D(lot.onHand).gt(0) && lot.expiryDate && lot.expiryDate <= warnBefore);
  const range = monthRangeTaipei(month);
  const missingShipping = costs.error
    ? []
    : orders.data.filter((order) => {
        const shippedAt = order.shippedAt ? Date.parse(String(order.shippedAt)) : NaN;
        if (!(shippedAt >= range.start.getTime() && shippedAt < range.end.getTime())) return false;
        return !costs.data.some((cost) => cost.orderId === order.id && cost.category === "SHIPPING");
      });
  const missingCodes = orders.data.filter((order) => missingTracking(order));
  const reminders = [
    low.length ? { href: "/inventory/?low=1", text: `低庫存 ${low.length} 項` } : null,
    expiring.length ? { href: "/inventory/", text: `即將到期 ${expiring.length} 批` } : null,
    missingShipping.length ? { href: `/reports/?month=${month}`, text: `物流成本未登錄 ${missingShipping.length} 筆` } : null,
    missingCodes.length ? { href: "/orders/?tab=all&missing=1", text: `${missingCodes.length} 筆已出貨，交貨便編號未填` } : null,
  ].filter((item): item is { href: string; text: string } => !!item);

  const paymentMissing = canWrite && !payment.loading && !payment.error && !paymentInfoBody(payment.data);
  const notifyMissing = role === "ADMIN" && !notify.loading && !notify.error && !notify.data?.hasTelegramToken && !notify.data?.hasGmailPassword;
  const repliesMissing = watchReplies && !replies.loading && !replies.error && replies.data.length === 0;
  const packByOrder = new Map(pos.data.filter((row) => row.orderId).map((row) => [String(row.orderId), row.id]));

  return (
    <div className="min-w-0">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-serif text-[22px] leading-snug font-semibold text-fg">
            {greetingWord(z.getHours())}，{name} ☕
          </h1>
          <p className="mt-1 text-sm text-muted">{fmtTaipeiYmd(format(z, "yyyy-MM-dd"))}</p>
        </div>
        {canWrite && (
          <div className="flex w-full shrink-0 flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
            <LinkButton href="/roasting/live/" variant="outline" className="h-11 w-full whitespace-nowrap sm:w-auto">
              {liveHomeLabel}
            </LinkButton>
            <LinkButton href="/orders/new/" className="h-11 w-full sm:w-auto">
              ＋ 新增訂單
            </LinkButton>
          </div>
        )}
      </header>

      <section aria-label="待辦數字" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {QUEUE_KEYS.map((key) => {
          const count = queues[key].length;
          const selected = active === key;
          return (
            <Link key={key} href={`/?q=${key}`} aria-current={selected ? "true" : undefined} aria-busy={todosPending || undefined} className={`block min-w-0 rounded-[var(--radius-card)] border p-4 ${selected ? "border-primary bg-primary-soft/50" : "border-border bg-surface"} ${!todosPending && count === 0 ? "opacity-60" : ""}`}>
              <p className="text-sm text-muted">{QUEUE_LABEL[key]}</p>
              {todosPending ? (
                <p className="mt-2 text-sm text-muted">待辦載入中…</p>
              ) : (
                <p className={`num mt-2 text-[22px] font-semibold ${count === 0 ? "text-muted" : QUEUE_TONE[key]}`}>{count}</p>
              )}
              {!todosPending && count === 0 && <p className="mt-1 text-[13px] text-muted">都處理完了</p>}
            </Link>
          );
        })}
      </section>

      <section aria-label="待辦清單" className="mt-6 min-w-0">
        {orders.error ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border-strong px-6 py-10 text-center">
            <p className="text-sm text-fg">待辦暫時讀不到，請重新整理。</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-fg">
              重新整理
            </button>
          </div>
        ) : todosPending ? (
          <p className="text-sm text-muted" aria-busy="true">待辦載入中…</p>
        ) : allClear ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-border-strong px-6 py-12 text-center">
            <EmptyAtiDone />
            <p className="text-base text-fg">今天的待辦都完成了，喝杯咖啡吧 ☕</p>
          </div>
        ) : active && activeRows.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border-strong px-6 py-12 text-center">
            <p className="text-sm text-fg">這一類目前沒有要處理的訂單。</p>
          </div>
        ) : (
          <div className="min-w-0 rounded-[var(--radius-card)] border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold">{active ? QUEUE_LABEL[active] : "待辦"}</h2>
              {canWrite && active === "ship" && picked.length > 0 && (
                <LinkButton href={`/print/orders/?ids=${picked.join(",")}`} variant="outline" className="h-11">
                  列印勾選的 ({picked.length})
                </LinkButton>
              )}
            </div>
            <ul className="divide-y divide-border">
              {activeRows.slice(0, 10).map((order) => (
                <li key={order.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                  {canWrite && active === "ship" && (
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={picked.includes(order.id)}
                        onChange={(e) => setPicked((prev) => (e.target.checked ? [...prev, order.id] : prev.filter((id) => id !== order.id)))}
                        aria-label={`勾選 ${order.orderNo}`}
                      />
                    </label>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                      <A href={`/orders/view/?id=${order.id}`}>{order.orderNo}</A>
                      <span>{order.customerName}</span>
                      <span className="num">{fmtMoney(order.total)}</span>
                    </p>
                    <div className="mt-1">
                      <OrderProgressView order={order} now={now} />
                    </div>
                    {active === "ship" && order.note ? (
                      <p className="mt-1 truncate text-sm text-muted" title={String(order.note)}>
                        {order.note}
                      </p>
                    ) : null}
                  </div>
                  {canWrite && active && <QueueAction queue={active} order={order} packId={packByOrder.get(order.id)} />}
                </li>
              ))}
            </ul>
            {active && activeRows.length > 10 && (
              <p className="border-t border-border px-4 py-3 text-sm">
                <A href={QUEUE_HREF[active]}>看全部 {activeRows.length} 筆 ›</A>
              </p>
            )}
          </div>
        )}
      </section>

      {(reminders.length > 0 || paymentMissing || notifyMissing || repliesMissing) && (
        <section aria-label="提醒" className="mt-6 space-y-3">
          {reminders.length > 0 && (
            <p className="flex flex-wrap gap-x-3 gap-y-2 text-sm">
              {reminders.map((item) => (
                <A key={item.text} href={item.href}>
                  {item.text}
                </A>
              ))}
            </p>
          )}
          {paymentMissing && <Notice tone="warning">收款資訊還沒填，含 {"{{收款資訊}}"} 的範本暫時不能複製。<A href="/settings/?s=payment"> 前往填寫</A></Notice>}
          {notifyMissing && <Notice tone="warning">通知還沒設定，新訂單和匯款回報不會傳到手機。<A href="/settings/?s=notify"> 前往設定</A></Notice>}
          {repliesMissing && (
            <Notice tone="warning">
              {role === "ADMIN" ? <>還沒有回覆範本。<A href="/settings/?s=replies"> 新增範本</A></> : "還沒有回覆範本，請管理員建立。"}
            </Notice>
          )}
        </section>
      )}

      {canSeeMoney && (
        <section aria-label="本月摘要" className="mt-6 flex flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm">
            {report.data ? (
              <>
                本月：營收 {fmtMoney(report.data.netSales)} · 毛利 {fmtMoney(report.data.grossProfit)}（{report.data.grossMarginPct != null && D(report.data.grossMarginPct).isNegative() ? `虧損 ${fmtPct(D(report.data.grossMarginPct).abs())}` : fmtPct(report.data.grossMarginPct)}）
                {report.data.belowFloor && <span className="ml-2 font-medium text-danger">低於 55% 底線</span>}
              </>
            ) : report.error ? (
              "本月摘要暫時讀不到。"
            ) : (
              "本月摘要計算中…"
            )}
          </p>
          <LinkButton href={`/reports/?month=${month}`} variant="outline" className="h-11 w-full sm:w-auto">
            看報表
          </LinkButton>
        </section>
      )}

      {canWrite && (
        <section aria-label="常用" className="mt-6 flex flex-wrap gap-2">
          <LinkButton href="/orders/new/" variant="outline" className="h-11">＋訂單</LinkButton>
          <LinkButton href="/production/new/" variant="outline" className="h-11">＋分裝</LinkButton>
          <LinkButton href="/roasting/new/" variant="outline" className="h-11">＋烘豆</LinkButton>
        </section>
      )}
    </div>
  );
}

function QueueAction({ queue, order, packId }: { queue: QueueKey; order: Row; packId?: string }) {
  if (queue === "pack") {
    return (
      <LinkButton href={packId ? `/production/view/?id=${packId}` : "/production/"} variant="outline" className="h-11 w-full sm:w-auto">
        {QUEUE_ACTION.pack}
      </LinkButton>
    );
  }
  if (queue === "reconcile") return <ConfirmPaymentButton order={order} variant="outline" className="h-11 w-full sm:w-auto" />;
  if (queue === "ship") return <ShipButton order={order} variant="outline" className="h-11 w-full sm:w-auto" />;
  return <PaymentCopyDialog order={order} label={QUEUE_ACTION[queue]} preferCategory={queue === "overdue" ? "PAYMENT_REMINDER" : undefined} variant="outline" className="h-11 w-full sm:w-auto" />;
}

"use client";

import { useEffect, useState } from "react";
import { fmtGrams, fmtPct } from "@/lib/decimal";
import { fmtDateTime, fmtIsoDateTime, fmtSec } from "@/lib/time";
import { zhMonthLabel } from "@/lib/zh-date";
import { useCol } from "@/lib/data";
import { Guard } from "@/lib/page";
import { isPendingRoast, roastDisplayName } from "@/lib/roast-display";
import { DataTable } from "@/components/data-table";
import { DeleteButton } from "@/components/delete-button";
import { CRAFT_SWITCH_LINKS, PageLinks } from "@/components/page-links";
import { LinkButton, PageHeader } from "@/components/ui";
import { loadLive } from "./live-draft";

export default function RoastingPage() {
  const b = useCol("roastBatches", [], "roastedAt");
  const roasters = useCol("roasters");
  const curves = useCol("roastCurves");
  const last = b.data.find((x) => !isPendingRoast(x)) ?? b.data[0];
  const pending = b.data.filter(isPendingRoast);
  const [liveLabel, setLiveLabel] = useState("平板即時紀錄");
  const [onlyPending, setOnlyPending] = useState(false);
  useEffect(() => {
    const sync = () => setLiveLabel(loadLive() ? "繼續上次紀錄" : "平板即時紀錄");
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  const rows = (onlyPending ? pending : b.data).map((x) => ({
    id: x.id,
    href: `/roasting/view/?id=${x.id}`,
    search: [x.batchNo, roastDisplayName(x), x.greenLotCode, x.roastLevel, x.roasterName, x.note].join(" "),
    filters: { coffee: (x.coffeeId as string) ?? "", roaster: x.roasterId, month: fmtIsoDateTime(x.roastedAt).slice(0, 7), pending: isPendingRoast(x) ? "1" : "0" },
    sort: { no: x.batchNo, date: x.roastedAt, loss: x.weightLossPercent == null || x.weightLossPercent === "" ? null : Number(x.weightLossPercent), time: x.totalTimeSec, dtr: x.dtrPercent == null ? null : Number(x.dtrPercent) },
    cells: {
      no: x.batchNo,
      coffee: roastDisplayName(x),
      date: fmtDateTime(x.roastedAt),
      in: fmtGrams(x.greenWeightG),
      out: fmtGrams(x.roastedWeightG),
      loss: fmtPct(x.weightLossPercent),
      time: fmtSec(x.totalTimeSec),
      dtr: fmtPct(x.dtrPercent),
      level: x.roastLevel ?? "—",
      curve: curves.data.filter((c) => c.roastBatchId === x.id).length ? `${curves.data.filter((c) => c.roastBatchId === x.id).length} 條` : "—",
      actions: isPendingRoast(x) ? (
        <span className="flex flex-wrap gap-2" onClick={(e) => e.preventDefault()}>
          <LinkButton size="sm" href={`/roasting/new/?edit=${x.id}`}>
            補資料
          </LinkButton>
          <DeleteButton what="待補資料" name={x.batchNo} id={x.id} op="roast.delete" description="刪除這筆待補資料不會影響庫存。" />
        </span>
      ) : (
        "—"
      ),
    },
  }));
  return (
    <>
      <PageHeader
        title="烘豆紀錄"
        description="烘焙批次、時間事件與曲線；依豆款、日期、烘豆機篩選"
        actions={
          <>
            <LinkButton href="/roasting/compare/" variant="outline">
              曲線比較
            </LinkButton>
            {last && (
              <LinkButton href={`/roasting/new/?copy=${last.id}`} variant="secondary">
                複製上一批
              </LinkButton>
            )}
            <LinkButton href="/roasting/new/" variant="outline">
              ＋ 手動輸入一批
            </LinkButton>
            <LinkButton href="/roasting/live/">{liveLabel}</LinkButton>
          </>
        }
      />
      <PageLinks links={CRAFT_SWITCH_LINKS} afterSeparator={[{ href: "/settings/?s=roasters", label: "烘豆機" }]} />
      <Guard loading={b.loading} error={b.error}>
        {() => (
          <>
            <div className="mb-4">
              <button type="button" onClick={() => setOnlyPending((v) => !v)} className={`min-h-11 rounded-lg border px-4 text-sm ${onlyPending ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface"}`}>
                待補資料 {pending.length} 筆
              </button>
            </div>
            <DataTable
              columns={[
                { key: "no", label: "批次", sortable: true, nowrap: true },
                { key: "coffee", label: "咖啡豆", wrap: true },
                { key: "date", label: "烘焙時間", sortable: true, nowrap: true },
                { key: "in", label: "投入", align: "right", hideOnMobile: true, hideOnTablet: true },
                { key: "out", label: "產出", align: "right", hideOnMobile: true, hideOnTablet: true },
                { key: "loss", label: "失重率", align: "right", sortable: true },
                { key: "time", label: "總時間", align: "right", sortable: true },
                { key: "dtr", label: "DTR", align: "right", sortable: true },
                { key: "level", label: "程度", hideOnMobile: true, hideOnTablet: true },
                { key: "curve", label: "曲線", hideOnMobile: true, hideOnTablet: true },
                { key: "actions", label: "操作", wrap: true, nowrap: true },
              ]}
              filters={[
                { key: "coffee", label: "豆款", options: [...new Map(b.data.filter((x) => x.coffeeId).map((x) => [x.coffeeId, x.coffeeName])).entries()].map(([value, label]) => ({ value, label })) },
                { key: "roaster", label: "烘豆機", options: roasters.data.map((r) => ({ value: r.id, label: r.name })) },
                { key: "month", label: "月份", options: [...new Set(b.data.map((x) => fmtIsoDateTime(x.roastedAt).slice(0, 7)))].map((m) => ({ value: m, label: zhMonthLabel(m) })) },
              ]}
              rows={rows}
            />
          </>
        )}
      </Guard>
    </>
  );
}

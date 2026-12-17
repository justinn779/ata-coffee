import { fmtTaipeiMd } from "./payment-deadline";

export interface RoastHintBatch {
  roastedAt?: string | null;
  roastLevel?: string | null;
  batchNo?: string | null;
  [key: string]: unknown;
}

/** 咖啡豆明細：烘焙日期最新的一批。不新增烘焙度欄位。 */
export function latestRoastHint(batches: RoastHintBatch[], freshnessNote?: string | null): { roast: string; note: string } {
  const note = String(freshnessNote ?? "").trim() || "—";
  const dated = batches.filter((batch) => batch.roastedAt);
  if (!dated.length) return { roast: "尚無烘焙紀錄", note };
  const latest = [...dated].sort((a, b) => String(b.roastedAt).localeCompare(String(a.roastedAt)))[0];
  const level = String(latest.roastLevel ?? "").trim();
  if (!level) return { roast: "最近一批沒有填烘焙程度。", note };
  return { roast: `最近一批烘焙程度：${level}（${latest.batchNo}，${fmtTaipeiMd(latest.roastedAt)}）`, note };
}

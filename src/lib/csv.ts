"use client";

import { toCsv } from "./csv-core";

export { csvCell, hasLeadingZero, isNumericCell, toCsv, toCsvDocument } from "./csv-core";

/** 用戶端下載（UTF-8 BOM，Excel 可直接開啟） */
export function downloadCsv(name: string, rows: Array<Record<string, unknown>>) {
  downloadBlob(`ata-${name}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}.csv`, new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

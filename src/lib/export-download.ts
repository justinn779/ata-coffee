"use client";

import { downloadBlob } from "./csv";
import { callOp } from "./api";
import { presentExportError } from "./export-copy";

export async function downloadFromOp(op: string, input: unknown = {}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = await callOp<{ filename?: string; content?: string; mime?: string }>(op, input);
    if (!r.ok) return { ok: false, error: presentExportError(r.error) };
    const filename = r.data?.filename;
    const content = r.data?.content;
    if (!filename || content == null) return { ok: false, error: presentExportError("") };
    downloadBlob(filename, new Blob([content], { type: r.data?.mime || "text/csv;charset=utf-8" }));
    return { ok: true };
  } catch {
    return { ok: false, error: presentExportError("") };
  }
}

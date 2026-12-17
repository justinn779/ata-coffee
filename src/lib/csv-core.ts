/** CSV（UTF-8 BOM）。Excel 可直接開啟；文字不會變成公式；電話、後五碼、店號的前導 0 會留下。 */

const LEADING_ZERO_KEYS = new Set([
  "後五碼",
  "電話",
  "店號",
  "remittanceLast5",
  "customerPhone",
  "phone",
  "pickupStoreNo",
  "mobile",
]);

export function isNumericCell(s: string): boolean {
  return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s);
}

/** 純數字且有前導 0（電話、後五碼、店號）。 */
export function hasLeadingZero(s: string): boolean {
  return /^0\d+$/.test(s);
}

export function csvCell(v: unknown, key?: string): string {
  if (v == null) return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return String(v);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (s === "") return "";
  const forceText = (key != null && LEADING_ZERO_KEYS.has(key)) || hasLeadingZero(s);
  if (forceText && /^\d+$/.test(s)) return `"=""${s.replaceAll('"', '""')}"""`;
  if (isNumericCell(s)) return s;
  let text = s;
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsvDocument(headers: string[], rows: Array<Array<unknown>>, note?: string): string {
  const lines: string[] = [];
  if (note) lines.push(csvCell(note));
  lines.push(headers.map((h) => csvCell(h)).join(","));
  for (const row of rows) lines.push(headers.map((h, i) => csvCell(row[i], h)).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

export function toCsv(rows: Array<Record<string, unknown>>) {
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return toCsvDocument(
    head,
    rows.map((r) => head.map((k) => r[k])),
  );
}

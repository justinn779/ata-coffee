/** 欄位 aria-describedby：錯誤優先於提示，警示一律併入。 */
export function fieldDescribedBy(id: string, opts: { err?: boolean; hint?: boolean; warning?: boolean }): string | undefined {
  const parts: string[] = [];
  if (opts.err) parts.push(`${id}-err`);
  else if (opts.hint) parts.push(`${id}-hint`);
  if (opts.warning) parts.push(`${id}-warn`);
  return parts.length ? parts.join(" ") : undefined;
}

"use client";

import { forwardRef, useLayoutEffect, useRef, useState, type ComponentProps, type MutableRefObject } from "react";
import { formatInputDate, formatInputDateTime, zhMonthLabel } from "@/lib/zh-date";
import { cn } from "./ui";

export { formatInputDate, formatInputDateTime, zhMonthLabel };

/** 原生日期選擇器上疊中文「2026/12/18」。點擊仍開系統選擇器。 */
export const ZhDateInput = forwardRef<HTMLInputElement, ComponentProps<"input">>(function ZhDateInput({ className, value, defaultValue, onChange, type = "date", ...rest }, ref) {
  const dateTime = type === "datetime-local";
  const innerRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(() => String(value ?? defaultValue ?? ""));
  const assignRef = (node: HTMLInputElement | null) => {
    innerRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) (ref as MutableRefObject<HTMLInputElement | null>).current = node;
  };
  // 顯示層跟著輸入框實際值：react-hook-form 的 register 不會傳 value／defaultValue，值是後來寫進 DOM 的。
  useLayoutEffect(() => {
    if (value !== undefined) {
      setText(String(value ?? ""));
      return;
    }
    const el = innerRef.current;
    if (el && el.value !== text) setText(el.value);
  }, [value, text]);
  const shown = dateTime ? formatInputDateTime(text) : formatInputDate(text);
  return (
    <span className="relative block">
      <input
        {...rest}
        ref={assignRef}
        type={type}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={(event) => {
          setText(event.target.value);
          onChange?.(event);
        }}
        onInput={(event) => {
          setText(event.currentTarget.value);
        }}
        className={cn(className, "zh-date-input")}
      />
      <span className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center text-sm text-fg">
        {shown || <span className="text-muted">{dateTime ? "年／月／日 時：分" : "年／月／日"}</span>}
      </span>
    </span>
  );
});

/** 月份改成年＋月下拉，讀起來是「2026 年 12 月」。 */
export function ZhMonthField({ value, onChange, className }: { value: string; onChange: (value: string) => void; className?: string }) {
  const [yearText, monthText] = /^\d{4}-\d{2}$/.test(value) ? value.split("-") : ["", ""];
  const year = Number(yearText) || new Date().getFullYear();
  const years: number[] = [];
  for (let i = year - 5; i <= year + 1; i += 1) years.push(i);
  if (yearText && !years.includes(Number(yearText))) years.push(Number(yearText));
  years.sort((a, b) => a - b);
  const commit = (nextYear: string, nextMonth: string) => {
    if (!nextYear || !nextMonth) return;
    onChange(`${nextYear}-${nextMonth}`);
  };
  const select = "h-11 rounded-lg border border-border bg-surface px-2 text-sm text-fg";
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <select aria-label="年" value={yearText || String(year)} onChange={(event) => commit(event.target.value, monthText || "01")} className={select}>
        {years.map((item) => (
          <option key={item} value={String(item)}>
            {item} 年
          </option>
        ))}
      </select>
      <select aria-label="月" value={monthText || "01"} onChange={(event) => commit(yearText || String(year), event.target.value)} className={select}>
        {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((item) => (
          <option key={item} value={item}>
            {Number(item)} 月
          </option>
        ))}
      </select>
    </span>
  );
}

/** 檔案上傳不用瀏覽器的 Choose File。 */
export const ZhFileInput = forwardRef<HTMLInputElement, ComponentProps<"input">>(function ZhFileInput({ className, onChange, ...rest }, ref) {
  const [name, setName] = useState("");
  return (
    <span className={cn("flex min-h-11 flex-wrap items-center gap-3", className)}>
      <span className="inline-flex h-11 items-center rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-fg">選擇檔案</span>
      <span className="min-w-0 text-sm break-all text-fg">{name || "尚未選擇檔案"}</span>
      <input
        {...rest}
        ref={ref}
        type="file"
        className="sr-only"
        onChange={(event) => {
          setName(event.target.files?.[0]?.name ?? "");
          onChange?.(event);
        }}
      />
    </span>
  );
});

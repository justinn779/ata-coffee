"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";
import { digitsFieldValue } from "@/lib/remittance";
import { toast } from "./toast";
import { Button, buttonClass, cn } from "./ui";

export interface DialogField {
  name: string;
  label: string;
  type?: "text" | "password" | "number" | "select" | "textarea" | "date" | "datetime" | "digits";
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  required?: boolean;
  /** 空白時的錯誤文案。有設就不使用瀏覽器內建提示。 */
  requiredMessage?: string;
  hint?: string;
  maxLength?: number;
  /** date 欄位：不可晚於這一天（YYYY-MM-DD，通常是今天） */
  max?: string;
  maxError?: string;
  /** upper：轉大寫，送出時再去掉前後空白 */
  normalize?: "upper";
  disabled?: boolean;
  /** 只有另一欄等於某值時才顯示（例如物流商選「其他」） */
  showWhen?: { field: string; equals: string };
  warnWhen?: { field: string; equals: string; text: string };
}

/**
 * 重要操作按鈕：開啟確認對話框（可含額外欄位），執行 Server Action，顯示結果並重新整理。
 * 送出期間按鈕停用，避免重複送出（伺服器端另有冪等保護）。
 * 欄位很多時對話框限制高度並可捲動，手機上仍點得到確認。
 */
export function ActionDialog({
  label,
  title,
  description,
  confirmLabel = "確認",
  variant = "primary",
  size = "md",
  fields = [],
  payload = {},
  notice,
  action,
  successMessage = "完成",
  redirectTo,
}: {
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md";
  fields?: DialogField[];
  payload?: Record<string, unknown>;
  /** 欄位上方的說明，例如固定配送方式或黃色提醒 */
  notice?: ReactNode;
  action: (input: Record<string, unknown>) => Promise<ActionResult<unknown>>;
  successMessage?: string;
  redirectTo?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, string>>({});

  const open = () => {
    const init: Record<string, string> = {};
    for (const f of fields) {
      // 下拉沒指定預設、也沒有空白選項時，送出第一個選項。避免畫面看起來已選、送出卻是空字串。
      const first = f.type === "select" && f.defaultValue == null && f.options?.[0] && !f.options.some((o) => o.value === "") ? f.options[0].value : undefined;
      init[f.name] = f.defaultValue ?? first ?? "";
    }
    setLive(init);
    setError(null);
    ref.current?.showModal();
  };

  const visible = (f: DialogField) => !f.showWhen || (live[f.showWhen.field] ?? "") === f.showWhen.equals;

  const setField = (f: DialogField, raw: string) => {
    let value = raw;
    if (f.type === "digits") value = digitsFieldValue(raw, f.maxLength);
    else if (f.normalize === "upper") value = raw.toUpperCase();
    setLive((s) => ({ ...s, [f.name]: value }));
  };

  const submit = () => {
    setError(null);
    const values: Record<string, unknown> = { ...payload };
    for (const f of fields) {
      if (!visible(f)) {
        values[f.name] = "";
        continue;
      }
      let text = live[f.name] ?? "";
      if (f.type === "digits") text = digitsFieldValue(text, f.maxLength);
      if (f.normalize === "upper") text = text.trim().toUpperCase();
      if (f.required && !text.trim()) {
        setError(f.requiredMessage ?? `請填寫${f.label}`);
        return;
      }
      if (f.type === "date" && f.max && text && text > f.max) {
        setError(f.maxError ?? `${f.label}不可晚於今天`);
        return;
      }
      values[f.name] = text;
    }
    start(async () => {
      const res = await action(values);
      if (!res.ok) {
        setError(res.error + (res.fieldErrors ? "\n" + Object.values(res.fieldErrors).join("\n") : ""));
        return;
      }
      ref.current?.close();
      toast(res.message ?? successMessage);
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    });
  };

  return (
    <>
      <button type="button" className={buttonClass(variant, size)} onClick={open}>
        {label}
      </button>
      <dialog ref={ref} className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[min(90dvh,40rem)] overflow-y-auto overscroll-contain rounded-[var(--radius-card)] border border-border bg-surface p-0 text-fg backdrop:bg-black/40">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="p-5"
        >
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <div className="mt-1 text-sm text-muted">{description}</div>}
          {notice && <div className="mt-3 space-y-2 text-sm">{notice}</div>}
          <div className="mt-4 space-y-3">
            {fields.map((f) => {
              if (!visible(f)) return null;
              const value = live[f.name] ?? "";
              const dateLate = f.type === "date" && !!f.max && !!value && value > f.max;
              const dateMsg = f.maxError ?? `${f.label}不可晚於今天`;
              return (
                <label key={f.name} className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">
                    {f.label}
                    {f.required && <span className="text-danger"> *</span>}
                  </span>
                  {f.type === "select" ? (
                    <select name={f.name} value={value} required={f.required} disabled={f.disabled} onChange={(e) => setField(f, e.target.value)} className="h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted">
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea name={f.name} value={value} required={f.required} rows={3} onChange={(e) => setField(f, e.target.value)} className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm" />
                  ) : (
                    <input
                      name={f.name}
                      type={f.type === "datetime" ? "datetime-local" : f.type === "date" ? "date" : f.type === "password" ? "password" : "text"}
                      inputMode={f.type === "digits" ? "numeric" : f.type === "number" ? "decimal" : undefined}
                      autoComplete={f.type === "password" ? "new-password" : f.type === "digits" ? "off" : undefined}
                      maxLength={f.type === "digits" ? undefined : f.maxLength}
                      max={f.type === "date" ? f.max : undefined}
                      value={value}
                      required={f.required && !f.requiredMessage}
                      disabled={f.disabled}
                      onChange={(e) => setField(f, e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted"
                    />
                  )}
                  {dateLate ? <span className="mt-1 block text-xs text-danger">{dateMsg}</span> : f.hint && <span className="mt-1 block text-xs text-muted">{f.hint}</span>}
                  {f.warnWhen && (live[f.warnWhen.field] ?? "") === f.warnWhen.equals && <span className="mt-2 block rounded-lg bg-caution-soft px-3 py-2 text-sm text-caution">{f.warnWhen.text}</span>}
                </label>
              );
            })}
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm whitespace-pre-line text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
              取消
            </Button>
            <Button type="submit" variant={variant === "danger" ? "danger" : "primary"} disabled={pending} className={cn(pending && "cursor-wait")}>
              {pending ? "處理中…" : confirmLabel}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

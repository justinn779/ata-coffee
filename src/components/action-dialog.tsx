"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";
import { digitsFieldValue } from "@/lib/remittance";
import { toast } from "./toast";
import { Button, buttonClass, cn } from "./ui";
import { ZhDateInput } from "./zh-inputs";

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
  /** 依目前輸入內容顯示警示，不擋送出。 */
  watchWarning?: (value: string) => string | null;
  /** 出貨編號：允許按「我忘記了」後空白送出。 */
  allowForgot?: boolean;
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
  confirmVariant,
  size = "md",
  fields = [],
  payload = {},
  notice,
  action,
  successMessage = "完成",
  redirectTo,
  validate,
  className,
}: {
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  /** 對話框裡的主要按鈕。沒指定時，危險動作用實心紅，其餘用主要色。 */
  confirmVariant?: "primary" | "danger";
  size?: "sm" | "md";
  fields?: DialogField[];
  payload?: Record<string, unknown>;
  /** 欄位上方的說明，例如固定配送方式或黃色提醒 */
  notice?: ReactNode;
  action: (input: Record<string, unknown>) => Promise<ActionResult<unknown>>;
  successMessage?: string;
  redirectTo?: string;
  /** 送出前檢查。鍵是欄位名稱，值是欄位下方的錯誤。 */
  validate?: (values: Record<string, string>) => Record<string, string> | null;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldMsg, setFieldMsg] = useState<Record<string, string>>({});
  const [live, setLive] = useState<Record<string, string>>({});
  const [forgot, setForgot] = useState(false);
  const [forgotPrev, setForgotPrev] = useState("");

  const open = () => {
    const init: Record<string, string> = {};
    for (const f of fields) {
      // 下拉沒指定預設、也沒有空白選項時，送出第一個選項。避免畫面看起來已選、送出卻是空字串。
      const first = f.type === "select" && f.defaultValue == null && f.options?.[0] && !f.options.some((o) => o.value === "") ? f.options[0].value : undefined;
      init[f.name] = f.defaultValue ?? first ?? "";
    }
    setLive(init);
    setError(null);
    setFieldMsg({});
    setForgot(false);
    setForgotPrev("");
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
    const nextMsg: Record<string, string> = {};
    const values: Record<string, unknown> = { ...payload };
    for (const f of fields) {
      if (!visible(f)) {
        values[f.name] = "";
        continue;
      }
      let text = live[f.name] ?? "";
      if (f.type === "digits") text = digitsFieldValue(text, f.maxLength);
      if (f.normalize === "upper") text = text.trim().toUpperCase();
      if (f.required && !text.trim() && !(f.allowForgot && forgot)) nextMsg[f.name] = f.requiredMessage ?? `請填寫${f.label}`;
      if (f.type === "date" && f.max && text && text > f.max) nextMsg[f.name] = f.maxError ?? `${f.label}不可晚於今天`;
      values[f.name] = text;
    }
    if (forgot) values.forgotTracking = true;
    const extra = validate?.(live);
    if (extra) for (const [k, msg] of Object.entries(extra)) nextMsg[k] = msg;
    if (Object.keys(nextMsg).length) {
      setFieldMsg(nextMsg);
      return;
    }
    setFieldMsg({});
    start(async () => {
      const res = await action(values);
      if (!res.ok) {
        setFieldMsg(res.fieldErrors ?? {});
        setError(res.error);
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
      <button type="button" className={cn(buttonClass(variant, size), className)} onClick={open}>
        {label}
      </button>
      <dialog ref={ref} className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[min(90dvh,40rem)] overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface p-0 text-fg backdrop:bg-black/40">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex max-h-[min(90dvh,40rem)] flex-col"
        >
          <div className="overflow-y-auto overscroll-contain p-5">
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
                  <span className="mb-1 block text-[13px] font-medium text-muted">
                    {f.label}
                    {f.required && <span className="text-danger"> *</span>}
                  </span>
                  {f.type === "select" ? (
                    <select name={f.name} value={value} required={f.required} disabled={f.disabled} onChange={(e) => setField(f, e.target.value)} className="h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted">
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea name={f.name} value={value} required={f.required} rows={3} onChange={(e) => setField(f, e.target.value)} className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm" />
                  ) : f.type === "date" || f.type === "datetime" ? (
                    <ZhDateInput
                      name={f.name}
                      type={f.type === "datetime" ? "datetime-local" : "date"}
                      max={f.type === "date" ? f.max : undefined}
                      value={value}
                      required={f.required && !f.requiredMessage}
                      disabled={f.disabled}
                      onChange={(e) => setField(f, e.target.value)}
                      className="h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted"
                    />
                  ) : f.allowForgot ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        name={f.name}
                        type="text"
                        value={forgot ? "" : value}
                        required={f.required && !f.requiredMessage && !forgot}
                        disabled={f.disabled || forgot}
                        onChange={(e) => setField(f, e.target.value)}
                        className="h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted"
                      />
                      <button
                        type="button"
                        className={cn(buttonClass("outline"), "h-11 w-full shrink-0 sm:w-auto")}
                        onClick={() => {
                          if (forgot) {
                            setForgot(false);
                            setLive((s) => ({ ...s, [f.name]: forgotPrev }));
                            return;
                          }
                          setForgotPrev(live[f.name] ?? "");
                          setForgot(true);
                          setLive((s) => ({ ...s, [f.name]: "" }));
                          setFieldMsg((s) => {
                            const next = { ...s };
                            delete next[f.name];
                            return next;
                          });
                        }}
                      >
                        {forgot ? "改回填寫" : "我忘記了"}
                      </button>
                    </div>
                  ) : (
                    <input
                      name={f.name}
                      type={f.type === "password" ? "password" : "text"}
                      inputMode={f.type === "digits" ? "numeric" : f.type === "number" ? "decimal" : undefined}
                      autoComplete={f.type === "password" ? "new-password" : f.type === "digits" ? "off" : undefined}
                      maxLength={f.type === "digits" ? undefined : f.maxLength}
                      value={value}
                      required={f.required && !f.requiredMessage}
                      disabled={f.disabled}
                      onChange={(e) => setField(f, e.target.value)}
                      className="h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm disabled:bg-surface-2 disabled:text-muted"
                    />
                  )}
                  {f.allowForgot && forgot ? <span className="mt-1 block text-[13px] text-muted">先標記出貨，之後到訂單頁補填編號。</span> : fieldMsg[f.name] ? <FieldAlert>{fieldMsg[f.name]}</FieldAlert> : dateLate ? <FieldAlert>{dateMsg}</FieldAlert> : f.hint && <span className="mt-1 block text-[13px] text-muted">{f.hint}</span>}
                  {f.watchWarning?.(value) && <span className="mt-2 block rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-warning">{f.watchWarning(value)}</span>}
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
          </div>
          <div className="flex flex-col gap-2 border-t border-border px-5 py-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" className="h-11 w-full sm:w-auto" onClick={() => ref.current?.close()}>
              取消
            </Button>
            <Button type="submit" variant={confirmVariant ?? (variant === "danger" ? "danger" : "primary")} disabled={pending} className={cn("h-11 w-full sm:w-auto", pending && "cursor-wait")}>
              {pending ? "處理中…" : confirmLabel}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function FieldAlert({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1 flex items-start gap-1 text-[13px] text-danger">
      <svg viewBox="0 0 16 16" className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden>
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.5v4.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="11.4" r="0.8" fill="currentColor" />
      </svg>
      {children}
    </span>
  );
}

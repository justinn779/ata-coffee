"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useFieldArray, useForm, useWatch, type Control, type FieldErrors, type UseFormGetValues, type UseFormRegister, type UseFormSetValue, type UseFormWatch } from "react-hook-form";
import type { ActionResult } from "@/lib/action-result";
import { duplicateCustomerMessage, instagramDisplay, instagramIssue, instagramKey, parseInstagram } from "@/lib/instagram";
import { toast } from "./toast";
import { Button, cn } from "./ui";
import { ZhDateInput } from "./zh-inputs";
import { fieldDescribedBy } from "@/lib/field-describedby";

export interface IgCustomer {
  id: string;
  name?: string;
  instagram?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export type Option = { value: string; label: string; detail?: string };
export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "textarea" | "select" | "date" | "datetime" | "checkbox" | "mmss" | "email" | "password" | "array" | "hidden" | "ig" | "segment";
  options?: Option[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  step?: string;
  unit?: string;
  section?: string;
  wide?: boolean;
  /** 在兩欄版面佔滿一整列，手機上商品下拉才不會被切掉。 */
  full?: boolean;
  /** 下拉改成兩行（名稱、品項編號），窄螢幕不會把編號切掉。原本的 select 仍留著給表單送出。 */
  lines?: boolean;
  /** type=array 時的子欄位 */
  itemFields?: FieldDef[];
  addLabel?: string;
  newItem?: Record<string, string>;
  /** 另一欄等於某值才顯示。收合時仍保留已輸入的值。 */
  showWhen?: { field: string; equals: string };
  /** 陣列子欄位：依該列的值決定要不要顯示（例如只有可代磨的品項才顯示研磨）。 */
  showIfRow?: (row: Record<string, unknown>) => boolean;
  /** 依目前輸入內容顯示警示，不擋送出。 */
  watchWarning?: (value: string) => string | null;
  /** 進入頁面時讓這個欄位取得焦點 */
  autoFocus?: boolean;
}
export interface SectionDef {
  key: string;
  title: string;
  description?: string;
}

type Values = Record<string, unknown>;

export type FormApi = {
  register: UseFormRegister<Values>;
  control: Control<Values>;
  watch: UseFormWatch<Values>;
  setValue: UseFormSetValue<Values>;
  getValues: UseFormGetValues<Values>;
  errors: FieldErrors<Values>;
};

const inputCls =
  "h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-muted/70 aria-[invalid=true]:border-danger";

/**
 * 設定驅動的表單：React Hook Form + 伺服器端 Zod 驗證。
 *  - 草稿：自動暫存於本機瀏覽器（draftKey），送出成功後清除
 *  - 未儲存提醒：有修改時離開頁面會提示
 *  - 手機：多段表單改為逐段填寫（上一步 / 下一步）
 */
export function EntityForm({
  fields,
  sections,
  defaultValues = {},
  action,
  submitLabel = "儲存",
  draftKey,
  redirectTo,
  successMessage = "已儲存",
  footer,
  customerLookup,
  igMode,
  igCustomers,
  igSelfId,
  readOnly,
  extras,
  validate,
  stepStyle = "pills",
  pinSubmit = false,
  autoRestoreDraft = false,
  draftPatch,
}: {
  fields: FieldDef[];
  sections?: SectionDef[];
  defaultValues?: Values;
  action: (values: Values) => Promise<ActionResult<{ id?: string; redirect?: string } | unknown>>;
  submitLabel?: string;
  draftKey?: string;
  redirectTo?: string;
  successMessage?: string;
  footer?: ReactNode;
  /** 選了顧客後帶入 Instagram。初次載入若訂單已有帳號則不覆蓋。 */
  customerLookup?: Record<string, { instagram?: string }>;
  /** order：重複時詢問要不要沿用。customer：重複時擋下存檔。 */
  igMode?: "order" | "customer";
  igCustomers?: IgCustomer[];
  igSelfId?: string;
  readOnly?: boolean;
  /** 某個段落標題底下額外的內容，例如訂單金額。 */
  extras?: Partial<Record<string, (api: FormApi) => ReactNode>>;
  /** 送出前的額外檢查。有錯誤時停在該段，不呼叫 action。 */
  validate?: (values: Values) => { fieldErrors: Record<string, string>; sectionKey?: string } | null;
  /** count：手機顯示「第 n 步／共 N 步」，不再橫向滑動切步驟。 */
  stepStyle?: "pills" | "count";
  /** 只讓這張表單在所有寬度把送出列固定在畫面底部（例如平板過帳）。其他表單維持 768px 以上不固定。 */
  pinSubmit?: boolean;
  /** 進入頁面時自動還原草稿，例如從生豆進貨帶回豆子。 */
  autoRestoreDraft?: boolean;
  /** 還原草稿後再覆寫的欄位，避免草稿蓋掉剛帶回的豆子。 */
  draftPatch?: Values;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const submitted = useRef(false);
  const draftRestored = useRef(false);
  const form = useForm<Values>({ defaultValues });
  const { register, handleSubmit, formState, setError, clearErrors, reset, watch, control, getValues, setValue } = form;
  const customerId = watch("customerId");
  const seenCustomer = useRef<string | null>(null);
  useEffect(() => {
    if (!customerLookup) return;
    const id = String(customerId ?? "");
    const currentIg = String(getValues("instagram") ?? "");
    if (seenCustomer.current === null) {
      seenCustomer.current = id;
      if (id && !currentIg && customerLookup[id]) setValue("instagram", instagramKey(customerLookup[id].instagram) ?? "", { shouldDirty: false });
      return;
    }
    if (seenCustomer.current === id) {
      if (id && !currentIg && customerLookup[id]?.instagram) setValue("instagram", instagramKey(customerLookup[id].instagram) ?? "", { shouldDirty: false });
      return;
    }
    seenCustomer.current = id;
    if (id && customerLookup[id]) setValue("instagram", instagramKey(customerLookup[id].instagram) ?? "", { shouldDirty: true });
  }, [customerId, customerLookup, getValues, setValue]);

  const igValue = watch("instagram");
  const igList = igCustomers ?? [];
  const [igPrompt, setIgPrompt] = useState<IgCustomer | null>(null);
  const igDismissed = useRef<string | null>(null);
  const igDialog = useRef<HTMLDialogElement>(null);
  const matchIg = (value: unknown) => {
    const key = instagramKey(value == null ? "" : String(value));
    if (!key) return null;
    return igList.find((c) => c.id !== igSelfId && instagramKey(c.instagram) === key) ?? null;
  };
  const igUnchanged = (value: unknown) => {
    if (igMode !== "customer" || !igSelfId) return false;
    const key = instagramKey(value == null ? "" : String(value));
    const prev = instagramKey(igList.find((c) => c.id === igSelfId)?.instagram);
    return !!key && key === prev;
  };
  useEffect(() => {
    if (!igMode) return;
    const key = instagramKey(igValue == null ? "" : String(igValue));
    if (!key || igUnchanged(igValue)) {
      setIgPrompt(null);
      return;
    }
    if (igDismissed.current === key) return;
    const hit = matchIg(igValue);
    if (!hit) return;
    if (igMode === "order" && hit.id === String(customerId ?? "")) return;
    setIgPrompt(hit);
    // matchIg 隨名單變動，刻意只在帳號或已選顧客改變時重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [igValue, customerId, igMode, igList, igSelfId]);
  useEffect(() => {
    const el = igDialog.current;
    if (!el) return;
    if (igPrompt && !el.open) el.showModal();
    if (!igPrompt && el.open) el.close();
  }, [igPrompt]);
  const adoptIg = (hit: IgCustomer) => {
    igDismissed.current = instagramKey(hit.instagram);
    setValue("customerId", hit.id, { shouldDirty: true });
    if (hit.name) setValue("customerName", hit.name, { shouldDirty: true });
    setValue("customerPhone", hit.phone ?? "", { shouldDirty: true });
    setValue("customerEmail", hit.email ?? "", { shouldDirty: true });
    setValue("shippingAddress", hit.address ?? "", { shouldDirty: true });
    setValue("instagram", instagramKey(hit.instagram) ?? "", { shouldDirty: true });
    setIgPrompt(null);
  };

  const secs = useMemo(() => sections ?? [{ key: "_", title: "" }], [sections]);
  const fieldsOf = (k: string) => fields.filter((f) => (f.section ?? secs[0].key) === k);

  // 草稿還原與自動暫存
  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = localStorage.getItem("draft:" + draftKey);
      if (!draftRestored.current) {
        draftRestored.current = true;
        if (raw && autoRestoreDraft) reset({ ...defaultValues, ...JSON.parse(raw), ...(draftPatch ?? {}) }, { keepDefaultValues: true });
        else if (raw) setHasDraft(true);
        else if (draftPatch) reset({ ...defaultValues, ...draftPatch }, { keepDefaultValues: true });
      } else if (raw && !autoRestoreDraft) setHasDraft(true);
    } catch {}
    const sub = watch((v) => {
      if (submitted.current) return;
      try {
        localStorage.setItem("draft:" + draftKey, JSON.stringify(v));
      } catch {}
    });
    return () => sub.unsubscribe();
  }, [draftKey, watch, autoRestoreDraft, draftPatch, defaultValues, reset]);

  // 未儲存提醒
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (formState.isDirty && !submitted.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [formState.isDirty]);

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    const igErr = instagramIssue(values.instagram == null ? "" : String(values.instagram));
    if (igErr) {
      setError("instagram", { message: igErr });
      setServerError(igErr);
      return;
    }
    if (validate) {
      const bad = validate(values);
      if (bad) {
        for (const [k, msg] of Object.entries(bad.fieldErrors)) setError(k, { message: msg });
        setServerError(Object.values(bad.fieldErrors)[0] ?? "請修正欄位");
        if (bad.sectionKey) {
          const idx = secs.findIndex((s) => s.key === bad.sectionKey);
          if (idx >= 0) setStep(idx);
        }
        return;
      }
    }
    if (igMode === "customer" && !igUnchanged(values.instagram)) {
      const hit = matchIg(values.instagram);
      if (hit) {
        setIgPrompt(hit);
        setServerError(duplicateCustomerMessage(hit.name));
        return;
      }
    }
    start(async () => {
      const res = await action(values);
      if (!res.ok) {
        setServerError(res.error);
        toast(res.error, "error");
        for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) setError(k, { message: msg });
        const firstBad = Object.keys(res.fieldErrors ?? {})[0];
        if (firstBad) {
          const f = fields.find((x) => x.name === firstBad.split(".")[0]);
          const idx = secs.findIndex((s) => s.key === (f?.section ?? secs[0].key));
          if (idx >= 0) setStep(idx);
        }
        return;
      }
      submitted.current = true;
      if (draftKey)
        try {
          localStorage.removeItem("draft:" + draftKey);
        } catch {}
      toast(res.message ?? successMessage);
      const data = res.data as { id?: string; redirect?: string } | undefined;
      // 網址帶 ?next= 時，完成後回到原處（例如從咖啡豆頁新增杯測，存完回咖啡豆頁）
      const nx = new URLSearchParams(window.location.search).get("next");
      const back = nx && nx.startsWith("/") && !nx.startsWith("//") ? nx : null;
      const dest = back ?? data?.redirect ?? (redirectTo ? redirectTo.replace(":id", data?.id ?? "") : null);
      if (dest) router.push(dest);
      else {
        reset(values);
        router.refresh();
      }
    });
  });

  const multi = secs.length > 1;
  const watched = watch();
  return (
    <form onSubmit={readOnly ? (e) => e.preventDefault() : onSubmit} noValidate className="space-y-5">
      {hasDraft && draftKey && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-info-soft px-4 py-2.5 text-sm text-fg">
          發現尚未送出的草稿。
          <button
            type="button"
            className="font-medium text-info underline"
            onClick={() => {
              try {
                reset({ ...defaultValues, ...JSON.parse(localStorage.getItem("draft:" + draftKey) ?? "{}") }, { keepDefaultValues: true });
              } catch {}
              setHasDraft(false);
            }}
          >
            還原草稿
          </button>
          <button
            type="button"
            className="text-muted underline"
            onClick={() => {
              try {
                localStorage.removeItem("draft:" + draftKey);
              } catch {}
              setHasDraft(false);
            }}
          >
            捨棄
          </button>
        </div>
      )}

      {multi && stepStyle === "count" && (
        <p className="text-sm font-medium md:hidden" aria-live="polite">
          第 {step + 1} 步／共 {secs.length} 步：{secs[step]?.title}
        </p>
      )}
      {multi && stepStyle === "pills" && (
        <ol className="flex gap-1 overflow-x-auto md:hidden" aria-label="填寫步驟">
          {secs.map((s, i) => (
            <li key={s.key}>
              <button type="button" onClick={() => setStep(i)} className={cn("h-11 rounded-full px-3 text-sm whitespace-nowrap", i === step ? "bg-primary text-primary-fg" : "bg-surface-2 text-muted")}>
                {i + 1}. {s.title}
              </button>
            </li>
          ))}
        </ol>
      )}

      {secs.map((s, i) => (
        <fieldset key={s.key} disabled={readOnly} className={cn("rounded-[var(--radius-card)] border border-border bg-surface p-5", multi && i !== step && "hidden md:block")}>
          {s.title && (
            <legend className="sr-only">{s.title}</legend>
          )}
          {s.title && (
            <div className="mb-4">
              <h2 className="text-[15px] font-semibold">{s.title}</h2>
              {s.description && <p className="mt-0.5 text-[13px] text-muted">{s.description}</p>}
            </div>
          )}
          <div data-form-grid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fieldsOf(s.key).map((f) => {
              const shown = !f.showWhen || String(watched[f.showWhen.field] ?? "") === f.showWhen.equals;
              return <FieldInput key={f.name} f={f} register={register} errors={formState.errors} control={control} hidden={!shown} disabled={readOnly} setError={setError} clearErrors={clearErrors} />;
            })}
          </div>
          {extras?.[s.key]?.({ register, control, watch, setValue, getValues, errors: formState.errors })}
        </fieldset>
      ))}

      {serverError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {serverError}
        </p>
      )}

      <div className={pinSubmit ? "h-20" : "h-16 md:hidden"} aria-hidden />
      {/* pinSubmit 用 fixed：sticky 只在送出列原本的位置附近生效，長表單捲到上方時按鈕會離開畫面。
          !my-0 蓋過表單 space-y-5 的邊距；後面還有 dialog，否則固定列會離畫面底部 20px。 */}
      <div className={cn("z-10 flex flex-wrap items-center gap-2 border-t border-border bg-bg/95 py-3 backdrop-blur", pinSubmit ? "fixed inset-x-0 bottom-0 !my-0 px-4 md:px-8" : "sticky bottom-0 -mx-4 px-4 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0")}>
        {multi && (
          <div className="flex gap-2 md:hidden">
            <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
              上一步
            </Button>
            {step < secs.length - 1 && (
              <Button type="button" variant="secondary" onClick={() => setStep(step + 1)}>
                下一步
              </Button>
            )}
          </div>
        )}
        {!readOnly && (
          <Button type="submit" disabled={pending} className="ml-auto md:ml-0">
            {pending ? "處理中…" : submitLabel}
          </Button>
        )}
        {formState.isDirty && !pending && <span className="text-xs text-muted">有未儲存的變更</span>}
        {footer}
      </div>
      <dialog
        ref={igDialog}
        className="m-auto w-[calc(100%-1rem)] max-w-md rounded-[var(--radius-card)] border border-border bg-surface p-5 text-fg backdrop:bg-black/40"
        onClose={() => {
          igDismissed.current = instagramKey(igValue == null ? "" : String(igValue));
          setIgPrompt(null);
        }}
      >
        {igPrompt && (
          <div className="grid gap-4">
            <p className="text-sm">
              {igMode === "customer"
                ? `已有這位顧客：${igPrompt.name || "（未命名）"}（${instagramDisplay(igPrompt.instagram)}）。同一個 IG 不能建立兩位顧客，請查看既有資料，或改掉 IG 再儲存。`
                : `已有這位顧客：${igPrompt.name || "（未命名）"}（${instagramDisplay(igPrompt.instagram)}）。要沿用嗎？`}
            </p>
            <div className="flex flex-col gap-2">
              {igMode === "customer" ? (
                <Button type="button" className="h-11 min-h-[44px] w-full" onClick={() => router.push(`/customers/view/?id=${igPrompt.id}`)}>
                  查看既有顧客
                </Button>
              ) : (
                <Button type="button" className="h-11 min-h-[44px] w-full" onClick={() => adoptIg(igPrompt)}>
                  沿用這位顧客
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="h-11 min-h-[44px] w-full"
                onClick={() => {
                  igDismissed.current = instagramKey(String(igValue ?? ""));
                  setIgPrompt(null);
                }}
              >
                {igMode === "customer" ? "返回修改" : "不沿用，照這樣建立訂單"}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </form>
  );
}

function getErr(errors: FieldErrors<Values>, name: string): string | undefined {
  const parts = name.split(".");
  let cur: unknown = errors;
  for (const p of parts) cur = (cur as Record<string, unknown> | undefined)?.[p];
  return (cur as { message?: string } | undefined)?.message;
}

function FieldInput({ f, register, errors, control, hidden, disabled, setError, clearErrors }: { f: FieldDef; register: UseFormRegister<Values>; errors: FieldErrors<Values>; control: Control<Values>; hidden?: boolean; disabled?: boolean; setError?: (name: string, error: { type?: string; message: string }) => void; clearErrors?: (name?: string) => void }) {
  const err = getErr(errors, f.name);
  const id = "f-" + f.name.replaceAll(".", "-");
  const live = useWatch({ control, name: f.name });
  const warning = f.watchWarning?.(live == null ? "" : String(live)) ?? null;
  if (f.type === "hidden") return <input type="hidden" {...register(f.name)} />;
  if (f.type === "array") return <ArrayField f={f} register={register} errors={errors} control={control} />;
  const rules = { required: f.required ? `請填寫${f.label}` : false };
  const describedBy = fieldDescribedBy(id, { err: !!err, hint: !!f.hint, warning: !!warning });
  const common = { id, "aria-invalid": !!err, "aria-describedby": describedBy, autoFocus: f.autoFocus, ...register(f.name, rules) };
  let input: ReactNode;
  switch (f.type) {
    case "textarea":
      input = <textarea rows={3} className={cn(inputCls, "h-auto py-2")} placeholder={f.placeholder} {...common} />;
      break;
    case "select":
      input = f.lines ? (
        <LineSelect id={id} field={f} register={register} control={control} rules={rules} disabled={disabled} describedBy={describedBy} invalid={!!err} />
      ) : (
        <select className={inputCls} {...common}>
          {!f.required && <option value="">（未選擇）</option>}
          {f.required && <option value="">請選擇…</option>}
          {f.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case "ig": {
      const reg = register(f.name, { ...rules, validate: (v) => instagramIssue(v == null ? "" : String(v)) ?? true });
      input = (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted" aria-hidden>
            @
          </span>
          <input
            {...reg}
            id={id}
            disabled={disabled}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            aria-invalid={!!err}
            aria-describedby={describedBy}
            className={cn(inputCls, "pl-7")}
            onChange={(e) => {
              const el = e.target;
              const raw = el.value;
              const start = el.selectionStart ?? raw.length;
              const end = el.selectionEnd ?? start;
              let next = raw;
              let cursor = start;
              let cursorEnd = end;
              if (/instagram\.com\//i.test(raw)) {
                const parsed = parseInstagram(raw);
                if (parsed.ok && parsed.key) {
                  next = parsed.key;
                  cursor = next.length;
                  cursorEnd = next.length;
                }
              } else if (/^@+/.test(raw)) {
                const cut = raw.match(/^@+/)?.[0].length ?? 0;
                next = raw.slice(cut);
                cursor = Math.max(0, start - cut);
                cursorEnd = Math.max(0, end - cut);
              }
              if (next !== raw) {
                el.value = next;
                const place = () => {
                  try {
                    el.setSelectionRange(cursor, cursorEnd);
                  } catch {}
                };
                place();
                requestAnimationFrame(place);
              }
              void reg.onChange(e);
              const issue = instagramIssue(el.value);
              if (issue) setError?.(f.name, { type: "validate", message: issue });
              else clearErrors?.(f.name);
            }}
          />
        </div>
      );
      break;
    }
    case "segment":
      input = (
        <div role="radiogroup" aria-label={f.label} className="flex w-full overflow-hidden rounded-lg border border-border">
          {(f.options ?? []).map((o) => (
            <label key={o.value} className="relative min-h-11 flex-1 cursor-pointer border-r border-border last:border-r-0">
              <input type="radio" value={o.value} className="peer sr-only" disabled={disabled} {...register(f.name)} />
              <span className="flex h-11 items-center justify-center px-3 text-sm peer-checked:bg-primary peer-checked:font-bold peer-checked:text-primary-fg peer-checked:before:mr-1 peer-checked:before:content-['✓'] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#34271f]">
                {o.label}
              </span>
            </label>
          ))}
        </div>
      );
      break;
    case "date":
    case "datetime":
      input = <ZhDateInput type={f.type === "datetime" ? "datetime-local" : "date"} className={inputCls} disabled={disabled} {...common} />;
      break;
    case "checkbox":
      return (
        <label
          data-form-field={f.name}
          hidden={hidden}
          className={cn("flex min-h-11 cursor-pointer items-start gap-2 py-2.5 text-sm", "col-span-full", f.wide ? "sm:col-span-2 lg:col-span-3" : "sm:col-span-1", hidden && "hidden")}
        >
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--primary)]" {...register(f.name)} />
          <span className="min-w-0 flex-1 whitespace-normal leading-5">
            {f.label}
            {f.hint && <span className="mt-0.5 block text-[13px] font-normal text-muted">（{f.hint}）</span>}
          </span>
        </label>
      );
    default:
      input = (
        <div className="relative">
          <input
            type={f.type === "number" ? "text" : f.type === "mmss" ? "text" : (f.type ?? "text")}
            inputMode={f.type === "number" ? "decimal" : f.type === "mmss" ? "numeric" : undefined}
            placeholder={f.placeholder ?? (f.type === "mmss" ? "mm:ss" : undefined)}
            className={cn(inputCls, f.unit && "pr-12")}
            disabled={disabled}
            {...common}
          />
          {f.unit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{f.unit}</span>}
        </div>
      );
  }
  return (
    <div data-form-field={f.name} className={cn("min-w-0", (f.full || f.wide) && "col-span-full sm:col-span-2", f.wide && "lg:col-span-3", hidden && "hidden")} hidden={hidden}>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-muted">
        {f.label}
        {f.required && <span className="text-danger"> *</span>}
      </label>
      {input}
      {err ? (
        <p id={id + "-err"} className="mt-1 text-[13px] text-danger">
          {err}
        </p>
      ) : (
        f.hint && (
          <p id={id + "-hint"} className="mt-1 text-[13px] text-muted">
            {f.hint}
          </p>
        )
      )}
      {warning && (
        <p id={id + "-warn"} className="mt-1 text-[13px] text-warning" role="status">
          {warning}
        </p>
      )}
    </div>
  );
}

function optionLines(option: Option) {
  const detail = option.detail?.trim();
  if (!detail) return { title: option.label, detail: "" };
  const suffix = `（${detail}）`;
  const title = option.label.endsWith(suffix) ? option.label.slice(0, -suffix.length).trim() : option.label;
  return { title, detail };
}

/** 窄螢幕用的兩行選單。原生 select 保持在文件裡，測試與送出仍走原來的欄位。 */
function LineSelect({ id, field, register, control, rules, disabled, describedBy, invalid }: { id: string; field: FieldDef; register: UseFormRegister<Values>; control: Control<Values>; rules: { required: string | boolean }; disabled?: boolean; describedBy?: string; invalid?: boolean }) {
  const { ref: rhfRef, ...reg } = register(field.name, rules);
  const box = useRef<HTMLSelectElement | null>(null);
  const wrap = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const current = useWatch({ control, name: field.name });
  const selected = field.options?.find((option) => option.value === String(current ?? ""));
  const shown = selected ? optionLines(selected) : null;
  const placeholder = field.required ? "請選擇…" : "（未選擇）";
  const choose = (value: string) => {
    const node = box.current;
    if (node) {
      node.value = value;
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const options = field.options ?? [];
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Enter") setOpen(false);
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const idx = options.findIndex((option) => option.value === String(current ?? ""));
      const next = event.key === "ArrowDown" ? Math.min(options.length - 1, Math.max(0, idx) + (idx < 0 ? 0 : 1)) : Math.max(0, idx <= 0 ? 0 : idx - 1);
      if (options[next]) choose(options[next].value);
    };
    const onPointer = (event: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, current, field.options]);
  return (
    <div className="relative" ref={wrap}>
      <select
        {...reg}
        id={id}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="hidden"
        ref={(node) => {
          rhfRef(node);
          box.current = node;
        }}
      >
        <option value="">{placeholder}</option>
        {field.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen((value) => !value)} className="flex min-h-11 w-full flex-col items-start justify-center rounded-lg border border-border bg-bg px-3 py-1.5 text-left">
        <span className="w-full text-sm break-words whitespace-normal text-fg">{shown?.title || placeholder}</span>
        {shown?.detail && <span className="w-full font-mono text-[13px] break-all whitespace-normal text-muted">{shown.detail}</span>}
      </button>
      {open && (
        <ul role="listbox" aria-label={field.label} className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg">
          {(field.options ?? []).map((option) => {
            const lines = optionLines(option);
            return (
              <li key={option.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={option.value === String(current ?? "")}
                  className="flex min-h-11 w-full flex-col items-start px-3 py-2 text-left hover:bg-surface-2"
                  onClick={() => {
                    choose(option.value);
                    setOpen(false);
                  }}
                >
                  <span className="w-full text-sm break-words whitespace-normal">{lines.title}</span>
                  {lines.detail && <span className="w-full font-mono text-[13px] break-all whitespace-normal text-muted">{lines.detail}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ArrayField({ f, register, errors, control }: { f: FieldDef; register: UseFormRegister<Values>; errors: FieldErrors<Values>; control: Control<Values> }) {
  const { fields, append, remove } = useFieldArray({ control, name: f.name as never });
  const watchedRows = useWatch({ control, name: f.name as never });
  const rows = (Array.isArray(watchedRows) ? watchedRows : []) as Array<Record<string, unknown>>;
  return (
    <div data-form-field={f.name} className="col-span-full sm:col-span-2 lg:col-span-3">
      <p className="mb-2 text-xs font-medium text-muted">{f.label}</p>
      <div className="space-y-2">
        {fields.map((row, i) => (
          <div key={row.id} className="grid grid-cols-1 items-end gap-2 rounded-lg border border-border p-3 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))_auto]">
            {f.itemFields!.map((sf) => {
              if (sf.showIfRow && !sf.showIfRow(rows[i] ?? {})) return null;
              return <FieldInput key={sf.name} f={{ ...sf, name: `${f.name}.${i}.${sf.name}`, showIfRow: undefined }} register={register} errors={errors} control={control} />;
            })}
            <button type="button" onClick={() => remove(i)} className="h-11 rounded-lg px-2 text-sm text-danger hover:bg-danger-soft" aria-label={`移除第 ${i + 1} 列`}>
              移除
            </button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => append((f.newItem ?? {}) as never)}>
        ＋ {f.addLabel ?? "新增一列"}
      </Button>
    </div>
  );
}

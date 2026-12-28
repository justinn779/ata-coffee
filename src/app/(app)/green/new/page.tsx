"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { nowTaipeiLocal, toTaipeiLocalInput, todayTaipei } from "@/lib/time";
import { callOp, opAction } from "@/lib/api";
import { useCol, useDocument, type Row } from "@/lib/data";
import { useCoffeeOptions, useNext, useQS } from "@/lib/page";
import { EntityForm } from "@/components/entity-form";
import { Button, Notice, PageHeader } from "@/components/ui";
import { toast } from "@/components/toast";
import { useRouter } from "next/navigation";

const s = (v: unknown) => (v == null ? "" : String(v).replace(/^(-?\d+)\.(\d*?)0+$/, (_, a: string, b: string) => (b ? `${a}.${b}` : a)));
const COFFEE_KEYS = ["nameZh", "nameEn", "brandName", "country", "region", "farm", "producer", "variety", "process", "altitude", "grade", "supplierId", "originFlavorNotes", "note", "restStartDays", "peakFromDays", "peakToDays", "shelfLifeDays", "freshnessNote"] as const;

type CoffeeDraft = Record<(typeof COFFEE_KEYS)[number], string>;
const emptyCoffee = (): CoffeeDraft => Object.fromEntries(COFFEE_KEYS.map((k) => [k, ""])) as CoffeeDraft;
const coffeeFrom = (c?: Row | null): CoffeeDraft => {
  const d = emptyCoffee();
  if (!c) return d;
  for (const k of COFFEE_KEYS) d[k] = s(c[k]);
  return d;
};

const field = "h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg";

/** 新增生豆採購；?edit= 修改；?copy= 複製；?restock= 加貨；?coffee= 預選豆子；?newCoffee=1 直接開新豆子 */
export default function NewGreenPage() {
  const coffee = useQS("coffee");
  const editId = useQS("edit");
  const copyId = useQS("copy");
  const restockId = useQS("restock");
  const newCoffeeQS = useQS("newCoffee") === "1";
  const srcId = editId ?? copyId ?? restockId;
  const cur = useDocument("greenLots", srcId);
  const g = srcId ? cur.data : null;
  const coffeeDoc = useDocument("coffees", (g?.coffeeId as string | undefined) ?? coffee);
  const next = useNext();
  const coffees = useCoffeeOptions();
  const allCoffees = useCol("coffees", [], "code", false);
  const suppliers = useCol("suppliers", [], "code", false);
  const locations = useCol("locations", [], "code", false);
  const router = useRouter();

  if (editId) {
    return (
      <>
        <PageHeader title={g ? `修改採購 ${g.lotCode}` : "修改生豆採購"} back={g ? { href: `/inventory/lot/?id=${g.invLotId}`, label: g.lotCode } : { href: "/green/", label: "生豆進貨" }} />
        {g && (
          <div className="mb-4">
            <Notice>
              <span title="入庫量改變時以差額調整庫存；成本改變時，熟豆尚未分裝出貨的烘焙批次會重算成本；批次編號、供應商會同步到烘焙紀錄">修改後，庫存、成本與烘焙紀錄會自動一起更新。</span>
            </Notice>
          </div>
        )}
        {editId && cur.loading ? (
          <p className="text-sm text-muted">載入中…</p>
        ) : editId && !g ? (
          <Notice tone="warning">找不到這筆生豆採購（可能已被刪除）。</Notice>
        ) : (
          <EntityForm
            key={`${coffees.length}-${g?.updatedAt ?? ""}`}
            submitLabel="儲存修改"
            successMessage="已更新生豆採購"
            sections={[
              { key: "a", title: "採購資訊" },
              { key: "b", title: "數量與成本" },
              { key: "c", title: "品質與儲存" },
            ]}
            defaultValues={{
              ...Object.fromEntries(["coffeeId", "supplierId", "purchaseDate", "invoiceNo", "lotCode", "purchasedWeightG", "receivedWeightG", "unitPricePerKg", "shippingCost", "otherCost", "moisturePercent", "densityGPerL", "waterActivity", "locationId", "note"].map((k) => [k, g?.[k] == null ? "" : s(g[k])])),
              receivedAt: g ? toTaipeiLocalInput(new Date(g.receivedAt as string)) : nowTaipeiLocal(),
            }}
            fields={[
              { name: "coffeeId", label: "咖啡豆", type: "select", required: true, options: coffees, section: "a" },
              { name: "supplierId", label: "供應商", type: "select", options: suppliers.data.map((x) => ({ value: x.id, label: x.name })), section: "a" },
              { name: "purchaseDate", label: "採購日期", type: "date", required: true, section: "a" },
              { name: "receivedAt", label: "入庫時間", type: "datetime", required: true, section: "a" },
              { name: "invoiceNo", label: "發票／單據號碼", section: "a" },
              { name: "lotCode", label: "批次編號", section: "a" },
              { name: "purchasedWeightG", label: "採購數量", type: "number", unit: "g", required: true, section: "b" },
              { name: "receivedWeightG", label: "實際入庫數量", type: "number", unit: "g", required: true, hint: "實際秤重，作為庫存與成本分母", section: "b" },
              { name: "unitPricePerKg", label: "單價（每公斤）", type: "number", unit: "TWD", required: true, section: "b" },
              { name: "shippingCost", label: "運費", type: "number", unit: "TWD", section: "b" },
              { name: "otherCost", label: "其他採購費用", type: "number", unit: "TWD", section: "b" },
              { name: "moisturePercent", label: "含水率", type: "number", unit: "%", section: "c" },
              { name: "densityGPerL", label: "密度", type: "number", unit: "g/L", section: "c" },
              { name: "waterActivity", label: "水活性（選填）", type: "number", unit: "aw", section: "c" },
              { name: "locationId", label: "儲存位置", type: "select", options: locations.data.map((l) => ({ value: l.id, label: l.name })), section: "c" },
              { name: "note", label: "備註", type: "textarea", wide: true, section: "c" },
            ]}
            action={opAction("green.update", { id: g?.id }, () => `/inventory/lot/?id=${g?.invLotId}`)}
          />
        )}
      </>
    );
  }

  return (
    <GreenReceiveForm
      key={`${copyId ?? ""}-${restockId ?? ""}-${g?.id ?? "new"}`}
      loading={!!srcId && (cur.loading || coffeeDoc.loading)}
      source={g}
      coffee={coffeeDoc.data}
      mode={restockId ? "restock" : copyId ? "copy" : "new"}
      presetCoffeeId={coffee}
      startNew={newCoffeeQS}
      coffees={coffees}
      allCoffees={allCoffees.data}
      suppliers={suppliers.data}
      locations={locations.data}
      next={next}
      onDone={(lotId, coffeeId, greenLotId) => {
        if (next && next.startsWith("/") && !next.startsWith("//")) {
          const join = next.includes("?") ? "&" : "?";
          const extra = [coffeeId ? `coffee=${encodeURIComponent(coffeeId)}` : "", greenLotId ? `green=${encodeURIComponent(greenLotId)}` : ""].filter(Boolean).join("&");
          router.push(extra ? `${next}${join}${extra}` : next);
          return;
        }
        router.push(`/inventory/lot/?id=${lotId}`);
      }}
    />
  );
}

function GreenReceiveForm({
  loading,
  source,
  coffee,
  mode,
  presetCoffeeId,
  startNew,
  coffees,
  allCoffees,
  suppliers,
  locations,
  next,
  onDone,
}: {
  loading: boolean;
  source: Row | null | undefined;
  coffee: Row | null | undefined;
  mode: "new" | "copy" | "restock";
  presetCoffeeId: string | null;
  startNew: boolean;
  coffees: Array<{ value: string; label: string }>;
  allCoffees: Row[];
  suppliers: Row[];
  locations: Row[];
  next: string | null;
  onDone: (lotId: string, coffeeId: string | null, greenLotId: string | null) => void;
}) {
  const restock = mode === "restock";
  const copy = mode === "copy";
  const [beanMode, setBeanMode] = useState<"existing" | "new">(startNew && !presetCoffeeId && !source ? "new" : "existing");
  const [existingId, setExistingId] = useState(presetCoffeeId ?? (source?.coffeeId as string) ?? "");
  useEffect(() => {
    if (source?.coffeeId) setExistingId(String(source.coffeeId));
    if (source) {
      setForm((f) => ({
        ...f,
        supplierId: s(source.supplierId),
        unitPricePerKg: s(source.unitPricePerKg),
        shippingCost: s(source.shippingCost) || "0",
        otherCost: s(source.otherCost) || "0",
        moisturePercent: s(source.moisturePercent),
        densityGPerL: s(source.densityGPerL),
        waterActivity: s(source.waterActivity),
        locationId: s(source.locationId),
        note: s(source.note),
      }));
    }
  }, [source]);
  const [existingDraft, setExistingDraft] = useState<CoffeeDraft>(coffeeFrom(coffee));
  const [newDraft, setNewDraft] = useState<CoffeeDraft>(emptyCoffee());
  const [showCoffee, setShowCoffee] = useState(false);
  const [forceNew, setForceNew] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    supplierId: s(source?.supplierId),
    purchaseDate: todayTaipei(),
    receivedAt: nowTaipeiLocal(),
    invoiceNo: "",
    lotCode: "",
    purchasedWeightG: "",
    receivedWeightG: "",
    unitPricePerKg: s(source?.unitPricePerKg),
    shippingCost: s(source?.shippingCost) || "0",
    otherCost: s(source?.otherCost) || "0",
    moisturePercent: s(source?.moisturePercent),
    densityGPerL: s(source?.densityGPerL),
    waterActivity: s(source?.waterActivity),
    locationId: s(source?.locationId),
    note: s(source?.note),
  });
  const draft = beanMode === "new" ? newDraft : existingDraft;
  const coffeeReadOnly = restock || (!copy && beanMode === "existing");
  const setDraft = (patch: Partial<CoffeeDraft>) => (beanMode === "new" ? setNewDraft({ ...newDraft, ...patch }) : setExistingDraft({ ...existingDraft, ...patch }));
  const dup = useMemo(() => {
    const name = (beanMode === "new" ? newDraft.nameZh : "").trim();
    if (!name) return null;
    return allCoffees.find((c) => !c.archivedAt && String(c.nameZh).trim() === name) ?? null;
  }, [allCoffees, beanMode, newDraft.nameZh]);
  const selectedCoffee = allCoffees.find((c) => c.id === existingId);
  const coffeeChanged = copy && beanMode === "existing" && selectedCoffee && COFFEE_KEYS.some((k) => s(selectedCoffee[k]) !== existingDraft[k]);
  const hydratedCoffeeId = useRef<string | null>(null);
  useEffect(() => {
    const src = selectedCoffee ?? (coffee && coffee.id === existingId ? coffee : null);
    if (!existingId || !src || hydratedCoffeeId.current === existingId) return;
    setExistingDraft(coffeeFrom(src));
    hydratedCoffeeId.current = existingId;
  }, [coffee, existingId, selectedCoffee]);

  if (loading) return <p className="text-sm text-muted">載入中…</p>;
  if ((copy || restock) && !source) return <Notice tone="warning">找不到這筆生豆採購（可能已被刪除）。</Notice>;

  const title = restock ? "加貨：同一支豆子新增一批" : copy ? "複製生豆進貨：可改成其他豆子" : "新增生豆進貨";
  const desc = restock ? "豆子固定為同一支，另開新的進貨批次。每次進貨成本分開計算，同一支豆子的總庫存會加總。儲存前不會更動庫存，也不會改原紀錄。" : copy ? "帶入舊資料，所有內容都能改。日期為今天，批號、發票與數量已清空。儲存前不會更動庫存。" : "新豆子直接在這裡填寫，也可選既有豆子。";

  const submit = async (asNew = false) => {
    setPending(true);
    try {
      const useNew = restock ? false : asNew || forceNew || beanMode === "new";
      if (!useNew && !existingId) {
        toast("請選擇既有豆子，或改為新豆子", "error");
        return;
      }
      if (useNew && !newDraft.nameZh.trim() && !(asNew && existingDraft.nameZh.trim())) {
        toast("請填寫新豆子名稱", "error");
        return;
      }
      if (!form.purchasedWeightG || !form.receivedWeightG || !form.unitPricePerKg) {
        toast("請填寫採購數量、實際入庫數量與單價", "error");
        return;
      }
      if (coffeeChanged && !asNew) {
        toast("豆子資料已修改。直接入庫不會改原本的豆子，也不會保留這些修改。請按「存成新豆子」，或把豆子資料改回原值。", "error");
        return;
      }
      const payload: Record<string, unknown> = {
        ...form,
        coffeeId: useNew ? null : existingId,
        restockOfGreenLotId: restock ? source?.id : null,
        newCoffee: useNew ? { ...(asNew ? existingDraft : newDraft), nameZh: (asNew ? existingDraft.nameZh : newDraft.nameZh).trim() } : null,
      };
      const r = await callOp<{ id: string; lotId: string; coffeeId?: string }>("green.receive", payload);
      if (!r.ok) {
        toast(r.error, "error");
        return;
      }
      toast("生豆已入庫");
      onDone(r.data!.lotId, r.data!.coffeeId ?? (useNew ? null : existingId), r.data!.id);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <PageHeader title={title} description={desc} back={{ href: next ?? "/green/", label: "生豆進貨" }} />
      <form
        data-form-grid
        noValidate
        className="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5">
          <h2 className="text-[15px] font-semibold">豆子</h2>
          {!restock && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`min-h-11 rounded-lg border px-4 text-sm ${beanMode === "existing" ? "border-primary bg-primary-soft" : "border-border"}`} onClick={() => setBeanMode("existing")}>
                既有豆子
              </button>
              <button type="button" className={`min-h-11 rounded-lg border px-4 text-sm ${beanMode === "new" ? "border-primary bg-primary-soft" : "border-border"}`} onClick={() => setBeanMode("new")}>
                新豆子
              </button>
            </div>
          )}
          {restock ? (
            <p className="text-sm">
              {coffee?.nameZh ?? source?.coffeeName} <span className="text-muted">（同一支豆子，不可改）</span>
            </p>
          ) : beanMode === "existing" ? (
            <label className="grid gap-1 text-sm">
              既有豆子
              <select className={field} value={existingId} onChange={(e) => setExistingId(e.target.value)}>
                <option value="">請選擇…</option>
                {coffees.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="grid gap-1 text-sm">
              新豆子名稱
              <input className={field} value={newDraft.nameZh} onChange={(e) => setNewDraft({ ...newDraft, nameZh: e.target.value })} />
            </label>
          )}
          {dup && beanMode === "new" && (
            <Notice tone="warning">
              <span className="flex flex-wrap items-center justify-between gap-3">
                已有同名豆子「{dup.nameZh}」。可以改用既有豆子，或仍建立另一支同名豆子。
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-border px-3 text-sm"
                  onClick={() => {
                    setBeanMode("existing");
                    setExistingId(dup.id);
                  }}
                >
                  改用既有豆子
                </button>
              </span>
            </Notice>
          )}
          {coffeeChanged && (
            <Notice tone="warning">
              <span className="flex flex-wrap items-center justify-between gap-3">
                你改了豆子本身的資料。直接按「入庫」不會改原本的豆子，這些修改也不會帶入。請按「存成新豆子」以保留修改。
                <button type="button" className="min-h-11 rounded-lg bg-primary px-3 text-sm text-primary-fg" onClick={() => void submit(true)}>
                  存成新豆子
                </button>
              </span>
            </Notice>
          )}
          <button type="button" className="justify-self-start text-sm text-primary" onClick={() => setShowCoffee((v) => !v)}>
            {showCoffee ? "收合豆子資料" : "豆子資料（選填）"}
          </button>
          {showCoffee && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["nameEn", "英文名稱"],
                  ["brandName", "品牌商品名稱"],
                  ["country", "產國"],
                  ["region", "產區"],
                  ["farm", "莊園"],
                  ["producer", "生產者"],
                  ["variety", "品種"],
                  ["process", "處理法"],
                  ["altitude", "海拔"],
                  ["grade", "等級"],
                  ["originFlavorNotes", "原始風味"],
                  ["restStartDays", "建議養豆開始天數"],
                  ["peakFromDays", "最佳飲用起始天數"],
                  ["peakToDays", "最佳飲用結束天數"],
                  ["shelfLifeDays", "預設保存期限"],
                  ["freshnessNote", "賞味備註"],
                  ["note", "豆子備註"],
                ] as Array<[keyof CoffeeDraft, string]>
              ).map(([k, label]) => (
                <label key={k} className="grid gap-1 text-sm">
                  {label}
                  <input className={field} value={draft[k]} onChange={(e) => setDraft({ [k]: e.target.value })} readOnly={coffeeReadOnly} disabled={restock} />
                </label>
              ))}
              {beanMode === "existing" && !restock && <p className="sm:col-span-2 text-xs text-muted">{copy ? "複製時修改豆子資料不會寫回原本的豆子。若要保留修改，請存成新豆子。" : "要修改豆子資料，請到這支豆子的生豆紀錄按『修改豆子資料』。"}</p>}
            </div>
          )}
        </section>
        <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 sm:grid-cols-2">
          <h2 className="text-[15px] font-semibold sm:col-span-2">採購資訊</h2>
          <label className="grid gap-1 text-sm">
            供應商
            <select className={field} value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              <option value="">（未選擇）</option>
              {suppliers.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            採購日期
            <input className={field} type="date" required value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            入庫時間
            <input className={field} type="datetime-local" required value={form.receivedAt} onChange={(e) => setForm({ ...form, receivedAt: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            發票／單據號碼
            <input className={field} value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} />
          </label>
        </section>
        <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 sm:grid-cols-2">
          <h2 className="text-[15px] font-semibold sm:col-span-2">數量與成本</h2>
          <label className="grid gap-1 text-sm">
            採購數量（g）
            <input className={field} inputMode="decimal" required value={form.purchasedWeightG} onChange={(e) => setForm({ ...form, purchasedWeightG: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            實際入庫數量（g）
            <input className={field} inputMode="decimal" required value={form.receivedWeightG} onChange={(e) => setForm({ ...form, receivedWeightG: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            {copy || restock ? "上次單價（每公斤，可改）" : "單價（每公斤）"}
            <input className={field} inputMode="decimal" required value={form.unitPricePerKg} onChange={(e) => setForm({ ...form, unitPricePerKg: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            運費
            <input className={field} inputMode="decimal" value={form.shippingCost} onChange={(e) => setForm({ ...form, shippingCost: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            其他採購費用
            <input className={field} inputMode="decimal" value={form.otherCost} onChange={(e) => setForm({ ...form, otherCost: e.target.value })} />
          </label>
        </section>
        <section className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 sm:grid-cols-2">
          <h2 className="text-[15px] font-semibold sm:col-span-2">品質與儲存</h2>
          <label className="grid gap-1 text-sm">
            含水率（%）
            <input className={field} inputMode="decimal" value={form.moisturePercent} onChange={(e) => setForm({ ...form, moisturePercent: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            密度（g/L）
            <input className={field} inputMode="decimal" value={form.densityGPerL} onChange={(e) => setForm({ ...form, densityGPerL: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            水活性（選填）
            <input className={field} inputMode="decimal" value={form.waterActivity} onChange={(e) => setForm({ ...form, waterActivity: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            儲存位置
            <select className={field} value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
              <option value="">（未選擇）</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2">
            備註
            <textarea className={`${field} h-24 py-2`} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
        </section>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "儲存中…" : "入庫"}
          </Button>
          {dup && beanMode === "new" && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => { setForceNew(true); void submit(false); }}>
              仍建立同名豆子
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

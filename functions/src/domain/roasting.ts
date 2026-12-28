import { D, toDb, type Num, percent, Decimal } from "../../../src/lib/decimal";
import { DomainError } from "../../../src/lib/errors";
import { addDaysYmd, restDays } from "../../../src/lib/time";
import { newId, nowIso, type Doc, type Tx } from "../tx";
import { confirmOr, warn } from "../soft";
import { C, type Actor, type InvLot } from "../types";
import { audit, nextNumber } from "./core";
import { createLot, ensureCoffeeItem, post } from "./inventory";

export interface RoastTimings {
  dryEndSec?: number | null;
  firstCrackStartSec?: number | null;
  dropSec?: number | null;
}

/** 依實際輸入的事件時間計算各期；缺少事件時回傳 null，不推估 */
export function computePhases(t: RoastTimings) {
  const total = t.dropSec ?? null;
  const drying = t.dryEndSec ?? null;
  const maillard = t.dryEndSec != null && t.firstCrackStartSec != null ? t.firstCrackStartSec - t.dryEndSec : null;
  const development = t.firstCrackStartSec != null && t.dropSec != null ? t.dropSec - t.firstCrackStartSec : null;
  // 事件時間順序不對時只提醒，不計算該段（照樣存檔）
  const okM = maillard == null || maillard >= 0;
  const okD = development == null || development >= 0;
  if (!okM) warn("一爆時間早於轉黃點，梅納段沒有計算，請確認時間");
  if (!okD) warn("下豆時間早於一爆時間，發展段沒有計算，請確認時間");
  const dev = okD ? development : null;
  const dtr = dev != null && total ? percent(dev, total) : null;
  return { totalTimeSec: total, dryingPhaseSec: drying, maillardPhaseSec: okM ? maillard : null, developmentPhaseSec: dev, dtrPercent: dtr };
}

const present = (v: unknown) => v != null && v !== "";
export const hasWeight = (v: unknown): v is Num => present(v);

/** 失重率 = (投入 − 產出) ÷ 投入 × 100%。任一重量未填時回傳 null，不丟錯、不當成 0。 */
export function weightLoss(greenG: Num | null | undefined, roastedG: Num | null | undefined): Decimal | null {
  if (hasWeight(greenG) && D(greenG).lte(0)) throw new DomainError("生豆與熟豆重量必須大於 0");
  if (hasWeight(roastedG) && D(roastedG).lte(0)) throw new DomainError("生豆與熟豆重量必須大於 0");
  if (!hasWeight(greenG) || !hasWeight(roastedG)) return null;
  const g = D(greenG);
  const r = D(roastedG);
  if (r.gt(g)) throw new DomainError("出爐熟豆重量不可大於投入生豆重量");
  return percent(g.sub(r), g)!;
}

export interface RoastExtraCost {
  category: "ROAST_ENERGY" | "ROAST_LABOR" | "CONSUMABLES";
  amount: Num;
  isEstimate: boolean;
  calcNote?: string | null;
}

export interface RoastEventInput {
  timeSec: number;
  type: string;
  btC?: Num | null;
  etC?: Num | null;
  heat?: string | null;
  airflow?: string | null;
  drumSpeed?: string | null;
  note?: string | null;
}

export interface CreateRoastInput {
  /** 生豆批次（選填）；沒有生豆採購時改填 coffeeId，生豆成本以 0 計 */
  greenLotId?: string | null;
  coffeeId?: string | null;
  roasterId?: string | null;
  roastedAt?: string | null;
  greenWeightG?: Num | null;
  roastedWeightG?: Num | null;
  chargeTempC?: Num | null;
  turningPointSec?: number | null;
  turningPointTempC?: Num | null;
  dryEndSec?: number | null;
  firstCrackStartSec?: number | null;
  firstCrackEndSec?: number | null;
  dropSec?: number | null;
  dropTempC?: Num | null;
  roastLevel?: string | null;
  targetProfile?: string | null;
  result?: string | null;
  qualityRating?: number | null;
  note?: string | null;
  restStartDays?: number | null;
  peakFromDays?: number | null;
  peakToDays?: number | null;
  shelfLifeDays?: number | null;
  copiedFromId?: string | null;
  extraCosts?: RoastExtraCost[];
  events?: RoastEventInput[];
}

const nn = (v: Num | null | undefined, dp: number) => (v == null || v === "" ? null : toDb(v, dp));
const dbWeight = (v: Num | null | undefined) => (hasWeight(v) ? toDb(v, 3) : null);
const dbLoss = (loss: Decimal | null) => (loss == null ? null : toDb(loss, 3));

/** 未選豆子時的顯示名稱：有備註用前幾個字，否則「未指定豆子」 */
export function pendingRoastName(note?: string | null) {
  const t = (note ?? "").trim();
  return t ? t.slice(0, 20) : "未指定豆子";
}

function roastAuditWeights(green: Num | null | undefined, roasted: Num | null | undefined, loss: Decimal | null) {
  const g = hasWeight(green) ? `${green}g` : "未記錄投入";
  const r = hasWeight(roasted) ? `${roasted}g` : "未記錄出爐";
  return `${g} → ${r}${loss != null ? `（失重 ${loss}%）` : ""}`;
}

/** 不影響庫存的紀錄欄位（新增與修改共用） */
function recordFields(input: CreateRoastInput, phases: ReturnType<typeof computePhases>) {
  return {
    chargeTempC: nn(input.chargeTempC, 1),
    turningPointSec: input.turningPointSec ?? null,
    turningPointTempC: nn(input.turningPointTempC, 1),
    dryEndSec: input.dryEndSec ?? null,
    firstCrackStartSec: input.firstCrackStartSec ?? null,
    firstCrackEndSec: input.firstCrackEndSec ?? null,
    dropSec: input.dropSec ?? null,
    dropTempC: nn(input.dropTempC, 1),
    totalTimeSec: phases.totalTimeSec,
    dryingPhaseSec: phases.dryingPhaseSec,
    maillardPhaseSec: phases.maillardPhaseSec,
    developmentPhaseSec: phases.developmentPhaseSec,
    dtrPercent: phases.dtrPercent ? toDb(phases.dtrPercent, 3) : null,
    roastLevel: input.roastLevel ?? null,
    targetProfile: input.targetProfile ?? null,
    result: input.result ?? null,
    qualityRating: input.qualityRating ?? null,
    note: input.note ?? null,
    restStartDays: input.restStartDays ?? null,
    peakFromDays: input.peakFromDays ?? null,
    peakToDays: input.peakToDays ?? null,
    shelfLifeDays: input.shelfLifeDays ?? null,
    events: (input.events ?? []).map((e) => ({ id: newId(), timeSec: e.timeSec, type: e.type, btC: nn(e.btC, 1), etC: nn(e.etC, 1), heat: e.heat ?? null, airflow: e.airflow ?? null, drumSpeed: e.drumSpeed ?? null, note: e.note ?? null })),
  };
}

async function resolveRoaster(tx: Tx, roasterId?: string | null) {
  if (roasterId) return tx.must(C.roasters, roasterId, "烘豆機");
  const list = await tx.query(C.roasters, [], { orderBy: "name", limit: 1 });
  if (!list[0]) throw new DomainError("還沒有烘豆機，請先在系統設定新增");
  return list[0];
}

/** 生豆批次（可沒有）與咖啡豆；兩個都沒選時為待補資料 */
async function roastSource(tx: Tx, input: CreateRoastInput) {
  const green = input.greenLotId ? await tx.must(C.greenLots, input.greenLotId, "生豆批次") : null;
  const coffeeId = (green?.coffeeId as string | undefined) ?? input.coffeeId ?? null;
  if (!coffeeId) return { green, coffee: null, greenLot: null };
  const coffee = await tx.must(C.coffees, coffeeId, "咖啡豆");
  const greenLot = green?.invLotId ? await tx.get<InvLot>(C.lots, green.invLotId as string) : null;
  if (!green) warn("這批沒有對應的生豆採購，生豆成本以 0 計算、不扣生豆庫存；之後可以在烘焙紀錄補選生豆批次");
  return { green, coffee, greenLot };
}

function capacityWarn(roaster: Doc, greenWeightG: Num | null | undefined) {
  if (!hasWeight(greenWeightG)) return;
  if (roaster.maxCapacityG && D(greenWeightG).gt(roaster.maxCapacityG as string)) warn(`投入量 ${greenWeightG}g 超過 ${roaster.name} 最大容量 ${roaster.maxCapacityG}g`);
}

function greenCostOf(greenLot: InvLot | null, greenWeightG: Num | null | undefined, hasCoffee: boolean): Decimal | null {
  if (!hasCoffee) return null;
  if (!hasWeight(greenWeightG)) return greenLot ? null : D(0);
  return greenLot ? D(greenWeightG).mul(greenLot.unitCost) : D(0);
}

function roastedUnitCostOf(greenCost: Decimal | null, extraTotal: Decimal, roastedWeightG: Num | null | undefined): Decimal | null {
  if (greenCost == null || !hasWeight(roastedWeightG)) return null;
  return greenCost.add(extraTotal).div(roastedWeightG);
}

/** 舊資料沒有 greenIssuedG：已過帳且有生豆批次與投入重量時，視為已扣該重量 */
function issuedGreenG(rb: Doc): Decimal {
  if (rb.greenIssuedG != null && rb.greenIssuedG !== "") return D(rb.greenIssuedG as string);
  if (rb.status === "DRAFT") return D(0);
  if (rb.greenLotId && hasWeight(rb.greenWeightG)) return D(rb.greenWeightG as string);
  return D(0);
}

function postedRoastedG(rb: Doc): Decimal {
  if (rb.roastedPostedG != null && rb.roastedPostedG !== "") return D(rb.roastedPostedG as string);
  if (rb.invLotId && hasWeight(rb.roastedWeightG)) return D(rb.roastedWeightG as string);
  return D(0);
}

async function ensureRoastedLot(
  tx: Tx,
  opts: {
    coffee: Doc;
    batchId: string;
    batchNo: string;
    roastedAt: string;
    shelfLifeDays?: number | null;
    unitCost: Decimal | null;
    existingLotId?: string | null;
  },
) {
  if (opts.existingLotId) {
    const lot = await tx.get<InvLot>(C.lots, opts.existingLotId);
    if (lot) return lot;
  }
  const roastedItem = await ensureCoffeeItem(tx, opts.coffee.id, "ROASTED");
  const shelf = opts.shelfLifeDays ?? (opts.coffee.shelfLifeDays as number | null);
  return createLot(tx, {
    itemId: roastedItem.id,
    lotCode: opts.batchNo,
    unitCost: opts.unitCost ?? 0,
    roastBatchId: opts.batchId,
    producedAt: opts.roastedAt,
    coffeeId: opts.coffee.id,
    expiryDate: shelf != null ? addDaysYmd(new Date(opts.roastedAt), shelf) : null,
    expirySource: shelf == null ? null : opts.shelfLifeDays != null ? "烘焙批次覆寫保存期限" : "咖啡豆預設保存期限",
  });
}

export async function createRoastBatch(tx: Tx, input: CreateRoastInput, actor: Actor) {
  const { green, coffee, greenLot } = await roastSource(tx, input);
  const roaster = await resolveRoaster(tx, input.roasterId);
  const roastedAt = input.roastedAt || nowIso();
  capacityWarn(roaster, input.greenWeightG);
  if (input.qualityRating != null && (input.qualityRating < 1 || input.qualityRating > 10)) throw new DomainError("品質評價需介於 1–10");
  const loss = weightLoss(input.greenWeightG, input.roastedWeightG);
  const phases = computePhases(input);
  const extras = input.extraCosts ?? [];
  const extraTotal = extras.reduce((s, c) => s.add(c.amount), D(0));
  const pending = !coffee;
  const greenCost = greenCostOf(greenLot, input.greenWeightG, !!coffee);
  const roastedUnitCost = roastedUnitCostOf(greenCost, extraTotal, input.roastedWeightG);

  const batchNo = await nextNumber(tx, "RB");
  const batch = tx.create(C.roastBatches, {
    batchNo,
    greenLotId: green?.id ?? null,
    greenLotCode: (green?.lotCode as string | undefined) ?? null,
    coffeeId: coffee?.id ?? null,
    coffeeName: coffee ? coffee.nameZh : pendingRoastName(input.note),
    roasterId: roaster.id,
    roasterName: roaster.name,
    roastedAt,
    status: pending ? "DRAFT" : "POSTED",
    greenWeightG: dbWeight(input.greenWeightG),
    roastedWeightG: dbWeight(input.roastedWeightG),
    weightLossPercent: dbLoss(loss),
    ...recordFields(input, phases),
    copiedFromId: input.copiedFromId ?? null,
    greenCostTotal: greenCost == null ? null : toDb(greenCost, 2),
    invLotId: "",
    greenIssuedG: "0",
    roastedPostedG: "0",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  for (const c of extras) {
    tx.create(C.costs, { category: c.category, target: "ROAST_BATCH", amount: toDb(c.amount, 2), isEstimate: c.isEstimate, occurredOn: addDaysYmd(new Date(roastedAt), 0), roastBatchId: batch.id, productionOrderId: null, orderId: null, calcNote: c.calcNote ?? null, note: null, createdAt: nowIso() });
  }

  let roastedLot: InvLot | null = null;
  let greenIssued = D(0);
  let roastedPosted = D(0);
  if (!pending) {
    const groupId = newId();
    if (greenLot && hasWeight(input.greenWeightG)) {
      await post(tx, { lotId: greenLot.id, type: "ROAST_ISSUE", quantity: D(input.greenWeightG).neg(), refType: "RoastBatch", refId: batch.id, groupId, actor, occurredAt: roastedAt, note: `烘焙 ${batchNo}` });
      greenIssued = D(input.greenWeightG);
    }
    if (hasWeight(input.roastedWeightG)) {
      roastedLot = await ensureRoastedLot(tx, { coffee: coffee!, batchId: batch.id, batchNo, roastedAt, shelfLifeDays: input.shelfLifeDays, unitCost: roastedUnitCost });
      await post(tx, { lotId: roastedLot.id, type: "ROAST_OUTPUT", quantity: input.roastedWeightG, refType: "RoastBatch", refId: batch.id, groupId, actor, occurredAt: roastedAt, note: `烘焙 ${batchNo}` });
      roastedPosted = D(input.roastedWeightG);
    }
  }
  await tx.update(C.roastBatches, batch.id, { invLotId: roastedLot?.id ?? "", greenIssuedG: toDb(greenIssued, 3), roastedPostedG: toDb(roastedPosted, 3) });
  audit(tx, actor, "roast.create", "RoastBatch", batch.id, pending ? `待補資料 ${batchNo}：${pendingRoastName(input.note)}` : `烘焙 ${batchNo}：${roastAuditWeights(input.greenWeightG, input.roastedWeightG, loss)}`);
  return { batch: { ...batch, invLotId: roastedLot?.id ?? "", status: pending ? "DRAFT" : "POSTED" }, roastedLot, roastedUnitCost: roastedUnitCost ? roastedUnitCost.toDecimalPlaces(6) : null, weightLossPercent: loss, phases };
}

export { freshnessOf } from "../../../src/lib/freshness";

// ───────────── 修改／刪除烘焙批次 ─────────────

/** 熟豆批次上「非本次烘焙、也非杯測／試喝」的異動（分裝、出貨、報廢、盤點等）；有的話不能改重量或刪除 */
async function roastedLotUsage(tx: Tx, rb: Doc) {
  if (!rb.invLotId) return { lot: null as InvLot | null, used: false };
  const lot = await tx.get<InvLot>(C.lots, rb.invLotId as string);
  if (!lot) return { lot: null as InvLot | null, used: false };
  const txs = await tx.query(C.txs, [["lotId", "==", lot.id]]);
  // 依來源分組加總：已撤銷／沖銷而淨額為 0 的異動不算使用；杯測、試喝耗用不擋
  const net = new Map<string, { sum: Decimal; types: Set<string> }>();
  for (const t of txs) {
    if (t.refType === "RoastBatch" && t.refId === rb.id) continue;
    const key = t.reversesId ? `tx:${t.reversesId}` : t.refType === "MANUAL" ? `tx:${t.id}` : `${t.refType}:${t.refId}`;
    const g = net.get(key) ?? { sum: D(0), types: new Set<string>() };
    g.sum = g.sum.add(t.quantity as string);
    g.types.add(t.type as string);
    net.set(key, g);
  }
  const used = [...net.values()].some((g) => !g.sum.isZero() && ![...g.types].every((x) => x === "CUPPING_USE" || x === "TASTING_USE"));
  return { lot, used: used || D(lot.reserved).gt(0) };
}

/** 依烘焙日期重新計算杯測、手沖的「烘後天數」與批次顯示資訊 */
async function syncLabRecords(tx: Tx, rb: Doc) {
  for (const col of [C.cuppings, C.brews]) {
    const at = col === C.cuppings ? "cuppedAt" : "brewedAt";
    const what = col === C.cuppings ? "杯測" : "手沖";
    for (const s of await tx.query(col, [["roastBatchId", "==", rb.id]])) {
      if ((s[at] as string) < (rb.roastedAt as string)) warn(`烘焙時間晚於這批已有的${what}紀錄（${String(s[at]).slice(0, 16).replace("T", " ")}），請確認時間`);
      await tx.update(col, s.id, { batchNo: rb.batchNo, coffeeId: rb.coffeeId, coffeeName: rb.coffeeName, restDays: restDays(new Date(rb.roastedAt as string), new Date(s[at] as string)) });
    }
  }
}

/**
 * 修改烘焙批次：
 * - 時間、溫度、評價、事件、烘豆機等可隨時修改；杯測／手沖的烘後天數、熟豆到期日一併更新。
 * - 生豆批次、重量、成本變動時，只補記尚未入帳的數量，或依差額補扣／退回；
 *   熟豆已被分裝、出貨、保留或盤點調整時不可再改這些欄位。
 * - 待補資料選定豆子後才記錄已知的庫存異動。
 */
export async function updateRoastBatch(tx: Tx, id: string, input: CreateRoastInput, actor: Actor) {
  const cur = await tx.must(C.roastBatches, id, "烘焙批次");
  const green = input.greenLotId ? await tx.must(C.greenLots, input.greenLotId, "生豆批次") : null;
  const coffeeId = (green?.coffeeId as string | undefined) ?? input.coffeeId ?? (cur.status === "DRAFT" ? null : (cur.coffeeId as string | null));
  const coffee = coffeeId ? ((await tx.get(C.coffees, coffeeId)) ?? { id: coffeeId, nameZh: cur.coffeeName, shelfLifeDays: null }) : null;
  const coffeeChanged = (coffee?.id ?? null) !== ((cur.coffeeId as string | null) ?? null);
  if (coffeeChanged && coffee && cur.coffeeId) warn(`這批烘焙改成咖啡豆「${coffee.nameZh}」，熟豆庫存與這批的杯測、手沖紀錄一起改到新的咖啡豆`);
  const roaster = await resolveRoaster(tx, input.roasterId || (cur.roasterId as string));
  const roastedAt = input.roastedAt || (cur.roastedAt as string);
  capacityWarn(roaster, input.greenWeightG);
  if (input.qualityRating != null && (input.qualityRating < 1 || input.qualityRating > 10)) throw new DomainError("品質評價需介於 1–10");
  const loss = weightLoss(input.greenWeightG, input.roastedWeightG);
  const phases = computePhases(input);
  const newGreenLot = green?.invLotId ? await tx.get<InvLot>(C.lots, green.invLotId as string) : null;
  const oldGreen = cur.greenLotId ? await tx.get(C.greenLots, cur.greenLotId as string) : null;
  const oldCosts = (await tx.query(C.costs, [["roastBatchId", "==", id]])).filter((c) => c.target === "ROAST_BATCH");
  const extras = input.extraCosts ?? [];
  const oldExtra = oldCosts.reduce((s, c) => s.add(c.amount as string), D(0));
  const newExtra = extras.reduce((s, c) => s.add(c.amount), D(0));
  const sameGreen = (green?.id ?? null) === ((cur.greenLotId as string | null) ?? null);
  const pending = !coffee;
  const greenCost = pending ? null : sameGreen && hasWeight(input.greenWeightG) && hasWeight(cur.greenWeightG) && D(input.greenWeightG).eq(cur.greenWeightG as string) && cur.greenCostTotal != null ? D(cur.greenCostTotal as string) : greenCostOf(newGreenLot, input.greenWeightG, true);
  const roastedUnitCost = roastedUnitCostOf(greenCost, newExtra, input.roastedWeightG);
  const { lot, used } = await roastedLotUsage(tx, cur);
  const batchNo = cur.batchNo as string;
  if (!green && !sameGreen && coffee) warn("這批改成沒有對應的生豆採購，生豆成本以 0 計算");

  const prevIssued = issuedGreenG(cur);
  const prevPosted = postedRoastedG(cur);
  const nextIssued = !pending && newGreenLot && hasWeight(input.greenWeightG) ? D(input.greenWeightG) : D(0);
  const nextPosted = !pending && hasWeight(input.roastedWeightG) ? D(input.roastedWeightG) : D(0);
  const invChanged = !sameGreen || !prevIssued.eq(nextIssued) || !prevPosted.eq(nextPosted) || !oldExtra.eq(newExtra) || coffeeChanged;

  if (invChanged && !pending) {
    if (used) confirmOr("這批熟豆已被分裝、出貨、保留或盤點調整過。改了生豆批次、重量或成本後，已經分裝或出貨的成本不會跟著變，熟豆庫存也可能變成負數。仍要修改嗎？");
    const groupId = newId();
    const note = `修改烘焙 ${batchNo}`;
    const base = { refType: "RoastBatch", refId: id, groupId, actor, occurredAt: roastedAt };
    if (sameGreen) {
      const diff = prevIssued.sub(nextIssued);
      if (!diff.isZero() && newGreenLot) await post(tx, { ...base, lotId: newGreenLot.id, type: "ROAST_ISSUE", quantity: diff, note: `${note}：投入量 ${cur.greenWeightG ?? "未記錄"}g → ${input.greenWeightG ?? "未記錄"}g` });
    } else {
      const oldLot = oldGreen?.invLotId ? await tx.get<InvLot>(C.lots, oldGreen.invLotId as string) : null;
      if (oldLot && oldLot.status !== "SCRAPPED" && prevIssued.gt(0)) await post(tx, { ...base, lotId: oldLot.id, type: "ROAST_ISSUE", quantity: prevIssued, note: `${note}：改用 ${green?.lotCode ?? "（無生豆採購）"}，退回原領料` });
      if (newGreenLot && nextIssued.gt(0)) await post(tx, { ...base, lotId: newGreenLot.id, type: "ROAST_ISSUE", quantity: nextIssued.neg(), note: `${note}：由 ${oldGreen?.lotCode ?? cur.greenLotCode ?? "（無生豆採購）"} 改用此批` });
    }
    let roastedLot = lot;
    if (nextPosted.gt(0) || prevPosted.gt(0)) {
      if (!roastedLot && coffee) {
        roastedLot = await ensureRoastedLot(tx, { coffee, batchId: id, batchNo, roastedAt, shelfLifeDays: input.shelfLifeDays, unitCost: roastedUnitCost, existingLotId: cur.invLotId as string });
      }
      if (roastedLot) {
        if (roastedUnitCost) await tx.update(C.lots, roastedLot.id, { unitCost: toDb(roastedUnitCost, 6), updatedAt: nowIso() });
        const rdiff = nextPosted.sub(prevPosted);
        if (!rdiff.isZero()) await post(tx, { ...base, lotId: roastedLot.id, type: "ROAST_OUTPUT", quantity: rdiff, note: `${note}：出爐量 ${cur.roastedWeightG ?? "未記錄"}g → ${input.roastedWeightG ?? "未記錄"}g` });
      }
    } else if (lot && roastedUnitCost) {
      await tx.update(C.lots, lot.id, { unitCost: toDb(roastedUnitCost, 6), updatedAt: nowIso() });
    }
  } else if (invChanged && pending && (prevIssued.gt(0) || prevPosted.gt(0))) {
    throw new DomainError("已記錄庫存的烘焙不能改回待補資料");
  }

  for (const c of oldCosts) await tx.delete(C.costs, c.id);
  for (const c of extras) tx.create(C.costs, { category: c.category, target: "ROAST_BATCH", amount: toDb(c.amount, 2), isEstimate: c.isEstimate, occurredOn: addDaysYmd(new Date(roastedAt), 0), roastBatchId: id, productionOrderId: null, orderId: null, calcNote: c.calcNote ?? null, note: null, createdAt: nowIso() });

  let invLotId = (cur.invLotId as string) || "";
  if (!invLotId) {
    const found = (await tx.query(C.lots, [["roastBatchId", "==", id]])).find((l) => l.status !== "SCRAPPED");
    if (found) invLotId = found.id;
  }
  if (!pending && coffee) {
    const shelf = input.shelfLifeDays ?? (coffee.shelfLifeDays as number | null);
    let roastedLot = invLotId ? await tx.get<InvLot>(C.lots, invLotId) : null;
    if (!roastedLot && nextPosted.gt(0)) {
      roastedLot = await ensureRoastedLot(tx, { coffee, batchId: id, batchNo, roastedAt, shelfLifeDays: input.shelfLifeDays, unitCost: roastedUnitCost });
      if (prevPosted.isZero()) {
        await post(tx, { lotId: roastedLot.id, type: "ROAST_OUTPUT", quantity: nextPosted, refType: "RoastBatch", refId: id, groupId: newId(), actor, occurredAt: roastedAt, note: `烘焙 ${batchNo}` });
      }
      invLotId = roastedLot.id;
    }
    if (roastedLot) {
      if (coffeeChanged) {
        const item = await ensureCoffeeItem(tx, coffee.id, "ROASTED");
        await tx.update(C.lots, roastedLot.id, { itemId: item.id, itemName: item.name, coffeeId: coffee.id });
      }
      await tx.update(C.lots, roastedLot.id, {
        producedAt: roastedAt,
        expiryDate: shelf != null ? addDaysYmd(new Date(roastedAt), shelf) : null,
        expirySource: shelf == null ? null : input.shelfLifeDays != null ? "烘焙批次覆寫保存期限" : "咖啡豆預設保存期限",
        ...(roastedUnitCost ? { unitCost: toDb(roastedUnitCost, 6) } : {}),
      });
      invLotId = roastedLot.id;
    }
  }

  const next = await tx.update(C.roastBatches, id, {
    greenLotId: green?.id ?? null,
    greenLotCode: green ? (green.lotCode as string) : sameGreen ? ((cur.greenLotCode as string | null) ?? null) : null,
    greenLotDeleted: green ? false : sameGreen ? (cur.greenLotDeleted ?? false) : false,
    coffeeId: coffee?.id ?? null,
    coffeeName: coffee ? coffee.nameZh : pendingRoastName(input.note ?? (cur.note as string | null)),
    roasterId: roaster.id,
    roasterName: roaster.name,
    roastedAt,
    status: pending ? "DRAFT" : "POSTED",
    greenWeightG: dbWeight(input.greenWeightG),
    roastedWeightG: dbWeight(input.roastedWeightG),
    weightLossPercent: dbLoss(loss),
    greenCostTotal: greenCost == null ? null : toDb(greenCost, 2),
    invLotId,
    greenIssuedG: toDb(pending ? D(0) : nextIssued, 3),
    roastedPostedG: toDb(pending ? D(0) : nextPosted, 3),
    ...recordFields(input, phases),
    updatedAt: nowIso(),
  });
  await syncLabRecords(tx, next);
  audit(tx, actor, "roast.update", "RoastBatch", id, pending ? `更新待補資料 ${batchNo}` : `修改烘焙 ${batchNo}${invChanged ? `：${roastAuditWeights(input.greenWeightG, input.roastedWeightG, loss)}（已調整庫存）` : ""}`);
}

/**
 * 刪除烘焙批次：先提醒有哪些紀錄用到它，確認後只刪這筆烘焙；杯測、手沖保留原本的批號與烘焙日期，標示「烘焙紀錄已刪除」。
 * - 待補資料：直接刪除，不退回任何庫存。
 * - 熟豆還沒被分裝、出貨等使用：退回已扣的生豆、扣回已入庫的熟豆。
 * - 熟豆已被使用：庫存維持現狀（熟豆批次與帳本保留），只刪除烘焙紀錄。
 */
export async function deleteRoastBatch(tx: Tx, id: string, actor: Actor) {
  const cur = await tx.must(C.roastBatches, id, "烘焙批次");
  const cups = await tx.query(C.cuppings, [["roastBatchId", "==", id]]);
  const brews = await tx.query(C.brews, [["roastBatchId", "==", id]]);
  const pending = cur.status === "DRAFT" || !cur.coffeeId;
  const { lot, used } = await roastedLotUsage(tx, cur);
  const notes = [cups.length ? `${cups.length} 筆杯測` : "", brews.length ? `${brews.length} 筆手沖` : ""].filter(Boolean);
  const msgs = [notes.length ? `這批還有 ${notes.join("、")}紀錄（會保留，標示烘焙紀錄已刪除）` : "", used ? "熟豆已被分裝、出貨、保留或盤點調整，刪除後熟豆庫存維持現狀、不退回生豆" : "", pending ? "這筆是待補資料，刪除不會影響庫存" : ""].filter(Boolean);
  if (msgs.length) confirmOr(`${msgs.join("；")}。確定刪除烘焙批次 ${cur.batchNo} 嗎？`);
  for (const [col, list] of [[C.cuppings, cups], [C.brews, brews]] as const) {
    for (const s of list) await tx.update(col, s.id, { roastBatchId: null, roastDeleted: true, sampleRoastedDate: String(cur.roastedAt).slice(0, 10), updatedAt: nowIso() });
  }
  const groupId = newId();
  const note = `刪除烘焙 ${cur.batchNo}`;
  const issued = issuedGreenG(cur);
  if (!pending && !used) {
    const green = cur.greenLotId ? await tx.get(C.greenLots, cur.greenLotId as string) : null;
    const greenLot = green?.invLotId ? await tx.get<InvLot>(C.lots, green.invLotId as string) : null;
    if (lot && D(lot.onHand).gt(0)) await post(tx, { lotId: lot.id, type: "ROAST_OUTPUT", quantity: D(lot.onHand).neg(), refType: "RoastBatch", refId: id, groupId, actor, note });
    if (greenLot && greenLot.status !== "SCRAPPED" && issued.gt(0)) await post(tx, { lotId: greenLot.id, type: "ROAST_ISSUE", quantity: issued, refType: "RoastBatch", refId: id, groupId, actor, note: `${note}：退回生豆` });
    if (lot) await tx.update(C.lots, lot.id, { status: "SCRAPPED", note: `${note}（批次已刪除）`, updatedAt: nowIso() });
  } else if (lot) {
    await tx.update(C.lots, lot.id, { note: `烘焙紀錄 ${cur.batchNo} 已刪除`, updatedAt: nowIso() });
  }
  for (const c of await tx.query(C.costs, [["roastBatchId", "==", id]])) await tx.delete(C.costs, c.id);
  for (const c of await tx.query(C.roastCurves, [["roastBatchId", "==", id]])) {
    for (let i = 0; i < ((c.chunkCount as number) ?? 0); i++) await tx.delete(`${C.roastCurves}/${c.id}/chunks`, String(i));
    await tx.delete(C.roastCurves, c.id);
  }
  await tx.delete(C.roastBatches, id);
  audit(tx, actor, "roast.delete", "RoastBatch", id, pending ? `${note}（待補資料，未動庫存）` : `${note}（${cur.coffeeName}，${cur.greenWeightG ?? "未記錄"}g → ${cur.roastedWeightG ?? "未記錄"}g），已退回生豆`);
}

/** 生豆成本更正後重算烘焙成本；熟豆已分裝、出貨或保留時保留原成本（已進入下游成本），回傳是否有重算 */
export async function recostRoastBatch(tx: Tx, rb: Doc, greenUnitCost: Decimal | string) {
  if (rb.status === "DRAFT" || !rb.coffeeId) return false;
  if (!hasWeight(rb.greenWeightG)) {
    await tx.update(C.roastBatches, rb.id, { greenCostTotal: null, updatedAt: nowIso() });
    return false;
  }
  const { lot, used } = await roastedLotUsage(tx, rb);
  if (used) return false;
  const greenCost = D(rb.greenWeightG as string).mul(greenUnitCost);
  const extras = (await tx.query(C.costs, [["roastBatchId", "==", rb.id]])).filter((c) => c.target === "ROAST_BATCH").reduce((s, c) => s.add(c.amount as string), D(0));
  await tx.update(C.roastBatches, rb.id, { greenCostTotal: toDb(greenCost, 2), updatedAt: nowIso() });
  if (lot && hasWeight(rb.roastedWeightG)) await tx.update(C.lots, lot.id, { unitCost: toDb(greenCost.add(extras).div(rb.roastedWeightG as string), 6), updatedAt: nowIso() });
  return true;
}

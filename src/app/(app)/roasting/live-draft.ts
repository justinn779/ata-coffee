import { TZDate } from "@date-fns/tz";
import { fmtSec, TZ } from "@/lib/time";

/** 平板即時紀錄：每 30 秒一個紀錄點 */
export const STEP = 30;

export type Ctl = { heat: number | null; air: number | null; drum: number | null };
export type LiveRow = Ctl & { bt: number | null };
export type EventKey = "TP" | "DRY_END" | "FC_START" | "FC_END" | "DROP";
export const EVENT_LABEL: Record<EventKey, string> = { TP: "回溫點", DRY_END: "轉黃", FC_START: "一爆", FC_END: "一爆結束", DROP: "下豆" };

export interface LiveDraft {
  greenLotId: string;
  roasterId: string;
  greenWeightG: string;
  chargeTempC: string;
  note: string;
  steps: Ctl;
  /** 目前的火力、風門、鍋速（沿用到之後的紀錄點） */
  ctl: Ctl;
  /** 入豆時刻（epoch ms） */
  startedAt: number;
  /** 入豆時刻（烘焙表單用的本地時間字串） */
  roastedAtLocal: string;
  /** 下豆時間（自入豆起算秒數）；null = 進行中 */
  droppedAt: number | null;
  /** key = 秒數（30 的倍數） */
  rows: Record<string, LiveRow>;
  events: Partial<Record<EventKey, { t: number; bt: number | null }>>;
  beep: boolean;
}

/** 下次開始時沿用的設定 */
export type LivePrefs = Pick<LiveDraft, "roasterId" | "steps" | "ctl" | "beep">;

const KEY = "roast-live-v1";
const PREFS = "roast-live-prefs-v1";

/** 超過此時數的未完成草稿，進入即時頁時先讓烘豆師選擇繼續或開新批次 */
export const LIVE_STALE_MS = 3 * 60 * 60 * 1000;

const read = <T,>(k: string): T | null => {
  try {
    const s = localStorage.getItem(k);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

export const loadLive = () => {
  const d = read<LiveDraft>(KEY);
  return d ? { ...d, note: d.note ?? "" } : null;
};
export const saveLive = (d: LiveDraft) => write(KEY, d);
export const clearLive = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {}
};
export const loadPrefs = () => read<LivePrefs>(PREFS);
export const savePrefs = (p: LivePrefs) => write(PREFS, p);

/** 以入豆時間 startedAt 計算；剛好 3 小時以內不算過期 */
export function isLiveDraftStale(d: LiveDraft, now = Date.now()) {
  return Number.isFinite(d.startedAt) && now - d.startedAt > LIVE_STALE_MS;
}

export function liveElapsedSec(d: LiveDraft, now = Date.now()) {
  if (d.droppedAt != null) return d.droppedAt;
  return Math.max(0, Math.floor((now - d.startedAt) / 1000));
}

/** 選擇畫面用：12/24（四）09:30 */
export function formatLiveStartedAt(startedAt: number) {
  const d = new TZDate(startedAt, TZ);
  const week = "日一二三四五六"[d.getDay()] ?? "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()}（${week}）${hh}:${mi}`;
}

export function staleLiveSummary(d: LiveDraft, now = Date.now()) {
  const start = formatLiveStartedAt(d.startedAt);
  if (d.droppedAt != null) return `開始時間：${start}・已下豆 ${fmtSec(d.droppedAt)}，尚未過帳`;
  return `開始時間：${start}・已記錄到 ${fmtSec(liveElapsedSec(d, now))}`;
}

/** 取消下豆：拿掉 DROP，不要留 undefined，否則紀錄表讀 e.t 會出錯 */
export function withoutDropEvent(d: LiveDraft): LiveDraft {
  const events = { ...d.events };
  delete events.DROP;
  return { ...d, droppedAt: null, events };
}

/** 依時間排序的紀錄點 */
export function sortedRows(d: LiveDraft) {
  return Object.entries(d.rows)
    .map(([t, r]) => ({ t: Number(t), ...r }))
    .sort((a, b) => a.t - b.t);
}

/** 豆溫上升率（°C／分）：與上一個有溫度的紀錄點比較 */
export function rorAt(rows: Array<{ t: number; bt: number | null }>, t: number) {
  const i = rows.findIndex((r) => r.t === t);
  if (i <= 0 || rows[i].bt == null) return null;
  for (let j = i - 1; j >= 0; j--) {
    const p = rows[j];
    if (p.bt != null) return Math.round((((rows[i].bt as number) - p.bt) / (t - p.t)) * 60 * 10) / 10;
  }
  return null;
}

/** 轉成「開始新一批烘焙」表單的預設值與曲線點 */
export function liveToRoastForm(d: LiveDraft) {
  const mm = (t?: number | null) => (t == null ? "" : fmtSec(t));
  const s = (v?: number | null) => (v == null ? "" : String(v));
  const e = d.events;
  return {
    defaults: {
      greenLotId: d.greenLotId,
      roasterId: d.roasterId,
      roastedAt: d.roastedAtLocal,
      greenWeightG: d.greenWeightG,
      chargeTempC: d.chargeTempC,
      note: d.note ?? "",
      turningPointSec: mm(e.TP?.t),
      turningPointTempC: s(e.TP?.bt),
      dryEndSec: mm(e.DRY_END?.t),
      firstCrackStartSec: mm(e.FC_START?.t),
      firstCrackEndSec: mm(e.FC_END?.t),
      dropSec: mm(d.droppedAt ?? e.DROP?.t),
      dropTempC: s(e.DROP?.bt),
    },
    curvePoints: sortedRows(d).map((r) => ({ t: r.t, bt: r.bt, heat: r.heat, air: r.air, drum: r.drum })),
  };
}

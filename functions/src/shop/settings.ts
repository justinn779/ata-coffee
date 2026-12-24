/**
 * 商城設定（settings/store）。沒有設定的欄位一律用預設值，正式運費、免運門檻、銀行帳號不寫死：
 * 預設值都標記 isDemo，商城畫面與後台會顯示「示範設定」，正式上線前必須在後台填寫。
 */
import type { Firestore } from "firebase-admin/firestore";
import type { Tx } from "../tx";
import { C } from "../types";

export interface StoreSettings {
  open: boolean;
  maintenance: boolean;
  maintenanceMessage: string;
  bank: { bankName: string; bankCode: string; branch: string; accountNo: string; accountName: string; isDemo: boolean; /** 轉帳 QR Code 圖片網址（選填） */ qrImage: string };
  paymentDeadlineHours: number;
  paymentReminderHours: number;
  shipping: { fee: string; freeThreshold: string | null; freeBasis: "AFTER_ITEM_DISCOUNT" | "SUBTOTAL"; isDemo: boolean };
  pickupChannels: Array<{ key: "SEVEN" | "FAMILY"; label: string; enabled: boolean }>;
  logisticsProvider: "MANUAL";
  prepDays: number;
  /** 不出貨的星期（0＝週日） */
  nonShipWeekdays: number[];
  /** 不出貨的日期 YYYY-MM-DD */
  nonShipDates: string[];
  grindOptions: Array<{ key: string; label: string; enabled: boolean }>;
  /** 批次品質限制：出貨日距離賞味期限至少要剩幾天 */
  minShelfDaysAtShip: number;
  maxQtyPerLine: number;
  service: { email: string; phone: string; lineUrl: string; hours: string };
  social: { instagram: string; facebook: string; line: string };
  /** 業者資訊（法規必要揭露）：空白時前台顯示「待補」並列入上線阻擋 */
  business: { name: string; taxId: string; address: string; foodRegNo: string; phone: string };
  lineNotifyEnabled: boolean;
}

export const DEFAULT_STORE: StoreSettings = {
  open: true,
  maintenance: false,
  maintenanceMessage: "",
  bank: { bankName: "示範銀行（請於後台設定）", bankCode: "000", branch: "", accountNo: "0000000000000", accountName: "ATA Coffee（示範）", isDemo: true, qrImage: "" },
  paymentDeadlineHours: 72,
  paymentReminderHours: 24,
  shipping: { fee: "60", freeThreshold: "1500", freeBasis: "AFTER_ITEM_DISCOUNT", isDemo: true },
  pickupChannels: [
    { key: "SEVEN", label: "7-ELEVEN", enabled: true },
    { key: "FAMILY", label: "全家", enabled: true },
  ],
  logisticsProvider: "MANUAL",
  prepDays: 2,
  nonShipWeekdays: [0],
  nonShipDates: [],
  grindOptions: [
    { key: "POUR_OVER", label: "手沖", enabled: true },
    { key: "ESPRESSO", label: "義式", enabled: true },
    { key: "FRENCH_PRESS", label: "法壓", enabled: true },
    { key: "MOKA", label: "摩卡壺", enabled: true },
    { key: "DRIP_MACHINE", label: "美式咖啡機", enabled: true },
    { key: "OTHER", label: "其他（備註說明）", enabled: true },
  ],
  minShelfDaysAtShip: 14,
  maxQtyPerLine: 20,
  service: { email: "", phone: "", lineUrl: "", hours: "" },
  social: { instagram: "", facebook: "", line: "" },
  business: { name: "", taxId: "", address: "", foodRegNo: "", phone: "" },
  lineNotifyEnabled: false,
};

function merge(d: Record<string, unknown> | undefined | null): StoreSettings {
  const s = (d ?? {}) as Partial<StoreSettings>;
  return {
    ...DEFAULT_STORE,
    ...s,
    bank: { ...DEFAULT_STORE.bank, ...(s.bank ?? {}) },
    shipping: { ...DEFAULT_STORE.shipping, ...(s.shipping ?? {}) },
    service: { ...DEFAULT_STORE.service, ...(s.service ?? {}) },
    social: { ...DEFAULT_STORE.social, ...(s.social ?? {}) },
    business: { ...DEFAULT_STORE.business, ...(s.business ?? {}) },
    pickupChannels: s.pickupChannels?.length ? s.pickupChannels : DEFAULT_STORE.pickupChannels,
    grindOptions: s.grindOptions?.length ? s.grindOptions : DEFAULT_STORE.grindOptions,
  };
}

export async function storeSettings(tx: Tx): Promise<StoreSettings> {
  const d = await tx.get(C.settings, "store");
  return merge(d);
}

export async function storeSettingsDb(db: Firestore): Promise<StoreSettings> {
  return merge((await db.collection(C.settings).doc("store").get()).data());
}

/** settings/store 原文。exists=false 代表正式環境還沒有這份設定。 */
export interface StoreSettingsState {
  exists: boolean;
  /** 文件上明確寫著 open: true。缺文件或沒寫 open，都不算管理員已開啟。 */
  openExplicit: boolean;
  settings: StoreSettings;
}

export function readStoreSettingsState(raw: Record<string, unknown> | undefined | null, exists: boolean): StoreSettingsState {
  return {
    exists,
    openExplicit: exists && raw?.open === true,
    settings: merge(exists ? raw : null),
  };
}

export async function storeSettingsState(tx: Tx): Promise<StoreSettingsState> {
  const d = await tx.get(C.settings, "store");
  return readStoreSettingsState(d, !!d);
}

export async function storeSettingsStateDb(db: Firestore): Promise<StoreSettingsState> {
  const snap = await db.collection(C.settings).doc("store").get();
  return readStoreSettingsState(snap.data(), snap.exists);
}

type EnvMap = Record<string, string | undefined>;

function firebaseProjectId(env: EnvMap = process.env): string {
  if (env.GCLOUD_PROJECT) return env.GCLOUD_PROJECT;
  if (env.GOOGLE_CLOUD_PROJECT) return env.GOOGLE_CLOUD_PROJECT;
  if (env.FIREBASE_CONFIG) {
    try {
      const parsed = JSON.parse(env.FIREBASE_CONFIG) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    } catch {
      /* 非正式設定字串時略過 */
    }
  }
  return "";
}

/**
 * 正式環境才套用上線閘門。
 * 本機模擬器（FUNCTIONS_EMULATOR 或 FIRESTORE_EMULATOR_HOST）與 demo 專案（專案 ID 以 demo- 開頭，例如 demo-ata-coffee）維持原本可下單行為。
 * 測試可用 STORE_LAUNCH_GATE=1 強制套用，或 =0 強制關閉。
 */
export function storeLaunchGateEnabled(env: EnvMap = process.env): boolean {
  if (env.STORE_LAUNCH_GATE === "1") return true;
  if (env.STORE_LAUNCH_GATE === "0") return false;
  if (env.FUNCTIONS_EMULATOR === "true") return false;
  if (env.FIRESTORE_EMULATOR_HOST) return false;
  const project = firebaseProjectId(env);
  if (project.startsWith("demo-")) return false;
  // 專案 ID 空白時也套用閘門，避免正式環境誤判成可下單。
  return true;
}

export interface StorefrontAccess {
  open: boolean;
  maintenance: boolean;
  maintenanceMessage: string;
  /** 正式環境尚未具備接單條件時為 true */
  launchHold: boolean;
}

/**
 * 正式環境：沒有 settings/store、收款帳戶仍是示範、或管理員尚未把 open 存成 true，一律視為維護中。
 * 填好正式帳戶不會自動把 open 改成 true。
 */
export function storefrontAccess(state: StoreSettingsState, env: EnvMap = process.env): StorefrontAccess {
  const s = state.settings;
  const launchHold = storeLaunchGateEnabled(env) && (!state.exists || s.bank.isDemo || !state.openExplicit);
  const maintenance = s.maintenance || launchHold;
  return {
    open: s.open && !maintenance && (!storeLaunchGateEnabled(env) || state.openExplicit),
    maintenance,
    maintenanceMessage: s.maintenanceMessage || (launchHold ? "商城維護中" : ""),
    launchHold,
  };
}

// ───────────── 出貨日 ─────────────

const ymd = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);

export function isShipDay(s: StoreSettings, date: string) {
  const wd = new Date(`${date}T12:00:00+08:00`).getUTCDay();
  return !s.nonShipWeekdays.includes(wd) && !s.nonShipDates.includes(date);
}

/** 從今天（臺北）起加上備貨天數，跳過不出貨日；回傳最早可出貨日 */
export function earliestShipDate(s: StoreSettings, now = new Date(), extraDays = 0) {
  let d = new Date(`${ymd(now)}T12:00:00+08:00`);
  let need = Math.max(0, s.prepDays + extraDays);
  for (let guard = 0; guard < 400; guard++) {
    const day = ymd(d);
    if (isShipDay(s, day)) {
      if (need === 0) return day;
      need--;
    }
    d = new Date(d.getTime() + 86400_000);
  }
  return ymd(d);
}

export const addDays = (date: string, n: number) => new Date(new Date(`${date}T12:00:00+08:00`).getTime() + n * 86400_000 + 8 * 3600_000).toISOString().slice(0, 10);

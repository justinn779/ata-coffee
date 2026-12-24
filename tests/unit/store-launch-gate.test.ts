import { describe, expect, it } from "vitest";
import { DEFAULT_STORE, readStoreSettingsState, storeLaunchGateEnabled, storefrontAccess } from "../../functions/src/shop/settings";

const officialBank = { ...DEFAULT_STORE.bank, bankName: "正式銀行", bankCode: "812", accountNo: "123456789012", accountName: "ATA Coffee", isDemo: false };

describe("商城上線閘門的環境判斷", () => {
  it("模擬器與 demo 專案不套用正式閘門", () => {
    expect(storeLaunchGateEnabled({ FUNCTIONS_EMULATOR: "true", GCLOUD_PROJECT: "ata-coffee" })).toBe(false);
    expect(storeLaunchGateEnabled({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "ata-coffee" })).toBe(false);
    expect(storeLaunchGateEnabled({ GCLOUD_PROJECT: "demo-ata-coffee" })).toBe(false);
  });

  it("正式專案 ata-coffee 且不在模擬器時套用閘門", () => {
    expect(storeLaunchGateEnabled({ GCLOUD_PROJECT: "ata-coffee" })).toBe(true);
    expect(storeLaunchGateEnabled({ FIREBASE_CONFIG: JSON.stringify({ projectId: "ata-coffee" }) })).toBe(true);
    expect(storeLaunchGateEnabled({})).toBe(true);
  });

  it("測試可用 STORE_LAUNCH_GATE 強制開關", () => {
    expect(storeLaunchGateEnabled({ STORE_LAUNCH_GATE: "1", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "demo-ata-coffee" })).toBe(true);
    expect(storeLaunchGateEnabled({ STORE_LAUNCH_GATE: "0", GCLOUD_PROJECT: "ata-coffee" })).toBe(false);
  });
});

describe("正式環境四種接單狀態", () => {
  const prod = { STORE_LAUNCH_GATE: "1" };

  it("沒有 settings/store：維護中，不算已開啟", () => {
    const state = readStoreSettingsState(null, false);
    expect(state.openExplicit).toBe(false);
    expect(storefrontAccess(state, prod)).toMatchObject({ open: false, maintenance: true, launchHold: true, maintenanceMessage: "商城維護中" });
  });

  it("帳戶仍是示範：即使 open 為 true 也維護中", () => {
    const state = readStoreSettingsState({ ...DEFAULT_STORE, open: true, maintenance: false }, true);
    expect(storefrontAccess(state, prod)).toMatchObject({ open: false, maintenance: true, launchHold: true });
  });

  it("已填正式帳戶但尚未開啟：維護中", () => {
    const state = readStoreSettingsState({ ...DEFAULT_STORE, open: false, maintenance: false, bank: officialBank }, true);
    expect(state.openExplicit).toBe(false);
    expect(storefrontAccess(state, prod)).toMatchObject({ open: false, maintenance: true, launchHold: true });
  });

  it("正式帳戶且管理員已開啟：可以接單", () => {
    const state = readStoreSettingsState({ ...DEFAULT_STORE, open: true, maintenance: false, bank: officialBank }, true);
    expect(state.openExplicit).toBe(true);
    expect(storefrontAccess(state, prod)).toMatchObject({ open: true, maintenance: false, launchHold: false });
  });

  it("本機或 demo 沒有 settings/store 時仍沿用預設開放", () => {
    const state = readStoreSettingsState(null, false);
    expect(storefrontAccess(state, { GCLOUD_PROJECT: "demo-ata-coffee" })).toMatchObject({ open: true, maintenance: false, launchHold: false });
  });
});

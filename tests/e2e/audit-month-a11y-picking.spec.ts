import { expect, test, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";

const ARTIFACTS = "/opt/cursor/artifacts";
fs.mkdirSync(ARTIFACTS, { recursive: true });

function emulatorDb() {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  if (!getApps().length) initializeApp({ projectId: "demo-ata-coffee" });
  return getFirestore();
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true });
}

test("操作紀錄摘要、月份選項、離島警示、已刪除規格", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const db = emulatorDb();

  const unpaid = (await db.collection("orders").where("paymentStatus", "==", "UNPAID").limit(5).get()).docs[0];
  expect(unpaid).toBeTruthy();
  const orderId = unpaid.id;
  const oldIso = "2026-12-24T05:29:21.344Z";
  await db.collection("auditLogs").add({
    actorId: "demo",
    actorName: "ATA 管理員",
    ip: null,
    action: "order.markPaymentInfoSent",
    entityType: "SalesOrder",
    entityId: orderId,
    summary: `已傳收款資訊 ${oldIso}`,
    data: { paymentInfoSentAt: oldIso },
    createdAt: oldIso,
  });
  await db.collection("auditLogs").add({
    actorId: "demo",
    actorName: "ATA 管理員",
    ip: null,
    action: "order.setPlan",
    entityType: "SalesOrder",
    entityId: orderId,
    summary: "更新預計出貨 2026-12-24",
    data: null,
    createdAt: "2026-12-24T05:30:00.000Z",
  });

  await page.goto(`orders/view/?id=${orderId}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("訂單 SO-");
  await page.getByText("管理資料", { exact: true }).click();
  await expect(page.getByText("已傳收款資訊 2026/12/24 13:29")).toBeVisible();
  await expect(page.getByText("更新預計出貨 2026/12/24")).toBeVisible();
  await expect(page.getByText(oldIso)).toHaveCount(0);
  await expect(page.locator("table").filter({ hasText: "摘要" }).getByText(/2026\/12\/24 13:29/).first()).toBeVisible();
  await shot(page, "audit-order-summary");

  await page.goto("settings/?s=audit");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
  await page.getByRole("textbox", { name: "搜尋" }).fill("已傳收款資訊");
  await expect(page.getByText("已傳收款資訊 2026/12/24 13:29").first()).toBeVisible();
  await expect(page.getByText(oldIso)).toHaveCount(0);
  await shot(page, "audit-settings-summary");

  await page.goto("roasting/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("烘豆紀錄");
  const month = page.getByLabel("月份");
  await expect(month).toBeVisible();
  const labels = await month.locator("option").allTextContents();
  const values = await month.locator("option").evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
  expect(labels[0]).toBe("全部月份");
  expect(labels.slice(1).every((label) => /^\d{4} 年 \d{1,2} 月$/.test(label))).toBe(true);
  expect(values.slice(1).every((value) => /^\d{4}-\d{2}$/.test(value))).toBe(true);
  expect(labels.some((label) => /年 0\d 月/.test(label))).toBe(false);
  await month.evaluate((el: HTMLSelectElement) => {
    el.size = el.options.length;
  });
  await shot(page, "roasting-month-filter");
  await month.evaluate((el: HTMLSelectElement) => {
    el.size = 1;
  });

  await page.goto("orders/new/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("新增訂單");
  const store = page.getByLabel("取貨門市（選填）");
  await expect(store).toHaveAttribute("aria-describedby", "f-pickupStoreName-hint");
  await store.fill("澎湖門市");
  const warn = page.locator("#f-pickupStoreName-warn");
  await expect(warn).toBeVisible();
  await expect(warn).toHaveAttribute("role", "status");
  await expect(store).toHaveAttribute("aria-describedby", "f-pickupStoreName-hint f-pickupStoreName-warn");
  await store.fill("信義門市");
  await expect(page.locator("#f-pickupStoreName-warn")).toHaveCount(0);
  await expect(store).toHaveAttribute("aria-describedby", "f-pickupStoreName-hint");

  const alloc = (await db.collection("allocations").limit(20).get()).docs.find((d) => d.data().status !== "RELEASED" && d.data().sku);
  expect(alloc).toBeTruthy();
  const variantId = String(alloc!.data().variantId);
  const sku = String(alloc!.data().sku);
  const orderForPick = String(alloc!.data().orderId);
  const variantRef = db.collection("variants").doc(variantId);
  const variantSnap = await variantRef.get();
  expect(variantSnap.exists).toBe(true);
  await variantRef.delete();
  try {
    await page.goto(`print/orders/?ids=${orderForPick}&type=picking`);
    await expect(page.getByText(/張訂單 · 列印時間/)).toBeVisible();
    const nameCell = page.locator("tbody tr").filter({ hasText: sku }).locator("td").nth(2);
    await expect(nameCell).toContainText(sku);
    await expect(page.getByText(variantId)).toHaveCount(0);
    await shot(page, "picking-deleted-variant");
  } finally {
    await variantRef.set(variantSnap.data()!);
  }
});

import fs from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
if (!getApps().length) initializeApp({ projectId: "demo-ata-coffee" });

const ARTIFACTS = "/opt/cursor/artifacts";
const LIGHT = "rgb(121, 90, 67)";
const DARK = "rgb(242, 235, 225)";

type Snap = { id: string; data: FirebaseFirestore.DocumentData };

function db(): Firestore {
  return getFirestore();
}

async function snapshot(col: string): Promise<Snap[]> {
  const docs = await db().collection(col).get();
  return docs.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
}

async function clearCollection(col: string) {
  const docs = await db().collection(col).get();
  const batch = db().batch();
  for (const doc of docs.docs) batch.delete(doc.ref);
  if (docs.size) await batch.commit();
}

async function restoreCollection(col: string, rows: Snap[]) {
  await clearCollection(col);
  for (const row of rows) await db().collection(col).doc(row.id).set(row.data);
}

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((value) => {
    document.documentElement.dataset.theme = value;
    localStorage.setItem("theme", value);
  }, theme);
}

async function mascot(page: Page, id: string): Promise<Locator> {
  const icon = page.locator(`svg[data-empty-mascot="${id}"]`);
  await expect(icon).toBeVisible();
  return icon;
}

async function assertMascot(icon: Locator, color: string) {
  await expect(icon).toHaveAttribute("aria-hidden", "true");
  await expect(icon).toHaveAttribute("focusable", "false");
  await expect(icon).toHaveAttribute("width", "64");
  await expect(icon).toHaveAttribute("height", "64");
  await expect(icon).toHaveAttribute("viewBox", "0 0 1024 1024");
  const box = await icon.boundingBox();
  expect(box?.width).toBe(64);
  expect(box?.height).toBe(64);
  const style = await icon.evaluate((el) => {
    const computed = getComputedStyle(el);
    return { color: computed.color, filter: computed.filter };
  });
  expect(style.color).toBe(color);
  expect(style.filter === "none" || style.filter === "").toBe(true);
  expect(style.filter.toLowerCase()).not.toContain("invert");
}

async function shot(page: Page, name: string) {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/${name}`, fullPage: true });
}

test.describe.configure({ mode: "serial" });

test("示範資料下：訂單其他分頁與搜尋無結果不顯示 Ato 線稿", async ({ page }) => {
  await page.goto("orders/?tab=collect");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("訂單管理");
  await expect(page.locator('svg[data-empty-mascot="ato-no-orders"]')).toHaveCount(0);

  await page.goto("orders/?tab=shipped");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("訂單管理");
  await expect(page.locator('svg[data-empty-mascot="ato-no-orders"]')).toHaveCount(0);

  await page.goto("orders/");
  await page.getByLabel("搜尋").fill("___no-such-order___");
  await expect(page.getByText("沒有符合條件的訂單。")).toBeVisible();
  await expect(page.locator('svg[data-empty-mascot="ato-no-orders"]')).toHaveCount(0);

  await page.goto("customers/");
  await page.getByLabel("搜尋").fill("___no-such-customer___");
  await expect(page.getByText("沒有符合條件的資料")).toBeVisible();
  await expect(page.locator('svg[data-empty-mascot="ati-no-customers"]')).toHaveCount(0);
});

test("三個空狀態渲染 64×64 線稿，並依淺色／深色模式上色", async ({ page }) => {
  const orders = await snapshot("orders");
  const customers = await snapshot("customers");
  expect(orders.length).toBeGreaterThan(0);
  expect(customers.length).toBeGreaterThan(0);

  try {
    await clearCollection("orders");
    await clearCollection("customers");

    await page.goto("./");
    await setTheme(page, "light");
    await expect(page.getByText("今天的待辦都完成了，喝杯咖啡吧 ☕")).toBeVisible();
    await assertMascot(await mascot(page, "ati-done"), LIGHT);
    await shot(page, "es01-home-done-light.png");
    await setTheme(page, "dark");
    await assertMascot(await mascot(page, "ati-done"), DARK);
    await shot(page, "es01-home-done-dark.png");

    await page.goto("orders/");
    await setTheme(page, "light");
    await expect(page.getByText("還沒有訂單。收到 IG 私訊下單後，按「新增訂單」建立第一筆。")).toBeVisible();
    await assertMascot(await mascot(page, "ato-no-orders"), LIGHT);
    await shot(page, "es02-orders-empty-light.png");
    await setTheme(page, "dark");
    await assertMascot(await mascot(page, "ato-no-orders"), DARK);
    await shot(page, "es02-orders-empty-dark.png");

    for (const tab of ["collect", "pending", "ship", "shipped"] as const) {
      await page.goto(`orders/?tab=${tab}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("訂單管理");
      await expect(page.locator('svg[data-empty-mascot="ato-no-orders"]')).toHaveCount(0);
    }

    await page.goto("customers/");
    await setTheme(page, "light");
    await expect(page.getByText("還沒有顧客。建立訂單時會自動新增顧客。")).toBeVisible();
    await assertMascot(await mascot(page, "ati-no-customers"), LIGHT);
    await shot(page, "es03-customers-empty-light.png");
    await setTheme(page, "dark");
    await assertMascot(await mascot(page, "ati-no-customers"), DARK);
    await shot(page, "es03-customers-empty-dark.png");
  } finally {
    await restoreCollection("orders", orders);
    await restoreCollection("customers", customers);
  }

  await page.goto("orders/");
  await expect(page.locator('main a[href*="/orders/view/?id="]').first()).toBeVisible();
  await page.goto("customers/");
  await expect(page.locator('main a[href*="/customers/view/?id="]').first()).toBeVisible();
});

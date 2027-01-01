import { expect, test, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";
import { fmtDateTime } from "../../src/lib/time";

function emulatorDb() {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  if (!getApps().length) initializeApp({ projectId: "demo-ata-coffee" });
  return getFirestore();
}

async function orderDateTime(orderId: string) {
  const row = (await emulatorDb().collection("orders").doc(orderId).get()).data();
  return fmtDateTime(row?.orderedAt);
}

const LOCAL = "tests/e2e/b3-followup-screens";
const STORE = "/cursor/stores/bot/phase2-b3-followup-screens";
fs.mkdirSync(LOCAL, { recursive: true });

function storeDir(): string | null {
  try {
    fs.mkdirSync(STORE, { recursive: true });
    fs.accessSync(STORE, fs.constants.W_OK);
    return STORE;
  } catch {
    return null;
  }
}

const store = storeDir();

function writeShot(name: string, bytes: Buffer) {
  fs.writeFileSync(`${LOCAL}/${name}.png`, bytes);
  if (store) fs.writeFileSync(`${store}/${name}.png`, bytes);
}

async function shot(page: Page, name: string) {
  writeShot(name, await page.screenshot({ fullPage: true }));
}

test("B-3 後續：對話框、日期、離島提醒、操作紀錄", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto("orders/?tab=collect");
  await page.locator("table a").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("訂單 SO-");
  const orderUrl = page.url();
  const orderId = new URL(orderUrl).searchParams.get("id");
  expect(orderId).toBeTruthy();
  await expect(page.getByText("單價是下單時的快照")).toBeVisible();
  await expect(page.getByText("單價與商品名稱是下單時的快照")).toHaveCount(0);
  await expect(page.getByText(await orderDateTime(orderId!)).first()).toBeVisible();
  await shot(page, "item7-order-detail-1280");

  const send = page.getByRole("button", { name: "傳收款資訊" });
  if (await send.count()) {
    await send.click();
    await expect(page.getByRole("heading", { name: "傳收款資訊" })).toBeVisible();
    await page.getByRole("button", { name: "只記錄時間" }).click();
    await expect(page.getByRole("button", { name: "再傳一次收款資訊" })).toBeVisible({ timeout: 30_000 });
  }

  await page.getByRole("button", { name: "再傳一次收款資訊" }).click();
  await expect(page.getByRole("heading", { name: "再傳一次收款資訊" })).toBeVisible();
  await expect(page.getByText("再複製一次收款資訊給顧客。這裡不會改已傳時間。")).toBeVisible();
  await expect(page.getByRole("heading", { name: "選範本複製回覆" })).toHaveCount(0);
  await shot(page, "item2-resend-dialog-1280");
  await page.getByRole("button", { name: "關閉" }).click();

  const reply = page.getByRole("button", { name: "選範本複製回覆" });
  if (await reply.count()) {
    await reply.click();
    await expect(page.getByRole("heading", { name: "選範本複製回覆" })).toBeVisible();
    await page.getByRole("button", { name: "關閉" }).click();
  }

  await page.goto("orders/");
  const listed = page.locator("table a").first();
  await expect(listed).toBeVisible();
  const listedId = new URL((await listed.getAttribute("href"))!, "http://127.0.0.1").searchParams.get("id");
  expect(listedId).toBeTruthy();
  await expect(page.getByText(await orderDateTime(listedId!)).first()).toBeVisible();
  await shot(page, "item4-orders-list-1280");

  await page.goto("orders/new/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("新增訂單");
  await page.getByLabel("取貨門市（選填）").fill("澎湖門市");
  const warn = page.getByText("這可能是離島門市，運費與到貨時間可能不同，請確認。");
  await expect(warn).toBeVisible();
  const store = page.getByLabel("取貨門市（選填）");
  const note = page.getByLabel("訂單備註");
  const storeBox = await store.boundingBox();
  const warnBox = await warn.boundingBox();
  const noteBox = await note.boundingBox();
  expect(storeBox && warnBox && noteBox).toBeTruthy();
  expect(warnBox!.y).toBeGreaterThan(storeBox!.y);
  expect(warnBox!.y).toBeLessThan(noteBox!.y);
  await expect(page.getByRole("button", { name: "建立訂單並保留庫存" })).toBeEnabled();
  await shot(page, "item5-island-warning-1280");

  await page.goto(orderUrl);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("訂單 SO-");
  await page.getByRole("button", { name: "更多動作" }).click();
  await page.getByRole("button", { name: "更正時間" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("已傳收款資訊時間").fill("2099-01-01T12:00");
  await dialog.getByRole("button", { name: "更正時間" }).click();
  const alert = dialog.getByText("更正時間不能晚於現在");
  await expect(alert).toBeVisible();
  const size = await alert.evaluate((el) => getComputedStyle(el).fontSize);
  expect(Number.parseFloat(size)).toBeGreaterThanOrEqual(13);
  await shot(page, "item6-dialog-error-1280");
  await page.keyboard.press("Escape");

  await page.goto("settings/?s=audit");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
  await expect(page.getByRole("columnheader", { name: "動作" })).toBeVisible();
  await page.getByRole("textbox", { name: "搜尋" }).fill("建立訂單");
  await expect(page.getByText("建立訂單").first()).toBeVisible();
  await expect(page.locator("code", { hasText: "order.create" })).toHaveCount(0);
  await expect(page.getByLabel("對象類型")).toBeVisible();
  await expect(page.getByLabel("對象類型").locator("option", { hasText: "訂單" })).toHaveCount(1);
  await shot(page, "item8-audit-1280");
});

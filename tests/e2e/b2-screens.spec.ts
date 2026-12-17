import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const LOCAL = "tests/e2e/b2-screens";
const STORE = "/cursor/stores/bot/phase2-b2-screens";
fs.mkdirSync(LOCAL, { recursive: true });

function writeShot(name: string, bytes: Buffer) {
  fs.writeFileSync(`${LOCAL}/${name}.png`, bytes);
  try {
    fs.mkdirSync(STORE, { recursive: true });
    fs.writeFileSync(`${STORE}/${name}.png`, bytes);
  } catch {
    /* 正式 CI 沒有驗收截圖目錄時，仍把圖留在測試輸出。 */
  }
}

async function shot(page: Page, name: string) {
  writeShot(name, await page.screenshot({ fullPage: true }));
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("訂單列表：分頁、篩選、後五碼、行內對話框、批次列印、手機卡片", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("orders/?tab=pending");
  await expect(page.getByRole("columnheader", { name: "後五碼" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "匯款日期" })).toBeVisible();
  await expect(page.locator("td .font-mono").first()).toHaveText("00000");
  await shot(page, "orders-1280-pending");
  await page.getByRole("button", { name: "篩選" }).click();
  await expect(page.getByLabel("匯款日期")).toBeVisible();
  await shot(page, "orders-1280-filters");
  await page.getByRole("button", { name: "確認入帳" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot(page, "orders-1280-confirm");
  await page.keyboard.press("Escape");

  await page.goto("orders/?tab=ship");
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  await page.getByRole("checkbox").first().check();
  await expect(page.getByRole("link", { name: /列印揀貨單/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /列印出貨單/ })).toBeVisible();
  await shot(page, "orders-1280-ship");
  await page.getByRole("button", { name: "標記出貨" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot(page, "orders-1280-ship-dialog");
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("orders/?tab=collect");
  await expect(page.getByRole("link", { name: /^SO-/ }).first()).toBeVisible();
  await noOverflow(page);
  await shot(page, "orders-390-cards");
  await page.locator("nav[aria-label='分頁']").evaluate((node) => {
    node.scrollLeft = node.scrollWidth;
  });
  await expect(page.getByRole("link", { name: "全部" })).toBeVisible();
  await shot(page, "orders-390-tabs");
});

test("訂單明細：單一主按鈕、複製並開始計時、390 分段", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("orders/?tab=collect");
  await page.locator("table a").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("訂單 SO-");
  await expect(page.getByRole("button", { name: "傳收款資訊" })).toBeVisible();
  await expect(page.getByRole("button", { name: "確認入帳" })).toBeVisible();
  await shot(page, "detail-1280");
  await page.getByRole("button", { name: "傳收款資訊" }).click();
  await expect(page.getByRole("button", { name: "複製並開始計時" })).toBeVisible();
  await shot(page, "detail-1280-copy");
  await page.getByRole("button", { name: "關閉" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await shot(page, "detail-390");
  await page.getByRole("button", { name: "傳收款資訊" }).click();
  await expect(page.getByRole("button", { name: "複製並開始計時" })).toBeVisible();
  await shot(page, "detail-390-copy");
});

test("建單頁：390 品項下拉不截斷，標籤在欄位上方", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("orders/new/");
  await page.getByRole("button", { name: "2. 商品" }).click();
  await expect(page.getByText("商品品項")).toBeVisible();
  await page.getByRole("button", { name: "請選擇" }).click();
  await expect(page.getByRole("listbox", { name: "商品品項" })).toBeVisible();
  await expect(page.getByRole("option").filter({ hasText: "DRIP-YRG-1" })).toBeVisible();
  const clipped = await page.getByRole("option").filter({ hasText: "DRIP-YRG-1" }).evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
  await shot(page, "new-390-sku");
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, "new-1280");
});

test("設定頁：三組、390 下拉、各分頁說明、通知步驟", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("settings/?s=payment");
  await expect(page.getByText("每天會用")).toBeVisible();
  await expect(page.getByText("填寫要傳給顧客的匯款資料，回覆範本的 {{收款資訊}} 會帶入這裡。")).toBeVisible();
  await shot(page, "settings-1280-payment");
  await page.goto("settings/?s=account");
  await expect(page.getByText("修改自己的名稱、密碼與畫面深淺色。")).toBeVisible();
  await expect(page.getByText("帳號與安全")).toBeVisible();
  await shot(page, "settings-1280-account");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("settings/?s=notify");
  await expect(page.getByText("設定新訂單、匯款回報要傳到哪裡。")).toBeVisible();
  await page.getByRole("button", { name: "目前：通知" }).click();
  await expect(page.getByRole("listbox", { name: "設定分頁" })).toBeVisible();
  await noOverflow(page);
  await shot(page, "settings-390-menu");
  await page.getByRole("button", { name: "目前：通知" }).click();
  await expect(page.getByText("第 1 步／共 3 步：Email 收寄")).toBeVisible();
  await shot(page, "settings-notify-390-step1");
  await page.getByRole("button", { name: "下一步" }).click();
  await expect(page.getByText("第 2 步／共 3 步：每日彙整")).toBeVisible();
  await shot(page, "settings-notify-390-step2");
});

test("顧客手機卡片與首頁載入狀態", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("customers/");
  await expect(page.getByText(/筆訂單/).first()).toBeVisible();
  await shot(page, "customers-390");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./?shot=loading");
  await expect(page.getByText("待辦載入中…").first()).toBeVisible();
  await expect(page.getByText("都處理完了")).toHaveCount(0);
  await shot(page, "home-1280-loading");
  await page.goto("./");
  await expect(page.getByText("待辦載入中…")).toHaveCount(0);
  await shot(page, "home-1280");
});

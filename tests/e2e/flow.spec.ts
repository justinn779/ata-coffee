import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

async function pickSku(page: Page, sku: string) {
  const sel = page.locator('select[name="items.0.variantId"]');
  await expect(sel.locator("option", { hasText: sku })).toHaveCount(1);
  await sel.selectOption((await sel.locator("option", { hasText: sku }).getAttribute("value"))!, { force: true });
}

test("手動訂單 → 確認入帳（不重複）→ 出貨 → 批次追溯", async ({ page }) => {
  await page.goto("orders/new/");
  await page.getByLabel("顧客名稱").fill("E2E 測試顧客");
  await pickSku(page, "DRIP-YRG-1");
  await page.locator('input[name="items.0.quantity"]').fill("1");
  await page.getByRole("button", { name: "建立訂單並保留庫存" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("訂單 SO-");
  await expect(page.getByText("待收款").first()).toBeVisible();
  await expect(page.getByText("尚未傳收款資訊").first()).toBeVisible();
  await expect(page.getByText("可出貨", { exact: true })).toBeHidden();
  await expect(page.getByText("已保留").first()).toBeVisible();

  await page.getByRole("button", { name: "確認入帳" }).click();
  const pay = page.getByRole("dialog");
  await pay.getByLabel("後五碼").fill("E2E01");
  await pay.getByRole("button", { name: "確認" }).click();
  await expect(page.getByText("待出貨").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "確認入帳" })).toHaveCount(0);

  await page.getByRole("button", { name: "標記出貨" }).click();
  const ship = page.getByRole("dialog");
  await ship.getByLabel("7-11 交貨便編號").fill("E2E-TRACK-1");
  await ship.getByLabel("取貨門市名稱").fill("E2E門市");
  await expect(ship.getByLabel("實際物流成本（7-11 交貨便）")).toHaveValue("60");
  await ship.getByRole("button", { name: "確認出貨" }).click();
  await expect(page.getByText("已出貨").first()).toBeVisible();
  await expect(page.getByText("E2E-TRACK-1").first()).toBeVisible();
  await page.getByText("管理資料", { exact: true }).click();
  await expect(page.getByText(/包裝 PK-/).first()).toBeVisible();
});

test("庫存不足時先提醒；按「先不要」不建立訂單", async ({ page }) => {
  await page.goto("orders/new/");
  await page.getByLabel("顧客名稱").fill("E2E 超量");
  await pickSku(page, "ATA002-COL-100");
  await page.locator('input[name="items.0.quantity"]').fill("999");
  await page.getByRole("button", { name: "建立訂單並保留庫存" }).click();
  const ask = page.getByRole("dialog", { name: "⚠ 提醒" });
  await expect(ask).toContainText(/不足/, { timeout: 60_000 });
  await ask.getByRole("button", { name: "先不要" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "已取消，沒有儲存" })).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/new\//);
});

test("烘焙批次：曲線 CSV 上傳 → 預覽 → 匯入 → 重複匯入被拒絕", async ({ page }) => {
  await page.goto("roasting/");
  await page.locator('main a[href*="/roasting/view/?id="]').first().click();
  await expect(page.getByText("匯入曲線").first()).toBeVisible();
  const file = path.join(__dirname, "..", "fixtures", "curve-valid.csv");
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByRole("button", { name: "驗證並預覽" }).click();
  await expect(page.getByText(/共 21 個資料點/)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "確認匯入" }).click();
  await expect(page.getByText("曲線已匯入並保存原始檔")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("curve-valid.csv")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByRole("button", { name: "驗證並預覽" }).click();
  await expect(page.getByText("此檔案已匯入過本批次")).toBeVisible({ timeout: 60_000 });
});

test("錯誤曲線檔顯示具體行號", async ({ page }) => {
  await page.goto("roasting/");
  await page.locator('main a[href*="/roasting/view/?id="]').first().click();
  await page.locator('input[type="file"]').setInputFiles(path.join(__dirname, "..", "fixtures", "curve-invalid.csv"));
  await page.getByRole("button", { name: "驗證並預覽" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /第 4 行/ })).toBeVisible({ timeout: 60_000 });
});

test("新增咖啡豆表單：必填驗證與建立（編號自動產生）", async ({ page }) => {
  await page.goto("coffees/new/");
  await expect(page.getByRole("heading", { name: "新增生豆進貨" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "新豆子" }).click();
  await page.getByRole("button", { name: "入庫" }).click();
  await expect(page.getByText("請填寫新豆子名稱")).toBeVisible();
  await page.getByLabel("新豆子名稱").fill("E2E 測試豆");
  await page.getByLabel("採購數量（g）").fill("1000");
  await page.getByLabel("實際入庫數量（g）").fill("1000");
  await page.getByLabel("單價（每公斤）").fill("500");
  await page.getByRole("button", { name: "入庫" }).click();
  await expect(page).toHaveURL(/\/inventory\/lot\/\?id=/, { timeout: 60_000 });
  await expect(page.getByText("E2E 測試豆").first()).toBeVisible();
});

test("出貨前修改訂單：改數量 → 重新保留，金額更新；付款後再改會先提醒", async ({ page }) => {
  await page.goto("orders/new/");
  await page.getByLabel("顧客名稱").fill("E2E 修改訂單");
  await pickSku(page, "DRIP-YRG-1");
  await page.locator('input[name="items.0.quantity"]').fill("1");
  await page.getByRole("button", { name: "建立訂單並保留庫存" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await page.getByRole("button", { name: "更多動作" }).click();
  await page.getByRole("link", { name: "修改訂單" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("修改訂單 SO-");
  await expect(page.locator('input[name="items.0.quantity"]')).toHaveValue("1");
  await page.locator('input[name="items.0.quantity"]').fill("3");
  await page.getByRole("button", { name: "儲存修改並重新保留庫存" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByRole("cell", { name: "3", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "確認入帳" })).toBeVisible();
  await expect(page.locator("main").getByText("NT$ 120", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "確認入帳" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認" }).click();
  await expect(page.getByText("待出貨").first()).toBeVisible();
  await page.getByRole("button", { name: "更多動作" }).click();
  await page.getByRole("link", { name: "修改訂單" }).click();
  await page.locator('input[name="items.0.quantity"]').fill("2");
  await page.getByRole("button", { name: "儲存修改並重新保留庫存" }).click();
  const ask = page.getByRole("dialog", { name: "⚠ 提醒" });
  await expect(ask).toContainText("已確認入帳", { timeout: 60_000 });
  await ask.getByRole("button", { name: "仍要繼續" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByText(/跟已收款不同/).first()).toBeVisible();
});

test("杯測紀錄：修改分數與描述 → 刪除後回到列表", async ({ page }) => {
  await page.goto("cupping/");
  await page.locator('main a[href*="/cupping/view/?id="]').first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("杯測｜");
  await page.getByRole("link", { name: "修改", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("修改杯測");
  await page.getByLabel("文字描述").fill("E2E 修改後的描述");
  await page.getByRole("button", { name: "儲存修改" }).click();
  await expect(page).toHaveURL(/\/cupping\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByText("E2E 修改後的描述")).toBeVisible();
  await page.getByRole("button", { name: "刪除" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認刪除" }).click();
  await expect(page).toHaveURL(/\/cupping\/$/, { timeout: 60_000 });
  await expect(page.getByText("E2E 修改後的描述")).toHaveCount(0);
});

test("個人帳號：顯示 Google 綁定狀態與綁定按鈕", async ({ page }) => {
  await page.goto("settings/?s=account");
  await expect(page.getByText("Google 帳號").first()).toBeVisible();
  await expect(page.getByText("未綁定", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "綁定 Google 帳號" })).toBeVisible();
});

test("列印：待出貨訂單的出貨單與揀貨單（含 Logo、批號）", async ({ page }) => {
  await page.goto("orders/new/");
  await page.getByLabel("顧客名稱").fill("E2E 待出貨列印");
  await pickSku(page, "DRIP-YRG-1");
  await page.locator('input[name="items.0.quantity"]').fill("1");
  await page.getByRole("button", { name: "建立訂單並保留庫存" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await page.getByRole("button", { name: "確認入帳" }).click();
  const pay = page.getByRole("dialog");
  await pay.getByLabel("後五碼").fill("E2E02");
  await pay.getByRole("button", { name: "確認" }).click();
  await expect(page.getByText("待出貨").first()).toBeVisible();
  await page.goto("print/orders/?status=READY_TO_SHIP");
  await expect(page.getByText("出貨單").first()).toBeVisible();
  await expect(page.getByRole("img", { name: "ATA Coffee" }).first()).toBeVisible();
  await expect(page.getByText(/^SO-/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "列印" })).toBeVisible();
  await page.getByRole("link", { name: "揀貨單" }).click();
  await expect(page.getByText(/張訂單 · 列印時間/)).toBeVisible();
  await expect(page.getByText(/合計 \d+ 件/)).toBeVisible();
});

test("整批盤點：帶入帳面數量後修改一批 → 送出 → 產生盤點紀錄", async ({ page }) => {
  await page.goto("inventory/count/?kind=MATERIAL");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("整批盤點");
  const first = page.getByRole("textbox", { name: /實盤數量/ }).first();
  await expect(first).toBeVisible();
  await page.getByRole("button", { name: "全部帶入帳面數量" }).click();
  const v = Number(await first.inputValue());
  await first.fill(String(v - 1));
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "送出盤點" }).click();
  await expect(page.getByText(/盤點 SC-\d{8}-\d{3} 完成：1 批有差異/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("cell", { name: /^SC-/ }).first()).toBeVisible();
});

test("系統設定 → 通知：顯示 Telegram 與 Gmail 設定步驟", async ({ page }) => {
  await page.goto("settings/?s=notify");
  await expect(page.getByText("@BotFather").first()).toBeVisible();
  await expect(page.getByLabel("機器人金鑰")).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "儲存通知設定" })).toBeVisible();
});

test("平板烘豆即時紀錄：每 30 秒記錄 → 下豆 → 過帳並存成曲線", async ({ page }) => {
  await page.clock.install();
  await page.goto("roasting/live/");
  await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeVisible();
  await page.getByLabel("生豆批次（也可以下豆後再選）").selectOption({ index: 1 });
  await page.getByLabel("投入生豆重量（選填，g）").fill("300");
  await page.getByLabel("入豆溫（°C）").fill("200");
  await page.getByLabel("火力起始值").fill("60");
  await page.getByRole("button", { name: "入豆・開始計時" }).click();

  // 平板橫放／直放：整個畫面剛好塞滿，不需要上下捲動；鍵盤是一般數字鍵盤排列（1 2 3 在上，最下排 . 0 刪除）
  for (const [w, h, name] of [[1180, 820, "landscape"], [820, 1180, "portrait"], [1024, 768, "landscape-small"]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await expect(page.getByRole("button", { name: "記錄 0:00" })).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => {
      const box = document.querySelector(".roast-live")!.parentElement!;
      return box.scrollHeight - box.clientHeight;
    });
    expect(overflow, `${name} 不應需要捲動`).toBeLessThanOrEqual(1);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/live-${name}.png` });
  }
  const keyBox = async (k: string) => (await page.getByRole("button", { name: k, exact: true }).boundingBox())!;
  const [k1, k3, k7, k0, kDot, kDel] = await Promise.all(["1", "3", "7", "0", ".", "刪除一位"].map(keyBox));
  expect(k1.y).toBeLessThan(k7.y);
  expect(k3.x).toBeGreaterThan(k1.x);
  expect(Math.abs(kDot.y - k0.y)).toBeLessThan(2);
  expect(Math.abs(kDel.y - k0.y)).toBeLessThan(2);
  expect(kDot.x).toBeLessThan(k0.x);
  expect(kDel.x).toBeGreaterThan(k0.x);
  await page.setViewportSize({ width: 1280, height: 720 });

  const keypad = async (v: string) => {
    for (const c of v) await page.getByRole("button", { name: c, exact: true }).click();
  };
  await page.clock.fastForward(30_000);
  await keypad("120");
  await page.getByRole("button", { name: "記錄 0:30" }).click();
  await page.getByRole("button", { name: "火力增加" }).click();
  await page.clock.fastForward(60_000);
  await keypad("150");
  await page.getByRole("button", { name: "記錄 1:30" }).click();
  await page.getByRole("button", { name: /^轉黃/ }).click();
  await page.clock.fastForward(150_000);
  await keypad("190");
  await page.getByRole("button", { name: "記錄 4:00" }).click();
  await page.getByRole("button", { name: /^一爆$/ }).click();
  await page.clock.fastForward(60_000);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^下豆/ }).click();
  await expect(page.getByRole("button", { name: "下一步：儲存烘豆紀錄" })).toBeVisible();
  // 表格：0:30 的豆溫、1:00 起火力沿用 65
  await expect(page.getByRole("row", { name: /0:30.*120/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /1:30.*150.*65/ })).toBeVisible();

  await page.getByRole("button", { name: "下一步：儲存烘豆紀錄" }).click();
  await expect(page.getByRole("heading", { name: "儲存平板即時紀錄" })).toBeVisible();
  await expect(page.getByLabel("轉黃點")).toHaveValue("1:30");
  await expect(page.getByLabel("下豆時間")).toHaveValue(/5:0[01]/);
  await expect(page.getByLabel("出爐熟豆重量（選填）")).not.toBeFocused();
  await page.getByLabel("出爐熟豆重量（選填）").fill("255");
  await page.getByRole("button", { name: "儲存烘豆紀錄" }).click();
  await expect(page).toHaveURL(/roasting\/view/);
  await expect(page.getByText("平板即時紀錄")).toBeVisible();
  const title = await page.getByRole("heading", { level: 1 }).innerText();

  // 修改已過帳的批次：時間與重量帶入原值，改出爐重量後儲存
  await page.getByRole("link", { name: "修改", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("修改 ");
  await expect(page.getByLabel("出爐熟豆重量（選填）")).toHaveValue("255");
  await expect(page.getByLabel("轉黃點")).toHaveValue("1:30");
  await page.getByLabel("出爐熟豆重量（選填）").fill("250");
  await page.getByRole("button", { name: "儲存修改" }).click();
  await expect(page).toHaveURL(/roasting\/view/, { timeout: 60_000 });
  await expect(page.getByText("250", { exact: false }).first()).toBeVisible();

  // 刪除（頁首按鈕）：回到烘豆紀錄，這批已不在列表
  await page.getByRole("button", { name: "刪除", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "確認刪除" }).click();
  await expect(page).toHaveURL(/\/roasting\/$/, { timeout: 60_000 });
  await expect(page.getByText(title.split("｜")[0])).toHaveCount(0);
});

test("咖啡豆頁：各步驟集中一頁；不經烘豆直接記杯測 → 修改 → 刪除，都回到咖啡豆頁", async ({ page }) => {
  await page.goto("green/");
  await page.getByRole("link", { name: "瓜地馬拉 安提瓜" }).first().click();
  await expect(page).toHaveURL(/\/inventory\/lot\//);
  await expect(page.getByText("瓜地馬拉 安提瓜").first()).toBeVisible();
  const flow = page.getByRole("navigation", { name: "咖啡豆流程" });
  for (const s of ["生豆採購", "烘豆", "杯測", "手沖", "分裝", "庫存"]) await expect(flow.getByRole("link", { name: new RegExp(s) })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/coffee-hub.png`, fullPage: true });

  await flow.getByRole("link", { name: /杯測/ }).click();
  await expect(page).toHaveURL(/step=cup/);
  await page.getByRole("link", { name: "＋ 杯測" }).click();
  await expect(page.getByRole("heading", { name: "新增杯測" })).toBeVisible();
  await page.getByRole("link", { name: "沒有烘豆紀錄" }).click();
  await expect(page.getByLabel("咖啡豆")).toHaveValue(/.+/);
  await page.getByLabel("烘焙日期（選填）").fill("2026-11-01");
  await page.getByLabel("文字描述").fill("供應商樣品");
  await page.getByRole("button", { name: "儲存杯測" }).click();

  await expect(page).toHaveURL(/inventory\/lot\/.*step=cup/, { timeout: 60_000 });
  const row = page.getByRole("row", { name: /樣品/ });
  await expect(row).toBeVisible();
  await row.getByRole("link", { name: "修改" }).click();
  await expect(page.getByRole("heading", { name: "修改杯測" })).toBeVisible();
  await page.getByLabel("文字描述").fill("供應商樣品（複測）");
  await page.getByRole("button", { name: "儲存修改" }).click();
  await expect(page).toHaveURL(/inventory\/lot\/.*step=cup/, { timeout: 60_000 });

  await page.getByRole("row", { name: /樣品/ }).getByRole("button", { name: "刪除" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認刪除" }).click();
  await expect(page.getByRole("row", { name: /樣品/ })).toHaveCount(0);
});

test("簡化：一頁建立商品與規格 → 從商品頁一步完成分裝", async ({ page }) => {
  await page.goto("products/new/");
  const name = `E2E 簡單商品 ${Date.now()}`;
  await page.getByLabel("商品名稱").fill(name);
  await page.locator('input[name="sizes.0.name"]').fill("100g");
  await page.locator('input[name="sizes.0.fillWeightG"]').fill("10");
  await page.locator('input[name="sizes.0.salePrice"]').fill("380");
  await page.getByRole("button", { name: "建立商品" }).click();
  await expect(page).toHaveURL(/\/products\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.getByRole("link", { name: "分裝", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("分裝");
  const lot = page.locator('select[name="sourceLotId"]');
  await lot.selectOption({ index: 1 });
  await page.getByLabel("裝了幾包").fill("1");
  await page.getByRole("button", { name: "完成分裝" }).click();
  const ask = page.getByRole("dialog", { name: "⚠ 提醒" });
  if (await ask.isVisible({ timeout: 8_000 }).catch(() => false)) await ask.getByRole("button", { name: "仍要繼續" }).click();
  await expect(page).toHaveURL(/\/production\/view\/\?id=/, { timeout: 60_000 });
  await expect(page.getByText(/已完成/).first()).toBeVisible();
});

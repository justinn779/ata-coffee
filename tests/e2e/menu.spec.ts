import { expect, test, type Locator, type Page } from "@playwright/test";

const GROUPS = ["今日", "訂單", "商品與庫存", "官方商城", "烘焙與品質", "報表", "設定"] as const;
const MORE_ITEMS = ["品牌系列與履歷", "電商報表", "風味描述", "研究專案", "前台 API"] as const;

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "開啟選單" }).click();
  const menu = page.getByRole("dialog", { name: "主選單" });
  await expect(menu).toBeVisible();
  return menu;
}

function groupButton(menu: Locator, name: string) {
  return menu.getByRole("button", { name, exact: true });
}

async function expectAllCollapsed(menu: Locator) {
  for (const name of GROUPS) {
    await expect(groupButton(menu, name)).toHaveAttribute("aria-expanded", "false");
  }
  await expect(menu.getByRole("link", { name: "今日待辦" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "成本與報表" })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "更多", exact: true })).toHaveCount(0);
}

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  expect(value).toBeTruthy();
  return value!;
}

async function tabName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return (el?.getAttribute("aria-label") || el?.textContent || "").replace(/\s+/g, " ").trim();
  });
}

test("功能選單：每次打開都全部收合，展開後才顯示連結", async ({ page }) => {
  await page.goto("./");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);

  await groupButton(menu, "今日").click();
  await expect(groupButton(menu, "今日")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);

  await groupButton(menu, "今日").click();
  await expect(groupButton(menu, "今日")).toHaveAttribute("aria-expanded", "false");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toHaveCount(0);

  await groupButton(menu, "訂單").click();
  await groupButton(menu, "報表").click();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "成本與報表" })).toBeVisible();
  await expect(groupButton(menu, "商品與庫存")).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "關閉選單" }).click();
  await expect(menu).toHaveCount(0);
  const reopened = await openMenu(page);
  await expectAllCollapsed(reopened);
});

test("功能選單：目前頁分類不自動展開，原本更多裡的項目仍標示所屬分類", async ({ page }) => {
  await page.goto("series/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("品牌系列與履歷");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);
  await expect(groupButton(menu, "商品與庫存")).toHaveClass(/text-primary/);
  await expect(menu.getByRole("link", { name: "品牌系列與履歷" })).toHaveCount(0);

  await groupButton(menu, "商品與庫存").click();
  await expect(menu.getByRole("link", { name: "商品", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "品牌系列與履歷" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("button", { name: "更多", exact: true })).toHaveCount(0);
});

test("功能選單：更多項目併入分類，設定的前台 API 以分隔線接在帳號與安全之後", async ({ page }) => {
  await page.goto("./");
  const menu = await openMenu(page);

  await groupButton(menu, "商品與庫存").click();
  const stock = menu.getByRole("region", { name: "商品與庫存" });
  await expect(stock.getByRole("link")).toHaveText(["商品", "庫存", "整批盤點", "庫存帳本", "品牌系列與履歷"]);

  await groupButton(menu, "官方商城").click();
  await expect(menu.getByRole("region", { name: "官方商城" }).getByRole("link")).toHaveText([
    "商城總覽",
    "付款對帳",
    "商城商品",
    "預購",
    "優惠",
    "首頁與內容",
    "商城設定",
    "電商報表",
  ]);

  await groupButton(menu, "烘焙與品質").click();
  await expect(menu.getByRole("region", { name: "烘焙與品質" }).getByRole("link")).toHaveText([
    "生豆採購",
    "烘豆",
    "分裝",
    "杯測",
    "手沖",
    "咖啡豆資料",
    "風味描述",
    "研究專案",
  ]);

  await groupButton(menu, "設定").click();
  const settings = menu.getByRole("region", { name: "設定" });
  await expect(settings.getByText("每天會用")).toBeVisible();
  await expect(settings.getByText("營運資料")).toBeVisible();
  await expect(settings.getByText("帳號與安全")).toBeVisible();
  await expect(settings.getByRole("separator")).toBeVisible();
  const settingLinks = await settings.getByRole("link").allTextContents();
  expect(settingLinks.at(-2)).toBe("匯出與備份");
  expect(settingLinks.at(-1)).toBe("前台 API");
  await expect(settings.getByText("更多")).toHaveCount(0);

  for (const name of MORE_ITEMS) {
    await expect(menu.getByRole("link", { name, exact: true })).toHaveCount(1);
  }
});

test("功能選單：前台 API 頁收合時標示設定，展開後標示該連結", async ({ page }) => {
  await page.goto("settings/?s=api");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);
  await expect(groupButton(menu, "設定")).toHaveClass(/text-primary/);
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "前台 API" })).toHaveAttribute("aria-current", "page");
});

test("功能選單：桌機三欄，展開只推動同一欄", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  const menu = await openMenu(page);
  const today = groupButton(menu, "今日");
  const orders = groupButton(menu, "訂單");
  const stock = groupButton(menu, "商品與庫存");
  const store = groupButton(menu, "官方商城");
  const craft = groupButton(menu, "烘焙與品質");
  const reports = groupButton(menu, "報表");
  const settings = groupButton(menu, "設定");

  const todayBox = await box(today);
  const ordersBox = await box(orders);
  const stockBox = await box(stock);
  const storeBox = await box(store);
  const craftBox = await box(craft);
  const reportsBox = await box(reports);
  const settingsBox = await box(settings);

  expect(todayBox.x).toBeLessThan(ordersBox.x);
  expect(ordersBox.x).toBeLessThan(stockBox.x);
  expect(Math.abs(todayBox.y - ordersBox.y)).toBeLessThan(2);
  expect(Math.abs(ordersBox.y - stockBox.y)).toBeLessThan(2);
  expect(Math.abs(storeBox.x - todayBox.x)).toBeLessThan(2);
  expect(Math.abs(craftBox.x - ordersBox.x)).toBeLessThan(2);
  expect(Math.abs(reportsBox.x - stockBox.x)).toBeLessThan(2);
  expect(storeBox.y).toBeGreaterThan(todayBox.y);
  expect(Math.abs(settingsBox.x - todayBox.x)).toBeLessThan(2);

  await today.click();
  await expect(menu.getByRole("link", { name: "今日待辦" })).toBeVisible();
  const ordersAfter = await box(orders);
  const stockAfter = await box(stock);
  const storeAfter = await box(store);
  const craftAfter = await box(craft);
  const reportsAfter = await box(reports);
  expect(Math.abs(ordersAfter.y - ordersBox.y)).toBeLessThan(2);
  expect(Math.abs(stockAfter.y - stockBox.y)).toBeLessThan(2);
  expect(Math.abs(craftAfter.y - craftBox.y)).toBeLessThan(2);
  expect(Math.abs(reportsAfter.y - reportsBox.y)).toBeLessThan(2);
  expect(storeAfter.y).toBeGreaterThan(storeBox.y + 20);
});

test("功能選單：平板兩欄、手機單欄，順序由左至右由上至下", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1024 });
  await page.goto("./");
  let menu = await openMenu(page);
  const today = await box(groupButton(menu, "今日"));
  const orders = await box(groupButton(menu, "訂單"));
  const stock = await box(groupButton(menu, "商品與庫存"));
  const store = await box(groupButton(menu, "官方商城"));
  expect(today.x).toBeLessThan(orders.x);
  expect(Math.abs(today.y - orders.y)).toBeLessThan(2);
  expect(Math.abs(stock.x - today.x)).toBeLessThan(2);
  expect(stock.y).toBeGreaterThan(today.y);
  expect(Math.abs(store.x - orders.x)).toBeLessThan(2);

  await page.getByRole("button", { name: "關閉選單" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  menu = await openMenu(page);
  const mobileBoxes = [];
  for (const name of GROUPS) mobileBoxes.push(await box(groupButton(menu, name)));
  for (let i = 1; i < mobileBoxes.length; i++) {
    expect(Math.abs(mobileBoxes[i].x - mobileBoxes[0].x)).toBeLessThan(2);
    expect(mobileBoxes[i].y).toBeGreaterThan(mobileBoxes[i - 1].y);
  }
});

test("功能選單：鍵盤順序維持分類順序，收合內容不可聚焦", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  const menu = await openMenu(page);
  await page.getByRole("button", { name: "關閉選單" }).focus();

  const collapsed: string[] = [];
  for (let i = 0; i < GROUPS.length; i++) {
    await page.keyboard.press("Tab");
    collapsed.push(await tabName(page));
  }
  expect(collapsed).toEqual([...GROUPS]);

  await groupButton(menu, "今日").focus();
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("今日待辦");
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("訂單");
});

test("功能選單：改變寬度不重設展開，也不重複連結；可上下捲且無左右捲", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "前台 API" })).toBeVisible();

  await page.setViewportSize({ width: 800, height: 720 });
  await expect(groupButton(menu, "設定")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: "前台 API" })).toHaveCount(1);
  await expect(menu.getByRole("link", { name: "個人帳號" })).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 640 });
  await expect(groupButton(menu, "設定")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: "前台 API" })).toHaveCount(1);

  const panel = menu.locator(".overflow-y-auto").first();
  const metrics = await panel.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  expect(metrics.scrollWidth - metrics.clientWidth).toBeLessThanOrEqual(1);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(pageOverflow).toBeLessThanOrEqual(1);
});

test("功能選單以外：子功能列與設定頁仍保留更多", async ({ page }) => {
  await page.goto("inventory/");
  const tabs = page.getByRole("navigation", { name: "商品與庫存子功能" });
  await expect(tabs.getByRole("button", { name: "更多" })).toBeVisible();
  await tabs.getByRole("button", { name: "更多" }).click();
  await expect(tabs.getByRole("link", { name: "品牌系列與履歷" })).toBeVisible();

  await page.goto("settings/?s=account");
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByText("更多")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("link", { name: "前台 API" })).toBeVisible();
});

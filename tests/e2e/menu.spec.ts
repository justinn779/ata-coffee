import { expect, test, type Locator, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const GROUPS = ["今日", "訂單", "商品與庫存", "官方商城", "烘焙與品質", "報表", "設定"] as const;
const DIRECT = ["今日", "官方商城", "報表"] as const;
const EXPANDABLE = ["訂單", "商品與庫存", "烘焙與品質", "設定"] as const;
const SETTINGS = ["account", "roasters", "suppliers", "equipment", "templates", "materials", "locations", "defaults", "notify", "brand", "payment", "replies", "data", "admins", "api", "audit"] as const;
const HIDDEN_PAGES: Array<{ path: string; heading: string | RegExp; from: string; entry: string; back: string; sourceTab?: string }> = [
  { path: "inventory/count/", heading: "整批盤點", from: "inventory/", entry: "整批盤點", back: "← 庫存", sourceTab: "庫存" },
  { path: "inventory/ledger/", heading: "庫存帳本", from: "inventory/", entry: "庫存帳本", back: "← 庫存", sourceTab: "庫存" },
  { path: "series/", heading: "品牌系列與履歷", from: "products/", entry: "品牌系列與履歷", back: "← 商品", sourceTab: "商品" },
  { path: "store/payments/", heading: "付款對帳", from: "store/", entry: "付款對帳", back: "← 商城總覽" },
  { path: "store/products/", heading: "商城商品", from: "store/", entry: "商城商品", back: "← 商城總覽" },
  { path: "store/preorders/", heading: "預購", from: "store/", entry: "預購", back: "← 商城總覽" },
  { path: "store/promotions/", heading: "優惠", from: "store/", entry: "優惠", back: "← 商城總覽" },
  { path: "store/content/", heading: "首頁與內容", from: "store/", entry: "首頁與內容", back: "← 商城總覽" },
  { path: "store/settings/", heading: "商城設定", from: "store/", entry: "商城設定", back: "← 商城總覽" },
  { path: "store/reports/", heading: "電商報表", from: "store/", entry: "電商報表", back: "← 商城總覽" },
  { path: "cupping/", heading: "杯測", from: "roasting/", entry: "杯測", back: "← 烘豆列表", sourceTab: "烘豆" },
  { path: "brewing/", heading: "手沖", from: "roasting/", entry: "手沖", back: "← 烘豆列表", sourceTab: "烘豆" },
  { path: "flavors/", heading: "風味描述", from: "roasting/", entry: "風味描述", back: "← 烘豆列表", sourceTab: "烘豆" },
  { path: "research/", heading: "研究專案", from: "roasting/", entry: "研究專案", back: "← 烘豆列表", sourceTab: "烘豆" },
];

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "開啟選單" }).click();
  const menu = page.getByRole("dialog", { name: "主選單" });
  await expect(menu).toBeVisible();
  return menu;
}

function groupControl(menu: Locator, name: string) {
  return (DIRECT as readonly string[]).includes(name) ? menu.getByRole("link", { name, exact: true }) : menu.getByRole("button", { name, exact: true });
}

async function expectAllCollapsed(menu: Locator) {
  for (const name of EXPANDABLE) {
    await expect(groupControl(menu, name)).toHaveAttribute("aria-expanded", "false");
  }
  for (const name of DIRECT) {
    await expect(groupControl(menu, name)).not.toHaveAttribute("aria-expanded");
  }
  await expect(menu.getByRole("link", { name: "今日待辦" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "成本與報表" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "商城總覽" })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "更多", exact: true })).toHaveCount(0);
  await expect(menu.getByText("請選擇分類")).toHaveCount(0);
}

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  expect(value).toBeTruthy();
  return value!;
}

async function waitForMenuPanelSettled(menu: Locator) {
  const panel = menu.locator(".menu-panel-in");
  await expect(panel).toBeAttached();
  await panel.evaluate(async (el) => {
    if (el.getAnimations().length === 0) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    await Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
  });
}

async function tabName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return (el?.getAttribute("aria-label") || el?.textContent || "").replace(/\s+/g, " ").trim();
  });
}

async function expectLeftColumnStacked(menu: Locator) {
  const boxes = [];
  for (const name of GROUPS) boxes.push(await box(groupControl(menu, name)));
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i].x - boxes[0].x)).toBeLessThan(2);
    expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
  }
  return boxes;
}

async function expectMinTap(locator: Locator) {
  const value = await box(locator);
  expect(value.height).toBeGreaterThanOrEqual(44);
}

test("功能選單：每次打開都全部收合，右側空白，一次只展開一個分類", async ({ page }) => {
  await page.goto("./");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);

  await groupControl(menu, "訂單").click();
  await expect(groupControl(menu, "訂單")).toHaveAttribute("aria-expanded", "true");
  await expect(groupControl(menu, "訂單")).toHaveAttribute("aria-controls", "menu-group-panel");
  await expect(menu.getByRole("link", { name: "訂單列表" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "常用設定" })).toHaveCount(0);

  await groupControl(menu, "訂單").click();
  await expect(groupControl(menu, "訂單")).toHaveAttribute("aria-expanded", "false");
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);

  await groupControl(menu, "訂單").click();
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "常用設定" })).toBeVisible();
  await expect(groupControl(menu, "訂單")).toHaveAttribute("aria-expanded", "false");
  await expect(groupControl(menu, "設定")).toHaveAttribute("aria-expanded", "true");
  await expect(groupControl(menu, "商品與庫存")).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "關閉選單" }).click();
  await expect(menu).toHaveCount(0);
  const reopened = await openMenu(page);
  await expectAllCollapsed(reopened);
});

test("功能選單：14 個入口，單項分類直接進入並關閉選單", async ({ page }) => {
  await page.goto("inventory/");
  const menu = await openMenu(page);
  const labels: string[] = [];
  for (const name of DIRECT) labels.push(name);
  for (const name of EXPANDABLE) {
    await groupControl(menu, name).click();
    await waitForMenuPanelSettled(menu);
    labels.push(...(await menu.getByRole("region", { name }).getByRole("link").allTextContents()));
  }
  expect(labels).toEqual(["今日", "官方商城", "報表", "訂單列表", "＋ 新增訂單", "顧客", "商品", "庫存", "生豆進貨", "烘豆", "分裝", "常用設定", "營運資料", "帳號與安全"]);
  expect(labels).toHaveLength(14);

  await page.getByRole("button", { name: "關閉選單" }).click();
  const again = await openMenu(page);
  await groupControl(again, "今日").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);

  const storeMenu = await openMenu(page);
  await groupControl(storeMenu, "官方商城").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("官方商城");
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "官方商城子功能" })).toHaveCount(0);

  const reportsMenu = await openMenu(page);
  await groupControl(reportsMenu, "報表").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("成本與報表");
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
});

test("功能選單：目前頁分類不自動展開，被收起的頁面仍標示所屬分類與來源頁", async ({ page }) => {
  await page.goto("series/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("品牌系列與履歷");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);
  await expect(groupControl(menu, "商品與庫存")).toHaveClass(/text-primary/);
  await expect(menu.getByRole("link", { name: "品牌系列與履歷" })).toHaveCount(0);

  await groupControl(menu, "商品與庫存").click();
  await expect(menu.getByRole("link", { name: "商品", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "品牌系列與履歷" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("link", { name: "商品", exact: true })).toHaveAttribute("aria-current", "page");
});

test("功能選單：展開後只列保留項目，設定沒有小標", async ({ page }) => {
  await page.goto("./");
  const menu = await openMenu(page);

  await groupControl(menu, "商品與庫存").click();
  await expect(menu.getByRole("region", { name: "商品與庫存" }).getByRole("link")).toHaveText(["商品", "庫存"]);

  await groupControl(menu, "烘焙與品質").click();
  await expect(menu.getByRole("region", { name: "烘焙與品質" }).getByRole("link")).toHaveText(["生豆進貨", "烘豆", "分裝"]);

  await groupControl(menu, "設定").click();
  const settings = menu.getByRole("region", { name: "設定" });
  await expect(settings.getByRole("link")).toHaveText(["常用設定", "營運資料", "帳號與安全"]);
  await expect(settings.getByText("每天會用")).toHaveCount(0);
  await expect(settings.getByText("更多")).toHaveCount(0);
  await expect(settings.getByRole("separator")).toHaveCount(0);
});

test("功能選單：個別設定頁收合時標示設定，展開後標示所屬總覽", async ({ page }) => {
  await page.goto("settings/?s=api");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);
  await expect(groupControl(menu, "設定")).toHaveClass(/text-primary/);
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toHaveAttribute("aria-current", "page");
});

test("功能選單：桌機、平板、手機都是左右兩欄，分類由上往下", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  let menu = await openMenu(page);
  let left = await expectLeftColumnStacked(menu);
  const today = left[0];
  const settings = left[6];
  expect(settings.y).toBeGreaterThan(today.y);
  const leftWidth = (await box(menu.getByRole("navigation", { name: "功能" }))).width;
  expect(leftWidth).toBeGreaterThan(188);
  expect(leftWidth).toBeLessThan(212);

  await groupControl(menu, "訂單").click();
  await waitForMenuPanelSettled(menu);
  const orders = await box(menu.getByRole("link", { name: "訂單列表" }));
  expect(orders.x).toBeGreaterThan(today.x + today.width - 4);
  const leftAfter = await expectLeftColumnStacked(menu);
  expect(Math.abs(leftAfter[0].x - today.x)).toBeLessThan(2);
  expect(Math.abs(leftAfter[6].y - settings.y)).toBeLessThan(2);

  await page.getByRole("button", { name: "關閉選單" }).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  menu = await openMenu(page);
  left = await expectLeftColumnStacked(menu);
  const tabletNav = (await box(menu.getByRole("navigation", { name: "功能" }))).width;
  expect(tabletNav).toBeGreaterThan(168);
  expect(tabletNav).toBeLessThan(192);
  await groupControl(menu, "設定").click();
  await waitForMenuPanelSettled(menu);
  const daily = await box(menu.getByRole("link", { name: "常用設定" }));
  const ops = await box(menu.getByRole("link", { name: "營運資料" }));
  expect(Math.abs(daily.x - ops.x)).toBeLessThan(2);
  expect(ops.y).toBeGreaterThan(daily.y);

  await page.getByRole("button", { name: "關閉選單" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  menu = await openMenu(page);
  await expectLeftColumnStacked(menu);
  const phoneNav = (await box(menu.getByRole("navigation", { name: "功能" }))).width;
  expect(phoneNav).toBeGreaterThan(100);
  expect(phoneNav).toBeLessThan(124);
});

test("功能選單：展開收合時左側不左右移動，收合後位置不變", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  const menu = await openMenu(page);
  const before = await box(groupControl(menu, "設定"));
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toBeVisible();
  const opened = await box(groupControl(menu, "設定"));
  expect(Math.abs(opened.x - before.x)).toBeLessThan(2);
  expect(Math.abs(opened.y - before.y)).toBeLessThan(2);
  await groupControl(menu, "設定").click();
  const collapsed = await box(groupControl(menu, "設定"));
  expect(Math.abs(collapsed.x - before.x)).toBeLessThan(2);
  expect(Math.abs(collapsed.y - before.y)).toBeLessThan(2);
});

test("功能選單：桌機右側改單欄，項目由上往下", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupControl(menu, "訂單").click();
  await waitForMenuPanelSettled(menu);
  const first = await box(menu.getByRole("link", { name: "訂單列表" }));
  const second = await box(menu.getByRole("link", { name: "＋ 新增訂單" }));
  const third = await box(menu.getByRole("link", { name: "顧客" }));
  expect(second.y).toBeGreaterThan(first.y);
  expect(third.y).toBeGreaterThan(second.y);
  expect(Math.abs(second.x - first.x)).toBeLessThan(2);
  expect(Math.abs(third.x - first.x)).toBeLessThan(2);

  await groupControl(menu, "設定").click();
  await waitForMenuPanelSettled(menu);
  const daily = await box(menu.getByRole("link", { name: "常用設定" }));
  const ops = await box(menu.getByRole("link", { name: "營運資料" }));
  const security = await box(menu.getByRole("link", { name: "帳號與安全" }));
  expect(ops.y).toBeGreaterThan(daily.y);
  expect(security.y).toBeGreaterThan(ops.y);
  expect(Math.abs(ops.x - daily.x)).toBeLessThan(2);
});

test("功能選單：鍵盤順序為關閉、左側分類、右側項目，再回到關閉", async ({ page }) => {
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
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("關閉選單");

  await groupControl(menu, "訂單").focus();
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("link", { name: "訂單列表" })).toBeVisible();
  expect(await tabName(page)).toBe("訂單");
  for (const name of GROUPS.slice(2)) {
    await page.keyboard.press("Tab");
    expect(await tabName(page)).toBe(name);
  }
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("訂單列表");
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("＋ 新增訂單");
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("顧客");
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("關閉選單");

  await groupControl(menu, "今日").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);

  await page.goto("inventory/");
  const same = await openMenu(page);
  await groupControl(same, "今日").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  await page.goto("./");
  const again = await openMenu(page);
  await groupControl(again, "今日").click();
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
});

test("功能選單：改變寬度不重設展開，也不重複連結；左右欄可上下捲且無左右捲", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toBeVisible();

  await page.setViewportSize({ width: 800, height: 720 });
  await expect(groupControl(menu, "設定")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toHaveCount(1);
  await expect(menu.getByRole("link", { name: "常用設定" })).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 640 });
  await expect(groupControl(menu, "設定")).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toHaveCount(1);

  const right = menu.locator("#menu-group-panel");
  const metrics = await right.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(metrics.scrollWidth - metrics.clientWidth).toBeLessThanOrEqual(1);

  await groupControl(menu, "訂單").click();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toBeVisible();
  expect(await right.evaluate((el) => el.scrollTop)).toBe(0);

  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(pageOverflow).toBeLessThanOrEqual(1);
});

test("功能選單：320px 寬仍完整顯示分類與較長項目名稱", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./");
  const menu = await openMenu(page);
  const nav = menu.getByRole("navigation", { name: "功能" });
  expect((await box(nav)).width).toBeGreaterThan(88);
  expect((await box(nav)).width).toBeLessThan(104);
  for (const name of ["商品與庫存", "烘焙與品質"] as const) {
    const button = groupControl(menu, name);
    await expect(button).toBeVisible();
    const clipped = await button.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(clipped).toBeLessThanOrEqual(1);
  }

  await groupControl(menu, "訂單").click();
  const add = menu.getByRole("link", { name: "＋ 新增訂單" });
  await expect(add).toBeVisible();
  expect(await add.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

  await groupControl(menu, "設定").click();
  const security = menu.getByRole("link", { name: "帳號與安全" });
  await expect(security).toBeVisible();
  expect(await security.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

async function headerBox(page: Page) {
  return box(page.getByRole("banner"));
}

async function menuButton(page: Page) {
  return page.getByRole("button", { name: "開啟選單" });
}

async function expectFloatingPanel(page: Page, menu: Locator, width: number) {
  const viewport = page.viewportSize()!;
  const panel = await box(menu);
  const header = await headerBox(page);
  const button = await box(await menuButton(page));
  expect(Math.abs(panel.width - width)).toBeLessThan(2);
  expect(panel.x).toBeGreaterThanOrEqual(7);
  expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width - 7);
  expect(panel.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height - 23);
  expect(button.y + button.height).toBeLessThanOrEqual(panel.y + 1);
  expect(await page.locator(".bg-black\\/40").count()).toBe(0);
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(pageOverflow).toBeLessThanOrEqual(1);
  return panel;
}

test("功能選單：按鈕在品牌旁，展開為懸浮視窗且不蓋住頁首", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  const banner = page.getByRole("banner");
  await expect(banner.getByRole("button", { name: "開啟選單" })).toBeVisible();
  const logo = await box(banner.getByRole("link", { name: "ATA Coffee 首頁" }));
  const button = await box(banner.getByRole("button", { name: "開啟選單" }));
  const today = await box(banner.getByRole("link", { name: "今日", exact: true }));
  expect(logo.x + logo.width).toBeLessThanOrEqual(button.x + 1);
  expect(button.x + button.width).toBeLessThan(today.x);
  expect(button.height).toBeGreaterThanOrEqual(44);

  const menu = await openMenu(page);
  const collapsed = await expectFloatingPanel(page, menu, 680);
  expect(collapsed.height).toBeLessThan(500);
  const leftBefore = await box(groupControl(menu, "今日"));
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toBeVisible();
  const expanded = await expectFloatingPanel(page, menu, 680);
  expect(expanded.height).toBeGreaterThanOrEqual(collapsed.height);
  expect(Math.abs(expanded.width - collapsed.width)).toBeLessThan(2);
  const leftAfter = await box(groupControl(menu, "今日"));
  expect(Math.abs(leftAfter.x - leftBefore.x)).toBeLessThan(2);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("功能選單：640px 平板不超出螢幕，寬度維持 560px", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("./");
  const menu = await openMenu(page);
  const collapsed = await expectFloatingPanel(page, menu, 560);
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "常用設定" })).toBeVisible();
  const expanded = await expectFloatingPanel(page, menu, 560);
  expect(Math.abs(expanded.x - collapsed.x)).toBeLessThan(2);
  expect(Math.abs(expanded.width - collapsed.width)).toBeLessThan(2);
});

test("功能選單：手機寬度為螢幕減左右各 8px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  let menu = await openMenu(page);
  await expectFloatingPanel(page, menu, 374);
  await page.getByRole("button", { name: "關閉選單" }).click();

  await page.setViewportSize({ width: 320, height: 640 });
  menu = await openMenu(page);
  await expectFloatingPanel(page, menu, 304);
});

test("功能選單：再點選單、關閉、Esc 都會關閉並把焦點還給選單按鈕", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  const button = await menuButton(page);

  await openMenu(page);
  await button.click();
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.waitForTimeout(150);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);

  await openMenu(page);
  await page.getByRole("button", { name: "關閉選單" }).click();
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(button).toBeFocused();

  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("功能選單：點擊視窗外只關閉選單，點右側項目會前往該頁", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("inventory/");
  await expect(page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("button", { name: "更多" })).toHaveCount(0);
  const menu = await openMenu(page);
  await page.mouse.click(1240, 760);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await expect(page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("link", { name: "品牌系列與履歷" })).toHaveCount(0);

  const reopened = await openMenu(page);
  await groupControl(reopened, "訂單").click();
  await reopened.getByRole("link", { name: "訂單列表" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("訂單管理");
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
});

test("功能選單：點擊頁首空白、帳號、品牌或今日只關閉選單", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("inventory/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  const banner = page.getByRole("banner");
  const button = banner.getByRole("button", { name: "開啟選單" });

  await openMenu(page);
  const account = await box(banner.getByRole("button", { name: "帳號選單" }));
  await page.mouse.click(account.x + account.width / 2, account.y + account.height / 2);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(page.getByRole("menu", { name: "帳號" })).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");

  await openMenu(page);
  const header = await box(banner);
  await page.mouse.click(header.x + header.width / 2, header.y + header.height / 2);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");

  await openMenu(page);
  const logo = await box(banner.getByRole("link", { name: "ATA Coffee 首頁" }));
  await page.mouse.click(logo.x + logo.width / 2, logo.y + logo.height / 2);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await expect(page).toHaveURL(/inventory\/?$/);

  await openMenu(page);
  const today = await box(banner.getByRole("link", { name: "今日", exact: true }));
  await page.mouse.click(today.x + today.width / 2, today.y + today.height / 2);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await expect(page).toHaveURL(/inventory\/?$/);

  await openMenu(page);
  await button.click();
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
  await page.waitForTimeout(150);
  await expect(page.getByRole("dialog", { name: "主選單" })).toHaveCount(0);
});

async function columnScrollState(locator: Locator) {
  return locator.evaluate((node) => {
    const el = node as HTMLElement;
    const style = getComputedStyle(el);
    return {
      overflowY: style.overflowY,
      scrollbarWidth: style.getPropertyValue("scrollbar-width"),
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      overflow: el.scrollHeight - el.clientHeight,
      gutter: el.offsetWidth - el.clientWidth,
    };
  });
}

async function expectColumnCanShowScrollbar(locator: Locator) {
  const state = await columnScrollState(locator);
  expect(["auto", "scroll"]).toContain(state.overflowY);
  expect(state.scrollbarWidth).not.toBe("none");
  return state;
}

async function expectLastItemReachable(column: Locator, last: Locator) {
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  const columnBox = await box(column);
  const lastBox = await box(last);
  expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(columnBox.y + columnBox.height + 1);
  expect(lastBox.y).toBeGreaterThanOrEqual(columnBox.y - 1);
}

test("功能選單：內容放得下時左右兩欄都沒有溢出或捲軸", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  const menu = await openMenu(page);
  const left = menu.getByRole("navigation", { name: "功能" });
  const right = menu.locator("#menu-group-panel");

  const assertFits = async () => {
    const leftState = await expectColumnCanShowScrollbar(left);
    const rightState = await expectColumnCanShowScrollbar(right);
    expect(leftState.overflow).toBeLessThanOrEqual(1);
    expect(rightState.overflow).toBeLessThanOrEqual(1);
    expect(leftState.gutter).toBeLessThanOrEqual(1);
    expect(rightState.gutter).toBeLessThanOrEqual(1);
    await expect(groupControl(menu, "設定")).toBeVisible();
    const leftBox = await box(left);
    const settingsBox = await box(groupControl(menu, "設定"));
    expect(settingsBox.y + settingsBox.height).toBeLessThanOrEqual(leftBox.y + leftBox.height + 1);
  };

  await assertFits();
  for (const name of EXPANDABLE) {
    await groupControl(menu, name).click();
    await waitForMenuPanelSettled(menu);
    await assertFits();
    await groupControl(menu, name).click();
    await assertFits();
  }

  await page.evaluate(() => {
    document.documentElement.style.zoom = "125%";
  });
  await page.waitForTimeout(200);
  await groupControl(menu, "訂單").click();
  await waitForMenuPanelSettled(menu);
  await assertFits();
  await groupControl(menu, "設定").click();
  await waitForMenuPanelSettled(menu);
  await assertFits();
});

test("功能選單：各尺寸內容放得下時不出現多餘捲軸", async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 640, height: 800 },
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ] as const;

  await page.goto("./");
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    if (await page.getByRole("dialog", { name: "主選單" }).count()) {
      await page.getByRole("button", { name: "關閉選單" }).click();
    }
    const menu = await openMenu(page);
    const left = menu.getByRole("navigation", { name: "功能" });
    const right = menu.locator("#menu-group-panel");
    const leftFit = await columnScrollState(left);
    expect(leftFit.overflow).toBeLessThanOrEqual(1);

    for (const name of EXPANDABLE) {
      await groupControl(menu, name).click();
      await waitForMenuPanelSettled(menu);
      const panel = await box(menu);
      const maxHeight = viewport.height - panel.y - 24;
      const leftState = await expectColumnCanShowScrollbar(left);
      const rightState = await expectColumnCanShowScrollbar(right);
      if (panel.height < maxHeight - 1) {
        expect(leftState.overflow).toBeLessThanOrEqual(1);
        expect(rightState.overflow).toBeLessThanOrEqual(1);
        expect(leftState.gutter).toBeLessThanOrEqual(1);
        expect(rightState.gutter).toBeLessThanOrEqual(1);
      }
      await groupControl(menu, name).click();
    }
  }
});

test("功能選單：高度不足時內容在視窗內捲動，關閉按鈕仍固定可見", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupControl(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "帳號與安全" })).toBeVisible();
  const close = page.getByRole("button", { name: "關閉選單" });
  await expect(close).toBeVisible();
  const closeBefore = await box(close);
  const left = menu.getByRole("navigation", { name: "功能" });
  const right = menu.locator("#menu-group-panel");
  const leftState = await expectColumnCanShowScrollbar(left);
  await expectColumnCanShowScrollbar(right);
  expect(leftState.overflow).toBeGreaterThan(1);
  await expectLastItemReachable(left, groupControl(menu, "設定"));
  await expectLastItemReachable(right, menu.getByRole("link", { name: "帳號與安全" }));
  const closeAfter = await box(close);
  expect(Math.abs(closeAfter.y - closeBefore.y)).toBeLessThan(2);
  await expect(close).toBeVisible();
  await expectFloatingPanel(page, menu, 560);
});

async function ensureViewer(email: string) {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("拒絕執行：測試必須連線 Firebase 模擬器");
  }
  if (!getApps().length) initializeApp({ projectId: "demo-ata-coffee" });
  const auth = getAuth();
  const existing = await auth.getUserByEmail(email).catch(() => null);
  const user = existing ?? (await auth.createUser({ email, password: "ata-demo-2026", emailVerified: true }));
  await getFirestore().collection("admins").doc(user.uid).set({
    email,
    name: "唯讀示範",
    role: "VIEWER",
    createdAt: "2026-12-01T00:00:00.000Z",
  });
}

test("功能選單：320px 唯讀帳號頁首完整顯示且點擊區至少 44px", async ({ page }) => {
  await ensureViewer("viewer-menu@ata.local");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./");
  await page.getByRole("button", { name: "帳號選單" }).click();
  await page.getByRole("menuitem", { name: "登出" }).click();
  await expect(page.getByLabel("電子郵件")).toBeVisible();
  await page.getByLabel("電子郵件").fill("viewer-menu@ata.local");
  await page.getByLabel("密碼").fill("ata-demo-2026");
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  await expect(page.getByText("唯讀模式")).toBeVisible();

  const header = page.getByRole("banner");
  const logo = header.getByRole("link", { name: "ATA Coffee 首頁" });
  const menuBtn = header.getByRole("button", { name: "開啟選單" });
  const today = header.getByRole("link", { name: "今日", exact: true });
  const readonly = header.getByText("唯讀模式");
  const account = header.getByRole("button", { name: "帳號選單" });
  for (const item of [logo, menuBtn, today, readonly, account]) {
    await expect(item).toBeVisible();
    const itemBox = await box(item);
    expect(itemBox.x).toBeGreaterThanOrEqual(0);
    expect(itemBox.x + itemBox.width).toBeLessThanOrEqual(320);
    expect(itemBox.height).toBeGreaterThanOrEqual(item === readonly ? 20 : 44);
  }
  expect((await box(menuBtn)).x).toBeGreaterThan((await box(logo)).x);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  const menu = await openMenu(page);
  await expectFloatingPanel(page, menu, 304);
  await expect(menu.getByRole("button", { name: "關閉選單" })).toBeVisible();
  await groupControl(menu, "設定").click();
  await menu.getByRole("link", { name: "帳號與安全" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("帳號與安全");
  await page.getByRole("navigation", { name: "帳號與安全項目" }).getByRole("link", { name: /前台 API/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
});

test("被收起的頁面都能從新入口到達並返回", async ({ page }) => {
  test.setTimeout(180_000);
  for (const item of HIDDEN_PAGES) {
    await page.goto(item.from);
    if (item.from === "store/") {
      await page.getByRole("heading", { name: "商城管理" }).locator("..").getByRole("link", { name: item.entry, exact: true }).click();
    } else if (item.entry === "整批盤點") {
      await page.getByRole("link", { name: "整批盤點" }).click();
    } else {
      await page.getByRole("navigation", { name: "相關頁面" }).getByRole("link", { name: item.entry, exact: true }).click();
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.heading);
    const back = page.getByRole("link", { name: item.back });
    await expect(back).toBeVisible();
    await expectMinTap(back);
    if (item.sourceTab) {
      const group = item.sourceTab === "商品" || item.sourceTab === "庫存" ? "商品與庫存" : "烘焙與品質";
      await expect(page.getByRole("navigation", { name: `${group}子功能` }).getByRole("link", { name: item.sourceTab, exact: true })).toHaveAttribute("aria-current", "page");
    }
    await back.click();
    await expect(page).toHaveURL(new RegExp(`${item.from.replace("/", "\\/")}$`));
  }
});

test("所有舊設定網址仍直接開啟原頁，沒帶參數時仍是個人帳號", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("settings/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
  await expect(page.getByText("修改自己的名稱、密碼與畫面深淺色。")).toBeVisible();
  await expect(page.getByRole("link", { name: "← 帳號與安全" })).toBeVisible();

  for (const section of SETTINGS) {
    await page.goto(`settings/?s=${section}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("系統設定");
    await expect(page.getByRole("navigation", { name: "設定分組" }).getByText("更多")).toHaveCount(0);
  }

  await page.goto("settings/?s=payment");
  await expect(page.getByRole("link", { name: "← 常用設定" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("link", { name: "收款資訊" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("link", { name: "供應商" })).toHaveCount(0);

  await page.goto("settings/?s=api");
  await expect(page.getByRole("link", { name: "← 帳號與安全" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("separator")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("link", { name: "前台 API" })).toHaveAttribute("aria-current", "page");
});

test("沒有資料、載入或失敗時固定連結仍在，手機可換行且至少 44px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("roasting/");
  const roasting = page.getByRole("navigation", { name: "相關頁面" });
  for (const name of ["杯測", "手沖", "風味描述", "研究專案", "烘豆機"]) {
    const link = roasting.getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expectMinTap(link);
  }

  await page.goto("research/");
  await expect(page.getByRole("link", { name: "← 烘豆列表" })).toBeVisible();
  await expectMinTap(page.getByRole("link", { name: "← 烘豆列表" }));

  await page.goto("inventory/");
  for (const name of ["庫存帳本", "包材品項", "儲位"]) {
    const link = page.getByRole("navigation", { name: "相關頁面" }).getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expectMinTap(link);
  }
  await expect(page.getByRole("link", { name: "整批盤點" })).toBeVisible();

  await page.goto("store/");
  await expect(page.getByRole("heading", { name: "商城管理" })).toBeVisible();
  for (const name of ["商城商品", "首頁與內容", "優惠", "付款對帳", "預購", "電商報表", "商城設定"]) {
    const link = page.getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expectMinTap(link);
  }

  await page.goto("cupping/");
  await expect(page.getByRole("link", { name: "評分模板" })).toBeVisible();
  await page.goto("brewing/");
  await expect(page.getByRole("link", { name: "沖煮器材" })).toBeVisible();
  await page.goto("green/");
  await expect(page.getByRole("link", { name: "供應商" })).toBeVisible();
  await page.goto("products/");
  await expect(page.getByRole("link", { name: "品牌系列與履歷" })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("功能選單以外：子功能列與設定頁都拿掉更多", async ({ page }) => {
  await page.goto("inventory/");
  const tabs = page.getByRole("navigation", { name: "商品與庫存子功能" });
  await expect(tabs.getByRole("link")).toHaveText(["商品", "庫存"]);
  await expect(tabs.getByRole("button", { name: "更多" })).toHaveCount(0);

  await page.goto("settings/?s=account");
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByText("更多")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "設定分組" }).getByRole("link", { name: "前台 API" })).toBeVisible();
});

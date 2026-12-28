import { expect, test, type Locator, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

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
  for (const name of GROUPS) boxes.push(await box(groupButton(menu, name)));
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i].x - boxes[0].x)).toBeLessThan(2);
    expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
  }
  return boxes;
}

test("功能選單：每次打開都全部收合，右側空白，一次只展開一個分類", async ({ page }) => {
  await page.goto("./");
  const menu = await openMenu(page);
  await expectAllCollapsed(menu);

  await groupButton(menu, "今日").click();
  await expect(groupButton(menu, "今日")).toHaveAttribute("aria-expanded", "true");
  await expect(groupButton(menu, "今日")).toHaveAttribute("aria-controls", "menu-group-panel");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);

  await groupButton(menu, "今日").click();
  await expect(groupButton(menu, "今日")).toHaveAttribute("aria-expanded", "false");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toHaveCount(0);

  await groupButton(menu, "訂單").click();
  await groupButton(menu, "報表").click();
  await expect(menu.getByRole("link", { name: "訂單列表" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "成本與報表" })).toBeVisible();
  await expect(groupButton(menu, "訂單")).toHaveAttribute("aria-expanded", "false");
  await expect(groupButton(menu, "報表")).toHaveAttribute("aria-expanded", "true");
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

  const moreByGroup: Array<[string, string[]]> = [
    ["商品與庫存", ["品牌系列與履歷"]],
    ["官方商城", ["電商報表"]],
    ["烘焙與品質", ["風味描述", "研究專案"]],
    ["設定", ["前台 API"]],
  ];
  for (const [group, names] of moreByGroup) {
    await groupButton(menu, group).click();
    for (const name of names) {
      await expect(menu.getByRole("link", { name, exact: true })).toHaveCount(1);
    }
  }
  expect(MORE_ITEMS).toEqual(moreByGroup.flatMap(([, names]) => names));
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

  await groupButton(menu, "今日").click();
  const todo = await box(menu.getByRole("link", { name: "今日待辦" }));
  expect(todo.x).toBeGreaterThan(today.x + today.width - 4);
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
  await groupButton(menu, "設定").click();
  await waitForMenuPanelSettled(menu);
  const payment = await box(menu.getByRole("link", { name: "收款資訊" }));
  const replies = await box(menu.getByRole("link", { name: "客服回覆範本" }));
  expect(Math.abs(payment.x - replies.x)).toBeLessThan(2);
  expect(replies.y).toBeGreaterThan(payment.y);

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
  const before = await box(groupButton(menu, "設定"));
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "前台 API" })).toBeVisible();
  const opened = await box(groupButton(menu, "設定"));
  expect(Math.abs(opened.x - before.x)).toBeLessThan(2);
  expect(Math.abs(opened.y - before.y)).toBeLessThan(2);
  await groupButton(menu, "設定").click();
  const collapsed = await box(groupButton(menu, "設定"));
  expect(Math.abs(collapsed.x - before.x)).toBeLessThan(2);
  expect(Math.abs(collapsed.y - before.y)).toBeLessThan(2);
});

test("功能選單：桌機右側項目較多時先排完第一欄再排第二欄", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupButton(menu, "官方商城").click();
  await waitForMenuPanelSettled(menu);
  const first = await box(menu.getByRole("link", { name: "商城總覽" }));
  const second = await box(menu.getByRole("link", { name: "付款對帳" }));
  const fifth = await box(menu.getByRole("link", { name: "優惠" }));
  expect(second.y).toBeGreaterThan(first.y);
  expect(Math.abs(second.x - first.x)).toBeLessThan(2);
  expect(fifth.x).toBeGreaterThan(first.x + 40);
  expect(Math.abs(fifth.y - first.y)).toBeLessThan(8);

  await groupButton(menu, "設定").click();
  await waitForMenuPanelSettled(menu);
  const daily = await box(menu.getByText("每天會用"));
  const payment = await box(menu.getByRole("link", { name: "收款資訊" }));
  const ops = await box(menu.getByText("營運資料"));
  const account = await box(menu.getByText("帳號與安全"));
  const api = await box(menu.getByRole("link", { name: "前台 API" }));
  expect(payment.y).toBeGreaterThan(daily.y);
  expect(Math.abs(payment.x - daily.x)).toBeLessThan(24);
  expect(ops.y).toBeGreaterThan(payment.y);
  expect(Math.abs(ops.x - daily.x)).toBeLessThan(24);
  expect(account.x).toBeGreaterThan(daily.x + 40);
  expect(api.y).toBeGreaterThan(account.y);
  expect(api.x).toBeGreaterThan(daily.x + 40);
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

  await groupButton(menu, "今日").focus();
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("link", { name: "今日待辦" })).toBeVisible();
  expect(await tabName(page)).toBe("今日");
  for (const name of GROUPS.slice(1)) {
    await page.keyboard.press("Tab");
    expect(await tabName(page)).toBe(name);
  }
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("今日待辦");
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("關閉選單");

  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "收款資訊" })).toBeVisible();
  await groupButton(menu, "設定").focus();
  const settingOrder: string[] = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press("Tab");
    settingOrder.push(await tabName(page));
  }
  expect(settingOrder).toEqual([
    "收款資訊",
    "客服回覆範本",
    "通知",
    "供應商",
    "包材品項",
    "儲位",
    "烘豆機",
    "沖煮器材",
    "評分模板",
    "品牌素材",
    "系統預設與預警",
    "個人帳號",
    "管理員",
    "操作紀錄",
    "匯出與備份",
    "前台 API",
  ]);
  await page.keyboard.press("Tab");
  expect(await tabName(page)).toBe("關閉選單");
});

test("功能選單：改變寬度不重設展開，也不重複連結；左右欄可上下捲且無左右捲", async ({ page }) => {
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

  const right = menu.locator("#menu-group-panel");
  const metrics = await right.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  expect(metrics.scrollWidth - metrics.clientWidth).toBeLessThanOrEqual(1);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

  const closeBefore = await box(page.getByRole("button", { name: "關閉選單" }));
  const todayBefore = await box(groupButton(menu, "今日"));
  await right.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const closeAfter = await box(page.getByRole("button", { name: "關閉選單" }));
  const todayAfter = await box(groupButton(menu, "今日"));
  expect(Math.abs(closeAfter.y - closeBefore.y)).toBeLessThan(2);
  expect(Math.abs(todayAfter.y - todayBefore.y)).toBeLessThan(2);

  await groupButton(menu, "訂單").click();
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
    const button = groupButton(menu, name);
    await expect(button).toBeVisible();
    const clipped = await button.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(clipped).toBeLessThanOrEqual(1);
  }

  await groupButton(menu, "商品與庫存").click();
  const series = menu.getByRole("link", { name: "品牌系列與履歷" });
  await expect(series).toBeVisible();
  expect(await series.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

  await groupButton(menu, "設定").click();
  const defaults = menu.getByRole("link", { name: "系統預設與預警" });
  await expect(defaults).toBeVisible();
  expect(await defaults.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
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
  const leftBefore = await box(groupButton(menu, "今日"));
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "前台 API" })).toBeVisible();
  const expanded = await expectFloatingPanel(page, menu, 680);
  expect(expanded.height).toBeGreaterThan(collapsed.height);
  expect(Math.abs(expanded.width - collapsed.width)).toBeLessThan(2);
  const leftAfter = await box(groupButton(menu, "今日"));
  expect(Math.abs(leftAfter.x - leftBefore.x)).toBeLessThan(2);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("功能選單：640px 平板不超出螢幕，寬度維持 560px", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("./");
  const menu = await openMenu(page);
  const collapsed = await expectFloatingPanel(page, menu, 560);
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "收款資訊" })).toBeVisible();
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
  const more = page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("button", { name: "更多" });
  await expect(more).toBeVisible();
  const menu = await openMenu(page);
  await page.mouse.click(1240, 760);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await expect(page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("link", { name: "品牌系列與履歷" })).toHaveCount(0);

  const reopened = await openMenu(page);
  await groupButton(reopened, "訂單").click();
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
    await expect(groupButton(menu, "設定")).toBeVisible();
    const leftBox = await box(left);
    const settingsBox = await box(groupButton(menu, "設定"));
    expect(settingsBox.y + settingsBox.height).toBeLessThanOrEqual(leftBox.y + leftBox.height + 1);
  };

  await assertFits();
  for (const name of GROUPS) {
    await groupButton(menu, name).click();
    await waitForMenuPanelSettled(menu);
    await assertFits();
    if (name === "設定") {
      const panel = await box(menu);
      expect(panel.height).toBeGreaterThan(560);
      await expect(menu.getByRole("link", { name: "前台 API" })).toBeVisible();
      const rightBox = await box(right);
      const api = await box(menu.getByRole("link", { name: "前台 API" }));
      expect(api.y + api.height).toBeLessThanOrEqual(rightBox.y + rightBox.height + 1);
    }
    await groupButton(menu, name).click();
    await assertFits();
  }

  await page.evaluate(() => {
    document.documentElement.style.zoom = "125%";
  });
  await page.waitForTimeout(200);
  await groupButton(menu, "今日").click();
  await waitForMenuPanelSettled(menu);
  await assertFits();
  await groupButton(menu, "設定").click();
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

    for (const name of GROUPS) {
      await groupButton(menu, name).click();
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
      await groupButton(menu, name).click();
    }
  }
});

test("功能選單：高度不足時內容在視窗內捲動，關閉按鈕仍固定可見", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("./");
  const menu = await openMenu(page);
  await groupButton(menu, "設定").click();
  await expect(menu.getByRole("link", { name: "前台 API" })).toBeVisible();
  const close = page.getByRole("button", { name: "關閉選單" });
  await expect(close).toBeVisible();
  const closeBefore = await box(close);
  const left = menu.getByRole("navigation", { name: "功能" });
  const right = menu.locator("#menu-group-panel");
  const leftState = await expectColumnCanShowScrollbar(left);
  const rightState = await expectColumnCanShowScrollbar(right);
  expect(leftState.overflow).toBeGreaterThan(1);
  expect(rightState.overflow).toBeGreaterThan(1);
  await expectLastItemReachable(left, groupButton(menu, "設定"));
  await expectLastItemReachable(right, menu.getByRole("link", { name: "前台 API" }));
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

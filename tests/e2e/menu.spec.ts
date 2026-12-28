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
  await expect(menu.getByText("請選擇分類")).toHaveCount(0);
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
  expect(leftWidth).toBeGreaterThan(220);
  expect(leftWidth).toBeLessThan(260);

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
  expect(tabletNav).toBeGreaterThan(180);
  expect(tabletNav).toBeLessThan(220);
  await groupButton(menu, "設定").click();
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
  const first = await box(menu.getByRole("link", { name: "商城總覽" }));
  const second = await box(menu.getByRole("link", { name: "付款對帳" }));
  const fifth = await box(menu.getByRole("link", { name: "優惠" }));
  expect(second.y).toBeGreaterThan(first.y);
  expect(Math.abs(second.x - first.x)).toBeLessThan(2);
  expect(fifth.x).toBeGreaterThan(first.x + 40);
  expect(Math.abs(fifth.y - first.y)).toBeLessThan(8);

  await groupButton(menu, "設定").click();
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

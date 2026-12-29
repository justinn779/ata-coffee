import { expect, test } from "@playwright/test";

const SETTINGS = ["account", "roasters", "suppliers", "equipment", "templates", "materials", "locations", "defaults", "notify", "brand", "payment", "replies", "data", "admins", "api", "audit"];
const PAGES: Array<[string, RegExp]> = [
  ["./", /早安|午安|晚安/],
  ["flavors/", /風味描述/],
  ["coffees/", /生豆進貨|正在前往生豆進貨/],
  ["green/", /生豆進貨/],
  ["roasting/", /烘豆紀錄/],
  ["roasting/compare/", /烘焙曲線比較/],
  ["cupping/", /杯測/],
  ["cupping/compare/", /杯測比較/],
  ["brewing/", /手沖/],
  ["brewing/recipes/", /手沖/],
  ["brewing/compare/", /手沖比較/],
  ["research/", /研究專案/],
  ["inventory/", /庫存中心/],
  ["inventory/?kind=FINISHED", /庫存中心/],
  ["inventory/ledger/", /庫存帳本/],
  ["inventory/count/", /整批盤點/],
  ["production/", /分裝紀錄/],
  ["products/", /^商品$/],
  ["orders/", /訂單管理/],
  ["customers/", /顧客/],
  ["reports/", /成本與報表/],
  ["series/", /品牌系列與履歷/],
  ["coffees/new/", /新增生豆進貨|正在前往生豆進貨/],
  ["green/new/", /新增生豆進貨/],
  ["roasting/new/", /開始新一批烘焙/],
  ["cupping/new/", /新增杯測/],
  ["brewing/new/", /新增手沖紀錄/],
  ["production/new/", /^分裝$/],
  ["products/new/", /新增商品/],
  ["orders/new/", /新增訂單/],
  ["customers/new/", /新增顧客/],
  ["research/new/", /新增研究專案/],
  ["series/new/", /新增品牌系列/],
  ...SETTINGS.map((s) => [`settings/?s=${s}`, /系統設定/] as [string, RegExp]),
  ["settings/", /系統設定/],
  ["settings/?s=daily", /常用設定/],
  ["settings/?s=ops", /營運資料/],
  ["settings/?s=security", /帳號與安全/],
];

const LISTS = ["roasting", "cupping", "brewing", "research", "production", "products", "orders", "customers", "series"];

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw new Error("頁面 JavaScript 錯誤：" + e.message);
  });
});

for (const [p, heading] of PAGES) {
  test(`頁面可開啟：${p}`, async ({ page }) => {
    await page.goto(p);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByText(/讀取失敗|沒有讀取權限/)).toHaveCount(0);
  });
}

for (const list of LISTS) {
  test(`詳細頁可開啟：${list}/view`, async ({ page }) => {
    await page.goto(`${list}/`);
    const link = page.locator(`main a[href*="/${list}/view/?id="]`).first();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/${list}/view/\\?id=`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/找不到資料|讀取失敗/)).toHaveCount(0);
  });
}

test("詳細頁可開啟：green lot", async ({ page }) => {
  await page.goto("green/");
  const link = page.locator('main a[href*="/inventory/lot/?id="]').first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/inventory\/lot\/\?id=/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/找不到資料|讀取失敗/)).toHaveCount(0);
});

test("庫存批次頁與帳本", async ({ page }) => {
  await page.goto("inventory/?kind=ROASTED");
  await expect(page.getByText("對帳正常")).toBeVisible();
  await page.locator('main a[href*="/inventory/lot/?id="]').first().click();
  await expect(page.getByText("庫存帳本").first()).toBeVisible();
  await expect(page.getByText("烘焙產出").first()).toBeVisible();
});

test("回上一層：子頁面回到列表，列表頁沒有返回、由今日回到待辦", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "開啟選單" }).click();
  const menu = page.getByRole("dialog", { name: "主選單" });
  await menu.getByRole("button", { name: "商品與庫存" }).click();
  await menu.getByRole("link", { name: "庫存", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await page.getByRole("link", { name: "整批盤點" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("整批盤點");
  await page.getByRole("link", { name: "← 庫存" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("庫存中心");
  await expect(page.getByRole("button", { name: "回上一層" })).toHaveCount(0);
  await page.getByRole("link", { name: "今日", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  await page.goto("customers/new/");
  await page.getByRole("button", { name: "回上一層" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("顧客");
});

test("主功能子分頁：列表頁可切換，明細頁不顯示", async ({ page }) => {
  await page.goto("inventory/");
  const tabs = page.getByRole("navigation", { name: "商品與庫存子功能" });
  await expect(tabs.getByRole("link", { name: "庫存", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link")).toHaveText(["商品", "庫存"]);
  await page.getByRole("link", { name: "整批盤點" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("整批盤點");
  await expect(page.getByRole("navigation", { name: "商品與庫存子功能" }).getByRole("link", { name: "庫存", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("orders/new/");
  await expect(page.getByRole("navigation", { name: "訂單子功能" })).toHaveCount(0);
});

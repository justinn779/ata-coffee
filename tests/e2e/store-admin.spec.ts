import { expect, test } from "@playwright/test";

/** 商城後台（管理員）：各頁可開啟；首頁內容修改後前台更新 */

test("商城後台各頁可開啟", async ({ page }) => {
  for (const [path, title] of [
    ["store/", "官方商城"],
    ["store/payments/", "付款對帳"],
    ["store/products/", "商城商品"],
    ["store/preorders/", "預購"],
    ["store/promotions/", "優惠"],
    ["store/content/", "首頁與內容"],
    ["store/settings/", "商城設定"],
    ["store/reports/", "電商報表"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
});

test("付款對帳：待對帳的示範訂單可確認收款", async ({ page }) => {
  await page.goto("store/payments/");
  const row = page.getByRole("row", { name: /01234/ });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "確認收款" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認" }).click();
  await expect(page.getByText(/已確認入帳/).first()).toBeVisible();
});

test("後台修改首頁主視覺標題並發布後，前台更新", async ({ page }) => {
  await page.goto("store/content/");
  await page.getByRole("link", { name: "主視覺" }).click();
  const title = page.getByLabel("標題");
  await expect(title).toHaveValue(/用一杯咖啡/);
  await title.fill("冬日新豆上市（E2E）");
  await page.getByRole("button", { name: "儲存並發布" }).click();
  await expect(page.getByText("已發布")).toBeVisible();
  await page.goto("shop/");
  await expect(page.getByRole("heading", { name: "冬日新豆上市（E2E）" })).toBeVisible();
});

test("商城商品設定頁：顯示規格與自選禮盒設定", async ({ page }) => {
  await page.goto("store/products/");
  await page.getByRole("row", { name: /自選三入禮盒/ }).getByRole("link", { name: "設定" }).click();
  await expect(page.getByRole("heading", { name: /商城設定：自選三入禮盒/ })).toBeVisible();
  await expect(page.getByText("顧客自選內容（自選禮盒）")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "顧客自選內容（自選禮盒）" })).toBeChecked();
});

const STORE_EDIT_PAGES = [
  { list: "store/products/", heading: "商城商品", back: "← 商城商品", missing: "找不到商品", open: async (page: import("@playwright/test").Page) => {
    await page.goto("store/products/");
    await page.getByRole("row", { name: /自選三入禮盒/ }).getByRole("link", { name: "設定" }).click();
    await expect(page.getByRole("heading", { name: /商城設定：自選三入禮盒/ })).toBeVisible();
  } },
  { list: "store/content/", heading: "首頁與內容", back: "← 首頁與內容", missing: "找不到這個區塊", open: async (page: import("@playwright/test").Page) => {
    await page.goto("store/content/?id=new");
    await expect(page.getByRole("heading", { name: "新增區塊" })).toBeVisible();
  } },
  { list: "store/preorders/", heading: "預購", back: "← 預購", missing: "找不到這個預購活動", open: async (page: import("@playwright/test").Page) => {
    await page.goto("store/preorders/?id=new");
    await expect(page.getByRole("heading", { name: "新增預購" })).toBeVisible();
  } },
  { list: "store/promotions/", heading: "優惠", back: "← 優惠", missing: "找不到這個優惠", open: async (page: import("@playwright/test").Page) => {
    await page.goto("store/promotions/?id=new");
    await expect(page.getByRole("heading", { name: "新增優惠" })).toBeVisible();
  } },
] as const;

test("商城新增與編輯畫面可回到各自列表，找不到資料時也能離開", async ({ page }) => {
  for (const item of STORE_EDIT_PAGES) {
    await item.open(page);
    const back = page.getByRole("link", { name: item.back });
    await expect(back).toBeVisible();
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await back.click();
    await expect(page.getByRole("heading", { name: item.heading, exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${item.list.replace("/", "\\/")}$`));

    await page.goto(`${item.list}?id=missing-store-edit`);
    await expect(page.getByText(item.missing)).toBeVisible();
    const missingBack = page.getByRole("link", { name: item.back });
    await expect(missingBack).toBeVisible();
    expect((await missingBack.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await missingBack.click();
    await expect(page.getByRole("heading", { name: item.heading, exact: true })).toBeVisible();
  }
});

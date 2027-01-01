import { expect, test, type Page } from "@playwright/test";

async function pickSku(page: Page, sku: string) {
  const sel = page.locator('select[name="items.0.variantId"]');
  await expect(sel.locator("option", { hasText: sku })).toHaveCount(1);
  await sel.selectOption((await sel.locator("option", { hasText: sku }).getAttribute("value"))!, { force: true });
}

test("我忘記了編號仍可出貨，列表可補填，通知維持擋下", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("orders/new/");
  await page.getByLabel("顧客名稱").fill("E2E 忘記編號");
  await pickSku(page, "DRIP-YRG-1");
  await page.locator('input[name="items.0.quantity"]').fill("1");
  await page.getByRole("button", { name: "建立訂單並保留庫存" }).click();
  await expect(page).toHaveURL(/\/orders\/view\/\?id=/, { timeout: 60_000 });
  await page.getByRole("button", { name: "確認入帳" }).click();
  const pay = page.getByRole("dialog");
  await pay.getByLabel("後五碼").fill("E2E77");
  await pay.getByRole("button", { name: "確認入帳" }).click();
  await expect(page.getByRole("button", { name: "標記出貨" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "標記出貨" }).click();
  const ship = page.getByRole("dialog");
  await ship.getByLabel("7-11 交貨便編號").fill("TEMP-KEEP");
  await ship.getByRole("button", { name: "我忘記了" }).click();
  await expect(ship.getByLabel("7-11 交貨便編號")).toBeDisabled();
  await expect(ship.getByText("先標記出貨，之後到訂單頁補填編號。")).toBeVisible();
  await ship.getByRole("button", { name: "改回填寫" }).click();
  await expect(ship.getByLabel("7-11 交貨便編號")).toHaveValue("TEMP-KEEP");
  await ship.getByRole("button", { name: "我忘記了" }).click();
  await ship.getByLabel("取貨門市名稱").fill("E2E門市");
  await ship.getByRole("button", { name: "確認出貨" }).click();
  await expect(page.getByText("已標記出貨，記得補填交貨便編號")).toBeVisible();
  await expect(page.getByLabel("交貨便編號未填").first()).toBeVisible();
  const shipSummary = page.locator("summary").filter({ hasText: "出貨" });
  if (await shipSummary.isVisible()) await shipSummary.click();
  await expect(page.getByText("尚未填寫")).toBeVisible();
  await expect(page.getByRole("button", { name: "補填編號" }).first()).toBeVisible();

  const trackingSize = await page.getByRole("button", { name: "補填編號" }).first().evaluate((el) => el.getBoundingClientRect().height);
  expect(trackingSize).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "選範本複製回覆" }).click();
  const copy = page.getByRole("dialog");
  const template = copy.getByLabel("範本");
  const shipOption = template.locator("option", { hasText: "出貨通知" }).first();
  await template.selectOption((await shipOption.getAttribute("value"))!);
  await expect(copy.getByText("這筆訂單還沒填 7-11 交貨便編號，請先按『補填編號』再複製通知。")).toBeVisible();
  await copy.getByRole("button", { name: "關閉" }).click();
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("./");
  await expect(page.getByRole("link", { name: /筆已出貨，交貨便編號未填/ })).toBeVisible();
  await page.getByRole("link", { name: /筆已出貨，交貨便編號未填/ }).click();
  await expect(page.getByRole("heading", { name: "訂單管理" })).toBeVisible();
  await expect(page.getByLabel("交貨便編號未填").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "補填編號" }).filter({ visible: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "補填編號" }).filter({ visible: true }).first().click();
  const fill = page.getByRole("dialog");
  await fill.getByLabel("7-11 交貨便編號").fill("E2E-FILL-1");
  await fill.getByRole("button", { name: "儲存修改" }).click();
  const again = page.getByRole("dialog", { name: "⚠ 提醒" });
  if (await again.isVisible({ timeout: 4000 }).catch(() => false)) await again.getByRole("button", { name: /仍要/ }).click();
  await expect(page.getByLabel("交貨便編號未填").filter({ visible: true })).toHaveCount(0);
});

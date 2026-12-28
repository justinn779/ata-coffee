import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw new Error("頁面 JavaScript 錯誤：" + e.message);
  });
});

test("待補資料新增新豆子後回到烘豆並帶入豆子，未儲存內容保留", async ({ page }) => {
  await page.goto("roasting/new/");
  await page.getByLabel("備註").fill("待補：先寫備註再補豆子");
  await page.getByLabel("投入生豆重量（選填）").fill("320");
  await page.getByRole("button", { name: "儲存烘豆紀錄" }).click();
  await expect(page).toHaveURL(/roasting\/view/, { timeout: 60_000 });
  await page.getByRole("link", { name: "補資料" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("補資料");
  await page.getByLabel("備註").fill("待補：回來後這段要還在");
  await page.getByLabel("出爐熟豆重量（選填）").fill("270");
  await page.getByRole("link", { name: "＋ 新增生豆進貨" }).click();
  await expect(page.getByRole("heading", { name: "新增生豆進貨" })).toBeVisible();
  await page.getByRole("button", { name: "新豆子" }).click();
  await page.getByLabel("新豆子名稱").fill("待補帶回豆");
  await page.getByLabel("採購數量（g）").fill("900");
  await page.getByLabel("實際入庫數量（g）").fill("900");
  await page.getByLabel("單價（每公斤）").fill("480");
  await page.getByRole("button", { name: "入庫" }).click();
  await expect(page).toHaveURL(/roasting\/new\/\?edit=.*coffee=/, { timeout: 60_000 });
  await expect(page.getByLabel("備註")).toHaveValue("待補：回來後這段要還在");
  await expect(page.getByLabel("出爐熟豆重量（選填）")).toHaveValue("270");
  await expect(page.getByLabel("投入生豆重量（選填）")).toHaveValue("320");
  const coffee = page.getByLabel("咖啡豆（選填，沒選生豆批次時）");
  await expect(coffee).not.toHaveValue("");
  await expect(coffee.locator("option:checked")).toContainText("待補帶回豆");
  const green = page.getByLabel("生豆批次（選填）");
  await expect(green).not.toHaveValue("");
});

test("複製時修改豆子資料不會默默丟棄，也不改原本的豆子", async ({ page }) => {
  await page.goto("green/");
  await page.getByRole("link", { name: "複製" }).first().click();
  await expect(page.getByRole("heading", { name: "複製生豆進貨：可改成其他豆子" })).toBeVisible();
  await page.getByRole("button", { name: "豆子資料（選填）" }).click();
  const country = page.getByLabel("產國");
  await expect(country).toBeVisible();
  const before = await country.inputValue();
  await country.fill(`${before || "衣索比亞"}-複製修改`);
  await expect(page.getByText("直接按「入庫」不會改原本的豆子")).toBeVisible();
  await page.getByLabel("採購數量（g）").fill("500");
  await page.getByLabel("實際入庫數量（g）").fill("500");
  await page.getByRole("button", { name: "入庫" }).click();
  await expect(page.getByText("豆子資料已修改")).toBeVisible();
  await expect(country).toHaveValue(`${before || "衣索比亞"}-複製修改`);
  await page.getByRole("button", { name: "存成新豆子" }).click();
  await expect(page).toHaveURL(/inventory\/lot/, { timeout: 60_000 });
  await expect(page.getByText(`${before || "衣索比亞"}-複製修改`).first()).toBeVisible();
});

test("複製表單編輯豆子資料後，資料重新載入不會蓋掉輸入", async ({ page }) => {
  await page.goto("green/");
  await page.getByRole("link", { name: "複製" }).first().click();
  await expect(page.getByRole("heading", { name: "複製生豆進貨：可改成其他豆子" })).toBeVisible();
  await page.getByRole("button", { name: "豆子資料（選填）" }).click();
  const farm = page.getByLabel("莊園");
  await farm.fill("使用者正在輸入的莊園");
  await page.waitForTimeout(1500);
  await expect(farm).toHaveValue("使用者正在輸入的莊園");
});

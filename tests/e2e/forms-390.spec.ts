import { expect, test, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";

const OUT = fs.existsSync("/opt/cursor/artifacts") ? "/opt/cursor/artifacts/phase2-a" : "tests/e2e/acceptance";
fs.mkdirSync(OUT, { recursive: true });

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw new Error("頁面 JavaScript 錯誤：" + e.message);
  });
});

async function layoutProblems(page: Page, singleColumn: boolean) {
  return page.evaluate((single) => {
    const problems: string[] = [];
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (overflow > 1) problems.push(`頁面左右捲動 ${overflow}px`);
    const visible = (el: Element) => {
      const node = el as HTMLElement;
      if (node.hidden || node.closest("[hidden]")) return false;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    };
    for (const grid of document.querySelectorAll("[data-form-grid]")) {
      if (!visible(grid)) continue;
      const g = grid.getBoundingClientRect();
      const fields = [...grid.querySelectorAll(":scope > [data-form-field]")].filter(visible);
      if (single && fields.length > 1) {
        const lefts = fields.map((el) => el.getBoundingClientRect().left);
        const drift = Math.max(...lefts) - Math.min(...lefts);
        if (drift > 2) problems.push(`同一區塊左邊界差 ${Math.round(drift)}px`);
        for (const el of fields) {
          const box = el.getBoundingClientRect();
          if (box.width < 220) problems.push(`欄位過窄 ${Math.round(box.width)}px`);
          if (box.right > g.right + 2) problems.push("欄位超出區塊");
        }
      }
      for (const label of grid.querySelectorAll("label")) {
        if (!visible(label)) continue;
        const box = label.querySelector("input[type=checkbox]");
        const text = label.querySelector("span");
        if (!box || !text) continue;
        const a = box.getBoundingClientRect();
        const b = text.getBoundingClientRect();
        const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        if (overlap) problems.push("勾選框與文字重疊");
        if (a.width < 18 || a.height < 18) problems.push("勾選框小於 20px");
        if (label.getBoundingClientRect().height < 44) problems.push("勾選列高度不足 44px");
      }
    }
    const select = document.querySelector('select[name="items.0.variantId"]');
    if (select && visible(select)) {
      const box = select.getBoundingClientRect();
      const row = select.closest(".grid")?.getBoundingClientRect();
      if (row && box.width < row.width * 0.85) problems.push(`品項下拉寬度 ${Math.round(box.width)}，列寬 ${Math.round(row.width)}`);
    }
    return problems;
  }, singleColumn);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}

async function checkSteps(page: Page, name: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  const steps = page.locator("ol[aria-label='填寫步驟'] button");
  const count = await steps.count();
  const rounds = Math.max(count, 1);
  for (let i = 0; i < rounds; i++) {
    if (count) await steps.nth(i).click();
    await expect.poll(async () => (await layoutProblems(page, true)).join("\n"), { timeout: 10_000 }).toBe("");
    await shot(page, `${name}-390-step${i + 1}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => (await layoutProblems(page, false)).join("\n"), { timeout: 10_000 }).toBe("");
  await shot(page, `${name}-1280`);
}

async function openForm(page: Page, path: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
}

const DIRECT: Array<[string, string]> = [
  ["01-brewing-new", "brewing/new/"],
  ["02-cupping-new", "cupping/new/"],
  ["04-product-quick", "products/new/"],
  ["05-settings-notify", "settings/?s=notify"],
  ["06-orders-new", "orders/new/"],
  ["07-roasting-new", "roasting/new/"],
  ["08-coffee-new", "green/new/?newCoffee=1"],
  ["09-customer-new", "customers/new/"],
  ["10-research-new", "research/new/"],
  ["11-series-new", "series/new/"],
  ["12-green-new", "green/new/"],
  ["13-production-new", "production/new/"],
  ["14-settings-defaults", "settings/?s=defaults"],
];

for (const [name, path] of DIRECT) {
  test(`390px 表單：${name}`, async ({ page }) => {
    await openForm(page, path);
    await checkSteps(page, name);
  });
}

test("390px 表單：商品、咖啡豆、顧客、手沖、研究、系列的編輯頁", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("products/");
  await page.locator('main a[href*="/products/view/?id="]').first().click();
  await page.getByRole("link", { name: "編輯商品" }).click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "03-product-edit");

  await page.goto("green/");
  await page.locator('main a[href*="/inventory/lot/?id="]').first().click();
  await page.getByRole("link", { name: "修改豆子資料" }).first().click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "08-coffee-edit");

  await page.goto("customers/");
  await page.locator('main a[href*="/customers/view/?id="]').first().click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "09-customer-edit");

  await page.goto("brewing/");
  await page.locator('main a[href*="/brewing/view/?id="]').first().click();
  await page.getByRole("link", { name: "修改" }).click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "01-brewing-edit");

  await page.goto("research/");
  await page.locator('main a[href*="/research/view/?id="]').first().click();
  await page.getByRole("link", { name: "編輯專案" }).click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "10-research-edit");

  await page.goto("series/");
  await page.locator('main a[href*="/series/view/?id="]').first().click();
  await expect(page.locator("[data-form-grid]").first()).toBeVisible();
  await checkSteps(page, "11-series-edit");
});

test("匯出、毛利與物流成本未登錄", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("orders/");
  await expect(page.getByRole("button", { name: "匯出", exact: true })).toBeVisible();
  await shot(page, "a3-orders-export-button-1280");
  await page.getByRole("button", { name: "匯出", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: "依下單日" })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "依出貨日" })).toBeVisible();
  await expect(dialog.getByText("訂單明細（一列一品項）")).toBeVisible();
  await expect(dialog.getByText("付款與退款紀錄")).toBeVisible();
  await expect(dialog.getByText("這份檔案含顧客姓名、IG 等個人資料，請只用於對帳，不要轉傳到公開群組。")).toBeVisible();
  await expect(dialog.getByText("要和報表比對時，請選「依出貨日」。")).toBeVisible();
  await shot(page, "a3-export-dialog-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  const download = dialog.getByRole("button", { name: "下載 CSV" });
  await expect(download).toBeVisible();
  const box = await download.boundingBox();
  expect(box!.width).toBeGreaterThan(300);
  await shot(page, "a3-export-dialog-390");
  await dialog.locator("input[type=date]").nth(0).fill("2020-01-01");
  await dialog.locator("input[type=date]").nth(1).fill("2020-01-02");
  await download.click();
  await expect(dialog.getByRole("alert")).toHaveText("這段期間沒有訂單，沒有東西可以匯出。");
  await shot(page, "a3-export-empty-390");
  await dialog.locator("input[type=date]").nth(0).fill("2026-12-20");
  await dialog.locator("input[type=date]").nth(1).fill("2026-12-01");
  await download.click();
  await expect(dialog.getByRole("alert")).toHaveText("開始日期不能晚於結束日期。");
  await shot(page, "a3-export-range-390");
  await dialog.getByRole("button", { name: "取消" }).click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("reports/");
  await expect(page.getByText("本期更新後，商品毛利會扣除滿額折抵，12 月以前的月份也會用新算法重算，所以數字可能比之前看到的低。")).toBeVisible();
  await expect(page.getByText("低於 55% 底線").first()).toBeVisible();
  await expect(page.getByText("未含滿額折抵")).toBeVisible();
  await expect(page.getByText("商品毛利（未稅）").first()).toBeVisible();
  const missing = page.getByRole("button", { name: /物流成本未登錄 \d+ 筆/ });
  await expect(missing).toBeVisible();
  await missing.click();
  await expect(page.getByRole("columnheader", { name: "訂單編號" }).last()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "顧客" }).last()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "出貨日" }).last()).toBeVisible();
  await shot(page, "a4-a5-reports-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, "a4-a5-reports-390");
  await page.getByRole("link", { name: /SO-/ }).last().click();
  await expect(page.getByText("物流成本未登錄").first()).toBeVisible();
  await page.getByText("管理資料", { exact: true }).click();
  await expect(page.getByText("商品毛利（未稅）")).toBeVisible();
  await expect(page.getByText("COGS")).toHaveCount(0);
  await expect(page.getByText("商品成本").first()).toBeVisible();
  await shot(page, "a4-a5-order-detail-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "a4-a5-order-detail-1280");

  await page.goto("settings/?s=data");
  await expect(page.getByRole("button", { name: "下載完整備份" })).toBeVisible();
  await shot(page, "a2-settings-export-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  const backup = page.getByRole("button", { name: "下載完整備份" });
  expect((await backup.boundingBox())!.width).toBeGreaterThan(300);
  const settingsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(settingsOverflow).toBeLessThanOrEqual(1);
  await shot(page, "a2-settings-export-390");
});

async function ensureUser(email: string, role: "VIEWER" | "STAFF") {
  if (!getApps().length) initializeApp({ projectId: "demo-ata-coffee" });
  const auth = getAuth();
  const existing = await auth.getUserByEmail(email).catch(() => null);
  const user = existing ?? (await auth.createUser({ email, password: "ata-demo-2026", emailVerified: true }));
  await getFirestore().collection("admins").doc(user.uid).set({
    email,
    name: role === "VIEWER" ? "唯讀示範" : "員工示範",
    role,
    createdAt: "2026-12-01T00:00:00.000Z",
  });
}

async function login(page: Page, email: string) {
  await page.goto("./");
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼").fill("ata-demo-2026");
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
}

test("唯讀與員工的匯出按鈕", async ({ page }) => {
  await ensureUser("viewer-a@ata.local", "VIEWER");
  await ensureUser("staff-a@ata.local", "STAFF");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  await page.getByRole("button", { name: "帳號選單" }).click();
  await page.getByRole("menuitem", { name: "登出" }).click();
  await expect(page.getByLabel("電子郵件")).toBeVisible();
  await login(page, "viewer-a@ata.local");
  await page.goto("settings/?s=data");
  await expect(page.getByText("唯讀帳號不能匯出資料。")).toBeVisible();
  await expect(page.getByRole("button", { name: "下載完整備份" })).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/a2-viewer-settings-1280.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${OUT}/a2-viewer-settings-390.png`, fullPage: true });
  await page.goto("orders/");
  await expect(page.getByRole("heading", { name: "訂單管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "匯出", exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/a2-viewer-orders-390.png`, fullPage: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "帳號選單" }).click();
  await page.getByRole("menuitem", { name: "登出" }).click();
  await expect(page.getByLabel("電子郵件")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "staff-a@ata.local");
  await page.goto("orders/");
  await expect(page.getByRole("button", { name: "匯出", exact: true })).toBeVisible();
  await page.screenshot({ path: `${OUT}/a3-staff-orders-export-390.png`, fullPage: true });
});

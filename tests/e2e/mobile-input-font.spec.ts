import { expect, test, type Page } from "@playwright/test";

const SKIP_TYPES = ["checkbox", "radio", "hidden", "file", "range", "button", "submit", "reset", "image", "color"];

async function fieldReport(page: Page) {
  return page.evaluate((skip) => {
    const html = document.documentElement;
    const small: string[] = [];
    const fields: Array<{ name: string; fontSize: string }> = [];
    for (const el of document.querySelectorAll("input, select, textarea")) {
      const node = el as HTMLInputElement;
      const type = (node.getAttribute("type") || "").toLowerCase();
      if (skip.includes(type)) continue;
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      if (box.width < 1 || box.height < 1 || style.display === "none" || style.visibility === "hidden") continue;
      const name = node.getAttribute("name") || node.id || node.getAttribute("aria-label") || node.getAttribute("placeholder") || node.tagName.toLowerCase();
      fields.push({ name, fontSize: style.fontSize });
      if (Number.parseFloat(style.fontSize) < 16) small.push(`${name} ${style.fontSize}`);
    }
    const clipped: string[] = [];
    for (const el of document.querySelectorAll("input, select, textarea, dialog button")) {
      const node = el as HTMLElement;
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      if (box.width < 1 || box.height < 1 || style.display === "none" || style.visibility === "hidden") continue;
      if (box.right > html.clientWidth + 1 || box.left < -1) clipped.push(`${node.tagName.toLowerCase()} ${Math.round(box.left)}-${Math.round(box.right)}`);
    }
    return {
      overflow: html.scrollWidth - html.clientWidth,
      small,
      fields,
      clipped,
    };
  }, SKIP_TYPES);
}

async function expectMobileFields(page: Page) {
  await expect.poll(async () => (await fieldReport(page)).small.join("\n"), { timeout: 10_000 }).toBe("");
  const report = await fieldReport(page);
  expect(report.overflow, "頁面不可左右捲動").toBeLessThanOrEqual(1);
  expect(report.clipped, "欄位或對話框按鈕不可超出畫面").toEqual([]);
}

async function openVisibleShipDialog(page: Page) {
  await page.goto("orders/?tab=ship");
  const ship = page.getByRole("button", { name: "標記出貨" }).filter({ visible: true }).first();
  if (await ship.count()) {
    await ship.click();
  } else {
    await page.goto("orders/?tab=collect");
    await page.locator('main a[href*="/orders/view/?id="]').filter({ visible: true }).first().click();
    await page.getByRole("button", { name: "確認入帳" }).click();
    const pay = page.getByRole("dialog");
    await pay.getByLabel("後五碼").fill("39016");
    await pay.getByRole("button", { name: "確認入帳" }).click();
    const again = page.getByRole("dialog", { name: "⚠ 提醒" });
    if (await again.isVisible({ timeout: 4000 }).catch(() => false)) await again.getByRole("button", { name: /仍要/ }).click();
    await expect(page.getByRole("button", { name: "標記出貨" }).first()).toBeVisible();
    await page.getByRole("button", { name: "標記出貨" }).click();
  }
  await expect(page.getByRole("dialog").getByLabel("7-11 交貨便編號")).toBeVisible();
}

for (const width of [320, 390] as const) {
  test(`${width}px：出貨、新增訂單、傳收款資訊與今日的輸入字級至少 16px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });

    await page.goto("./");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
    await expectMobileFields(page);

    await page.goto("orders/new/");
    await expect(page.getByLabel("顧客名稱")).toBeVisible();
    await expectMobileFields(page);
    const next = page.getByRole("button", { name: "下一步" });
    if (await next.isVisible().catch(() => false)) {
      await next.click();
      await expectMobileFields(page);
      if (await next.isVisible().catch(() => false)) {
        await next.click();
        await expectMobileFields(page);
      }
    }

    await page.goto("orders/?tab=collect");
    await page.getByRole("button", { name: "傳收款資訊" }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { name: "傳收款資訊" })).toBeVisible();
    await expectMobileFields(page);
    await page.getByRole("button", { name: "關閉" }).click();

    await openVisibleShipDialog(page);
    await expectMobileFields(page);
    await page.getByRole("dialog").getByLabel("7-11 交貨便編號").fill("FONT-16-CHECK");
    await expectMobileFields(page);
    await page.getByRole("dialog").getByRole("button", { name: "取消" }).click();

    await page.goto("./");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
    await expectMobileFields(page);
  });
}

test("桌機出貨對話框維持原本字級", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openVisibleShipDialog(page);
  const size = await page.getByRole("dialog").getByLabel("7-11 交貨便編號").evaluate((el) => getComputedStyle(el).fontSize);
  expect(size).toBe("14px");
});

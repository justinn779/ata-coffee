import { expect, test, type Page } from "@playwright/test";

const LIVE_KEY = "roast-live-v1";

async function clearDraft(page: Page) {
  await page.evaluate((key) => localStorage.removeItem(key), LIVE_KEY);
}

async function setupFitsWithoutScroll(page: Page) {
  return page.evaluate(() => {
    const shell = document.querySelector(".roast-setup-shell") as HTMLElement | null;
    if (!shell) return { ok: false, scrollHeight: -1, clientHeight: -1 };
    return {
      ok: shell.scrollHeight <= shell.clientHeight,
      scrollHeight: shell.scrollHeight,
      clientHeight: shell.clientHeight,
    };
  });
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw new Error("頁面 JavaScript 錯誤：" + e.message);
  });
});

test("平板入豆前設定：iPad 橫向不捲動，鍵盤縮小高度時輸入框不失焦", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("roasting/live/");
  await clearDraft(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeVisible();
  await expect(page.locator(".roast-setup-page-header")).toBeHidden();
  await expect(page.getByRole("link", { name: "返回烘豆紀錄" })).toBeVisible();

  const fit = await setupFitsWithoutScroll(page);
  expect(fit.ok, `1024×768 應一頁顯示完（scrollHeight ${fit.scrollHeight} / clientHeight ${fit.clientHeight}）`).toBe(true);
  await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("投入生豆重量（選填，g）")).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("火力起始值")).toBeInViewport({ ratio: 1 });

  const fontSizes = await page.locator(".roast-setup input, .roast-setup select").evaluateAll((els) =>
    els.map((el) => Number.parseFloat(getComputedStyle(el).fontSize)),
  );
  expect(fontSizes.length).toBeGreaterThan(0);
  for (const size of fontSizes) expect(size).toBeGreaterThanOrEqual(16);

  const weight = page.getByLabel("投入生豆重量（選填，g）");
  await weight.click();
  await expect(weight).toBeFocused();
  const inputHandle = await weight.elementHandle();
  expect(inputHandle).not.toBeNull();

  await page.setViewportSize({ width: 1024, height: 380 });
  await expect(page.locator(".roast-setup-page-header")).toBeHidden();
  await expect(page.locator(".roast-setup-shell")).toBeVisible();

  const sameNode = await inputHandle!.evaluate((el) => el.isConnected && document.activeElement === el);
  expect(sameNode, "鍵盤開啟後應維持同一顆 input 且保持焦點").toBe(true);

  await page.keyboard.type("500");
  await expect(weight).toHaveValue("500");

  const gridCols = await page.locator(".roast-setup-grid").evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(gridCols.split(" ").filter(Boolean).length, "鍵盤開啟時橫向雙欄不應塌成單欄").toBe(2);

  const overflowY = await page.locator(".roast-setup-shell").evaluate((el) => getComputedStyle(el).overflowY);
  expect(["auto", "scroll"]).toContain(overflowY);

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(weight).toHaveValue("500");
  await expect(page.locator(".roast-setup-page-header")).toBeHidden();
  const fitAfter = await setupFitsWithoutScroll(page);
  expect(fitAfter.ok, `恢復 1024×768 後應一頁顯示完（scrollHeight ${fitAfter.scrollHeight} / clientHeight ${fitAfter.clientHeight}）`).toBe(true);
});

test("平板入豆前設定：常見 iPad 尺寸一頁顯示完", async ({ page }) => {
  await page.goto("roasting/live/");
  await clearDraft(page);
  for (const [width, height] of [
    [1024, 768],
    [1180, 820],
    [768, 1024],
    [820, 1180],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("roasting/live/");
    await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeVisible();
    await expect(page.locator(".roast-setup-page-header")).toBeHidden();
    const fit = await setupFitsWithoutScroll(page);
    expect(fit.ok, `${width}×${height} 應一頁顯示完（scrollHeight ${fit.scrollHeight} / clientHeight ${fit.clientHeight}）`).toBe(true);
    await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeInViewport({ ratio: 1 });
  }
});

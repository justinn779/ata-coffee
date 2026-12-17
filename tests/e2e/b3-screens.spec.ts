import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const LOCAL = "tests/e2e/b3-screens";
const STORE = "/cursor/stores/bot/phase2-b3-screens";
fs.mkdirSync(LOCAL, { recursive: true });

/** 驗收截圖副本。CI 沒有這個目錄時略過，不讓測試因此失敗。 */
function storeDir(): string | null {
  try {
    fs.mkdirSync(STORE, { recursive: true });
    fs.accessSync(STORE, fs.constants.W_OK);
    return STORE;
  } catch {
    return null;
  }
}

const store = storeDir();

function writeShot(name: string, bytes: Buffer) {
  fs.writeFileSync(`${LOCAL}/${name}.png`, bytes);
  if (store) fs.writeFileSync(`${store}/${name}.png`, bytes);
}

async function shot(page: Page, name: string) {
  writeShot(name, await page.screenshot({ fullPage: true }));
}

test("第二期 B-3 驗收畫面", async ({ page }) => {
  test.setTimeout(240_000);

  const brandLine = page.getByText("耶加雪菲・100g 咖啡豆").filter({ visible: true });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  await expect(page.getByText("待辦載入中…")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("收款資訊還沒填，含 {{收款資訊}} 的範本暫時不能複製。")).toBeVisible();
  await expect(page.getByText(/本月：營收/)).toBeVisible();
  await shot(page, "home-1280-loaded");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.getByText("待辦載入中…")).toHaveCount(0);
  await expect(page.getByText("收款資訊還沒填，含 {{收款資訊}} 的範本暫時不能複製。")).toBeVisible();
  await expect(page.getByText(/本月：營收/)).toBeVisible();
  await shot(page, "home-390-loaded");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("orders/?tab=shipped");
  await page.getByLabel("搜尋").fill("林小姐");
  await page.getByRole("link", { name: /SO-/ }).first().click();
  await expect(brandLine.first()).toBeVisible();
  await shot(page, "order-1280-brand");
  await page.getByRole("checkbox", { name: "已提供給顧客" }).click();
  await expect(page.getByRole("checkbox", { name: /已提供給顧客/ })).toBeChecked();
  await shot(page, "order-1280-provided");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const pay = page.locator("details").filter({ has: page.locator("summary", { hasText: /^收款$/ }) });
  await pay.locator("summary").click();
  await expect(pay.locator("summary")).toBeVisible();
  await expect(pay.locator("h2", { hasText: "收款" })).toBeHidden();
  await shot(page, "order-390-payment");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("settings/?s=replies");
  await page.getByRole("button", { name: "＋ 新增範本" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("標題").fill("商品明細測試");
  await dialog.getByLabel("內容").fill("明細：\n{{商品明細}}");
  await dialog.getByRole("button", { name: "確認" }).click();
  await expect(page.getByText("{{商品明細}}").first()).toBeVisible();
  await shot(page, "settings-1280-item-var");

  await page.goto("orders/?tab=shipped");
  await page.getByLabel("搜尋").fill("林小姐");
  await page.getByRole("link", { name: /SO-/ }).first().click();
  await page.getByRole("button", { name: "選範本複製回覆" }).click();
  await expect(page.getByLabel("範本").locator("option", { hasText: "商品明細測試" })).toHaveCount(1);
  await page.getByLabel("範本").selectOption({ label: "一般詢問・商品明細測試" });
  await expect(page.getByLabel("預覽")).toHaveValue(/耶加雪菲・100g 咖啡豆/);
  await shot(page, "order-1280-item-lines");
  await page.getByRole("button", { name: "關閉" }).click();

  await page.goto("orders/new/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("新增訂單");
  await page.getByLabel("取貨門市（選填）").fill("澎湖門市");
  await expect(page.getByText("這可能是離島門市，運費與到貨時間可能不同，請確認。")).toBeVisible();
  await expect(page.getByText("年／月／日").first()).toBeVisible();
  await shot(page, "new-order-1280-island");

  await page.goto("settings/?s=payment");
  await expect(page.getByText("收款資訊還沒填，含 {{收款資訊}} 的範本暫時不能複製。")).toBeVisible();
  await shot(page, "settings-1280-payment-missing");
  await page.goto("settings/?s=defaults");
  await expect(page.getByText("出貨前必須確認入帳")).toBeVisible();
  await shot(page, "settings-1280-confirm-label");
  await page.goto("settings/?s=data");
  await expect(page.getByRole("heading", { name: "資料匯出（CSV，Excel 可直接開啟）" })).toBeVisible();
  await expect(page.getByText("下載所有資料的完整備份檔，平常請另外保留雲端排程備份。")).toBeVisible();
  await shot(page, "settings-1280-export");
  await page.goto("settings/?s=brand");
  await expect(page.getByText("選擇檔案").first()).toBeVisible();
  await expect(page.getByText("尚未選擇檔案").first()).toBeVisible();
  await shot(page, "settings-1280-file");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("coffees/");
  await page.getByRole("link", { name: /耶加雪菲/ }).first().click();
  await expect(page.getByText(/最近一批烘焙程度：淺焙/)).toBeVisible();
  await shot(page, "coffee-1280-roast");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "coffee-390-roast");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("link", { name: "編輯資料" }).click();
  await expect(page.getByLabel("品牌商品名稱")).toHaveValue("耶加雪菲");
  await page.getByLabel("品牌商品名稱").fill("耶加雪菲G1");
  await page.getByRole("button", { name: "儲存變更" }).click();
  await expect(page.getByText(/最近一批烘焙程度：淺焙/)).toBeVisible();
  await page.goto("orders/?tab=shipped");
  await page.getByLabel("搜尋").fill("林小姐");
  await page.getByRole("link", { name: /SO-/ }).first().click();
  await expect(page.getByText("耶加雪菲G1・100g 咖啡豆").filter({ visible: true }).first()).toBeVisible();
  await shot(page, "order-1280-brand-updated");
});

import { expect, test, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const LIVE_KEY = "roast-live-v1";
const SIZES = [
  [1180, 820],
  [1180, 760],
  [820, 1180],
  [820, 1080],
  [1024, 768],
  [1024, 708],
  [390, 844],
] as const;

const draft = (over: Record<string, unknown> = {}) => ({
  greenLotId: "",
  roasterId: "r1",
  greenWeightG: "300",
  chargeTempC: "200",
  steps: { heat: 5, air: 1, drum: 1 },
  ctl: { heat: 60, air: null, drum: null },
  startedAt: Date.now(),
  roastedAtLocal: "2026-12-24T09:30",
  droppedAt: null,
  rows: { 0: { bt: 200, heat: 60, air: null, drum: null } },
  events: {},
  beep: true,
  ...over,
});

async function clearDraft(page: Page) {
  await page.evaluate((key) => localStorage.removeItem(key), LIVE_KEY);
}

async function writeDraft(page: Page, value: unknown) {
  await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [LIVE_KEY, value] as const);
}

async function assertHomeButtonLayout(page: Page, width: number, height: number, label: string) {
  await page.setViewportSize({ width, height });
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/早安|午安|晚安/);
  const live = page.getByRole("link", { name: label, exact: true });
  const order = page.getByRole("link", { name: "＋ 新增訂單", exact: true });
  await expect(live).toBeVisible();
  await expect(order).toBeVisible();
  await expect(live).toBeInViewport({ ratio: 1 });
  await expect(order).toBeInViewport({ ratio: 1 });

  const liveBox = (await live.boundingBox())!;
  const orderBox = (await order.boundingBox())!;
  const greeting = page.getByRole("heading", { level: 1 });
  const greetBox = (await greeting.boundingBox())!;
  expect(liveBox.height).toBeGreaterThanOrEqual(43);
  expect(liveBox.height).toBeLessThanOrEqual(45);
  expect(orderBox.height).toBeGreaterThanOrEqual(43);
  expect(orderBox.height).toBeLessThanOrEqual(45);

  const textFit = await live.evaluate((el) => {
    const node = el as HTMLElement;
    return {
      wrap: getComputedStyle(node).whiteSpace,
      overflow: node.scrollWidth - node.clientWidth,
      text: node.textContent ?? "",
    };
  });
  expect(textFit.wrap).toBe("nowrap");
  expect(textFit.overflow).toBeLessThanOrEqual(1);
  expect(textFit.text).toBe(label);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  const greetFit = await greeting.evaluate((el) => {
    const node = el as HTMLElement;
    return { overflow: node.scrollWidth - node.clientWidth, height: node.getBoundingClientRect().height };
  });
  expect(greetFit.overflow).toBeLessThanOrEqual(1);
  expect(greetBox.width).toBeGreaterThan(80);

  if (width >= 640) {
    expect(liveBox.x + liveBox.width).toBeLessThanOrEqual(orderBox.x + 1);
    expect(Math.abs(liveBox.y + liveBox.height / 2 - (orderBox.y + orderBox.height / 2))).toBeLessThan(2);
    expect(orderBox.x - (liveBox.x + liveBox.width)).toBeGreaterThanOrEqual(6);
    expect(orderBox.x - (liveBox.x + liveBox.width)).toBeLessThanOrEqual(10);
  } else {
    expect(liveBox.y).toBeGreaterThanOrEqual(orderBox.y + orderBox.height - 1);
    expect(Math.abs(liveBox.width - orderBox.width)).toBeLessThan(2);
    expect(liveBox.width).toBeGreaterThan(width - 48);
  }

  const shortcuts = page.getByRole("region", { name: "常用" });
  await expect(shortcuts.getByRole("link", { name: "＋訂單" })).toBeVisible();
  await expect(shortcuts.getByRole("link", { name: "＋分裝" })).toBeVisible();
  await expect(shortcuts.getByRole("link", { name: "＋烘豆" })).toBeVisible();
  await expect(shortcuts.getByRole("link", { name: "＋杯測" })).toHaveCount(0);
  await expect(shortcuts.getByRole("link", { name: /平板烘豆|繼續上次紀錄/ })).toHaveCount(0);
}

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

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw new Error("頁面 JavaScript 錯誤：" + e.message);
  });
});

test("首頁平板烘豆：各尺寸不捲動可見，點下去進入即時紀錄", async ({ page }) => {
  await page.goto("./");
  await clearDraft(page);
  for (const [width, height] of SIZES) {
    await assertHomeButtonLayout(page, width, height, "平板烘豆");
  }
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("./");
  await page.getByRole("link", { name: "平板烘豆", exact: true }).click();
  await expect(page).toHaveURL(/\/roasting\/live\/?/);
  await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeVisible();
});

test("首頁平板烘豆：草稿狀態切換文字，過帳或刪除後回到平板烘豆", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("./");
  await clearDraft(page);
  await page.reload();
  await expect(page.getByRole("link", { name: "平板烘豆", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "平板烘豆", exact: true }).click();
  await expect(page.getByRole("button", { name: "入豆・開始計時" })).toBeVisible();
  await page.getByLabel("生豆批次（也可以下豆後再選）").selectOption({ index: 1 });
  await page.getByLabel("投入生豆重量（選填，g）").fill("300");
  await page.getByLabel("入豆溫（°C）").fill("200");
  await page.getByLabel("火力起始值").fill("60");
  await page.getByRole("button", { name: "入豆・開始計時" }).click();
  await expect(page.getByRole("button", { name: "記錄 0:00" })).toBeVisible();

  await page.goto("./");
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toBeVisible();

  await writeDraft(page, draft({ startedAt: Date.now() - 3 * 60 * 60 * 1000 - 1 }));
  await page.reload();
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toBeVisible();

  await writeDraft(page, draft({ droppedAt: 590, events: { DROP: { t: 590, bt: 210 } } }));
  await page.reload();
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toBeVisible();

  for (const [width, height] of SIZES) {
    await assertHomeButtonLayout(page, width, height, "繼續上次紀錄");
  }

  await page.goto("roasting/live/");
  await expect(page.getByRole("button", { name: "放棄" })).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "放棄" }).click();
  await page.goto("./");
  await expect(page.getByRole("link", { name: "平板烘豆", exact: true })).toBeVisible();

  await page.goto("roasting/live/");
  await page.getByLabel("生豆批次（也可以下豆後再選）").selectOption({ index: 1 });
  await page.getByLabel("投入生豆重量（選填，g）").fill("300");
  await page.getByLabel("入豆溫（°C）").fill("200");
  await page.getByLabel("火力起始值").fill("60");
  await page.getByRole("button", { name: "入豆・開始計時" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^下豆/ }).click();
  await page.getByRole("button", { name: "下一步：儲存烘豆紀錄" }).click();
  await expect(page.getByRole("heading", { name: "儲存平板即時紀錄" })).toBeVisible();
  await page.getByLabel("出爐熟豆重量（選填）").fill("255");
  await page.getByRole("button", { name: "儲存烘豆紀錄" }).click();
  await expect(page).toHaveURL(/roasting\/view/, { timeout: 60_000 });
  await page.goto("./");
  await expect(page.getByRole("link", { name: "平板烘豆", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toHaveCount(0);

  await page.goto("roasting/");
  await expect(page.getByRole("link", { name: "平板即時紀錄", exact: true })).toBeVisible();
});

test("首頁平板烘豆：唯讀看不到，員工看得到", async ({ page }) => {
  await ensureUser("viewer-home@ata.local", "VIEWER");
  await ensureUser("staff-home@ata.local", "STAFF");
  await page.goto("./");
  await page.getByRole("button", { name: "帳號選單" }).click();
  await page.getByRole("menuitem", { name: "登出" }).click();
  await expect(page.getByLabel("電子郵件")).toBeVisible();

  await login(page, "viewer-home@ata.local");
  await expect(page.getByRole("link", { name: "＋ 新增訂單", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "平板烘豆", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "繼續上次紀錄", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "帳號選單" }).click();
  await page.getByRole("menuitem", { name: "登出" }).click();
  await expect(page.getByLabel("電子郵件")).toBeVisible();
  await login(page, "staff-home@ata.local");
  await expect(page.getByRole("link", { name: "＋ 新增訂單", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "平板烘豆", exact: true })).toBeVisible();
});

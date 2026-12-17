/** 設定 16 個分頁。網址仍是 ?s=，分組只影響怎麼找。 */
export const SETTING_GROUPS = [
  { key: "daily", label: "每天會用", ids: ["payment", "replies", "notify"] },
  { key: "ops", label: "營運資料", ids: ["suppliers", "materials", "locations", "roasters", "equipment", "templates", "brand", "defaults"] },
  { key: "security", label: "帳號與安全", ids: ["account", "admins", "audit", "data"] },
  { key: "more", label: "更多", ids: ["api"] },
] as const;

export const SETTING_META: Record<string, { label: string; description: string }> = {
  payment: { label: "收款資訊", description: "填寫要傳給顧客的匯款資料，回覆範本的 {{收款資訊}} 會帶入這裡。" },
  replies: { label: "客服回覆範本", description: "編輯回覆顧客時常用的訊息，在訂單明細可以直接選用。" },
  notify: { label: "通知", description: "設定新訂單、匯款回報要傳到哪裡。" },
  suppliers: { label: "供應商", description: "管理生豆與包材的供應商資料。" },
  materials: { label: "包材品項", description: "管理袋子、盒子等包材種類；入庫請到「商品與庫存 → 庫存」。" },
  locations: { label: "儲位", description: "管理庫存放在哪裡。" },
  roasters: { label: "烘豆機", description: "管理烘豆時使用的烘豆機與設定。" },
  equipment: { label: "沖煮器材", description: "管理研磨機、濾杯、濾紙等沖煮器材。" },
  templates: { label: "評分模板", description: "設定杯測時使用的評分項目與分數範圍。" },
  brand: { label: "品牌素材", description: "管理品牌圖片與素材。" },
  defaults: { label: "系統預設與預警", description: "設定稅務、出貨前是否必須確認付款，以及低庫存提醒。" },
  account: { label: "個人帳號", description: "修改自己的名稱、密碼與畫面深淺色。" },
  admins: { label: "管理員", description: "新增管理員並設定角色；新帳號預設為員工。" },
  audit: { label: "操作紀錄", description: "查看誰在什麼時候做了什麼。" },
  data: { label: "匯出與備份", description: "下載訂單、顧客資料或完整備份。唯讀帳號不能匯出。" },
  api: { label: "前台 API", description: "管理前台網站使用的 API 金鑰。" },
};

export const SETTING_IDS = SETTING_GROUPS.flatMap((group) => [...group.ids]);

export function settingMeta(id: string) {
  return SETTING_META[id] ?? SETTING_META.account;
}

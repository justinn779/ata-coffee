import type { Tone } from "@/components/ui";

export const PAYMENT: Record<string, [string, Tone]> = {
  UNPAID: ["未付款", "danger"],
  PENDING_CONFIRMATION: ["待對帳", "info"],
  UNDER_REVIEW: ["對帳中", "warning"],
  REJECTED: ["回報有誤", "danger"],
  EXPIRED: ["已逾期", "neutral"],
  REFUND_PENDING: ["待退款", "warning"],
  PAID: ["已付款", "sage"],
  REFUNDED: ["已退款", "neutral"],
  PARTIALLY_REFUNDED: ["部分退款", "warning"],
};
export const FULFILL: Record<string, [string, Tone]> = {
  PENDING: ["待處理", "neutral"],
  AWAITING_PACKAGING: ["待分裝", "warning"],
  READY_TO_SHIP: ["可出貨", "info"],
  SHIPPED: ["已出貨", "sage"],
  ARRIVED: ["已到店", "info"],
  PICKED_UP: ["已取貨", "sage"],
  LOGISTICS_ISSUE: ["物流異常", "danger"],
  RETURNED_UNCLAIMED: ["未取退回", "danger"],
  COMPLETED: ["已完成", "sage"],
  CANCELLED: ["已取消", "neutral"],
  RETURN_PROCESSING: ["退貨處理中", "warning"],
};
export const PROD_STATUS: Record<string, [string, Tone]> = {
  PLANNED: ["規劃中", "warning"],
  COMPLETED: ["已完成", "sage"],
  CANCELLED: ["已取消", "neutral"],
};
export const PROD_MODE: Record<string, string> = { PRE_PACK: "預先分裝", MADE_TO_ORDER: "接單後分裝" };
export const LOT_STATUS: Record<string, [string, Tone]> = {
  AVAILABLE: ["可用", "sage"],
  QUARANTINE: ["待檢", "danger"],
  HOLD: ["品質保留", "warning"],
  SCRAPPED: ["已報廢", "neutral"],
};
export const PRODUCT_CATEGORY: Record<string, string> = {
  COFFEE_BEAN: "咖啡豆",
  DRIP_BAG: "濾掛",
  DRIP_BAG_SET: "濾掛組合",
  GIFT_BOX: "禮盒",
  MERCH: "咖啡周邊",
  OTHER: "其他",
};
export const PRODUCT_STATUS: Record<string, [string, Tone]> = {
  DRAFT: ["草稿", "neutral"],
  ACTIVE: ["上架中", "sage"],
  INACTIVE: ["下架", "warning"],
  ARCHIVED: ["封存", "neutral"],
};
export const STOCK_POLICY: Record<string, string> = { STOCK_ONLY: "僅售現貨", MADE_TO_ORDER: "可接單後分裝", NOT_TRACKED: "不追蹤庫存" };
export const MATERIAL_CATEGORY: Record<string, string> = { BAG: "包裝袋", LABEL: "標籤", DRIP_BAG: "濾掛袋", BOX: "盒", SEAL: "封口", OTHER: "其他" };
export const EQUIPMENT_TYPE: Record<string, string> = { GRINDER: "磨豆機", DRIPPER: "濾杯", FILTER: "濾紙", KETTLE: "手沖壺", SCALE: "電子秤", OTHER: "其他" };
export const COST_CATEGORY: Record<string, string> = {
  ROAST_ENERGY: "烘焙能源",
  ROAST_LABOR: "烘焙人工",
  PACKAGING_LABOR: "包裝人工",
  CONSUMABLES: "其他耗材",
  SHIPPING: "配送成本",
  PLATFORM_FEE: "平台手續費",
  PAYMENT_FEE: "金流手續費",
  ORDER_OTHER: "其他訂單直接成本",
  OPERATING_EXPENSE: "營運費用",
};
export const RESEARCH_STATUS: Record<string, [string, Tone]> = {
  PLANNING: ["規劃中", "neutral"],
  RUNNING: ["進行中", "info"],
  CONCLUDED: ["已結論", "sage"],
  ARCHIVED: ["封存", "neutral"],
};
export const ROAST_EVENT: Record<string, string> = {
  CHARGE: "入豆",
  TURNING_POINT: "轉折點",
  DRY_END: "轉黃點",
  FC_START: "一爆開始",
  FC_END: "一爆結束",
  SC_START: "二爆開始",
  DROP: "下豆",
  HEAT_CHANGE: "火力調整",
  AIRFLOW_CHANGE: "風門調整",
  DRUM_CHANGE: "轉速調整",
  NOTE: "備註",
};
export const SERIES_CHARACTER: Record<string, string> = { NONE: "無", ATI: "Ati", ATO: "Ato", BOTH: "Ati & Ato" };
export const PAYMENT_METHOD: Record<string, string> = { BANK_TRANSFER: "銀行匯款", CASH: "現金", CARD: "信用卡", OTHER: "其他" };

/** 訂單通路。下拉把 Instagram 私訊放最上面。舊訂單沒有這個欄位時，畫面依「手動建立」顯示。 */
export const ORDER_CHANNEL: Record<string, string> = {
  INSTAGRAM: "Instagram 私訊",
  MANUAL: "手動建立",
  WEB: "官網",
  STORE: "官方商城",
  OTHER: "其他",
};

/**
 * 舊出貨單上的物流代碼。新出貨不再讓人選擇；讀取時仍要能顯示。
 * 「其他」與自由文字以 carrier 欄位的原文為準。
 */
export const CARRIERS = [
  { value: "T_CAT", label: "黑貓宅急便" },
  { value: "HCT", label: "新竹物流" },
  { value: "SEVEN", label: "7-11 交貨便" },
  { value: "FAMILY", label: "全家店到店" },
  { value: "POST", label: "郵局" },
  { value: "OTHER", label: "其他" },
] as const;
export type CarrierCode = (typeof CARRIERS)[number]["value"];
export const CARRIER_LABEL: Record<string, string> = Object.fromEntries(CARRIERS.map((c) => [c.value, c.label]));

/** 有原文就顯示原文，避免舊物流商被改寫。只有代碼時才用對照表。 */
export function carrierLabel(code?: string | null, legacy?: string | null): string {
  const text = legacy?.trim();
  if (text) return text;
  if (code === "OTHER") return "其他";
  if (code && CARRIER_LABEL[code]) return CARRIER_LABEL[code];
  return "—";
}

/** 客服回覆範本分類。 */
export const REPLY_CATEGORY: Record<string, string> = {
  PAYMENT_REMINDER: "付款提醒",
  SHIPPING_NOTICE: "出貨通知",
  STOCK_DELAY: "缺貨或延遲",
  RETURN_EXCHANGE: "退換貨",
  GENERAL: "一般詢問",
};
/** 範本內可替換的變數（原樣出現在內容裡，複製前才帶入該訂單）。 */
export const REPLY_VARS = ["{{顧客名稱}}", "{{訂單編號}}", "{{應付金額}}", "{{總額}}", "{{運費}}", "{{折抵}}", "{{收款資訊}}", "{{預計出貨日}}", "{{7-11 交貨便編號}}", "{{取貨門市}}", "{{商品明細}}"] as const;

/** 管理員角色的店員用語。下拉與名單都用中文，存檔仍是 ADMIN／STAFF／VIEWER。 */
export const ADMIN_ROLE: Record<string, string> = {
  ADMIN: "系統管理員",
  STAFF: "員工",
  VIEWER: "唯讀",
};
export const ADMIN_ROLE_ORDER = ["STAFF", "VIEWER", "ADMIN"] as const;
export function adminRoleLabel(role?: string | null): string {
  if (!role) return "—";
  return ADMIN_ROLE[role] ?? role;
}

export const opts = (m: Record<string, string | [string, Tone]>) => Object.entries(m).map(([value, l]) => ({ value, label: Array.isArray(l) ? l[0] : l }));

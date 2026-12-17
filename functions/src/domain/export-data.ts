import type { Firestore } from "firebase-admin/firestore";
import { toCsv, toCsvDocument } from "../../../src/lib/csv-core";
import { DomainError } from "../../../src/lib/errors";
import { EXPORT_EMPTY, EXPORT_RANGE } from "../../../src/lib/export-copy";
import { exportFilename, inYmdRange, orderBasisYmd, orderDetailCsv, paymentCsv, type DateBasis, type ExportPayment } from "../../../src/lib/order-export";
import { taipeiDateRange } from "../../../src/lib/time";
import { audit } from "./core";
import { orderFacts } from "./facts";
import { monthlyReport } from "./reports";
import { allDocs, q, type Row } from "./read";
import { C, type Actor } from "../types";
import { runTx } from "../tx";

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** 設定頁原本在瀏覽器下載的集合。不接受名單以外的名稱。 */
export const COLLECTION_EXPORTS: Record<string, string> = {
  coffees: "咖啡豆主檔",
  greenLots: "生豆採購批次",
  roastBatches: "烘焙批次",
  cuppingSessions: "杯測紀錄",
  brewSessions: "手沖紀錄",
  invTxs: "庫存帳本",
  invLots: "庫存批次餘額",
  orders: "訂單",
  orderItems: "訂單明細",
  variants: "商品品項",
  customers: "顧客",
};

const BACKUP_COLLECTIONS = [
  "admins",
  "auditLogs",
  "settings",
  "sequences",
  "uniq",
  "suppliers",
  "coffees",
  "greenPurchases",
  "greenLots",
  "roasters",
  "roastBatches",
  "roastCurves",
  "flavorTags",
  "cuppingTemplates",
  "cuppingSessions",
  "equipment",
  "brewRecipes",
  "brewSessions",
  "researchProjects",
  "locations",
  "materials",
  "invItems",
  "invLots",
  "invTxs",
  "invTxReversals",
  "reservations",
  "productionOrders",
  "packagingBatches",
  "brandSeries",
  "products",
  "variants",
  "customers",
  "orders",
  "orderItems",
  "allocations",
  "payments",
  "returns",
  "costEntries",
  "costRules",
  "traces",
  "brandAssets",
  "paymentInfo",
  "replyTemplates",
];

export interface ExportFile {
  filename: string;
  content: string;
  mime: string;
}

async function writeAudit(db: Firestore, actor: Actor, type: string, period: string) {
  await runTx(db, async (t) => {
    audit(t, actor, "export", "Export", null, `${type}${period ? " " + period : ""}`, { type, period: period || "全部" });
  });
}

function stamp() {
  return new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
}

export async function exportCollection(db: Firestore, actor: Actor, key: string): Promise<ExportFile> {
  const label = COLLECTION_EXPORTS[key];
  if (!label) throw new DomainError("沒有這個匯出項目");
  const rows = await allDocs(db, key);
  const content = toCsv(rows);
  await writeAudit(db, actor, "各類資料", label);
  return { filename: `ata-${key}-${stamp()}.csv`, content, mime: "text/csv;charset=utf-8" };
}

export async function exportBackup(db: Firestore, actor: Actor): Promise<ExportFile> {
  const collections: Record<string, Row[]> = {};
  for (const name of BACKUP_COLLECTIONS) collections[name] = await allDocs(db, name);
  const content = JSON.stringify({ exportedAt: new Date().toISOString(), collections }, null, 1);
  await writeAudit(db, actor, "完整備份", "全部");
  return { filename: `ata-backup-${stamp()}.json`, content, mime: "application/json" };
}

function assertRange(from: string, to: string) {
  if (!YMD.test(from) || !YMD.test(to)) throw new DomainError("日期格式應為 YYYY-MM-DD");
  if (from > to) throw new DomainError(EXPORT_RANGE);
}

async function ordersInRange(db: Firestore, from: string, to: string, basis: DateBasis) {
  assertRange(from, to);
  const { start, end } = taipeiDateRange(from, to);
  const field = basis === "shipped" ? "shippedAt" : "orderedAt";
  const orders = await q(db, C.orders, field, start.toISOString(), end.toISOString());
  const facts = await orderFacts(db, orders);
  return facts.filter((o) => inYmdRange(orderBasisYmd(o, basis), from, to)).sort((a, b) => orderBasisYmd(a, basis).localeCompare(orderBasisYmd(b, basis)) || a.orderNo.localeCompare(b.orderNo));
}

export async function exportOrders(db: Firestore, actor: Actor, from: string, to: string, basis: DateBasis): Promise<ExportFile> {
  const facts = await ordersInRange(db, from, to, basis);
  if (!facts.length) throw new DomainError(EXPORT_EMPTY);
  const content = orderDetailCsv(facts);
  const period = `${from}～${to}（${basis === "shipped" ? "依出貨日" : "依下單日"}）`;
  await writeAudit(db, actor, "訂單明細", period);
  return { filename: exportFilename("訂單明細", from, to), content, mime: "text/csv;charset=utf-8" };
}

export async function exportPayments(db: Firestore, actor: Actor, from: string, to: string, basis: DateBasis): Promise<ExportFile> {
  const facts = await ordersInRange(db, from, to, basis);
  const ids = new Set(facts.map((o) => o.id));
  if (!ids.size) throw new DomainError(EXPORT_EMPTY);
  const payments = await allDocs(db, C.payments);
  const rows: ExportPayment[] = payments
    .filter((p) => ids.has(String(p.orderId)))
    .sort((a, b) => String(a.occurredAt).localeCompare(String(b.occurredAt)))
    .map((p) => {
      const order = facts.find((o) => o.id === p.orderId)!;
      return {
        orderNo: order.orderNo,
        type: String(p.type ?? "PAYMENT"),
        occurredAt: String(p.occurredAt ?? ""),
        method: (p.method as string | null) ?? null,
        amount: String(p.amount ?? "0"),
        remittanceLast5: order.remittanceLast5,
        remittanceDate: order.remittanceDate,
        customerName: order.customerName,
        instagram: order.instagram,
        phone: order.customerPhone,
        storeNo: order.pickupStoreNo,
        reference: (p.reference as string | null) ?? "",
        note: (p.note as string | null) ?? "",
      };
    });
  if (!rows.length) throw new DomainError(EXPORT_EMPTY);
  const content = paymentCsv(rows);
  const period = `${from}～${to}（${basis === "shipped" ? "依出貨日" : "依下單日"}）`;
  await writeAudit(db, actor, "付款與退款", period);
  return { filename: exportFilename("付款與退款", from, to), content, mime: "text/csv;charset=utf-8" };
}

const REPORT_LABEL: Record<string, string> = {
  month: "月份",
  orderCount: "出貨訂單數",
  netSales: "商品銷售淨額（未稅）",
  taxCollected: "代收營業稅",
  discounts: "單品折扣合計",
  orderDiscount: "滿額折抵（未稅）",
  shippingIncome: "運費收入（未稅）",
  refunds: "退款（未稅）",
  cogs: "商品成本",
  returnedCost: "退貨重新入庫成本",
  grossProfit: "商品毛利（未稅）",
  grossMarginPct: "毛利率",
  belowFloor: "低於 55% 底線",
  shippingInclusiveProfit: "含運毛利（只算免運單）",
  orderDirectCosts: "訂單直接成本",
  contribution: "訂單貢獻利益",
  operatingExpenses: "期間營運費用",
  netOperatingProfit: "營業淨利（管理用）",
  estimatedCostShare: "估計成本",
  missingShippingCount: "物流成本未登錄筆數",
};

export async function exportMonthly(db: Firestore, actor: Actor, month: string): Promise<ExportFile> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new DomainError("月份格式應為 YYYY-MM");
  const report = await monthlyReport(db, month);
  const rows = Object.entries(REPORT_LABEL).map(([key, label]) => {
    const value = (report as unknown as Record<string, unknown>)[key];
    return [label, value == null ? "" : typeof value === "boolean" ? (value ? "是" : "否") : String(value)];
  });
  const content = toCsvDocument(["項目", "數值"], rows);
  await writeAudit(db, actor, "各類資料", month);
  return { filename: `ata-monthly-${month.replace("-", "")}-${stamp()}.csv`, content, mime: "text/csv;charset=utf-8" };
}

const LEDGER_KIND: Record<string, string> = { GREEN: "生豆", ROASTED: "熟豆", FINISHED: "成品", MATERIAL: "包材" };
const LEDGER_TYPE: Record<string, string> = { RECEIPT: "入庫", ROAST_ISSUE: "烘焙領料", ROAST_OUTPUT: "烘焙產出", CUPPING_USE: "杯測耗用", TASTING_USE: "試喝耗用", SAMPLE_GIFT: "樣品贈送", PACKAGING_ISSUE: "分裝耗用", PACKAGING_LOSS: "分裝損耗", PACKAGING_OUTPUT: "分裝產出", MATERIAL_ISSUE: "包材耗用", SCRAP: "報廢", ADJUSTMENT: "盤點調整", SHIPMENT_ISSUE: "出貨扣帳", RETURN_QUARANTINE: "退貨待檢", RETURN_RESTOCK_OUT: "退貨轉出待檢區", RETURN_RESTOCK_IN: "退貨重新入庫", REVERSAL: "沖銷" };

export async function exportLedger(db: Firestore, actor: Actor): Promise<ExportFile> {
  const txs = await allDocs(db, C.txs);
  const rows = txs.map((t) => [
    t.id,
    t.groupId,
    t.occurredAt,
    LEDGER_KIND[String(t.kind ?? "")] ?? t.kind,
    t.itemName,
    t.lotCode,
    LEDGER_TYPE[String(t.type ?? "")] ?? t.type,
    t.quantity,
    t.unit,
    t.unitCost,
    t.balanceAfter,
    t.refType,
    t.refId,
    t.reversesId,
    t.actorName,
    t.note,
  ]);
  await writeAudit(db, actor, "各類資料", "庫存帳本");
  return {
    filename: `ata-inventory-ledger-${stamp()}.csv`,
    content: toCsvDocument(["異動編號", "群組編號", "時間", "種類", "品項", "批次", "異動類型", "數量", "單位", "單位成本", "異動後餘額", "參考類型", "參考編號", "沖銷編號", "操作人", "備註"], rows),
    mime: "text/csv;charset=utf-8",
  };
}

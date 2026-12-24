/**
 * 訂單明細、付款與退款 CSV。訂單層級欄位只填在該訂單第一列。
 * 商品成本、商品毛利用與報表相同的未稅算法，依出貨日加總可對上月報。
 */
import { money } from "./decimal";
import { toCsvDocument } from "./csv-core";
import { EXPORT_BASIS_HINT } from "./export-copy";
import { instagramDisplay } from "./instagram";
import { ORDER_CHANNEL, PAYMENT, PAYMENT_METHOD } from "./labels";
import { lineNet, orderMargin } from "./margin";
import { fmtIsoDate, fmtIsoDateTime } from "./time";

export const ORDER_DETAIL_COLUMNS = [
  "訂單編號",
  "下單時間",
  "已傳收款資訊時間",
  "顧客",
  "IG",
  "通路",
  "品項編號",
  "商品",
  "研磨",
  "數量",
  "單價",
  "單品折扣",
  "品項小計",
  "訂單小計",
  "運費",
  "滿額折抵",
  "應付總額",
  "付款狀態",
  "後五碼",
  "匯款日期",
  "入帳日",
  "出貨日",
  "交貨便編號",
  "實際物流成本",
  "商品成本",
  "商品毛利",
] as const;

export const ORDER_LEVEL_COLUMNS = [
  "訂單編號",
  "下單時間",
  "已傳收款資訊時間",
  "顧客",
  "IG",
  "通路",
  "訂單小計",
  "運費",
  "滿額折抵",
  "應付總額",
  "付款狀態",
  "後五碼",
  "匯款日期",
  "入帳日",
  "出貨日",
  "交貨便編號",
  "實際物流成本",
  "商品成本",
  "商品毛利",
] as const;

export const ORDER_CSV_NOTE = `說明：訂單層級欄位（${ORDER_LEVEL_COLUMNS.join("、")}）只填在該訂單的第一列，其餘品項列留空。運費、滿額折抵、訂單小計、應付總額是訂單上的原金額；商品成本與商品毛利是未稅，同一月份選「依出貨日」加總可與報表核對。${EXPORT_BASIS_HINT}`;

export const PAYMENT_COLUMNS = ["訂單編號", "類型", "時間", "方式", "金額", "後五碼", "匯款日期", "顧客", "IG", "電話", "店號", "參考", "備註"] as const;

export interface ExportItem {
  sku: string;
  name: string;
  grind?: string | null;
  quantity: number | string;
  unitPrice: number | string;
  discount: number | string;
  lineTotal: number | string;
  taxAmount?: number | string | null;
}

export interface ExportOrder {
  id: string;
  orderNo: string;
  orderedAt: string;
  paymentInfoSentAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  instagram?: string | null;
  channel?: string | null;
  taxMode?: string | null;
  taxRate?: number | string | null;
  subtotal?: number | string | null;
  shippingFee?: number | string | null;
  orderDiscount?: number | string | null;
  total?: number | string | null;
  paymentStatus?: string | null;
  remittanceLast5?: string | null;
  remittanceDate?: string | null;
  paidAt?: string | null;
  shippedAt?: string | null;
  shippedOn?: string | null;
  trackingNo?: string | null;
  pickupStoreNo?: string | null;
  items: ExportItem[];
  /** 退款合計（正數，原金額） */
  refunds?: number | string | null;
  /** 商品成本（未稅口徑的成本金額，呼叫端已算好） */
  productCost?: number | string | null;
  /** 有任何配送成本紀錄才填；沒有則留空，不拿 shipment.shippingCost 代替 */
  shippingCost?: number | string | null;
  hasShippingCost?: boolean;
}

export interface ExportPayment {
  orderNo: string;
  type: string;
  occurredAt: string;
  method?: string | null;
  amount: number | string;
  remittanceLast5?: string | null;
  remittanceDate?: string | null;
  customerName?: string | null;
  instagram?: string | null;
  phone?: string | null;
  storeNo?: string | null;
  reference?: string | null;
  note?: string | null;
}

export type DateBasis = "ordered" | "shipped";

const ymdOf = (v: string | null | undefined) => {
  if (!v) return "";
  const d = fmtIsoDate(v);
  return d === "—" ? "" : d;
};

export function orderBasisYmd(order: Pick<ExportOrder, "orderedAt" | "shippedAt" | "shippedOn">, basis: DateBasis): string {
  if (basis === "shipped") return order.shippedOn || ymdOf(order.shippedAt);
  return ymdOf(order.orderedAt);
}

export function inYmdRange(ymd: string, from: string, to: string): boolean {
  return !!ymd && ymd >= from && ymd <= to;
}

export function exportFilename(kind: "訂單明細" | "付款與退款", from: string, to: string): string {
  return `ata-${kind}-${from.replaceAll("-", "")}-${to.replaceAll("-", "")}.csv`;
}

function slashDate(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  return m ? `${m[1]}/${m[2]}/${m[3]}` : "";
}

function slashDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = fmtIsoDateTime(iso);
  if (d === "—") return "";
  return d.replace(/^(\d{4})-(\d{2})-(\d{2})/, "$1/$2/$3");
}

function moneyOrEmpty(v: number | string | null | undefined): string {
  if (v == null || v === "") return "";
  return money(v).toFixed(2);
}

function grindLabel(g: string | null | undefined): string {
  if (g === "GROUND") return "代磨";
  return "不磨";
}

export function marginOf(order: ExportOrder) {
  const net = order.items.reduce((s, it) => s.add(lineNet(it.lineTotal, order.taxMode, order.taxRate ?? 0)), money(0));
  return orderMargin({
    taxMode: order.taxMode,
    taxRate: order.taxRate ?? 0,
    netSales: net,
    orderDiscount: order.orderDiscount ?? 0,
    shippingFee: order.shippingFee ?? 0,
    refunds: order.refunds ?? 0,
    productCost: order.productCost ?? 0,
    shippingCost: order.shippingCost ?? 0,
  });
}

function orderLevel(order: ExportOrder): Array<string | number> {
  const margin = marginOf(order);
  return [
    order.orderNo,
    slashDateTime(order.orderedAt),
    slashDateTime(order.paymentInfoSentAt),
    order.customerName ?? "",
    instagramDisplay(order.instagram),
    ORDER_CHANNEL[order.channel ?? ""] ?? order.channel ?? "手動建立",
    moneyOrEmpty(order.subtotal),
    moneyOrEmpty(order.shippingFee),
    moneyOrEmpty(order.orderDiscount),
    moneyOrEmpty(order.total),
    PAYMENT[order.paymentStatus ?? ""]?.[0] ?? order.paymentStatus ?? "",
    order.remittanceLast5 ?? "",
    slashDate(order.remittanceDate),
    slashDate(order.paidAt ? ymdOf(order.paidAt) : ""),
    slashDate(order.shippedOn || ymdOf(order.shippedAt)),
    order.trackingNo ?? "",
    order.hasShippingCost ? moneyOrEmpty(order.shippingCost ?? 0) : "",
    margin.productCost,
    margin.grossProfit,
  ];
}

function itemCells(it: ExportItem): Array<string | number> {
  return [it.sku, it.name, grindLabel(it.grind), String(it.quantity), moneyOrEmpty(it.unitPrice), moneyOrEmpty(it.discount), moneyOrEmpty(it.lineTotal)];
}

const BLANK_LEVEL = () => ORDER_LEVEL_COLUMNS.map(() => "");

export function orderDetailRows(orders: ExportOrder[]): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [];
  for (const order of orders) {
    const level = orderLevel(order);
    const items = order.items.length ? order.items : [null];
    items.forEach((it, i) => {
      const item = it ? itemCells(it) : ["", "", "", "", "", "", ""];
      const head = i === 0 ? level : BLANK_LEVEL();
      rows.push([
        head[0],
        head[1],
        head[2],
        head[3],
        head[4],
        head[5],
        item[0],
        item[1],
        item[2],
        item[3],
        item[4],
        item[5],
        item[6],
        head[6],
        head[7],
        head[8],
        head[9],
        head[10],
        head[11],
        head[12],
        head[13],
        head[14],
        head[15],
        head[16],
        head[17],
        head[18],
      ]);
    });
  }
  return rows;
}

export function orderDetailCsv(orders: ExportOrder[]): string {
  return toCsvDocument([...ORDER_DETAIL_COLUMNS], orderDetailRows(orders), ORDER_CSV_NOTE);
}

export function paymentRows(payments: ExportPayment[]): Array<Array<string | number>> {
  return payments.map((p) => [
    p.orderNo,
    p.type === "REFUND" ? "退款" : "付款",
    slashDateTime(p.occurredAt),
    PAYMENT_METHOD[p.method ?? ""] ?? p.method ?? "",
    money(p.amount).abs().toFixed(2),
    p.remittanceLast5 ?? "",
    slashDate(p.remittanceDate),
    p.customerName ?? "",
    instagramDisplay(p.instagram),
    p.phone ?? "",
    p.storeNo ?? "",
    p.reference ?? "",
    p.note ?? "",
  ]);
}

export function paymentCsv(payments: ExportPayment[]): string {
  return toCsvDocument([...PAYMENT_COLUMNS], paymentRows(payments));
}

/** 解析匯出的 CSV（略過說明列），測試與對帳用。 */
export function parseCsv(text: string): { note: string | null; headers: string[]; rows: Array<Record<string, string>> } {
  const src = text.replace(/^\uFEFF/, "");
  const lines = splitCsvLines(src);
  if (!lines.length) return { note: null, headers: [], rows: [] };
  const first = parseCsvLine(lines[0]);
  const headerAt = first.length === 1 && !ORDER_DETAIL_COLUMNS.includes(first[0] as (typeof ORDER_DETAIL_COLUMNS)[number]) && first[0] !== PAYMENT_COLUMNS[0] ? 1 : 0;
  const note = headerAt === 1 ? first[0] : null;
  const headers = parseCsvLine(lines[headerAt] ?? "");
  const rows = lines.slice(headerAt + 1).filter((l) => l.trim() !== "").map((line) => {
    const cells = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
  return { note, headers, rows };
}

function splitCsvLines(text: string): string[] {
  const lines: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cur += '""';
        i++;
      } else quoted = !quoted;
      cur += c;
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      lines.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur) lines.push(cur);
  return lines;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(unescapeExcel(cur));
      cur = "";
    } else cur += c;
  }
  out.push(unescapeExcel(cur));
  return out;
}

/** 把 ="00123" 還原成 00123，方便測試前導 0。 */
function unescapeExcel(cell: string): string {
  const m = /^="(.*)"$/.exec(cell);
  return m ? m[1].replaceAll('""', '"') : cell;
}

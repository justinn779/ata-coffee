import { describe, expect, it } from "vitest";
import { ORDER_DETAIL_COLUMNS, exportFilename, orderDetailCsv, parseCsv, paymentCsv, type ExportOrder, type ExportPayment } from "../../src/lib/order-export";

const order: ExportOrder = {
  id: "o1",
  orderNo: "SO-1",
  orderedAt: "2026-12-02T02:30:00.000Z",
  paymentInfoSentAt: "2026-12-02T03:00:00.000Z",
  customerName: "=cmd",
  instagram: "@demo.customer",
  channel: "INSTAGRAM",
  taxMode: "INCLUSIVE",
  taxRate: "0.05",
  subtotal: 999,
  shippingFee: 60,
  orderDiscount: 0,
  total: 1059,
  paymentStatus: "PAID",
  remittanceLast5: "00123",
  remittanceDate: "2026-12-02",
  paidAt: "2026-12-03T01:00:00.000Z",
  shippedAt: "2026-12-04T04:00:00.000Z",
  shippedOn: "2026-12-04",
  trackingNo: "AB12",
  items: [
    { sku: "A", name: "甲", grind: "NONE", quantity: 1, unitPrice: 500, discount: 0, lineTotal: 500 },
    { sku: "B", name: "乙", grind: "GROUND", quantity: 1, unitPrice: 499, discount: 10, lineTotal: 499 },
  ],
  refunds: 0,
  productCost: 100,
  hasShippingCost: true,
  shippingCost: 70,
};

describe("訂單與付款 CSV", () => {
  it("26 欄、訂單層級只在第一列、檔名、BOM、前導 0 與公式", () => {
    const csv = orderDetailCsv([order]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(exportFilename("訂單明細", "2026-12-01", "2026-12-31")).toBe("ata-訂單明細-20261201-20261231.csv");
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual([...ORDER_DETAIL_COLUMNS]);
    expect(parsed.headers).toHaveLength(26);
    expect(parsed.note).toContain("只填在該訂單的第一列");
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]["訂單編號"]).toBe("SO-1");
    expect(parsed.rows[0]["後五碼"]).toBe("00123");
    expect(parsed.rows[0]["顧客"]).toBe("'=cmd");
    expect(parsed.rows[0]["研磨"]).toBe("不磨");
    expect(parsed.rows[0]["單品折扣"]).toBe("0.00");
    expect(parsed.rows[0]["商品成本"]).toBe("100.00");
    expect(parsed.rows[0]["商品毛利"]).toBe("851.43");
    expect(parsed.rows[1]["訂單編號"]).toBe("");
    expect(parsed.rows[1]["商品毛利"]).toBe("");
    expect(parsed.rows[1]["品項編號"]).toBe("B");
    expect(parsed.rows[1]["研磨"]).toBe("代磨");
    expect(csv).toContain('"=""00123"""');
    expect(parsed.rows[0]["實際物流成本"]).toBe("70.00");
  });

  it("沒有配送成本紀錄時物流成本留空；退款金額是正數", () => {
    const csv = orderDetailCsv([{ ...order, hasShippingCost: false, shippingCost: 0, items: [] }]);
    const parsed = parseCsv(csv);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]["實際物流成本"]).toBe("");
    const pay: ExportPayment = {
      orderNo: "SO-1",
      type: "REFUND",
      occurredAt: "2026-12-05T02:00:00.000Z",
      method: "BANK_TRANSFER",
      amount: -210,
      remittanceLast5: "00123",
      phone: "0912000000",
      storeNo: "001",
      customerName: "+台北",
      note: "@退款",
    };
    const payment = paymentCsv([pay]);
    expect(exportFilename("付款與退款", "2026-12-01", "2026-12-31")).toBe("ata-付款與退款-20261201-20261231.csv");
    const rows = parseCsv(payment).rows;
    expect(rows[0]["類型"]).toBe("退款");
    expect(rows[0]["金額"]).toBe("210.00");
    expect(rows[0]["電話"]).toBe("0912000000");
    expect(rows[0]["店號"]).toBe("001");
    expect(rows[0]["顧客"]).toBe("'+台北");
    expect(payment).toContain('"=""0912000000"""');
    expect(payment).toContain('"=""001"""');
  });
});

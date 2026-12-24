import { liveItemName, type CatalogIndex, type NamedLine } from "./item-name";

export const DELETED_VARIANT_LABEL = "已刪除的規格";

export interface PrintNamedLine extends NamedLine {
  sku?: string | null;
  skuSnapshot?: string | null;
}

/**
 * 列印品名。規格還在時沿用現在的規則；找不到規格且沒有下單名稱時，
 * 顯示該列 SKU，SKU 也沒有則顯示「已刪除的規格」。任何情況都不回傳規格 id。
 */
export function printLineName(line: PrintNamedLine, catalog: CatalogIndex, currentNames: Map<string, string>): string {
  const variantId = String(line.variantId ?? "");
  const current = currentNames.get(variantId);
  const snapshot = String(line.nameSnapshot ?? "").trim() || current || "";
  if (snapshot) return liveItemName({ ...line, nameSnapshot: snapshot }, catalog);
  if (variantId && catalog.variants.has(variantId)) {
    return liveItemName({ ...line, nameSnapshot: current ?? "" }, catalog);
  }
  const sku = String(line.sku ?? line.skuSnapshot ?? "").trim();
  return sku || DELETED_VARIANT_LABEL;
}

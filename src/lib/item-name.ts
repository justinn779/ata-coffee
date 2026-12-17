/**
 * 訂單品名即時帶入目前的品牌名。
 * 套組本身用商品名稱；套組內容與單品用「品牌名・規格」。
 * 沒填品牌名、規格已不存在、或沒有對應咖啡豆時，沿用下單時的商品名。
 */
import { componentGrind } from "./grind";

export interface CatalogVariant {
  id: string;
  name?: string | null;
  productName?: string | null;
  productId?: string | null;
  coffeeId?: string | null;
  grindable?: boolean | null;
}

export interface CatalogProduct {
  id: string;
  name?: string | null;
  coffeeId?: string | null;
}

export interface CatalogCoffee {
  id: string;
  brandName?: string | null;
}

export interface CatalogIndex {
  variants: Map<string, CatalogVariant>;
  products: Map<string, CatalogProduct>;
  coffees: Map<string, CatalogCoffee>;
}

export function buildCatalog(input: { variants?: CatalogVariant[]; products?: CatalogProduct[]; coffees?: CatalogCoffee[] }): CatalogIndex {
  return {
    variants: new Map((input.variants ?? []).map((row) => [row.id, row])),
    products: new Map((input.products ?? []).map((row) => [row.id, row])),
    coffees: new Map((input.coffees ?? []).map((row) => [row.id, row])),
  };
}

export interface NamedLine {
  nameSnapshot?: string | null;
  variantId?: string | null;
  isBundle?: boolean | null;
  productName?: string | null;
  [key: string]: unknown;
}

function fallbackName(line: NamedLine): string {
  return String(line.nameSnapshot ?? "").trim() || String(line.productName ?? "").trim() || "商品";
}

/** 單品或套組本身的顯示名稱。 */
export function liveItemName(line: NamedLine, index: CatalogIndex): string {
  const fallback = fallbackName(line);
  const variant = line.variantId ? index.variants.get(String(line.variantId)) : undefined;
  if (line.isBundle) {
    const product = variant?.productId ? index.products.get(String(variant.productId)) : undefined;
    return String(product?.name ?? variant?.productName ?? line.productName ?? fallback).trim() || fallback;
  }
  const spec = String(variant?.name ?? "").trim();
  if (!variant || !spec) return fallback;
  const product = variant.productId ? index.products.get(String(variant.productId)) : undefined;
  const coffeeId = variant.coffeeId || product?.coffeeId;
  if (!coffeeId) return fallback;
  const coffee = index.coffees.get(String(coffeeId));
  const brand = String(coffee?.brandName ?? "").trim();
  if (!coffee || !brand) return fallback;
  return `${brand}・${spec}`;
}

export interface DetailComponent {
  variantId?: string | null;
  quantity?: number | string | null;
  name?: string | null;
}

export interface DetailLine extends NamedLine {
  quantity?: number | string | null;
  grind?: string | null;
  bundleComponents?: DetailComponent[] | null;
}

function qtyText(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : String(value ?? "");
}

function grindMark(grind: string | null | undefined, grindable: boolean): string {
  return componentGrind(grind, grindable) === "GROUND" ? "（代磨）" : "";
}

/** 回覆範本 {{商品明細}}：每品項一行。不磨不加「（代磨）」。 */
export function itemDetailLines(line: DetailLine, index: CatalogIndex): string[] {
  const qty = qtyText(line.quantity);
  if (line.isBundle) {
    const head = `${liveItemName(line, index)} ×${qty}`;
    const parts = (line.bundleComponents ?? []).map((part) => {
      const variant = part.variantId ? index.variants.get(String(part.variantId)) : undefined;
      const name = liveItemName(
        { nameSnapshot: part.name ?? (variant ? `${variant.productName ?? ""}｜${variant.name ?? ""}` : String(part.variantId ?? "")), variantId: part.variantId, isBundle: false },
        index,
      );
      const mark = grindMark(line.grind, !!variant?.grindable);
      return `${name} ×${qtyText(Number(part.quantity ?? 0) * Number(line.quantity ?? 0))}${mark}`;
    });
    return [head, ...parts];
  }
  const variant = line.variantId ? index.variants.get(String(line.variantId)) : undefined;
  const mark = grindMark(line.grind, variant ? !!variant.grindable : line.grind === "GROUND");
  return [`${liveItemName(line, index)} ×${qty}${mark}`];
}

export function itemDetailText(lines: DetailLine[], index: CatalogIndex): string {
  return lines.flatMap((line) => itemDetailLines(line, index)).join("\n");
}

import { DomainError } from "./errors";

/** 訂單明細的研磨。NONE＝不磨，GROUND＝代磨。研磨度固定，不另選粗細。 */
export type Grind = "NONE" | "GROUND";

export const GRIND_NOT_ALLOWED = "這個商品不能代磨";
export const GRIND_INVALID = "研磨只能選擇不磨或代磨";
export const GRIND_HINT = "代磨使用固定研磨度，適合一般手沖。";
export const GRINDABLE_HINT = "咖啡豆、品飲組請勾選。濾掛與周邊不要勾。代磨使用固定研磨度，整列只選一次。套組裡的濾掛等不可研磨的組件不會被磨。";

/**
 * 可代磨由商品的 grindable 決定（會抄到規格上），不看分類、也不看套組組件。
 * 不可代磨：沒帶或 NONE 存 null；其他值拒絕。可代磨：沒帶視為 NONE。
 */
export function resolveGrind(grindable: boolean, raw: unknown): Grind | null {
  const v = raw == null || raw === "" ? undefined : String(raw);
  if (!grindable) {
    if (v == null || v === "NONE") return null;
    throw new DomainError(GRIND_NOT_ALLOWED);
  }
  if (v == null || v === "NONE") return "NONE";
  if (v === "GROUND") return "GROUND";
  throw new DomainError(GRIND_INVALID);
}

/**
 * 列印時這個組件實際磨不磨。整列沒選研磨就不標。
 * 組件商品沒勾可代磨（例如濾掛）一律不磨，不跟著整組的代磨走，也不計入代磨合計。
 */
export function componentGrind(lineGrind: unknown, componentGrindable: boolean): Grind | null {
  if (lineGrind !== "NONE" && lineGrind !== "GROUND") return null;
  if (!componentGrindable) return "NONE";
  return lineGrind;
}

/** 品名後面的代磨標記。不磨與舊資料（沒有欄位）都不加。 */
export function grindMark(grind: unknown): string {
  return grind === "GROUND" ? "（代磨）" : "";
}

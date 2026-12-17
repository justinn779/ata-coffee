/** 門市名稱含離島關鍵字時提醒，不擋存檔。不用店號判斷。 */
export const ISLAND_STORE_WARNING = "這可能是離島門市，運費與到貨時間可能不同，請確認。";

const ISLAND_KEYWORDS = ["澎湖", "金門", "馬祖", "綠島", "蘭嶼", "小琉球", "馬公", "七美", "望安"];

export function islandStoreWarning(name?: string | null): string | null {
  const text = String(name ?? "");
  return ISLAND_KEYWORDS.some((word) => text.includes(word)) ? ISLAND_STORE_WARNING : null;
}

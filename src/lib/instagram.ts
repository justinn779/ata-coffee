/** Instagram 帳號：比對時去 @、去空白、轉小寫。存檔與顯示統一成 @帳號。 */

export function instagramKey(v?: string | null): string | null {
  if (v == null) return null;
  const s = String(v).replace(/@/g, "").replace(/\s+/g, "").toLowerCase();
  return s || null;
}

/** 存進資料庫的格式。空白變成 null。 */
export function instagramStored(v?: string | null): string | null {
  const key = instagramKey(v);
  return key ? `@${key}` : null;
}

/** 畫面上的帳號。沒有值就回空字串。 */
export function instagramDisplay(v?: string | null): string {
  const key = instagramKey(v);
  return key ? `@${key}` : "";
}

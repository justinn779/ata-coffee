/** Instagram 帳號：比對時去 @、去空白、轉小寫。只留英數字、點、底線。存檔與顯示統一成 @帳號。 */

const HANDLE = /^[a-z0-9._]+$/;

export function instagramKey(v?: string | null): string | null {
  if (v == null) return null;
  let s = String(v).trim();
  if (!s) return null;
  const fromIg = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (fromIg) s = fromIg[1];
  else if (/https?:\/\//i.test(s) || /^www\./i.test(s) || s.includes("/")) return null;
  s = s.replace(/@/g, "").replace(/\s+/g, "").toLowerCase().replace(/[^a-z0-9._]/g, "");
  return HANDLE.test(s) ? s : null;
}

/** 存進資料庫的格式。空白或網址（不是 Instagram 帳號）變成 null。 */
export function instagramStored(v?: string | null): string | null {
  const key = instagramKey(v);
  return key ? `@${key}` : null;
}

/** 畫面上的帳號。沒有值就回空字串。 */
export function instagramDisplay(v?: string | null): string {
  const key = instagramKey(v);
  return key ? `@${key}` : "";
}

/** 顧客新增被擋下時的錯誤。帶上既有顧客的名稱。 */
export function duplicateCustomerMessage(name?: string | null): string {
  const who = name?.trim() || "（未命名）";
  return `已有這位顧客：${who}，請改用既有資料`;
}

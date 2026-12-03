/** Instagram 帳號：比對時去 @、去空白、轉小寫。只留英數字、點、底線。存檔與顯示統一成 @帳號。 */

import { DomainError } from "./errors";

const HANDLE = /^[a-z0-9._]+$/;
/** Instagram 路徑第一段不是個人頁的保留字。 */
const RESERVED = new Set(["p", "reel", "reels", "stories", "tv", "explore", "accounts", "direct", "share"]);

export const IG_CHAR_ERROR = "Instagram 帳號只能有英數字、點與底線。";
export const IG_POST_ERROR = "請貼 Instagram 個人頁或帳號。貼文、限動這類連結不能當作帳號。";
export const IG_URL_ERROR = "這不是 Instagram 個人頁，請改填帳號。";

export type InstagramParse = { ok: true; key: string | null } | { ok: false; error: string };

/** 空白是沒填。個人頁網址取出帳號。貼文、限動、其他網址與非法字元回錯誤，不拿片段去比對。 */
export function parseInstagram(v?: string | null): InstagramParse {
  if (v == null) return { ok: true, key: null };
  const raw = String(v).trim();
  if (!raw) return { ok: true, key: null };
  if (/instagram\.com\//i.test(raw)) {
    const path = raw.match(/instagram\.com\/([^?#]*)/i)?.[1] ?? "";
    const segs = path.split("/").filter(Boolean);
    const first = (segs[0] ?? "").toLowerCase();
    if (!first || RESERVED.has(first) || segs.length !== 1 || !HANDLE.test(first)) return { ok: false, error: IG_POST_ERROR };
    return { ok: true, key: first };
  }
  if (/https?:\/\//i.test(raw) || /^www\./i.test(raw) || raw.includes("/")) return { ok: false, error: IG_URL_ERROR };
  const key = raw.replace(/@/g, "").replace(/\s+/g, "").toLowerCase();
  if (!HANDLE.test(key)) return { ok: false, error: IG_CHAR_ERROR };
  return { ok: true, key };
}

export function instagramIssue(v?: string | null): string | null {
  const parsed = parseInstagram(v);
  return parsed.ok ? null : parsed.error;
}

export function instagramKey(v?: string | null): string | null {
  const parsed = parseInstagram(v);
  return parsed.ok ? parsed.key : null;
}

/** 存進資料庫的格式。空白變成 null。不合法的值也是 null，寫入前要先用 instagramWrite 擋下。 */
export function instagramStored(v?: string | null): string | null {
  const key = instagramKey(v);
  return key ? `@${key}` : null;
}

/** 寫入用。不合法時丟出可顯示的錯誤，避免把「咖啡ata」存成 @ata，或把貼文網址存成 @p。 */
export function instagramWrite(v?: string | null): string | null {
  if (v == null || String(v).trim() === "") return null;
  const parsed = parseInstagram(v);
  if (!parsed.ok) throw new DomainError(parsed.error);
  return parsed.key ? `@${parsed.key}` : null;
}

/** 畫面上的帳號。沒有值或格式不對就回空字串。 */
export function instagramDisplay(v?: string | null): string {
  const key = instagramKey(v);
  return key ? `@${key}` : "";
}

/** 顧客新增被擋下時的錯誤。帶上既有顧客的名稱。 */
export function duplicateCustomerMessage(name?: string | null): string {
  const who = name?.trim() || "（未命名）";
  return `已有這位顧客：${who}，請改用既有資料`;
}

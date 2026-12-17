export type CopyResult = "ok" | "manual";

export const MANUAL_COPY_HINT = "請手動複製，複製好後按「只記錄時間」。";

/** 先試剪貼簿 API，不行再試 execCommand。兩種都失敗就讓人自己選取文字。 */
export async function copyText(text: string): Promise<CopyResult> {
  const value = text ?? "";
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return "ok";
    }
  } catch {
    /* 改走選取複製 */
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (ok) return "ok";
  } catch {
    /* 留下可選取的文字 */
  }
  return "manual";
}

/** 複製成功、而且還沒記過，才寫入已傳收款資訊。失敗或已記過都不覆寫。 */
export function shouldRecordPaymentSent(copied: CopyResult, alreadySent: boolean): boolean {
  return copied === "ok" && !alreadySent;
}

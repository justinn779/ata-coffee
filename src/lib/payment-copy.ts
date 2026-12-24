/** 收款複製對話框的三種入口。模式由呼叫端指定，不從按鈕文字推斷。 */
export type PaymentCopyMode = "send" | "resend" | "reply";

export interface PaymentCopyView {
  title: string;
  description: string;
  /** 只複製、不記錄已傳時間，也不顯示「只記錄時間」。 */
  copyOnly: boolean;
}

export function paymentCopyView(mode: PaymentCopyMode): PaymentCopyView {
  if (mode === "resend") {
    return {
      title: "再傳一次收款資訊",
      description: "再複製一次收款資訊給顧客。這裡不會改已傳時間。",
      copyOnly: true,
    };
  }
  if (mode === "reply") {
    return {
      title: "選範本複製回覆",
      description: "選範本後複製給顧客。這裡不會改訂單狀態。",
      copyOnly: true,
    };
  }
  return {
    title: "傳收款資訊",
    description: "選範本後複製。複製成功才會開始 24 小時；已經記過的時間不會被覆寫。",
    copyOnly: false,
  };
}

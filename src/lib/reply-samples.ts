/**
 * 開發／測試用的範例回覆範本。
 * 正式環境不要自動寫入；由 ATA 在設定頁自行建立。內容不得含真實帳號或客戶資料。
 */
export const SAMPLE_REPLY_TEMPLATES = [
  {
    title: "付款提醒（範例）",
    category: "PAYMENT_REMINDER",
    sort: 10,
    content: "{{顧客名稱}} 您好，訂單 {{訂單編號}} 應付 {{應付金額}}。請依下列方式匯款：\n{{收款資訊}}\n（此為開發用範例，請在正式環境改寫）",
  },
  {
    title: "出貨通知（範例）",
    category: "SHIPPING_NOTICE",
    sort: 20,
    content: "{{顧客名稱}} 您好，訂單 {{訂單編號}} 已安排出貨。如有問題再跟我們說。（開發用範例）",
  },
  {
    title: "缺貨或延遲（範例）",
    category: "STOCK_DELAY",
    sort: 30,
    content: "{{顧客名稱}} 您好，訂單 {{訂單編號}} 需要多一點時間準備，確認出貨日再跟您說。（開發用範例）",
  },
  {
    title: "退換貨（範例）",
    category: "RETURN_EXCHANGE",
    sort: 40,
    content: "{{顧客名稱}} 您好，關於訂單 {{訂單編號}} 的退換貨，我們已收到您的訊息，確認後再回覆。（開發用範例）",
  },
  {
    title: "一般詢問（範例）",
    category: "GENERAL",
    sort: 50,
    content: "{{顧客名稱}} 您好，感謝您的詢問。若與訂單 {{訂單編號}} 有關，我們再為您確認。（開發用範例）",
  },
] as const;

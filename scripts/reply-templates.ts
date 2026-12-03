/**
 * 模擬器種子用的四則回覆範本。
 * 正式環境不要自動寫入，也不要在管理員還沒改過之前覆蓋既有範本。
 * 不含真實帳號、QR 或真實出貨日。
 */
export const SAMPLE_REPLY_TEMPLATES = [
  {
    title: "匯款說明",
    category: "PAYMENT_REMINDER",
    sort: 10,
    content: "{{顧客名稱}} 您好。\n\n訂單 {{訂單編號}} 的款項是 {{應付金額}}。\n請依下面方式匯款，完成後跟我們說一聲，我們再為您對帳。\n\n{{收款資訊}}",
  },
  {
    title: "已收到款項",
    category: "GENERAL",
    sort: 20,
    content: "{{顧客名稱}} 您好。\n\n訂單 {{訂單編號}} 的款項我們收到了，謝謝您。\n我們會依 {{預計出貨日}} 為您準備。若日期有調整，再跟您說。",
  },
  {
    title: "出貨通知",
    category: "SHIPPING_NOTICE",
    sort: 30,
    content: "{{顧客名稱}} 您好。\n\n訂單 {{訂單編號}} 已交給 7-11 交貨便。\n交貨便編號是 {{7-11 交貨便編號}}。\n到店後再請您抽空取貨。",
  },
  {
    title: "售完／候補",
    category: "STOCK_DELAY",
    sort: 40,
    content: "{{顧客名稱}} 您好。\n\n您詢問的豆子這陣子售完了。\n若您願意候補，我們會在下一批烘焙後，約 {{預計出貨日}} 再跟您聯絡。",
  },
] as const;

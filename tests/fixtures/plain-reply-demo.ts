/**
 * 模擬器截圖與單元測試用的純文字範本。
 * 不要放進 scripts/reply-templates.ts，也不要在正式環境寫入。
 * 內容沒有 {{ }}、沒有帳號、沒有 QR。頭尾多的空白是為了確認複製時會去掉。
 */
export const PLAIN_REPLY_DEMO = {
  title: "問候（示範）",
  category: "GENERAL" as const,
  sort: 1,
  content: "  您好，謝謝您留言。\n烘焙日我們會再跟您說一聲。\n有其他問題直接回這則訊息就好。  \n",
};

export const PLAIN_REPLY_DEMO_COPY = "您好，謝謝您留言。\n烘焙日我們會再跟您說一聲。\n有其他問題直接回這則訊息就好。";

/**
 * 把測試用的純文字問候範本寫進本機模擬器（截圖用）。
 * 不屬於五則正式草稿，也不要寫進 scripts/reply-templates.ts。
 * 用法：FIRESTORE_EMULATOR_HOST 與 FIREBASE_AUTH_EMULATOR_HOST 已設定，或加上 --emulator。
 */
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { runOp, type OpCtx } from "../functions/src/ops";
import { C } from "../functions/src/types";
import { PLAIN_REPLY_DEMO } from "../tests/fixtures/plain-reply-demo";

if (process.argv.includes("--emulator")) {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
}
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("拒絕執行：示範範本只能寫入 Firebase 模擬器");
  process.exit(1);
}

const PROJECT = "demo-ata-coffee";
if (!getApps().length) initializeApp({ projectId: PROJECT });
const db = getFirestore();

async function main() {
  const user = await getAuth().getUserByEmail("admin@ata.local");
  const ctx: OpCtx = { db, actor: { userId: user.uid, name: "ATA 管理員" } };
  const existing = (await db.collection(C.replyTemplates).where("title", "==", PLAIN_REPLY_DEMO.title).limit(1).get()).docs[0];
  const saved = await runOp("replyTemplate.save", { ...PLAIN_REPLY_DEMO, ...(existing ? { id: existing.id } : {}) }, ctx);
  console.log(existing ? "已更新模擬器純文字示範範本" : "已新增模擬器純文字示範範本", saved);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

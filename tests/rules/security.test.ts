/**
 * 安全規則測試：證明即使繞過網頁、直接用 Firebase SDK 存取，也無法竄改資料。
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc } from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-ata-coffee",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
    storage: { rules: readFileSync("storage.rules", "utf8"), host: "127.0.0.1", port: 9199 },
  });
});
afterAll(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "admins/admin1"), { email: "a@ata.test", role: "ADMIN" });
    await setDoc(doc(db, "admins/staff1"), { email: "s@ata.test", role: "STAFF" });
    await setDoc(doc(db, "admins/viewer1"), { email: "v@ata.test", role: "VIEWER" });
    await setDoc(doc(db, "paymentInfo/default"), { bankName: "示範銀行", accountNumber: "請在設定頁填寫", accountName: "（範例戶名）" });
    await setDoc(doc(db, "replyTemplates/t1"), { title: "範例", category: "GENERAL", content: "您好", sort: 1 });
    await setDoc(doc(db, "invLots/lot1"), { onHand: "10.000", reserved: "0.000", lotCode: "L1" });
    await setDoc(doc(db, "invTxs/tx1"), { lotId: "lot1", quantity: "10.000", type: "RECEIPT" });
    await setDoc(doc(db, "orders/o1"), { customerName: "王小明", customerPhone: "0912" });
    await setDoc(doc(db, "publicTraces/pub1"), { published: true, batchNo: "PK-1" });
    await setDoc(doc(db, "publicTraces/hidden"), { published: false, batchNo: "PK-2" });
    await setDoc(doc(db, "secrets/notify"), { telegramBotToken: "123:secret" });
    await setDoc(doc(db, "roastCurves/c1/chunks/0"), { points: [] });
  });
});

const admin = () => env.authenticatedContext("admin1", { email: "a@ata.test" }).firestore();
const staff = () => env.authenticatedContext("staff1", { email: "s@ata.test" }).firestore();
const viewer = () => env.authenticatedContext("viewer1", { email: "v@ata.test" }).firestore();
const stranger = () => env.authenticatedContext("someone", { email: "x@evil.test" }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe("Firestore 規則", () => {
  it("管理員可讀取後台資料", async () => {
    await assertSucceeds(getDoc(doc(admin(), "invLots/lot1")));
    await assertSucceeds(getDocs(collection(admin(), "orders")));
  });
  it("通知金鑰：管理員也不能從瀏覽器讀取或修改；子集合（曲線資料）仍可讀", async () => {
    await assertFails(getDoc(doc(admin(), "secrets/notify")));
    await assertFails(getDocs(collection(admin(), "secrets")));
    await assertFails(setDoc(doc(admin(), "secrets/notify"), { telegramBotToken: "x" }));
    await assertFails(getDoc(doc(anon(), "secrets/notify")));
    await assertSucceeds(getDocs(collection(admin(), "roastCurves/c1/chunks")));
  });
  it("未登入與非管理員不可讀取任何後台資料（含顧客個資）", async () => {
    await assertFails(getDoc(doc(anon(), "orders/o1")));
    await assertFails(getDoc(doc(stranger(), "orders/o1")));
    await assertFails(getDocs(collection(stranger(), "invLots")));
  });
  it("即使是管理員，也不能從瀏覽器直接修改庫存或帳本", async () => {
    await assertFails(updateDoc(doc(admin(), "invLots/lot1"), { onHand: "999" }));
    await assertFails(setDoc(doc(admin(), "invLots/lot2"), { onHand: "5" }));
    await assertFails(updateDoc(doc(admin(), "invTxs/tx1"), { quantity: "1" }));
    await assertFails(deleteDoc(doc(admin(), "invTxs/tx1")));
    await assertFails(addDoc(collection(admin(), "invTxs"), { quantity: "100" }));
    await assertFails(addDoc(collection(admin(), "auditLogs"), { action: "fake" }));
    await assertFails(updateDoc(doc(admin(), "orders/o1"), { paymentStatus: "PAID" }));
  });
  it("員工與唯讀可看管理員名單（含 Email），但不能改", async () => {
    const staffDoc = await assertSucceeds(getDoc(doc(staff(), "admins/admin1")));
    expect(staffDoc.data()?.email).toBe("a@ata.test");
    const listed = await assertSucceeds(getDocs(collection(viewer(), "admins")));
    expect(listed.docs.map((d) => d.data().email).sort()).toEqual(["a@ata.test", "s@ata.test", "v@ata.test"]);
    await assertFails(updateDoc(doc(staff(), "admins/viewer1"), { role: "ADMIN" }));
    await assertFails(deleteDoc(doc(viewer(), "admins/staff1")));
    await assertFails(setDoc(doc(viewer(), "admins/viewer2"), { role: "ADMIN", email: "x@ata.test" }));
  });
  it("任何人都不能把自己加入管理員名單", async () => {
    await assertFails(setDoc(doc(stranger(), "admins/someone"), { role: "ADMIN" }));
    await assertFails(setDoc(doc(admin(), "admins/someone"), { role: "ADMIN" }));
  });
  it("收款資訊與回覆範本：ADMIN／STAFF 可讀，VIEWER 不可；任何人都不能從瀏覽器寫入", async () => {
    await assertSucceeds(getDoc(doc(admin(), "paymentInfo/default")));
    await assertSucceeds(getDocs(collection(staff(), "replyTemplates")));
    await assertSucceeds(getDoc(doc(viewer(), "orders/o1")));
    await assertFails(getDoc(doc(viewer(), "paymentInfo/default")));
    await assertFails(getDocs(collection(viewer(), "replyTemplates")));
    await assertFails(getDoc(doc(stranger(), "paymentInfo/default")));
    await assertFails(setDoc(doc(admin(), "paymentInfo/default"), { bankName: "改" }));
    await assertFails(updateDoc(doc(staff(), "replyTemplates/t1"), { title: "改" }));
    await assertFails(deleteDoc(doc(admin(), "paymentInfo/default")));
    await assertFails(setDoc(doc(staff(), "replyTemplates/t2"), { title: "新" }));
  });
  it("公開 QR 履歷：已發布的可匿名讀取；未發布的不可；不可列出全部", async () => {
    await assertSucceeds(getDoc(doc(anon(), "publicTraces/pub1")));
    await assertFails(getDoc(doc(anon(), "publicTraces/hidden")));
    await assertFails(getDocs(collection(anon(), "publicTraces")));
    await assertFails(setDoc(doc(anon(), "publicTraces/pub1"), { published: true, batchNo: "fake" }));
  });
});

describe("Storage 規則", () => {
  const csv = new TextEncoder().encode("time,BT\n0,200\n30,150\n");
  it("管理員可上傳曲線檔到自己的資料夾", async () => {
    const s = env.authenticatedContext("admin1").storage();
    await assertSucceeds(uploadBytes(ref(s, "uploads/admin1/11111111-1111-1111-1111-111111111111.csv"), csv, { contentType: "text/csv" }));
  });
  it("非管理員、錯誤副檔名、他人資料夾、不允許的類型 → 拒絕", async () => {
    await assertFails(uploadBytes(ref(env.authenticatedContext("someone").storage(), "uploads/someone/11111111-1111-1111-1111-111111111111.csv"), csv, { contentType: "text/csv" }));
    const s = env.authenticatedContext("admin1").storage();
    await assertFails(uploadBytes(ref(s, "uploads/admin1/11111111-1111-1111-1111-111111111111.exe"), csv, { contentType: "application/octet-stream" }));
    await assertFails(uploadBytes(ref(s, "uploads/other/11111111-1111-1111-1111-111111111111.csv"), csv, { contentType: "text/csv" }));
    await assertFails(uploadBytes(ref(s, "brand/11111111-1111-1111-1111-111111111111.png"), csv, { contentType: "text/html" }));
  });
  it("收款 QR：ADMIN 可上傳與刪除，不可覆寫；STAFF 可讀不可寫；VIEWER 不可讀", async () => {
    const png = new Uint8Array([1, 2, 3, 4]);
    const path = "brand/qr/11111111-1111-1111-1111-111111111111.png";
    const adminSt = env.authenticatedContext("admin1").storage();
    await assertSucceeds(uploadBytes(ref(adminSt, path), png, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(adminSt, "brand/qr/33333333-3333-3333-3333-333333333333.png"), png, { contentType: "text/plain" }));
    await assertSucceeds(getBytes(ref(env.authenticatedContext("staff1").storage(), path)));
    await assertFails(getBytes(ref(env.authenticatedContext("viewer1").storage(), path)));
    await assertFails(uploadBytes(ref(env.authenticatedContext("staff1").storage(), "brand/qr/22222222-2222-2222-2222-222222222222.png"), png, { contentType: "image/png" }));
    await assertFails(deleteObject(ref(env.authenticatedContext("staff1").storage(), path)));
    await assertSucceeds(deleteObject(ref(adminSt, path)));
  });
});

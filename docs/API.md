# API 說明

## 1. 管理後台：Callable Function `api`

前端以 `httpsCallable(functions, "api")({ op, input })` 呼叫（`src/lib/api.ts`）。每次呼叫：驗證 Firebase Auth → 檢查 `admins/{uid}` → Zod 驗證 → 在 Firestore 交易中執行。完整清單見 `functions/src/ops.ts`：

| 分類 | 操作 |
| --- | --- |
| 咖啡豆／生豆 | `coffee.save`、`coffee.archive`、`green.receive`、`green.correctCost` |
| 烘焙 | `roast.create`、`roast.updateNotes`、`curve.preview`、`curve.import`、`curve.activate` |
| 研發 | `cupping.create`、`brew.create`、`brew.toggleRecommended`、`recipe.saveFromBrew`、`recipe.toggleRecommended`、`research.save`、`research.addExperiment`、`research.setBaseline` |
| 庫存 | `inventory.adjust`、`inventory.reverse`、`inventory.lotStatus`、`inventory.threshold`、`inventory.receiveMaterial`、`inventory.reconcile` |
| 分裝 | `production.create`、`production.complete`、`production.cancel` |
| 商品 | `product.save`、`variant.save` |
| 訂單 | `order.create`、`order.update`、`order.updateInfo`、`order.setPlan`、`order.markPending`、`order.setRemittance`、`order.confirmPayment`、`order.ship`、`order.complete`、`order.cancel`、`order.refund`、`order.return`、`order.inspectReturn`、`order.addCost`、`order.trace`、`customer.save` |
| 報表 | `report.monthly`、`report.sku`、`report.loss`、`cost.addPeriod`、`cost.addRule` |
| 品牌 | `series.save`、`trace.setPublished`、`brand.register` |
| 設定 | `supplier.save`、`roaster.save`、`equipment.save`、`flavor.save`、`template.create`、`material.save`、`location.save`、`settings.save`、`paymentInfo.save`、`replyTemplate.save`、`replyTemplate.delete`、`apikey.create`、`apikey.revoke`、`admin.add`、`admin.update`、`admin.delete`、`admin.claimFirst` |

`paymentInfo.save`、`replyTemplate.save`、`replyTemplate.delete` 僅 ADMIN。`order.setRemittance` 登錄匯款後五碼（5 位數字）與匯款日期，不改變付款狀態。訂單通路：`MANUAL`、`WEB`、`INSTAGRAM`（Instagram 私訊）、`OTHER`。沒帶通路時仍是 `MANUAL`，網頁新增訂單會自己送 `INSTAGRAM`。`order.ship` 會把新出貨寫成 7-11 交貨便（店到店），交貨便編號必填（只去前後空白並轉大寫），實際出貨日不能晚於今天。`order.setPlan` 在出貨前可改預計出貨日（可為未來）與取貨門市。`customer.save` 的 Instagram 以去 @、去空白、轉小寫比對，重複時拒絕。個人頁網址會取出帳號；貼文、限動、其他網址或英數字以外的字元會被拒絕，不會悄悄刪掉。舊出貨單上的物流文字不會被改寫。

`admin.add`／`admin.update`／`admin.delete` 僅角色為 ADMIN 的帳號可呼叫（STAFF、VIEWER 回傳「只有系統管理員可以管理管理員帳號」）。沒帶角色時 `admin.add` 預設 STAFF。不可刪除自己，也不可刪除或降級最後一位 ADMIN。STAFF 與 VIEWER 可以讀取 `admins`（含 Email），不能寫。VIEWER 呼叫其他寫入時回傳「你的角色是唯讀，無法儲存變更」。`customer.save` 在 Instagram 沒有變動時不重查重複，避免舊資料兩筆相同帳號時無法儲存。

錯誤：`invalid-argument`（含 `details.fieldErrors`）、`unauthenticated`、`permission-denied`、`not-found`、`failed-precondition`（庫存不足、狀態不符），訊息為繁體中文。

## 2. 未來官網：HTTP Function `storefront`

網址：`https://asia-east1-<專案ID>.cloudfunctions.net/storefront/...`（伺服器對伺服器；金鑰只能放官網伺服器）

驗證：`Authorization: Bearer <API 金鑰>`；每金鑰每分鐘 60 次。

- `GET /products`（scope `products:read`）：上架中 SKU、售價、可售量（不含成本）
- `POST /orders`（scope `orders:create`）：標頭 `Idempotency-Key` 必填，重送不重複建單

```json
{ "externalRef": "WEB-10001", "customer": { "name": "王小明", "phone": "0912…" }, "shippingFee": 80, "items": [{ "sku": "ATA001-YRG-100", "quantity": 2 }] }
```

只接受 SKU 與數量；價格、稅額、成本、庫存保留由同一個 `createOrder` 決定。回應 `201`／`200`（重送）`{ orderNo, total, paymentStatus, fulfillmentStatus, duplicate }`；庫存不足 `409`。

## 3. 公開頁

`/t/?c=<代碼>`：QR 商品履歷，讀取 `publicTraces/{代碼}`（僅已發布、僅可公開欄位）。

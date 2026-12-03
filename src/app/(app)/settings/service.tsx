"use client";

import { useEffect, useState } from "react";
import { deleteObject, getBlob, ref, uploadBytes } from "firebase/storage";
import { ActionDialog, type DialogField } from "@/components/action-dialog";
import { useAuth } from "@/components/auth";
import { DeleteButton } from "@/components/delete-button";
import { toast } from "@/components/toast";
import { Button, Card, CardBody, CardHeader, Notice, SimpleTable } from "@/components/ui";
import { callOp, opAction } from "@/lib/api";
import { useCol, useDocument, type Row } from "@/lib/data";
import { fb } from "@/lib/firebase";
import { REPLY_CATEGORY, REPLY_VARS, opts } from "@/lib/labels";
import { paymentInfoText } from "@/lib/reply";

const s = (v: unknown) => (v == null ? "" : String(v));

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("已複製");
  } catch {
    toast("複製失敗，請手動選取文字", "error");
  }
}

function QrPreview({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getBlob(ref(fb().storage, path))
      .then((b) => {
        if (alive) setUrl(URL.createObjectURL(b));
      })
      .catch(() => setUrl(null));
    return () => {
      alive = false;
    };
  }, [path]);
  return url ? <img src={url} alt="收款 QR" className="h-36 w-36 rounded border border-border object-contain" /> : <span className="text-xs text-muted">QR 無法顯示</span>;
}

export function PaymentInfoCard() {
  const { admin, loading } = useAuth();
  const info = useDocument("paymentInfo", !loading && admin?.role !== "VIEWER" ? "default" : null);
  const [pending, setPending] = useState(false);
  if (loading || info.loading) return <p className="text-sm text-muted">載入中…</p>;
  if (admin?.role === "VIEWER") return <Notice>收款資訊僅 ADMIN 與 STAFF 可讀取。</Notice>;
  if (info.error) return <Notice tone="warning">{info.error}</Notice>;
  const x = info.data;
  const text = paymentInfoText(x);
  if (admin?.role !== "ADMIN") {
    return (
      <Card>
        <CardHeader title="收款資訊" description="只有 ADMIN 可以修改。這裡可以複製給顧客，不會自動傳送。" action={<Button size="sm" variant="outline" onClick={() => copyText(text)}>複製</Button>} />
        <CardBody className="grid gap-4">
          <pre className="whitespace-pre-wrap text-sm">{text}</pre>
          {x?.qrPath ? <QrPreview path={x.qrPath} /> : <p className="text-xs text-muted">尚未上傳 QR</p>}
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="收款資訊" description="銀行名稱、帳號、戶名、備註與 QR 存在 Firestore／Storage，不會寫進程式碼。正式環境請由 ATA 填寫；留空表示尚未設定。" action={<Button size="sm" variant="outline" onClick={() => copyText(x?.qrPath ? `${text}\n（另有收款 QR）` : text)}>複製</Button>} />
      <CardBody>
        <form
          key={s(x?.updatedAt) || "new"}
          className="grid max-w-xl gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            const file = fd.get("file") as File | null;
            let qrPath = (x?.qrPath as string | null) ?? null;
            if (file && file.size > 0) {
              const ext = file.name.toLowerCase().split(".").pop() ?? "";
              if (!["jpg", "jpeg", "png", "webp"].includes(ext)) return toast("請選擇 JPG／PNG／WebP 圖片", "error");
              if (file.size > 5 * 1024 * 1024) return toast("檔案過大（上限 5MB）", "error");
              setPending(true);
              try {
                const path = `brand/qr/${crypto.randomUUID()}.${ext}`;
                await uploadBytes(ref(fb().storage, path), file, { contentType: file.type });
                if (qrPath?.startsWith("brand/qr/")) await deleteObject(ref(fb().storage, qrPath)).catch(() => {});
                qrPath = path;
              } catch (err) {
                setPending(false);
                return toast((err as Error).message || "QR 上傳失敗", "error");
              }
            }
            if (fd.get("clearQr") === "on") {
              if (qrPath?.startsWith("brand/qr/")) await deleteObject(ref(fb().storage, qrPath)).catch(() => {});
              qrPath = null;
            }
            setPending(true);
            const r = await callOp("paymentInfo.save", { bankName: fd.get("bankName"), accountNumber: fd.get("accountNumber"), accountName: fd.get("accountName"), note: fd.get("note"), qrPath });
            setPending(false);
            if (!r.ok) return toast(r.error, "error");
            toast("已更新收款資訊");
          }}
        >
          <label className="text-xs text-muted">銀行名稱<input name="bankName" defaultValue={s(x?.bankName)} className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
          <label className="text-xs text-muted">帳號<input name="accountNumber" defaultValue={s(x?.accountNumber)} autoComplete="off" className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
          <label className="text-xs text-muted">戶名<input name="accountName" defaultValue={s(x?.accountName)} className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
          <label className="text-xs text-muted">備註<textarea name="note" defaultValue={s(x?.note)} rows={3} className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-fg" /></label>
          {x?.qrPath ? <QrPreview path={x.qrPath} /> : <p className="text-xs text-muted">尚未上傳 QR</p>}
          <label className="text-xs text-muted">QR 圖片（JPG／PNG／WebP，5MB 內。上傳新圖會取代路徑；舊檔會嘗試刪除）<input name="file" type="file" accept=".jpg,.jpeg,.png,.webp" className="mt-1 block w-full text-sm" /></label>
          {x?.qrPath && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="clearQr" /> 移除目前的 QR</label>}
          <Button type="submit" disabled={pending} className="w-fit">{pending ? "儲存中…" : "儲存收款資訊"}</Button>
        </form>
      </CardBody>
    </Card>
  );
}

function templateFields(x?: Row): DialogField[] {
  return [
    { name: "title", label: "標題", required: true, defaultValue: s(x?.title) },
    { name: "category", label: "分類", type: "select", options: opts(REPLY_CATEGORY), defaultValue: s(x?.category) || "GENERAL" },
    { name: "content", label: "內容", type: "textarea", required: true, defaultValue: s(x?.content), hint: `可用變數：${REPLY_VARS.join("、")}` },
    { name: "sort", label: "排序（數字小的在前）", type: "number", defaultValue: s(x?.sort ?? 0) },
  ];
}

export function ReplyTemplatesCard() {
  const { admin, loading } = useAuth();
  const t = useCol(!loading && admin?.role !== "VIEWER" ? "replyTemplates" : null);
  const canEdit = admin?.role === "ADMIN";
  if (loading) return <p className="text-sm text-muted">載入中…</p>;
  if (admin?.role === "VIEWER") return <Notice>客服回覆範本僅 ADMIN 與 STAFF 可讀取，以便複製。</Notice>;
  const rows = [...t.data].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0) || String(a.title).localeCompare(String(b.title), "zh-Hant"));
  return (
    <Card>
      <CardHeader
        title="客服回覆範本"
        description="只有 ADMIN 可以新增、修改、刪除。其他人可複製內容，再貼到 Instagram 等對話；系統不會自動寄送。正式環境預設空白，請自行建立。開發用範例只會出現在本機模擬器。"
        action={canEdit ? <ActionDialog label="＋ 新增範本" size="sm" title="新增回覆範本" fields={templateFields()} action={opAction("replyTemplate.save")} /> : undefined}
      />
      <SimpleTable
        head={["排序", "分類", "標題", "內容", ""]}
        rows={rows.map((x) => [
          x.sort ?? 0,
          REPLY_CATEGORY[x.category] ?? x.category,
          x.title,
          <span key="c" className="line-clamp-2 max-w-md whitespace-pre-line text-xs">{x.content}</span>,
          <span key="e" className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => copyText(String(x.content ?? ""))}>複製</Button>
            {canEdit && <ActionDialog label="編輯" size="sm" variant="ghost" title="編輯回覆範本" payload={{ id: x.id }} fields={templateFields(x)} action={opAction("replyTemplate.save")} />}
            {canEdit && <DeleteButton what="回覆範本" name={String(x.title ?? "")} id={x.id} op="replyTemplate.delete" />}
          </span>,
        ])}
        empty={t.loading ? "載入中…" : "尚無範本"}
      />
    </Card>
  );
}

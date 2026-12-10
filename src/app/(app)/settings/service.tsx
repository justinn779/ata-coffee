"use client";

import { useEffect, useRef, useState } from "react";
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
import { paymentInfoBody, paymentInfoText, QR_PASTE_HINT, renderReplyWithoutOrder } from "@/lib/reply";

const s = (v: unknown) => (v == null ? "" : String(v));

async function copyText(text: string, ok = "已複製") {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
  } catch {
    toast("複製失敗，請手動選取文字", "error");
  }
}

function QrPreview({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setPhase("loading");
    setUrl(null);
    getBlob(ref(fb().storage, path))
      .then((b) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(b);
        setUrl(objectUrl);
        setPhase("ok");
      })
      .catch(() => {
        if (alive) setPhase("error");
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  if (phase === "loading") return <span className="text-xs text-muted">載入中…</span>;
  if (phase === "error" || !url) return <span className="text-xs text-muted">QR 無法顯示</span>;
  return <img src={url} alt="收款 QR" className="h-36 w-36 rounded border border-border object-contain" />;
}

export function PaymentInfoCard() {
  const { admin, loading } = useAuth();
  const info = useDocument("paymentInfo", !loading && admin?.role !== "VIEWER" ? "default" : null);
  const [pending, setPending] = useState(false);
  const [hasFile, setHasFile] = useState(false);
  const [removeQr, setRemoveQr] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (loading || info.loading) return <p className="text-sm text-muted">載入中…</p>;
  if (admin?.role === "VIEWER") return <Notice>收款資訊僅系統管理員與員工可讀取。</Notice>;
  if (info.error) return <Notice tone="warning">{info.error}</Notice>;
  const x = info.data;
  const copyBody = paymentInfoBody(x);
  const text = paymentInfoText(x);
  if (admin?.role !== "ADMIN") {
    return (
      <Card>
        <CardHeader title="收款資訊" description="只有系統管理員可以修改。複製的是銀行文字，不會自動傳送。" action={<Button size="sm" variant="outline" disabled={!copyBody} onClick={() => copyBody && copyText(copyBody)}>複製</Button>} />
        <CardBody className="grid gap-4">
          {!copyBody && <Notice tone="warning">尚未設定收款資訊。</Notice>}
          <pre className="whitespace-pre-wrap text-sm">{text}</pre>
          {x?.qrPath ? (
            <div className="grid gap-1">
              <QrPreview path={x.qrPath} />
              <p className="text-xs text-muted">{QR_PASTE_HINT}</p>
            </div>
          ) : (
            <p className="text-xs text-muted">尚未上傳 QR</p>
          )}
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="收款資訊" description="銀行名稱、帳號、戶名、備註與 QR 存在 Firestore／Storage，不會寫進程式碼。正式環境請由 ATA 填寫；留空表示尚未設定。複製只含銀行文字。" action={<Button size="sm" variant="outline" disabled={!copyBody} onClick={() => copyBody && copyText(copyBody)}>複製</Button>} />
      <CardBody>
        <form
          key={s(x?.updatedAt) || "new"}
          className="grid max-w-xl gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            const file = fileRef.current?.files?.[0] ?? null;
            if (hasFile && removeQr) return toast("上傳新圖與移除 QR 請只選一項", "error");
            let qrPath = (x?.qrPath as string | null) ?? null;
            if (file && file.size > 0 && !removeQr) {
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
            if (removeQr && !hasFile) {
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
          {x?.qrPath ? (
            <div className="grid gap-1">
              <QrPreview path={x.qrPath} />
              <p className="text-xs text-muted">{QR_PASTE_HINT}</p>
            </div>
          ) : (
            <p className="text-xs text-muted">尚未上傳 QR</p>
          )}
          <label className="text-xs text-muted">
            QR 圖片（JPG／PNG／WebP，5MB 內。上傳新圖會取代路徑；舊檔會嘗試刪除）
            <input
              ref={fileRef}
              name="file"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              disabled={removeQr}
              onChange={(e) => {
                const chosen = !!e.target.files?.[0]?.size;
                setHasFile(chosen);
                if (chosen) setRemoveQr(false);
              }}
              className="mt-1 block w-full text-sm disabled:opacity-50"
            />
          </label>
          {x?.qrPath && (
            <label className={`flex items-center gap-2 text-sm ${hasFile ? "opacity-50" : ""}`}>
              <input
                type="checkbox"
                name="clearQr"
                checked={removeQr}
                disabled={hasFile}
                onChange={(e) => {
                  const on = e.target.checked;
                  setRemoveQr(on);
                  if (on && fileRef.current) {
                    fileRef.current.value = "";
                    setHasFile(false);
                  }
                }}
              />
              移除目前的 QR（與上傳新圖不能同時使用）
            </label>
          )}
          <Button type="submit" disabled={pending} className="w-fit">{pending ? "儲存中…" : "儲存收款資訊"}</Button>
        </form>
      </CardBody>
    </Card>
  );
}

function CopyResolvedButton({ content }: { content: string }) {
  const [msg, setMsg] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(renderReplyWithoutOrder(content));
      setMsg("已複製");
    } catch {
      setMsg("複製失敗，請手動選取文字");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(""), 2000);
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" size="sm" variant="ghost" onClick={() => void copy()}>
        複製
      </Button>
      <span role="status" aria-live="polite" className="text-xs text-primary">
        {msg}
      </span>
    </span>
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
  if (admin?.role === "VIEWER") return <Notice>客服回覆範本僅系統管理員與員工可讀取，以便複製。</Notice>;
  const rows = [...t.data].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0) || String(a.title).localeCompare(String(b.title), "zh-Hant"));
  return (
    <Card>
      <CardHeader
        title="客服回覆範本"
        description={canEdit ? "「複製原文」會連 {{變數}} 一起複製，還不能貼到 Instagram。請到該筆訂單頁選擇範本，複製已代入顧客、金額與收款資訊的內容。「售完／候補」可以在這裡直接複製，沒有訂單時會略過含變數的句子。系統不會自動寄送。正式環境預設空白。開發用範例只會出現在本機模擬器。" : "範本由管理員建立。「複製原文」仍含 {{變數}}，請到該筆訂單頁選擇範本，複製已代入的內容後再貼到 Instagram。「售完／候補」可以在這裡直接複製。系統不會自動寄送。"}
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
            {(x.category === "STOCK_DELAY" || x.title === "售完／候補") && <CopyResolvedButton content={String(x.content ?? "")} />}
            <Button size="sm" variant="ghost" onClick={() => copyText(String(x.content ?? ""), "已複製原文（仍含 {{變數}}）。請到訂單頁複製已代入的內容，再貼到 Instagram。")}>複製原文</Button>
            {canEdit && <ActionDialog label="編輯" size="sm" variant="ghost" title="編輯回覆範本" payload={{ id: x.id }} fields={templateFields(x)} action={opAction("replyTemplate.save")} />}
            {canEdit && <DeleteButton what="回覆範本" name={String(x.title ?? "")} id={x.id} op="replyTemplate.delete" />}
          </span>,
        ])}
        empty={t.loading ? "載入中…" : canEdit ? "尚無範本" : "尚無範本。請管理員建立。"}
      />
    </Card>
  );
}

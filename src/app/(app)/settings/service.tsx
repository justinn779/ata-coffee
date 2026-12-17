"use client";

import { useEffect, useRef, useState } from "react";
import { deleteObject, getBlob, ref, uploadBytes } from "firebase/storage";
import { ActionDialog, type DialogField } from "@/components/action-dialog";
import { useAuth } from "@/components/auth";
import { DeleteButton } from "@/components/delete-button";
import { toast } from "@/components/toast";
import { A, Button, Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { ZhFileInput } from "@/components/zh-inputs";
import { callOp, opAction } from "@/lib/api";
import { useCol, useDocument, type Row } from "@/lib/data";
import { fb } from "@/lib/firebase";
import { REPLY_CATEGORY, REPLY_VARS, opts } from "@/lib/labels";
import { PAYMENT_MISSING_VIEWER, PAYMENT_MISSING_WRITERS, paymentInfoBody, paymentInfoText, QR_PASTE_HINT, REPLY_COPY_IG_LABEL, REPLY_TEMPLATES_CARD_DESCRIPTION, REPLY_TEMPLATES_EMPTY_ADMIN, REPLY_TEMPLATES_EMPTY_STAFF, replyDirectIgText, replyTemplateCopyButtons } from "@/lib/reply";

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
          {!copyBody && <Notice tone="warning">{PAYMENT_MISSING_VIEWER}</Notice>}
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
        {!copyBody && (
          <div className="mb-3">
            <Notice tone="warning">
              {PAYMENT_MISSING_WRITERS} <A href="/settings/?s=payment">前往填寫</A>
            </Notice>
          </div>
        )}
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
            <ZhFileInput
              ref={fileRef}
              name="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              disabled={removeQr}
              onChange={(e) => {
                const chosen = !!e.target.files?.[0]?.size;
                setHasFile(chosen);
                if (chosen) setRemoveQr(false);
              }}
              className="mt-1"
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

function useCopyStatus() {
  const [msg, setMsg] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const flash = (text: string) => {
    setMsg(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(""), 2000);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash("已複製");
    } catch {
      flash("複製失敗，請手動選取文字");
    }
  };
  return { msg, copy };
}

function TemplateActions({ x, canEdit }: { x: Row; canEdit: boolean }) {
  const { msg, copy } = useCopyStatus();
  const content = String(x.content ?? "");
  const buttons = replyTemplateCopyButtons({
    content,
    category: typeof x.category === "string" ? x.category : null,
    title: typeof x.title === "string" ? x.title : null,
  });
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        {buttons.map((b) => (
          <Button
            key={b.label}
            type="button"
            variant={b.variant}
            className={b.visibleOnMobile ? "h-11 min-h-11" : "h-11 min-h-11 max-md:hidden"}
            onClick={() => void copy(b.label === REPLY_COPY_IG_LABEL ? replyDirectIgText(content) : content)}
          >
            {b.label}
          </Button>
        ))}
        {canEdit && <ActionDialog label="編輯" size="sm" variant="ghost" title="編輯回覆範本" payload={{ id: x.id }} fields={templateFields(x)} action={opAction("replyTemplate.save")} />}
        {canEdit && <DeleteButton what="回覆範本" name={String(x.title ?? "")} id={x.id} op="replyTemplate.delete" />}
      </div>
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-xs text-primary">
        {msg}
      </p>
    </div>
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
        description={REPLY_TEMPLATES_CARD_DESCRIPTION}
        action={canEdit ? <ActionDialog label="＋ 新增範本" size="sm" title="新增回覆範本" fields={templateFields()} action={opAction("replyTemplate.save")} /> : undefined}
      />
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{t.loading ? "載入中…" : canEdit ? REPLY_TEMPLATES_EMPTY_ADMIN : REPLY_TEMPLATES_EMPTY_STAFF}</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  {["排序", "分類", "標題", "內容", ""].map((h) => (
                    <th key={h || "actions"} className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 align-top">{x.sort ?? 0}</td>
                    <td className="px-4 py-2.5 align-top whitespace-nowrap">{REPLY_CATEGORY[x.category] ?? x.category}</td>
                    <td className="px-4 py-2.5 align-top whitespace-nowrap">{x.title}</td>
                    <td className="px-4 py-2.5 align-top">
                      <span className="line-clamp-2 max-w-md whitespace-pre-line text-xs">{x.content}</span>
                    </td>
                    <td className="px-4 py-2.5 align-top whitespace-nowrap">
                      <TemplateActions x={x} canEdit={canEdit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border md:hidden">
            {rows.map((x) => (
              <li key={x.id} className="px-4 py-3">
                <p className="text-xs text-muted">{REPLY_CATEGORY[x.category] ?? x.category}</p>
                <p className="font-medium text-fg">{x.title}</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-muted">{x.content}</p>
                <div className="mt-2">
                  <TemplateActions x={x} canEdit={canEdit} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

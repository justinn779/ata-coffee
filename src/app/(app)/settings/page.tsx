"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EmailAuthProvider, GoogleAuthProvider, linkWithPopup, reauthenticateWithCredential, unlink, updatePassword } from "firebase/auth";
import { googleErrorMessage, googleProvider } from "@/lib/google-auth";
import { NotifySettings } from "./notify";
import { PaymentInfoCard, ReplyTemplatesCard } from "./service";
import { getBlob, ref, uploadBytes } from "firebase/storage";
import { fmtNum } from "@/lib/decimal";
import { auditActionLabel, auditEntityLabel } from "@/lib/audit-labels";
import { fmtDateTime } from "@/lib/time";
import { displayAuditSummary } from "@/lib/audit-summary";
import { EQUIPMENT_TYPE, MATERIAL_CATEGORY, ADMIN_ROLE_ORDER, adminRoleLabel } from "@/lib/labels";
import { callOp, opAction } from "@/lib/api";
import { fb } from "@/lib/firebase";
import { useCol, useDocument, type Row } from "@/lib/data";
import { useQS } from "@/lib/page";
import { downloadFromOp } from "@/lib/export-download";
import { EXPORT_DENIED } from "@/lib/export-copy";
import { useAuth } from "@/components/auth";
import { ActionDialog, type DialogField } from "@/components/action-dialog";
import { MascotPlaceholder } from "@/components/brand";
import { DataTable } from "@/components/data-table";
import { DeleteButton } from "@/components/delete-button";
import { EntityForm } from "@/components/entity-form";
import { toast } from "@/components/toast";
import { ZhFileInput } from "@/components/zh-inputs";
import { SETTING_GROUPS, resolveSettingQuery, settingGroupFor, settingGroupIds, settingMeta, settingOverviewHref } from "@/lib/settings-sections";
import { Badge, Button, Card, CardBody, CardHeader, LinkButton, Notice, PageHeader, SimpleTable, cn } from "@/components/ui";

function useCanEdit() {
  const { admin } = useAuth();
  return admin?.role === "ADMIN" || admin?.role === "STAFF";
}

const s = (v: unknown) => (v == null ? "" : String(v));

export default function SettingsPage() {
  const asked = useQS("s");
  const resolved = resolveSettingQuery(asked);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [resolved.kind, resolved.id]);
  if (resolved.kind === "overview") {
    const group = SETTING_GROUPS.find((item) => item.key === resolved.id)!;
    return (
      <>
        <PageHeader title={group.label} description={`選擇要調整的${group.label}項目`} />
        <SettingsOverview group={group} />
      </>
    );
  }
  const section = resolved.id;
  const group = settingGroupFor(section)!;
  return (
    <>
      <PageHeader title="系統設定" description={settingMeta(section).description} />
      <SettingsNav group={group} section={section} open={open} onToggle={() => setOpen((value) => !value)} />
      <Section section={section} />
    </>
  );
}

function SettingsOverview({ group }: { group: (typeof SETTING_GROUPS)[number] }) {
  return (
    <nav aria-label={`${group.label}項目`} className="grid gap-3 md:grid-cols-2">
      {group.ids.map((id) => (
        <Link key={id} href={`/settings/?s=${id}`} className="flex min-h-11 flex-col justify-center rounded-[var(--radius-card)] border border-border bg-surface px-4 py-3 hover:border-primary/50">
          <span className="text-sm font-medium text-fg">{settingMeta(id).label}</span>
          <span className="mt-1 text-[13px] text-muted">{settingMeta(id).description}</span>
        </Link>
      ))}
      {group.trailing.length > 0 && (
        <>
          <div role="separator" className="border-t border-border md:col-span-2" />
          {group.trailing.map((id) => (
            <Link key={id} href={`/settings/?s=${id}`} className="flex min-h-11 flex-col justify-center rounded-[var(--radius-card)] border border-border bg-surface px-4 py-3 hover:border-primary/50">
              <span className="text-sm font-medium text-fg">{settingMeta(id).label}</span>
              <span className="mt-1 text-[13px] text-muted">{settingMeta(id).description}</span>
            </Link>
          ))}
        </>
      )}
    </nav>
  );
}

function SettingsNav({ group, section, open, onToggle }: { group: (typeof SETTING_GROUPS)[number]; section: string; open: boolean; onToggle: () => void }) {
  const ids = settingGroupIds(group);
  return (
    <>
      <nav className="mb-5 hidden min-w-0 md:block" aria-label="設定分組">
        <Link href={settingOverviewHref(group.key)} className="mb-3 inline-flex min-h-11 items-center text-sm text-fg/80 hover:text-fg">
          ← {group.label}
        </Link>
        <div className="flex flex-wrap gap-2">
          {group.ids.map((id) => (
            <Link key={id} href={`/settings/?s=${id}`} aria-current={id === section ? "page" : undefined} className={cn("inline-flex h-11 items-center rounded-full border px-3 text-sm", id === section ? "border-primary bg-primary-soft font-medium text-primary" : "border-border bg-surface text-fg")}>
              {settingMeta(id).label}
            </Link>
          ))}
        </div>
        {group.trailing.length > 0 && (
          <>
            <div role="separator" className="my-3 border-t border-border" />
            <div className="flex flex-wrap gap-2">
              {group.trailing.map((id) => (
                <Link key={id} href={`/settings/?s=${id}`} aria-current={id === section ? "page" : undefined} className={cn("inline-flex h-11 items-center rounded-full border px-3 text-sm", id === section ? "border-primary bg-primary-soft font-medium text-primary" : "border-border bg-surface text-fg")}>
                  {settingMeta(id).label}
                </Link>
              ))}
            </div>
          </>
        )}
      </nav>
      <div className="relative mb-5 md:hidden">
        <Link href={settingOverviewHref(group.key)} className="mb-2 inline-flex min-h-11 items-center text-sm text-fg/80 hover:text-fg">
          ← {group.label}
        </Link>
        <button type="button" aria-expanded={open} aria-haspopup="listbox" onClick={onToggle} className="flex h-11 w-full items-center justify-between rounded-lg border border-border bg-surface px-3 text-sm">
          <span>目前：{settingMeta(section).label}</span>
          <span aria-hidden>▾</span>
        </button>
        {open && (
          <div role="listbox" aria-label="設定分頁" className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-border bg-surface p-2 shadow-lg">
            <Link href={settingOverviewHref(group.key)} className="flex h-11 items-center rounded-lg px-2 text-sm text-fg/80">
              ← {group.label}
            </Link>
            {ids.map((id, index) => (
              <div key={id}>
                {group.trailing.length > 0 && index === group.ids.length && <div role="separator" className="my-1 border-t border-border" />}
                <Link href={`/settings/?s=${id}`} aria-current={id === section ? "true" : undefined} className={cn("flex h-11 items-center rounded-lg px-2 text-sm", id === section && "font-medium text-primary")}>
                  {settingMeta(id).label}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Section({ section }: { section: string }) {
  const canEdit = useCanEdit();
  switch (section) {
    case "account":
      return <Account />;
    case "roasters":
      return <Roasters />;
    case "suppliers":
      return <Master col="suppliers" op="supplier.save" title="供應商" head={["代碼", "名稱", "聯絡人", "電話", "國家"]} row={(x) => [x.code, x.name, x.contact ?? "—", x.phone ?? "—", x.country ?? "—"]} fields={(x) => [{ name: "name", label: "名稱", required: true, defaultValue: s(x?.name) }, { name: "contact", label: "聯絡人", defaultValue: s(x?.contact) }, { name: "phone", label: "電話", defaultValue: s(x?.phone) }, { name: "email", label: "Email", defaultValue: s(x?.email) }, { name: "country", label: "國家", defaultValue: s(x?.country) }, { name: "note", label: "備註", type: "textarea", defaultValue: s(x?.note) }]} />;
    case "equipment":
      return <Master col="equipment" op="equipment.save" title="沖煮器材" desc="研磨機、濾杯、濾紙等主檔" head={["類型", "名稱", "品牌", "型號"]} row={(x) => [EQUIPMENT_TYPE[x.type], x.name, x.brand ?? "—", x.model ?? "—"]} fields={(x) => [{ name: "type", label: "類型", type: "select", options: Object.entries(EQUIPMENT_TYPE).map(([value, label]) => ({ value, label })), defaultValue: s(x?.type) }, { name: "name", label: "名稱", required: true, defaultValue: s(x?.name) }, { name: "brand", label: "品牌", defaultValue: s(x?.brand) }, { name: "model", label: "型號", defaultValue: s(x?.model) }, { name: "note", label: "備註", type: "textarea", defaultValue: s(x?.note) }]} />;
    case "materials":
      return <Master col="materials" op="material.save" title="包材品項" desc="入庫請至庫存中心 → 包材" extra={<LinkButton href="/inventory/?kind=MATERIAL" size="sm" variant="ghost">包材庫存</LinkButton>} head={["代碼", "名稱", "類別", "規格"]} row={(x) => [x.code, x.name, MATERIAL_CATEGORY[x.category], x.spec ?? "—"]} fields={(x) => [{ name: "name", label: "名稱", required: true, defaultValue: s(x?.name) }, { name: "category", label: "類別", type: "select", options: Object.entries(MATERIAL_CATEGORY).map(([value, label]) => ({ value, label })), defaultValue: s(x?.category) }, { name: "spec", label: "規格", defaultValue: s(x?.spec) }, { name: "note", label: "備註", type: "textarea", defaultValue: s(x?.note) }]} />;
    case "locations":
      return <Master col="locations" op="location.save" title="儲位" head={["代碼", "名稱", "備註"]} row={(x) => [x.code, x.name, x.note ?? "—"]} fields={(x) => [{ name: "name", label: "名稱", required: true, defaultValue: s(x?.name) }, { name: "note", label: "備註", defaultValue: s(x?.note) }]} />;
    case "templates":
      return <Templates />;
    case "notify":
      return canEdit ? <NotifySettings /> : <Notice>你的角色只能查看。</Notice>;
    case "defaults":
      return <Defaults />;
    case "brand":
      return <Brand />;
    case "payment":
      return <PaymentInfoCard />;
    case "replies":
      return <ReplyTemplatesCard />;
    case "data":
      return <DataExport />;
    case "admins":
      return <Admins />;
    case "api":
      return <ApiKeys />;
    case "audit":
      return <Audit />;
  }
  return null;
}

function Master({ col, op, title, desc, head, row, fields, extra }: { col: string; op: string; title: string; desc?: string; head: string[]; row: (x: Row) => React.ReactNode[]; fields: (x?: Row) => DialogField[]; extra?: React.ReactNode }) {
  const d = useCol(col, [], "createdAt", false);
  const canEdit = useCanEdit();
  return (
    <Card>
      <CardHeader title={title} description={desc} action={canEdit ? <>{extra}<ActionDialog label="＋ 新增" size="sm" title={`新增${title}`} fields={fields()} action={opAction(op)} /></> : extra} />
      <SimpleTable head={[...head, ""]} rows={d.data.map((x) => [...row(x), canEdit ? <span key="e" className="flex gap-1"><ActionDialog label="編輯" size="sm" variant="ghost" title={`編輯${title}`} payload={{ id: x.id }} fields={fields(x)} action={opAction(op)} /><DeleteButton what={title} name={String(x.name ?? "")} col={col} id={x.id} /></span> : "—"])} empty={d.loading ? "載入中…" : "尚無資料"} />
    </Card>
  );
}

function Account() {
  return (
    <div className="grid gap-6">
      <GoogleLink />
      <PasswordCard />
    </div>
  );
}

/** 綁定 Google：同一個帳號（同一 uid、同樣的管理員權限）可用密碼或 Google 登入 */
function GoogleLink() {
  const { user } = useAuth();
  const canEdit = useCanEdit();
  const [providers, setProviders] = useState<string[]>(() => user?.providerData.map((p) => p.providerId) ?? []);
  const [busy, setBusy] = useState(false);
  const google = user?.providerData.find((p) => p.providerId === GoogleAuthProvider.PROVIDER_ID);
  const linked = providers.includes(GoogleAuthProvider.PROVIDER_ID);
  const hasPassword = providers.includes("password");
  const refresh = () => setProviders(user?.providerData.map((p) => p.providerId) ?? []);
  const link = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await linkWithPopup(user, googleProvider());
      await user.reload();
      refresh();
      toast("已綁定 Google 帳號，之後可直接用 Google 登入");
    } catch (e) {
      const m = googleErrorMessage(e);
      if (m) toast(m, "error");
    } finally {
      setBusy(false);
    }
  };
  const doUnlink = async () => {
    if (!user || !confirm("解除綁定後將無法再用此 Google 帳號登入，確定嗎？")) return;
    setBusy(true);
    try {
      await unlink(user, GoogleAuthProvider.PROVIDER_ID);
      await user.reload();
      refresh();
      toast("已解除 Google 綁定");
    } catch (e) {
      toast(googleErrorMessage(e) ?? "解除綁定失敗", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader title="Google 帳號" description="綁定後可在登入頁按「使用 Google 登入」，權限與目前帳號相同；未綁定的 Google 帳號無法進入後台。" action={linked ? <Badge tone="sage">已綁定</Badge> : <Badge>未綁定</Badge>} />
      <CardBody className="flex flex-wrap items-center gap-3 text-sm">
        {!canEdit ? (
          <span className="text-muted">你的角色只能查看。</span>
        ) : linked ? (
          <>
            <span>{google?.email ?? "已綁定 Google"}</span>
            {hasPassword ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={doUnlink}>
                解除綁定
              </Button>
            ) : (
              <span className="text-xs text-muted">（此帳號沒有設定密碼，為避免無法登入，不能解除綁定）</span>
            )}
          </>
        ) : (
          <Button disabled={busy} onClick={link}>
            {busy ? "處理中…" : "綁定 Google 帳號"}
          </Button>
        )}
      </CardBody>
    </Card>
  );
}

function PasswordCard() {
  const { user, admin } = useAuth();
  const canEdit = useCanEdit();
  return (
    <Card>
      <CardHeader title="個人帳號" description={`${user?.email}・角色：${adminRoleLabel(admin?.role)}`} />
      <CardBody>
        <form
          className="grid max-w-md gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!canEdit) return;
            const fd = new FormData(e.currentTarget);
            const cur = String(fd.get("current"));
            const next = String(fd.get("next"));
            if (next.length < 6) return toast("新密碼至少 6 個字元", "error");
            try {
              await reauthenticateWithCredential(user!, EmailAuthProvider.credential(user!.email!, cur));
              await updatePassword(user!, next);
              toast("密碼已更新");
              (e.target as HTMLFormElement).reset();
            } catch {
              toast("目前密碼不正確或需要重新登入", "error");
            }
          }}
        >
          <label className="text-xs text-muted">目前密碼<input name="current" type="password" required autoComplete="current-password" className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
          <label className="text-xs text-muted">新密碼（至少 6 字元）<input name="next" type="password" required autoComplete="new-password" className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
          {canEdit ? <Button type="submit" className="w-fit">變更密碼</Button> : <p className="text-sm text-muted">你的角色只能查看。</p>}
        </form>
      </CardBody>
    </Card>
  );
}

function Roasters() {
  const canEdit = useCanEdit();
  const r = useCol("roasters", [], "name", false);
  const f = (x?: Row): DialogField[] => [
    { name: "name", label: "名稱", required: true, defaultValue: s(x?.name) },
    { name: "brand", label: "品牌", required: true, defaultValue: s(x?.brand ?? "Olomo") },
    { name: "model", label: "型號", required: true, defaultValue: s(x?.model) },
    { name: "maxCapacityG", label: "最大容量（g）", type: "number", defaultValue: s(x?.maxCapacityG) },
    { name: "tempChannels", label: "可用溫度通道（以逗號分隔，例：BT,ET）", defaultValue: (x?.tempChannels as string[])?.join(",") ?? "BT,ET" },
    { name: "heatControl", label: "火力設定方式", defaultValue: s(x?.heatControl) },
    { name: "airflowControl", label: "風門設定方式", defaultValue: s(x?.airflowControl) },
    { name: "drumSpeedControl", label: "轉速設定方式", defaultValue: s(x?.drumSpeedControl) },
    { name: "sensorNote", label: "感測器設定", type: "textarea", defaultValue: s(x?.sensorNote) },
    { name: "note", label: "備註", type: "textarea", defaultValue: s(x?.note) },
  ];
  return (
    <Card>
      <CardHeader title="烘豆機" description="支援 Olomo，但不綁定機型；未提供的通道在烘焙表單中為選填" action={canEdit ? <ActionDialog label="＋ 新增烘豆機" size="sm" title="新增烘豆機" fields={f()} action={opAction("roaster.save")} /> : undefined} />
      <SimpleTable head={["名稱", "品牌／型號", "容量", "溫度通道", "火力／風門／轉速", ""]} rows={r.data.map((x) => [x.name, `${x.brand} ${x.model}`, x.maxCapacityG ? `${fmtNum(x.maxCapacityG, 0)} g` : "—", (x.tempChannels ?? []).join("、") || "—", [x.heatControl, x.airflowControl, x.drumSpeedControl].map((y) => y ?? "—").join("／"), canEdit ? <span key="e" className="flex gap-1"><ActionDialog label="編輯" size="sm" variant="ghost" title="編輯烘豆機" payload={{ id: x.id }} fields={f(x)} action={opAction("roaster.save")} /><DeleteButton what="烘豆機" name={x.name} col="roasters" id={x.id} /></span> : "—"])} />
    </Card>
  );
}

function Templates() {
  const canEdit = useCanEdit();
  const t = useCol("cuppingTemplates", [], "createdAt", false);
  const sessions = useCol("cuppingSessions");
  return (
    <Card>
      <CardHeader
        title="杯測評分模板"
        description="自訂評分系統，明確標示非 SCA 官方標準。已使用的模板請勿變更評分項目，請建立新模板。"
        action={canEdit ? <ActionDialog label="＋ 新增模板" size="sm" title="新增評分模板" fields={[{ name: "name", label: "名稱", required: true }, { name: "description", label: "說明", defaultValue: "ATA Coffee 自訂評分（非 SCA 官方）" }, { name: "scaleMin", label: "最低分", type: "number", defaultValue: "0" }, { name: "scaleMax", label: "最高分", type: "number", defaultValue: "10" }, { name: "step", label: "間距", type: "number", defaultValue: "0.25" }, { name: "attributes", label: "評分項目（每行 代碼:名稱）", type: "textarea", required: true, defaultValue: "fragrance:乾香\naroma:濕香\nacidity:酸質\nsweetness:甜感\nbody:醇厚度\nbalance:平衡\naftertaste:尾韻\noverall:整體評價" }, { name: "isDefault", label: "設為預設", type: "select", options: [{ value: "false", label: "否" }, { value: "true", label: "是" }] }]} action={opAction("template.create")} /> : undefined}
      />
      <SimpleTable head={["名稱", "分數範圍", "評分項目", "使用次數", ""]} rows={t.data.map((x) => [x.name, `${x.scaleMin}–${x.scaleMax}（間距 ${x.step}）`, (x.attributes as Row[]).map((a) => a.label).join("、"), sessions.data.filter((q) => q.templateId === x.id).length, canEdit ? <span key="d" className="flex items-center gap-1">
            {x.isDefault && <Badge tone="primary">預設</Badge>}
            <ActionDialog label="編輯" size="sm" variant="ghost" title="編輯評分模板" description="評分項目不能修改（避免舊杯測分數失真）；改名後杯測紀錄會一起更新。" payload={{ id: x.id }} fields={[{ name: "name", label: "名稱", required: true, defaultValue: x.name }, { name: "description", label: "說明", defaultValue: x.description ?? "" }, { name: "isDefault", label: "設為預設", type: "select", defaultValue: String(!!x.isDefault), options: [{ value: "false", label: "否" }, { value: "true", label: "是" }] }]} action={opAction("template.update")} />
            {!x.isDefault && <DeleteButton what="評分模板" name={x.name} col="cuppingTemplates" id={x.id} />}
          </span> : <span key="d">{x.isDefault ? <Badge tone="primary">預設</Badge> : "—"}</span>])} />
    </Card>
  );
}

function Defaults() {
  const canEdit = useCanEdit();
  const tax = useDocument("settings", "tax");
  const order = useDocument("settings", "order");
  const inv = useDocument("settings", "inventory");
  if (tax.loading || order.loading || inv.loading) return <p className="text-sm text-muted">載入中…</p>;
  return (
    <EntityForm
      readOnly={!canEdit}
      submitLabel="儲存預設值"
      defaultValues={{ taxMode: tax.data?.mode ?? "INCLUSIVE", taxRate: tax.data?.rate ?? "0.05", requirePaymentBeforeShip: String(order.data?.requirePaymentBeforeShip ?? true), lowGreenG: String(inv.data?.lowGreenG ?? 3000), lowRoastedG: String(inv.data?.lowRoastedG ?? 500), lowFinishedPcs: String(inv.data?.lowFinishedPcs ?? 5), expiryWarnDays: String(inv.data?.expiryWarnDays ?? 14) }}
      sections={[{ key: "a", title: "稅務與訂單", description: "變更只影響之後建立的訂單；歷史訂單保留當時的稅務設定快照。本系統非正式稅務申報系統。" }, { key: "b", title: "庫存預警" }]}
      fields={[
        { name: "taxMode", label: "稅務處理方式", type: "select", required: true, options: [{ value: "INCLUSIVE", label: "售價含稅（內含）" }, { value: "EXCLUSIVE", label: "售價未稅（外加）" }, { value: "NONE", label: "不計稅" }], section: "a" },
        { name: "taxRate", label: "營業稅率（小數）", type: "number", hint: "5% 請填 0.05", section: "a" },
        { name: "requirePaymentBeforeShip", label: "出貨前必須確認入帳", type: "select", required: true, options: [{ value: "true", label: "是" }, { value: "false", label: "否（允許貨到付款等）" }], section: "a" },
        { name: "lowGreenG", label: "生豆預警（每品項）", type: "number", unit: "g", section: "b" },
        { name: "lowRoastedG", label: "熟豆預警（每品項）", type: "number", unit: "g", section: "b" },
        { name: "lowFinishedPcs", label: "成品預警（每品項）", type: "number", unit: "件", section: "b" },
        { name: "expiryWarnDays", label: "有效日期提醒（天內）", type: "number", unit: "天", section: "b" },
      ]}
      action={opAction("settings.save")}
    />
  );
}

function BrandImg({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    getBlob(ref(fb().storage, path)).then((b) => setUrl(URL.createObjectURL(b))).catch(() => setUrl(null));
  }, [path]);
  return url ? <img src={url} alt={alt} className="h-12 w-12 rounded object-contain" /> : <span className="text-xs text-muted">—</span>;
}

function Brand() {
  const canEdit = useCanEdit();
  const assets = useCol("brandAssets", [], "createdAt");
  const [pending, setPending] = useState(false);
  return (
    <div className="grid gap-6">
      <Notice tone="warning">ATA Coffee 正式 Logo 與 Ati／Ato 吉祥物尚未上傳。系統目前使用清楚標示的佔位圖，不代表官方設計。</Notice>
      <Card>
        <CardHeader title="目前佔位" />
        <CardBody className="grid max-w-md grid-cols-3 gap-4">
          <div className="flex aspect-square items-center justify-center rounded-xl border border-dashed border-accent text-xs text-muted">Logo 佔位</div>
          <MascotPlaceholder name="Ati" />
          <MascotPlaceholder name="Ato" />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="上傳品牌素材" description="檔案類型與大小由 Storage 安全規則在伺服器端驗證；只有勾選「正式官方素材」的檔案會被視為官方版本" />
        <CardBody>
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!canEdit) return;
              const form = e.currentTarget;
              const fd = new FormData(form);
              const f = fd.get("file") as File;
              const ext = f?.name.toLowerCase().split(".").pop() ?? "";
              if (!f || !["jpg", "jpeg", "png", "webp"].includes(ext)) return toast("請選擇 JPG／PNG／WebP 圖片", "error");
              if (f.size > 5 * 1024 * 1024) return toast("檔案過大（上限 5MB）", "error");
              setPending(true);
              try {
                const path = `brand/${crypto.randomUUID()}.${ext}`;
                await uploadBytes(ref(fb().storage, path), f, { contentType: f.type });
                const r = await callOp("brand.register", { kind: fd.get("kind"), name: String(fd.get("name") || f.name), storagePath: path, isOfficial: fd.get("isOfficial") === "on" });
                if (!r.ok) throw new Error(r.error);
                toast("已上傳");
                form.reset();
              } catch (err) {
                toast((err as Error).message || "上傳失敗", "error");
              } finally {
                setPending(false);
              }
            }}
          >
            <label className="text-xs text-muted">類型<select name="kind" className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-2 text-sm text-fg"><option value="LOGO">Logo</option><option value="MASCOT_ATI">吉祥物 Ati</option><option value="MASCOT_ATO">吉祥物 Ato</option><option value="PACKAGING">包裝設計</option><option value="OTHER">其他</option></select></label>
            <label className="text-xs text-muted">名稱<input name="name" className="mt-1 h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" /></label>
            <label className="text-xs text-muted">圖片（5MB 內）<ZhFileInput name="file" accept=".jpg,.jpeg,.png,.webp" required disabled={!canEdit} className="mt-1" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isOfficial" className="accent-[var(--primary)]" /> 這是 ATA 正式官方素材</label>
            {canEdit ? <Button type="submit" disabled={pending}>{pending ? "上傳中…" : "上傳"}</Button> : <p className="text-sm text-muted">你的角色只能查看。</p>}
          </form>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="素材庫" />
        <SimpleTable head={["預覽", "類型", "名稱", "官方", "上傳時間"]} rows={assets.data.map((a) => [<BrandImg key="i" path={a.storagePath} alt={a.name} />, ({ LOGO: "Logo", MASCOT_ATI: "Ati", MASCOT_ATO: "Ato", PACKAGING: "包裝", OTHER: "其他" } as Record<string, string>)[a.kind], a.name, a.isOfficial ? <Badge key="o" tone="sage">官方</Badge> : <Badge key="o">非官方／暫用</Badge>, fmtDateTime(a.createdAt)])} empty="尚未上傳" />
      </Card>
    </div>
  );
}

const EXPORTS: Array<[string, string]> = [
  ["coffees", "咖啡豆主檔"],
  ["greenLots", "生豆採購批次"],
  ["roastBatches", "烘焙批次"],
  ["cuppingSessions", "杯測紀錄"],
  ["brewSessions", "手沖紀錄"],
  ["invTxs", "庫存帳本"],
  ["invLots", "庫存批次餘額"],
  ["orders", "訂單"],
  ["orderItems", "訂單明細"],
  ["variants", "商品品項"],
  ["customers", "顧客（含個資，請妥善保管）"],
];
function DataExport() {
  const { admin } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (admin?.role === "VIEWER") return <p className="text-sm">{EXPORT_DENIED}</p>;
  const run = async (id: string, op: string, input: unknown, done?: string) => {
    setBusy(id);
    setError(null);
    const r = await downloadFromOp(op, input);
    setBusy(null);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    if (done) toast(done);
  };
  const btn = "h-11 min-h-11 w-full sm:h-8 sm:min-h-0 sm:w-auto";
  return (
    <div className="grid gap-6">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Card>
        <CardHeader title="資料匯出（CSV，Excel 可直接開啟）" />
        <CardBody className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {EXPORTS.map(([k, l]) => (
            <Button key={k} variant="outline" size="sm" className={btn} disabled={busy != null} onClick={() => void run(k, "export.collection", { key: k })}>
              {busy === k ? "產生中…" : `⬇ ${l}`}
            </Button>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="完整備份" description="下載所有資料的完整備份檔，平常請另外保留雲端排程備份。" />
        <CardBody>
          <Button className={btn} disabled={busy != null} onClick={() => void run("all", "export.backup", {}, "備份檔已下載")}>
            {busy === "all" ? "產生中…" : "下載完整備份"}
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}

const ADMIN_ROLE_OPTIONS = ADMIN_ROLE_ORDER.map((value) => ({ value, label: adminRoleLabel(value) }));
const ADMIN_ROLE_HINT = "員工＝可改訂單、不可改人員；唯讀＝只能看；系統管理員＝全部權限含管理人員";

function Admins() {
  const { user, admin } = useAuth();
  const canManage = admin?.role === "ADMIN";
  const a = useCol("admins", [], "createdAt", false);
  const adminCount = a.data.filter((r) => r.role === "ADMIN").length;
  return (
    <div className="grid gap-6">
      {!canManage && <Notice>你的角色無法變更管理員名單，請洽系統管理員</Notice>}
      <Card>
        <CardHeader
          title="管理員名單"
          description={canManage ? "不可刪除或降級最後一位系統管理員，也不可刪除自己的帳號" : "僅供檢視"}
          action={
            canManage ? (
              <ActionDialog
                label="＋ 新增管理員"
                size="sm"
                title="新增管理員"
                fields={[
                  { name: "email", label: "Email", required: true },
                  { name: "name", label: "名稱", required: true },
                  { name: "password", label: "密碼（至少 6 字元）", type: "password", required: true },
                  { name: "role", label: "角色", type: "select", options: ADMIN_ROLE_OPTIONS, defaultValue: "STAFF", hint: ADMIN_ROLE_HINT, warnWhen: { field: "role", equals: "ADMIN", text: "⚠ 此角色可新增或刪除管理員" } },
                ]}
                action={opAction("admin.add")}
              />
            ) : undefined
          }
        />
        <AdminRoster rows={a.data} canManage={canManage} adminCount={adminCount} selfId={user?.uid} loading={a.loading} />
      </Card>
    </div>
  );
}

function adminActions(x: Row, canManage: boolean, adminCount: number, selfId?: string) {
  if (!canManage) return <span className="text-muted">—</span>;
  return (
    <span className="flex flex-wrap justify-end gap-1">
      <ActionDialog
        label="編輯"
        size="sm"
        variant="ghost"
        title={`編輯管理員「${s(x.name)}」`}
        payload={{ id: x.id }}
        fields={[
          { name: "name", label: "名稱", required: true, defaultValue: s(x.name) },
          {
            name: "role",
            label: "角色",
            type: "select",
            options: x.role === "ADMIN" && adminCount <= 1 ? [{ value: "ADMIN", label: adminRoleLabel("ADMIN") }] : ADMIN_ROLE_OPTIONS,
            defaultValue: s(x.role),
            disabled: x.role === "ADMIN" && adminCount <= 1,
            hint: x.role === "ADMIN" && adminCount <= 1 ? "這是最後一位系統管理員，不能改成其他角色" : ADMIN_ROLE_HINT,
            warnWhen: { field: "role", equals: "ADMIN", text: "⚠ 此角色可新增或刪除管理員" },
          },
          { name: "password", label: "重設密碼（留空表示不變更，至少 6 字元）", type: "password" },
        ]}
        action={opAction("admin.update")}
      />
      {x.id !== selfId && <DeleteButton what="管理員" name={String(x.name ?? "")} id={x.id} op="admin.delete" description="對方將立即無法登入，無法復原" />}
    </span>
  );
}

function AdminRoster({ rows, canManage, adminCount, selfId, loading }: { rows: Row[]; canManage: boolean; adminCount: number; selfId?: string; loading: boolean }) {
  if (!rows.length) return <p className="px-5 py-6 text-sm text-muted">{loading ? "載入中…" : "尚無資料"}</p>;
  return (
    <>
      <ul className="divide-y divide-border md:hidden">
        {rows.map((x) => (
          <li key={x.id} className="flex items-start justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <div className="font-medium">{s(x.name)}</div>
              <div className="break-words text-sm">{s(x.email)}</div>
              <div className="text-xs text-muted">{adminRoleLabel(s(x.role))}</div>
            </div>
            <div className="shrink-0">{adminActions(x, canManage, adminCount, selfId)}</div>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <SimpleTable
          head={["名稱", "Email", "角色", "加入時間", ""]}
          wrap={[1]}
          rows={rows.map((x) => [s(x.name), <span key="m" className="break-words">{s(x.email)}</span>, adminRoleLabel(s(x.role)), fmtDateTime(x.createdAt), adminActions(x, canManage, adminCount, selfId)])}
        />
      </div>
    </>
  );
}

function ApiKeys() {
  const canEdit = useCanEdit();
  const k = useCol("apiKeys", [], "createdAt");
  return (
    <div className="grid gap-6">
      <Notice>未來官網應由「官網後端伺服器」以 API 金鑰呼叫 Cloud Function storefront（POST /orders、GET /products）。金鑰只能放在伺服器環境變數，不可放入瀏覽器。官網無法直接修改庫存，訂單一律經由同一套訂單邏輯。</Notice>
      <Card>
        <CardHeader title="API 金鑰" action={canEdit ? <ActionDialog label="＋ 建立金鑰" size="sm" title="建立 API 金鑰" description="金鑰只會顯示一次，資料庫僅保存雜湊值。" fields={[{ name: "name", label: "用途名稱", required: true, defaultValue: "官網" }]} action={opAction("apikey.create")} /> : undefined} />
        <SimpleTable head={["名稱", "前綴", "權限", "建立", "最後使用", "狀態", ""]} rows={k.data.map((x) => [x.name, <code key="p">{x.prefix}…</code>, (x.scopes ?? []).join(", "), fmtDateTime(x.createdAt), fmtDateTime(x.lastUsedAt), x.revokedAt ? <Badge key="r">已撤銷</Badge> : <Badge key="r" tone="sage">有效</Badge>, !canEdit || x.revokedAt ? "—" : <ActionDialog key="x" label="撤銷" size="sm" variant="ghost" title="撤銷此金鑰？" payload={{ id: x.id }} action={opAction("apikey.revoke")} />])} empty="尚未建立" />
      </Card>
    </div>
  );
}

function Audit() {
  const logs = useCol("auditLogs", [], "createdAt");
  return (
    <DataTable
      pageSize={50}
      columns={[
        { key: "time", label: "時間", sortable: true },
        { key: "actor", label: "操作者" },
        { key: "action", label: "動作" },
        { key: "entity", label: "對象", hideOnMobile: true },
        { key: "summary", label: "摘要" },
      ]}
      filters={[{ key: "entity", label: "對象類型", options: [...new Set(logs.data.map((l) => l.entityType as string))].map((v) => ({ value: v, label: auditEntityLabel(v) || v })) }]}
      rows={logs.data.map((l) => {
        const action = String(l.action ?? "");
        const entity = String(l.entityType ?? "");
        const summary = displayAuditSummary(l.summary);
        return { id: l.id, search: [action, auditActionLabel(action), entity, auditEntityLabel(entity), l.summary, summary, l.actorName].join(" "), filters: { entity: l.entityType }, sort: { time: l.createdAt }, cells: { time: fmtDateTime(l.createdAt), actor: l.actorName ?? "系統", action: auditActionLabel(action) || action, entity: auditEntityLabel(entity) || entity, summary } };
      })}
    />
  );
}

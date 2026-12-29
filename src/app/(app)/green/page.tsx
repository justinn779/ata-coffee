"use client";

import { D, fmtGrams, fmtMoney, fmtMoney2, fmtPct } from "@/lib/decimal";
import { fmtDbDate } from "@/lib/time";
import { useCol } from "@/lib/data";
import { Guard } from "@/lib/page";
import { DataTable } from "@/components/data-table";
import { PageLinks } from "@/components/page-links";
import { A, Badge, Card, CardHeader, LinkButton, PageHeader, SimpleTable } from "@/components/ui";

export default function GreenPage() {
  const g = useCol("greenLots", [], "receivedAt");
  const lots = useCol("invLots", [["kind", "GREEN"]]);
  const coffees = useCol("coffees", [], "code", false);
  const remain = (id: string) => lots.data.find((l) => l.id === id)?.onHand;
  const purchased = new Set(g.data.map((x) => x.coffeeId));
  const unused = coffees.data.filter((c) => !purchased.has(c.id));
  return (
    <>
      <PageHeader title="生豆進貨" description="每個採購批次固定其入庫成本，並透過庫存帳本追蹤每一筆領料。新豆子可直接在進貨時建立。" actions={<LinkButton href="/green/new/">＋ 新增生豆進貨</LinkButton>} />
      <PageLinks links={[{ href: "/settings/?s=suppliers", label: "供應商" }]} />
      <Guard loading={g.loading || coffees.loading} error={g.error ?? coffees.error}>
        {() => (
          <div className="grid gap-6">
            <DataTable
              columns={[
                { key: "lot", label: "批次編號", sortable: true },
                { key: "coffee", label: "咖啡豆" },
                { key: "date", label: "採購日", sortable: true, hideOnMobile: true },
                { key: "received", label: "入庫量", align: "right" },
                { key: "remain", label: "剩餘", align: "right", sortable: true },
                { key: "cost", label: "每克成本", align: "right", sortable: true },
                { key: "total", label: "採購總額", align: "right", hideOnMobile: true },
                { key: "moisture", label: "含水率", align: "right", hideOnMobile: true },
                { key: "actions", label: "操作", wrap: true },
              ]}
              filters={[{ key: "supplier", label: "供應商", options: [...new Map(g.data.filter((x) => x.supplierId).map((x) => [x.supplierId, x.supplierName])).entries()].map(([value, label]) => ({ value, label })) }]}
              rows={g.data.map((x) => ({
                id: x.id,
                href: `/inventory/lot/?id=${x.invLotId}`,
                search: [x.lotCode, x.coffeeName, x.purchaseNo, x.supplierName, x.invoiceNo].join(" "),
                filters: { supplier: x.supplierId ?? "" },
                sort: { lot: x.lotCode, date: x.purchaseDate, remain: Number(remain(x.invLotId) ?? 0), cost: Number(x.costPerG) },
                cells: {
                  lot: x.lotCode,
                  coffee: (
                    <A href={`/inventory/lot/?id=${x.invLotId}`}>{x.coffeeName}</A>
                  ),
                  date: fmtDbDate(x.purchaseDate),
                  received: fmtGrams(x.receivedWeightG),
                  remain: fmtGrams(remain(x.invLotId)),
                  cost: fmtMoney2(x.costPerG),
                  total: fmtMoney(D(x.purchasedWeightG).div(1000).mul(x.unitPricePerKg).add(x.shippingCost).add(x.otherCost)),
                  moisture: fmtPct(x.moisturePercent),
                  actions: (
                    <span className="flex flex-wrap gap-2">
                      <LinkButton size="sm" variant="outline" href={`/green/new/?copy=${x.id}`}>
                        複製
                      </LinkButton>
                      <LinkButton size="sm" variant="secondary" href={`/green/new/?restock=${x.id}`}>
                        加貨
                      </LinkButton>
                    </span>
                  ),
                },
              }))}
            />
            {unused.length > 0 && (
              <Card>
                <CardHeader title="尚未進貨的豆子" description="這些豆子還沒有生豆進貨紀錄，仍可查看與編輯。" />
                <SimpleTable
                  head={["豆子", "產地", "狀態", ""]}
                  rows={unused.map((c) => [
                    <A key="n" href={`/green/coffee/?id=${c.id}`}>
                      {c.nameZh} <span className="text-xs text-muted">{c.code}</span>
                    </A>,
                    [c.country, c.region].filter(Boolean).join("・") || "—",
                    c.archivedAt ? <Badge key="a">封存</Badge> : "使用中",
                    <span key="e" className="flex flex-wrap gap-2">
                      <LinkButton size="sm" variant="outline" href={`/green/coffee/?id=${c.id}`}>
                        查看
                      </LinkButton>
                      <LinkButton size="sm" href={`/green/new/?coffee=${c.id}`}>
                        進貨
                      </LinkButton>
                    </span>,
                  ])}
                />
              </Card>
            )}
          </div>
        )}
      </Guard>
    </>
  );
}

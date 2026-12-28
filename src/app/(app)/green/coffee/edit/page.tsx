"use client";

import { useDocument } from "@/lib/data";
import { Guard, useNext, useQS } from "@/lib/page";
import { Notice, PageHeader } from "@/components/ui";
import { CoffeeForm } from "../../../coffees/coffee-form";

export default function EditGreenCoffeePage() {
  const id = useQS("id");
  const next = useNext();
  const c = useDocument("coffees", id);
  return (
    <Guard loading={c.loading} error={c.error} missing={!c.data}>
      {() => (
        <>
          <PageHeader title={`修改豆子資料：${c.data!.nameZh}`} back={{ href: next ?? `/green/coffee/?id=${id}`, label: c.data!.nameZh }} />
          <div className="mb-4">
            <Notice>修改豆子資料會套用到同一支豆子的所有批次。</Notice>
          </div>
          <CoffeeForm initial={c.data!} />
        </>
      )}
    </Guard>
  );
}

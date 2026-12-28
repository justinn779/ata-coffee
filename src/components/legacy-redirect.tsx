"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCol } from "@/lib/data";

/** 舊咖啡豆網址轉到生豆進貨；有生豆紀錄時轉到對應批次明細 */
export function CoffeesRedirect({ mode }: { mode: "list" | "new" | "view" | "edit" }) {
  const router = useRouter();
  const sp = useSearchParams();
  const id = sp.get("id");
  const greens = useCol(mode === "view" && id ? "greenLots" : null, id ? [["coffeeId", id]] : [], "receivedAt");
  useEffect(() => {
    if (mode === "list") router.replace("/green/");
    else if (mode === "new") router.replace(`/green/new/?newCoffee=1${sp.get("next") ? `&next=${encodeURIComponent(sp.get("next")!)}` : ""}`);
    else if (mode === "edit" && id) router.replace(`/green/coffee/edit/?id=${id}${sp.get("next") ? `&next=${encodeURIComponent(sp.get("next")!)}` : ""}`);
    else if (mode === "view" && id) {
      if (greens.loading) return;
      const lot = [...greens.data].sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)))[0];
      const step = sp.get("step");
      if (lot?.invLotId) router.replace(`/inventory/lot/?id=${lot.invLotId}${step ? `&step=${step}` : ""}`);
      else router.replace(`/green/coffee/?id=${id}${step ? `&step=${step}` : ""}`);
    } else if (mode === "view" || mode === "edit") router.replace("/green/");
  }, [mode, id, greens.loading, greens.data, router, sp]);
  return <p className="py-12 text-center text-sm text-muted">正在前往生豆進貨…</p>;
}

"use client";

import { useMemo } from "react";
import { EntityForm } from "@/components/entity-form";
import { useAuth } from "@/components/auth";
import { opAction } from "@/lib/api";
import { useCol, type Row } from "@/lib/data";
import { instagramKey } from "@/lib/instagram";
import { formDefaults } from "@/lib/page";

const s = (v: unknown) => (v == null ? "" : String(v));

export function CustomerForm({ initial }: { initial?: Row }) {
  const { admin } = useAuth();
  const customers = useCol("customers", [], "name", false);
  const igCustomers = useMemo(
    () => customers.data.map((c) => ({ id: c.id, name: s(c.name), instagram: s(c.instagram), phone: s(c.phone), email: s(c.email), address: s(c.address) })),
    [customers.data],
  );
  const defaults = formDefaults(initial, ["id", "name", "phone", "email", "instagram", "address", "note"]);
  defaults.instagram = instagramKey(s(defaults.instagram)) ?? "";
  const readOnly = admin?.role === "VIEWER";
  return (
    <EntityForm
      readOnly={readOnly}
      submitLabel={initial ? "儲存" : "建立顧客"}
      defaultValues={defaults}
      igMode="customer"
      igCustomers={igCustomers}
      igSelfId={initial?.id}
      fields={[
        { name: "id", label: "", type: "hidden" },
        { name: "name", label: "顧客名稱", required: true },
        { name: "phone", label: "電話" },
        { name: "email", label: "Email", type: "email" },
        {
          name: "instagram",
          label: "Instagram 帳號",
          type: "ig",
          wide: true,
          hint: initial ? "選填，例如 @ata_coffee。會同步更新這位顧客的訂單。" : "選填，例如 @ata_coffee",
        },
        { name: "address", label: "地址", wide: true },
        { name: "note", label: "備註", type: "textarea", wide: true },
      ]}
      action={opAction("customer.save", undefined, (d) => `/customers/view/?id=${d.id}`)}
    />
  );
}

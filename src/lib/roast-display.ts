/** 烘豆列表／明細的豆子名稱：未選豆子時用備註前幾個字，沒有備註則「未指定豆子」 */
export function roastDisplayName(x: Record<string, unknown>) {
  if (x.coffeeId && x.coffeeName) return String(x.coffeeName);
  const note = String(x.note ?? "").trim();
  return note ? note.slice(0, 20) : "未指定豆子";
}

export function isPendingRoast(x: Record<string, unknown>) {
  return x.status === "DRAFT" || !x.coffeeId;
}

export function missingWeightNotes(x: Record<string, unknown>) {
  if (!x.coffeeId) return [];
  const notes: string[] = [];
  if (x.greenWeightG == null || x.greenWeightG === "") notes.push("未記錄投入重量，未扣生豆");
  if (x.roastedWeightG == null || x.roastedWeightG === "") notes.push("未記錄出爐重量，未入熟豆庫存");
  return notes;
}

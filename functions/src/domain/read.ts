import type { Firestore } from "firebase-admin/firestore";

export type Row = Record<string, unknown> & { id: string };

export function plainValue(v: unknown): unknown {
  if (v == null) return v;
  if (typeof v === "object" && v && "toDate" in v && typeof (v as { toDate?: unknown }).toDate === "function") {
    return (v as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(v)) return v.map(plainValue);
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = plainValue(val);
    return out;
  }
  return v;
}

export function plainDoc(id: string, data: Record<string, unknown>): Row {
  return { ...(plainValue(data) as Record<string, unknown>), id };
}

export async function q(db: Firestore, col: string, field: string, from: string, to: string): Promise<Row[]> {
  const s = await db.collection(col).where(field, ">=", from).where(field, "<", to).get();
  return s.docs.map((d) => plainDoc(d.id, d.data()));
}

export async function byIn(db: Firestore, col: string, field: string, ids: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    if (!chunk.length) continue;
    const s = await db.collection(col).where(field, "in", chunk).get();
    out.push(...s.docs.map((d) => plainDoc(d.id, d.data())));
  }
  return out;
}

export async function allDocs(db: Firestore, col: string): Promise<Row[]> {
  const s = await db.collection(col).get();
  return s.docs.map((d) => plainDoc(d.id, d.data()));
}

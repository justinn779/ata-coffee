"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "./ui";

export interface Column {
  key: string;
  label: string;
  align?: "left" | "right";
  sortable?: boolean;
  /** 手機卡片模式下隱藏 */
  hideOnMobile?: boolean;
  /** 手機卡片不要截斷，讓 Email、預計出貨日可以換行 */
  wrap?: boolean;
  /** 表格儲存格不換行，例如批次編號 */
  nowrap?: boolean;
  /** 平板與較窄桌機先隱藏，避免擠壓批次與名稱 */
  hideOnTablet?: boolean;
}
export interface Row {
  id: string;
  href?: string;
  cells: Record<string, ReactNode>;
  sort?: Record<string, string | number | null>;
  search: string;
  filters?: Record<string, string>;
  selectLabel?: string;
}
export interface FilterDef {
  key: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  /** 不是等值比對時使用，例如匯款日期的「近 7 天」。 */
  match?: (value: string, selected: string) => boolean;
}

/**
 * 通用資料表：搜尋、篩選、排序、分頁；手機版自動改為卡片列表。
 * 資料由伺服器元件準備（儲存格為已渲染的 ReactNode）。
 */
export function DataTable({ columns, rows, filters = [], pageSize = 20, searchPlaceholder = "搜尋…", empty = "沒有符合條件的資料", emptyIcon, filtersLayout = "inline", selectable = false, selected = [], onSelectedChange, renderMobile, initialFilters }: { columns: Column[]; rows: Row[]; filters?: FilterDef[]; pageSize?: number; searchPlaceholder?: string; empty?: string; emptyIcon?: ReactNode; filtersLayout?: "inline" | "menu"; selectable?: boolean; selected?: string[]; onSelectedChange?: (ids: string[]) => void; renderMobile?: (row: Row) => ReactNode; initialFilters?: Record<string, string> }) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<Record<string, string>>(initialFilters ?? {});
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (needle && !r.search.toLowerCase().includes(needle)) return false;
      return Object.entries(f).every(([k, v]) => {
        if (!v) return true;
        const spec = filters.find((item) => item.key === k);
        const value = r.filters?.[k] ?? "";
        return spec?.match ? spec.match(value, v) : value === v;
      });
    });
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = a.sort?.[sort.key] ?? null;
        const y = b.sort?.[sort.key] ?? null;
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return (x < y ? -1 : 1) * sort.dir;
      });
    }
    return out;
  }, [rows, q, f, sort, filters]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const visible = filtered.slice(cur * pageSize, cur * pageSize + pageSize);

  const toggleSort = (key: string) => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));
  const applied = Object.values(f).filter(Boolean).length;
  const clearFilters = () => {
    setF({});
    setPage(0);
  };
  const toggleRow = (id: string, on: boolean) => onSelectedChange?.(on ? [...selected, id] : selected.filter((item) => item !== id));
  const filterControls = filters.map((fd) => (
    <select
      key={fd.key}
      aria-label={fd.label}
      value={f[fd.key] ?? ""}
      onChange={(e) => {
        setF({ ...f, [fd.key]: e.target.value });
        setPage(0);
      }}
      className="h-11 w-full rounded-lg border border-border bg-bg px-2 text-sm sm:w-auto sm:min-w-36 sm:flex-none"
    >
      <option value="">全部{fd.label}</option>
      {fd.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ));

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface">
      <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <label className="sr-only" htmlFor="dt-search">
          搜尋
        </label>
        <input
          id="dt-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          placeholder={searchPlaceholder}
          className="h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm sm:w-52 sm:max-w-xs sm:shrink-0"
        />
        {filtersLayout === "menu" ? (
          <div className="relative">
            <button type="button" aria-expanded={filterOpen} onClick={() => setFilterOpen((value) => !value)} className="flex h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm">
              {applied ? `篩選（${applied}）` : "篩選"}
            </button>
            {filterOpen && (
              <div className="absolute left-0 z-20 mt-1 grid w-[min(18rem,calc(100vw-2rem))] gap-2 rounded-xl border border-border bg-surface p-3 shadow-lg">
                {filterControls}
                {applied > 0 && (
                  <button type="button" onClick={clearFilters} className="h-11 rounded-lg text-sm text-primary">
                    清除
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          filterControls
        )}
        <span className="w-full text-[13px] leading-5 text-muted sm:ml-auto sm:w-auto sm:shrink-0">共 {filtered.length} 筆，第 {filtered.length ? cur * pageSize + 1 : 0}–{Math.min(filtered.length, cur * pageSize + visible.length)} 筆</span>
      </div>

      {visible.length === 0 ? (
        rows.length === 0 && emptyIcon ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            {emptyIcon}
            <p className="text-sm text-muted">{empty}</p>
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-muted">{empty}</p>
        )
      ) : (
        <>
          {/* 桌面：表格 */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[13px] text-muted">
                  {selectable && <th className="w-12 px-4 py-3" />}
                  {columns.map((c) => (
                    <th key={c.key} className={cn("px-4 py-2.5 font-medium whitespace-nowrap", c.align === "right" && "text-right", c.hideOnTablet && "hidden xl:table-cell")} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                      {c.sortable ? (
                        <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-fg">
                          {c.label}
                          <span aria-hidden className="text-[10px]">
                            {sort?.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : "↕"}
                          </span>
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0 hover:bg-bg">
                    {selectable && (
                      <td className="px-4 py-3 align-middle">
                        <input type="checkbox" className="h-5 w-5" aria-label={r.selectLabel ?? `勾選 ${r.id}`} checked={selected.includes(r.id)} onChange={(e) => toggleRow(r.id, e.target.checked)} />
                      </td>
                    )}
                    {columns.map((c, i) => (
                      <td key={c.key} className={cn("num px-4 py-3 align-middle", c.align === "right" && "text-right", c.nowrap && "whitespace-nowrap", c.wrap && "min-w-36 whitespace-normal break-words", c.hideOnTablet && "hidden xl:table-cell")}>
                        {i === 0 && r.href ? (
                          <Link href={r.href} className={cn("font-medium text-primary hover:underline", c.nowrap && "whitespace-nowrap")}>
                            {r.cells[c.key]}
                          </Link>
                        ) : (
                          r.cells[c.key]
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* 手機：卡片 */}
          <ul className="divide-y divide-border md:hidden">
            {visible.map((r) => {
              if (renderMobile) {
                return (
                  <li key={r.id} className="min-w-0">
                    {selectable && (
                      <label className="flex min-h-11 items-center gap-2 px-4 pt-3 text-sm">
                        <input type="checkbox" className="h-5 w-5" aria-label={r.selectLabel ?? `勾選 ${r.id}`} checked={selected.includes(r.id)} onChange={(e) => toggleRow(r.id, e.target.checked)} />
                        勾選
                      </label>
                    )}
                    {renderMobile(r)}
                  </li>
                );
              }
              const [first, ...rest] = columns.filter((c) => !c.hideOnMobile);
              const body = (
                <div className="px-4 py-3">
                  <div className="font-medium text-fg">{r.cells[first.key]}</div>
                  <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                    {rest.map((c) => (
                      <div key={c.key} className="min-w-0">
                        <dt className="text-muted">{c.label}</dt>
                        <dd className={cn("num text-fg", c.wrap ? "whitespace-normal break-words" : "truncate")}>{r.cells[c.key]}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              );
              return (
                <li key={r.id}>
                  {r.href ? (
                    <Link href={r.href} className="block active:bg-surface-2">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-sm">
          <button type="button" disabled={cur === 0} onClick={() => setPage(cur - 1)} className="h-11 rounded px-2 text-primary disabled:text-muted">
            ← 上一頁
          </button>
          <span className="text-[13px] text-muted">
            第 {cur + 1} / {pages} 頁
          </span>
          <button type="button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="h-11 rounded px-2 text-primary disabled:text-muted">
            下一頁 →
          </button>
        </div>
      )}
    </div>
  );
}

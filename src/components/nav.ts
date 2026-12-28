import { BarChart3, Bean, House, Settings, ShoppingBag, Store, Tag, type LucideIcon } from "lucide-react";

export type NavLink = { href: string; label: string };
export type NavSection = { title?: string; links: NavLink[] };
export type NavGroup = {
  key: string;
  label: string;
  icon: LucideIcon;
  sections: NavSection[];
  more: NavLink[];
};

/** 選單依每天的工作分群。網址維持原樣，舊書籤仍指向同一頁。 */
export const NAV: NavGroup[] = [
  {
    key: "today",
    label: "今日",
    icon: House,
    sections: [{ links: [{ href: "/", label: "今日待辦" }] }],
    more: [],
  },
  {
    key: "orders",
    label: "訂單",
    icon: ShoppingBag,
    sections: [{ links: [
      { href: "/orders/", label: "訂單列表" },
      { href: "/orders/new/", label: "＋ 新增訂單" },
      { href: "/customers/", label: "顧客" },
    ] }],
    more: [],
  },
  {
    key: "stock",
    label: "商品與庫存",
    icon: Tag,
    sections: [{ links: [
      { href: "/products/", label: "商品" },
      { href: "/inventory/", label: "庫存" },
      { href: "/inventory/count/", label: "整批盤點" },
      { href: "/inventory/ledger/", label: "庫存帳本" },
    ] }],
    more: [{ href: "/series/", label: "品牌系列與履歷" }],
  },
  {
    key: "store",
    label: "官方商城",
    icon: Store,
    sections: [{ links: [
      { href: "/store/", label: "商城總覽" },
      { href: "/store/payments/", label: "付款對帳" },
      { href: "/store/products/", label: "商城商品" },
      { href: "/store/preorders/", label: "預購" },
      { href: "/store/promotions/", label: "優惠" },
      { href: "/store/content/", label: "首頁與內容" },
      { href: "/store/settings/", label: "商城設定" },
    ] }],
    more: [{ href: "/store/reports/", label: "電商報表" }],
  },
  {
    key: "craft",
    label: "烘焙與品質",
    icon: Bean,
    sections: [{ links: [
      { href: "/green/", label: "生豆採購" },
      { href: "/roasting/", label: "烘豆" },
      { href: "/production/", label: "分裝" },
      { href: "/cupping/", label: "杯測" },
      { href: "/brewing/", label: "手沖" },
      { href: "/coffees/", label: "咖啡豆資料" },
    ] }],
    more: [
      { href: "/flavors/", label: "風味描述" },
      { href: "/research/", label: "研究專案" },
    ],
  },
  {
    key: "reports",
    label: "報表",
    icon: BarChart3,
    sections: [{ links: [{ href: "/reports/", label: "成本與報表" }] }],
    more: [],
  },
  {
    key: "settings",
    label: "設定",
    icon: Settings,
    sections: [
      { title: "每天會用", links: [
        { href: "/settings/?s=payment", label: "收款資訊" },
        { href: "/settings/?s=replies", label: "客服回覆範本" },
        { href: "/settings/?s=notify", label: "通知" },
      ] },
      { title: "營運資料", links: [
        { href: "/settings/?s=suppliers", label: "供應商" },
        { href: "/settings/?s=materials", label: "包材品項" },
        { href: "/settings/?s=locations", label: "儲位" },
        { href: "/settings/?s=roasters", label: "烘豆機" },
        { href: "/settings/?s=equipment", label: "沖煮器材" },
        { href: "/settings/?s=templates", label: "評分模板" },
        { href: "/settings/?s=brand", label: "品牌素材" },
        { href: "/settings/?s=defaults", label: "系統預設與預警" },
      ] },
      { title: "帳號與安全", links: [
        { href: "/settings/?s=account", label: "個人帳號" },
        { href: "/settings/?s=admins", label: "管理員" },
        { href: "/settings/?s=audit", label: "操作紀錄" },
        { href: "/settings/?s=data", label: "匯出與備份" },
      ] },
    ],
    more: [{ href: "/settings/?s=api", label: "前台 API" }],
  },
];

const norm = (path: string) => {
  const bare = path.split("?")[0];
  return bare.endsWith("/") ? bare : `${bare}/`;
};

function hrefPath(href: string) {
  return norm(href.split("?")[0]);
}

function hrefQuery(href: string) {
  return new URLSearchParams(href.split("?")[1] ?? "");
}

export function primaryLinks(group: NavGroup): NavLink[] {
  return group.sections.flatMap((section) => section.links);
}

/** 功能選單右側列出該分類全部項目（含原本收在 more 的連結）。 */
export function groupMenuLinks(group: NavGroup): NavLink[] {
  return [...primaryLinks(group), ...group.more];
}

export function findNav(path: string, search = ""): { group: NavGroup; link: NavLink; more: boolean } | undefined {
  const current = norm(path);
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  let best: { group: NavGroup; link: NavLink; more: boolean; score: number } | undefined;
  for (const group of NAV) {
    const links = [...primaryLinks(group).map((link) => ({ link, more: false })), ...group.more.map((link) => ({ link, more: true }))];
    for (const item of links) {
      const hp = hrefPath(item.link.href);
      if (hp === "/") {
        if (current !== "/") continue;
      } else if (current !== hp && !current.startsWith(hp)) continue;
      const query = hrefQuery(item.link.href);
      if ([...query.keys()].length) {
        const ok = [...query.entries()].every(([key, value]) => {
          const actual = params.get(key) ?? (key === "s" && current.startsWith("/settings/") ? "account" : null);
          return actual === value;
        });
        if (!ok) continue;
      }
      const score = hp.length + [...query.keys()].length * 1000;
      if (!best || score > best.score) best = { ...item, group, score };
    }
  }
  return best && { group: best.group, link: best.link, more: best.more };
}

/** 新增、明細、編輯、比較等子頁面不顯示分頁（用左上角返回）。 */
export const isListPage = (path: string) => !/\/(new|view|edit|variant|lot|compare|live)\/?$/.test(norm(path));

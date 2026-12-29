import { BarChart3, Bean, House, Settings, ShoppingBag, Store, Tag, type LucideIcon } from "lucide-react";
import { isSettingOverview, resolveSettingQuery, settingGroupFor, settingOverviewHref } from "../lib/settings-sections";

export type NavLink = { href: string; label: string };
export type NavSection = { title?: string; links: NavLink[] };
export type HiddenNav = { href: string; label: string; sourceHref: string };
export type NavGroup = {
  key: string;
  label: string;
  icon: LucideIcon;
  sections: NavSection[];
  more: NavLink[];
  hidden: HiddenNav[];
};

/** 選單依每天的工作分群。網址維持原樣，舊書籤仍指向同一頁。 */
export const NAV: NavGroup[] = [
  {
    key: "today",
    label: "今日",
    icon: House,
    sections: [{ links: [{ href: "/", label: "今日待辦" }] }],
    more: [],
    hidden: [],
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
    hidden: [],
  },
  {
    key: "stock",
    label: "商品與庫存",
    icon: Tag,
    sections: [{ links: [
      { href: "/products/", label: "商品" },
      { href: "/inventory/", label: "庫存" },
    ] }],
    more: [],
    hidden: [
      { href: "/inventory/count/", label: "整批盤點", sourceHref: "/inventory/" },
      { href: "/inventory/ledger/", label: "庫存帳本", sourceHref: "/inventory/" },
      { href: "/series/", label: "品牌系列與履歷", sourceHref: "/products/" },
    ],
  },
  {
    key: "store",
    label: "官方商城",
    icon: Store,
    sections: [{ links: [{ href: "/store/", label: "商城總覽" }] }],
    more: [],
    hidden: [
      { href: "/store/payments/", label: "付款對帳", sourceHref: "/store/" },
      { href: "/store/products/", label: "商城商品", sourceHref: "/store/" },
      { href: "/store/preorders/", label: "預購", sourceHref: "/store/" },
      { href: "/store/promotions/", label: "優惠", sourceHref: "/store/" },
      { href: "/store/content/", label: "首頁與內容", sourceHref: "/store/" },
      { href: "/store/settings/", label: "商城設定", sourceHref: "/store/" },
      { href: "/store/reports/", label: "電商報表", sourceHref: "/store/" },
    ],
  },
  {
    key: "craft",
    label: "烘焙與品質",
    icon: Bean,
    sections: [{ links: [
      { href: "/green/", label: "生豆進貨" },
      { href: "/roasting/", label: "烘豆" },
      { href: "/production/", label: "分裝" },
    ] }],
    more: [],
    hidden: [
      { href: "/cupping/", label: "杯測", sourceHref: "/roasting/" },
      { href: "/brewing/", label: "手沖", sourceHref: "/roasting/" },
      { href: "/flavors/", label: "風味描述", sourceHref: "/roasting/" },
      { href: "/research/", label: "研究專案", sourceHref: "/roasting/" },
    ],
  },
  {
    key: "reports",
    label: "報表",
    icon: BarChart3,
    sections: [{ links: [{ href: "/reports/", label: "成本與報表" }] }],
    more: [],
    hidden: [],
  },
  {
    key: "settings",
    label: "設定",
    icon: Settings,
    sections: [{ links: [
      { href: "/settings/?s=daily", label: "常用設定" },
      { href: "/settings/?s=ops", label: "營運資料" },
      { href: "/settings/?s=security", label: "帳號與安全" },
    ] }],
    more: [],
    hidden: [],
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

/** 功能選單右側列出該分類全部項目。 */
export function groupMenuLinks(group: NavGroup): NavLink[] {
  return [...primaryLinks(group), ...group.more];
}

export function isDirectGroup(group: NavGroup) {
  return groupMenuLinks(group).length === 1;
}

export function groupDirectHref(group: NavGroup) {
  return groupMenuLinks(group)[0]?.href;
}

export function menuEntryCount() {
  return NAV.reduce((sum, group) => sum + groupMenuLinks(group).length, 0);
}

function matchScore(current: string, params: URLSearchParams, href: string) {
  const hp = hrefPath(href);
  if (hp === "/") {
    if (current !== "/") return null;
  } else if (current !== hp && !current.startsWith(hp)) return null;
  const query = hrefQuery(href);
  if ([...query.keys()].length) {
    const ok = [...query.entries()].every(([key, value]) => params.get(key) === value);
    if (!ok) return null;
  }
  return hp.length + [...query.keys()].length * 1000;
}

function sourceLink(group: NavGroup, sourceHref: string): NavLink {
  return groupMenuLinks(group).find((link) => link.href === sourceHref) ?? { href: sourceHref, label: group.label };
}

export function findNav(path: string, search = ""): { group: NavGroup; link: NavLink; more: boolean; pageHref: string } | undefined {
  const current = norm(path);
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

  if (current.startsWith("/settings/")) {
    const group = NAV.find((item) => item.key === "settings")!;
    const asked = params.get("s");
    const resolved = resolveSettingQuery(asked);
    const overviewKey = resolved.kind === "overview" ? resolved.id : (settingGroupFor(resolved.id)?.key ?? "security");
    const href = settingOverviewHref(overviewKey);
    const link = groupMenuLinks(group).find((item) => item.href === href) ?? groupMenuLinks(group)[2];
    return { group, link, more: false, pageHref: asked && (isSettingOverview(asked) || asked) ? `/settings/?s=${asked}` : "/settings/" };
  }

  let best: { group: NavGroup; link: NavLink; more: boolean; pageHref: string; score: number } | undefined;
  for (const group of NAV) {
    for (const link of groupMenuLinks(group)) {
      const score = matchScore(current, params, link.href);
      if (score == null) continue;
      if (!best || score > best.score) best = { group, link, more: false, pageHref: link.href, score };
    }
    for (const hidden of group.hidden) {
      const score = matchScore(current, params, hidden.href);
      if (score == null) continue;
      if (!best || score > best.score) best = { group, link: sourceLink(group, hidden.sourceHref), more: false, pageHref: hidden.href, score };
    }
  }
  return best && { group: best.group, link: best.link, more: best.more, pageHref: best.pageHref };
}

/** 新增、明細、編輯、比較等子頁面不顯示分頁（用左上角返回）。 */
export const isListPage = (path: string) => !/\/(new|view|edit|variant|lot|compare|live)\/?$/.test(norm(path));

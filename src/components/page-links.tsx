"use client";

import Link from "next/link";
import { cn } from "./ui";

export type PageLinkItem = { href: string; label: string; current?: boolean };

const linkClass = (current?: boolean) =>
  cn("inline-flex min-h-11 items-center px-1.5 text-sm break-words", current ? "font-medium text-primary" : "text-fg/80 hover:text-fg");

/** 頁面標題下方的固定文字連結；載入中、沒有資料或讀取失敗時也要放在 Guard 外面。 */
export function PageLinks({
  label = "相關頁面",
  back,
  links = [],
  afterSeparator,
}: {
  label?: string;
  back?: { href: string; label: string };
  links?: PageLinkItem[];
  afterSeparator?: PageLinkItem[];
}) {
  return (
    <nav aria-label={label} className="mb-5 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0">
      {back && (
        <Link href={back.href} className={linkClass()}>
          ← {back.label}
        </Link>
      )}
      {links.map((link, index) => (
        <span key={link.href} className="inline-flex min-w-0 items-center">
          {(back || index > 0) && (
            <span className="px-0.5 text-muted" aria-hidden>
              ｜
            </span>
          )}
          <Link href={link.href} aria-current={link.current ? "page" : undefined} className={linkClass(link.current)}>
            {link.label}
          </Link>
        </span>
      ))}
      {afterSeparator && afterSeparator.length > 0 && (
        <>
          <span role="separator" className="mx-1 hidden h-4 w-px bg-border sm:inline-block" aria-hidden />
          <span className="px-0.5 text-muted sm:hidden" aria-hidden>
            ｜
          </span>
          {afterSeparator.map((link, index) => (
            <span key={link.href} className="inline-flex min-w-0 items-center">
              {index > 0 && (
                <span className="px-0.5 text-muted" aria-hidden>
                  ｜
                </span>
              )}
              <Link href={link.href} aria-current={link.current ? "page" : undefined} className={linkClass(link.current)}>
                {link.label}
              </Link>
            </span>
          ))}
        </>
      )}
    </nav>
  );
}

export const CRAFT_SWITCH_LINKS: PageLinkItem[] = [
  { href: "/cupping/", label: "杯測" },
  { href: "/brewing/", label: "手沖" },
  { href: "/flavors/", label: "風味描述" },
  { href: "/research/", label: "研究專案" },
];

export function CraftSwitchLinks({ current }: { current: string }) {
  return (
    <PageLinks
      label="烘焙與品質相關頁面"
      back={{ href: "/roasting/", label: "烘豆列表" }}
      links={CRAFT_SWITCH_LINKS.map((link) => ({ ...link, current: link.href === current }))}
    />
  );
}

export function StoreBackLink() {
  return <PageLinks label="返回商城總覽" back={{ href: "/store/", label: "商城總覽" }} />;
}

export function StoreListBackLink({ href, label }: { href: string; label: string }) {
  return <PageLinks label={`返回${label}`} back={{ href, label }} />;
}

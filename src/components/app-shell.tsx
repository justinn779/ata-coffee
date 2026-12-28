"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { ChevronDown, ChevronRight, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "./ui";
import { BrandMark } from "./brand";
import { NAV, findNav, isListPage, primaryLinks, type NavGroup, type NavLink } from "./nav";

export function AppShell({ user, logout, children }: { user: { name: string; email: string; role?: string }; logout: () => Promise<void>; children: ReactNode }) {
  const path = usePathname();
  const [search, setSearch] = useState("");
  return (
    <>
      <Suspense fallback={null}>
        <SearchSync onSearch={setSearch} />
      </Suspense>
      <Shell path={path} search={search} user={user} logout={logout}>
        {children}
      </Shell>
    </>
  );
}

function SearchSync({ onSearch }: { onSearch: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onSearch(search), [search, onSearch]);
  return null;
}

function Shell({ path, search, user, logout, children }: { path: string; search: string; user: { name: string; email: string; role?: string }; logout: () => Promise<void>; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const cur = findNav(path, search);
  const showTabs = cur && isListPage(path) && cur.group.key !== "settings" && primaryLinks(cur.group).length + cur.group.more.length > 1;
  useEffect(() => setOpen(false), [path, search]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 min-w-0 max-w-7xl items-center gap-1 px-3 sm:gap-2 sm:px-4 md:px-8">
          <BrandMark />
          <div className="ml-auto flex min-w-0 items-center gap-1">
            <Link href="/" aria-current={path === "/" ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm sm:px-3", path === "/" ? "bg-primary-soft font-medium text-primary" : "text-fg/80 hover:bg-surface-2 hover:text-fg")}>
              今日
            </Link>
            <button type="button" onClick={() => setOpen(true)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm text-fg/80 hover:bg-surface-2 hover:text-fg sm:px-3" aria-label="開啟選單" aria-expanded={open}>
              <Menu size={18} strokeWidth={1.75} aria-hidden />
              <span>選單</span>
            </button>
            {user.role === "VIEWER" && <span className="shrink-0 px-1 text-sm font-medium text-fg">唯讀模式</span>}
            <AccountMenu user={user} logout={logout} />
          </div>
        </div>
      </header>

      {open && <MainMenu path={path} search={search} onClose={() => setOpen(false)} />}

      <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto min-w-0 max-w-7xl">
          {showTabs && cur && <GroupTabs group={cur.group} activeHref={cur.link.href} inMore={cur.more} />}
          {children}
        </div>
      </main>
    </div>
  );
}

const MENU_PANEL_ID = "menu-group-panel";
const TWO_COL_GROUPS = new Set(["store", "craft", "settings"]);

type MenuBlock = { key: string; title?: string; links: NavLink[]; separatorBefore?: boolean };

function groupBlocks(group: NavGroup): MenuBlock[] {
  if (group.key === "settings") {
    return [
      ...group.sections.map((section, index) => ({ key: section.title ?? `${group.key}-${index}`, title: section.title, links: section.links })),
      ...(group.more.length ? [{ key: `${group.key}-api`, links: group.more, separatorBefore: true }] : []),
    ];
  }
  const last = group.sections.length - 1;
  return group.sections.map((section, index) => ({
    key: section.title ?? group.key,
    title: section.title,
    links: index === last ? [...section.links, ...group.more] : section.links,
  }));
}

function blockWeight(block: MenuBlock) {
  return block.links.length + (block.title ? 1 : 0) + (block.separatorBefore ? 1 : 0);
}

function splitMenuBlocks(blocks: MenuBlock[]): [MenuBlock[], MenuBlock[]] {
  if (blocks.length === 1 && !blocks[0].title && !blocks[0].separatorBefore) {
    const links = blocks[0].links;
    const mid = Math.ceil(links.length / 2);
    return [
      [{ ...blocks[0], links: links.slice(0, mid) }],
      [{ ...blocks[0], key: `${blocks[0].key}-col2`, links: links.slice(mid) }],
    ];
  }
  const total = blocks.reduce((sum, block) => sum + blockWeight(block), 0);
  const target = Math.ceil(total / 2);
  const col1: MenuBlock[] = [];
  let weight = 0;
  let index = 0;
  for (; index < blocks.length; index++) {
    if (col1.length > 0 && weight >= target) break;
    col1.push(blocks[index]);
    weight += blockWeight(blocks[index]);
  }
  return [col1, blocks.slice(index)];
}

function menuFocusables(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]")].filter((el) => el.tabIndex !== -1);
}

function MainMenu({ path, search, onClose }: { path: string; search: string; onClose: () => void }) {
  const cur = findNav(path, search);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [desktop, setDesktop] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const openGroup = NAV.find((group) => group.key === openKey) ?? null;

  useLayoutEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const apply = () => setDesktop(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useLayoutEffect(() => {
    if (rightRef.current) rightRef.current.scrollTop = 0;
  }, [openKey]);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const onDialogKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !dialogRef.current) return;
    const nodes = menuFocusables(dialogRef.current);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div ref={dialogRef} className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="主選單" onKeyDown={onDialogKey}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface shadow-xl md:inset-y-0 md:left-1/2 md:right-auto md:w-full md:max-w-7xl md:-translate-x-1/2 md:border-x md:border-border">
        <div className="flex shrink-0 items-center justify-between px-3 pt-3 sm:px-4 md:px-8 md:pt-4">
          <p className="text-sm font-medium text-fg">功能選單</p>
          <button ref={closeRef} type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" aria-label="關閉選單">
            <X size={20} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 overflow-hidden px-2 pb-3 pt-2 sm:px-4 md:px-8 md:pb-6">
          <nav aria-label="功能" className="flex w-24 shrink-0 flex-col overflow-x-hidden overflow-y-auto min-[321px]:w-28 sm:w-[200px] lg:w-60">
            {NAV.map((group) => {
              const Icon = group.icon;
              const active = cur?.group.key === group.key;
              const opened = openKey === group.key;
              return (
                <button
                  key={group.key}
                  type="button"
                  aria-expanded={opened}
                  aria-controls={MENU_PANEL_ID}
                  onClick={() => setOpenKey((prev) => (prev === group.key ? null : group.key))}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm font-medium sm:px-2",
                    "shadow-[inset_0_0_0_2px_transparent]",
                    active ? "bg-primary-soft text-primary" : "text-fg hover:bg-surface-2",
                    opened && (active ? "shadow-[inset_0_0_0_2px_var(--primary)]" : "shadow-[inset_0_0_0_2px_var(--border-strong)]"),
                  )}
                >
                  <Icon size={18} strokeWidth={1.75} aria-hidden className="hidden shrink-0 sm:block" />
                  <span className="min-w-0 flex-1 break-words">{group.label}</span>
                  <ChevronRight size={16} aria-hidden className="ml-auto hidden shrink-0 sm:block" />
                </button>
              );
            })}
          </nav>
          <div className="mx-1 w-px shrink-0 self-stretch bg-border sm:mx-2" aria-hidden />
          <div
            ref={rightRef}
            id={MENU_PANEL_ID}
            role={openGroup ? "region" : undefined}
            aria-label={openGroup?.label}
            aria-hidden={openGroup ? undefined : true}
            className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
          >
            {openGroup && (
              <div key={openGroup.key} className="menu-panel-in">
                <MenuGroupLinks group={openGroup} currentHref={cur?.link.href} twoCol={desktop && TWO_COL_GROUPS.has(openGroup.key)} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MenuGroupLinks({ group, currentHref, twoCol }: { group: NavGroup; currentHref?: string; twoCol: boolean }) {
  const blocks = groupBlocks(group);
  if (!twoCol) return <MenuBlocks blocks={blocks} currentHref={currentHref} />;
  const [col1, col2] = splitMenuBlocks(blocks);
  return (
    <div className="grid grid-cols-2 gap-x-4">
      <div>
        <MenuBlocks blocks={col1} currentHref={currentHref} />
      </div>
      <div>
        <MenuBlocks blocks={col2} currentHref={currentHref} />
      </div>
    </div>
  );
}

function MenuBlocks({ blocks, currentHref }: { blocks: MenuBlock[]; currentHref?: string }) {
  return (
    <>
      {blocks.map((block) => (
        <div key={block.key} className="mt-1 first:mt-0">
          {block.separatorBefore && <div role="separator" className="mx-2 my-2 border-t border-border sm:mx-3" />}
          {block.title && <p className="px-2 pt-2 text-[13px] break-words text-muted sm:px-3">{block.title}</p>}
          <ul>
            {block.links.map((link) => (
              <li key={link.href}>
                <MenuLink href={link.href} current={currentHref === link.href}>
                  {link.label}
                </MenuLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function MenuLink({ href, current, children }: { href: string; current: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={cn("flex min-h-11 items-center rounded-lg px-2 py-1 text-sm break-words sm:px-3", current ? "font-medium text-primary" : "text-fg/80 hover:bg-surface-2 hover:text-fg")}>
      {children}
    </Link>
  );
}

function GroupTabs({ group, activeHref, inMore }: { group: NavGroup; activeHref: string; inMore: boolean }) {
  const [open, setOpen] = useState(false);
  const links = primaryLinks(group);
  const Icon = group.icon;
  useEffect(() => setOpen(false), [activeHref]);
  return (
    <nav aria-label={`${group.label}子功能`} className="mb-5 flex flex-wrap items-center gap-2">
      <span className="mr-1 flex shrink-0 items-center gap-1.5 text-sm text-muted">
        <Icon size={16} strokeWidth={1.75} aria-hidden />
        {group.label}
      </span>
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={link.href === activeHref ? "page" : undefined} className={cn("inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm", link.href === activeHref ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg/80 hover:border-primary/50 hover:text-fg")}>
          {link.label}
        </Link>
      ))}
      {group.more.length > 0 && (
        <div className="relative">
          <button type="button" aria-expanded={open} aria-current={inMore ? "true" : undefined} onClick={() => setOpen((v) => !v)} className={cn("inline-flex min-h-11 items-center gap-1 rounded-full border px-3.5 text-sm", inMore ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg/80 hover:border-primary/50")}>
            更多
            <ChevronDown size={16} aria-hidden />
          </button>
          {open && (
            <ul className="absolute left-0 z-20 mt-1 min-w-44 rounded-xl border border-border bg-surface p-1 shadow-lg">
              {group.more.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} aria-current={link.href === activeHref ? "page" : undefined} className={cn("flex min-h-11 items-center rounded-lg px-3 text-sm", link.href === activeHref ? "font-medium text-primary" : "text-fg hover:bg-surface-2")}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </nav>
  );
}

function AccountMenu({ user, logout }: { user: { name: string; email: string; role?: string }; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    const current = document.documentElement.dataset.theme as "light" | "dark" | undefined;
    setTheme(current ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch { /* 隱私模式寫不進去時，這次切換仍然有效 */ }
    setTheme(next);
  };
  const initial = user.name.trim().slice(0, 1) || "A";
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-sm font-medium text-primary" aria-label="帳號選單" aria-expanded={open} title={user.email}>
        {initial}
      </button>
      {open && (
        <div role="menu" aria-label="帳號" className="absolute right-0 z-40 mt-1 w-56 max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-surface p-2 shadow-lg">
          <p className="px-3 pt-2 text-sm font-medium text-fg">{user.name}</p>
          <p className="truncate px-3 pb-2 text-[13px] text-muted">{user.email}</p>
          <button type="button" role="menuitem" onClick={toggleTheme} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-surface-2">
            {theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
            {theme === "dark" ? "切換為亮色模式" : "切換為深色模式"}
          </button>
          <form action={logout}>
            <button type="submit" role="menuitem" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-surface-2">
              <LogOut size={16} aria-hidden />
              登出
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

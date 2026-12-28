"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "./ui";
import { BrandMark } from "./brand";
import { NAV, findNav, isListPage, primaryLinks, type NavGroup } from "./nav";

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

const MENU_GAP_X = 32;
const MENU_GAP_Y = 16;

function menuColumnCount() {
  if (window.matchMedia("(min-width: 1024px)").matches) return 3;
  if (window.matchMedia("(min-width: 640px)").matches) return 2;
  return 1;
}

type MenuPlacement = { height: number; items: Array<{ top: number; left: number; width: number }> };

function MainMenu({ path, search, onClose }: { path: string; search: string; onClose: () => void }) {
  const cur = findNav(path, search);
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const navRef = useRef<HTMLElement>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const [placed, setPlaced] = useState<MenuPlacement | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const layout = () => {
      const width = nav.clientWidth;
      const cols = menuColumnCount();
      const colWidth = cols === 1 ? width : (width - MENU_GAP_X * (cols - 1)) / cols;
      const colHeights = Array.from({ length: cols }, () => 0);
      const items = NAV.map((_, index) => {
        const col = index % cols;
        const top = colHeights[col];
        const left = col * (colWidth + MENU_GAP_X);
        const height = sectionRefs.current[index]?.offsetHeight ?? 0;
        colHeights[col] = top + height + MENU_GAP_Y;
        return { top, left, width: colWidth };
      });
      const height = Math.max(0, ...colHeights) - MENU_GAP_Y;
      setPlaced((prev) => {
        if (prev && prev.height === height && prev.items.length === items.length && prev.items.every((item, i) => item.top === items[i].top && item.left === items[i].left && item.width === items[i].width)) {
          return prev;
        }
        return { height, items };
      });
    };

    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(nav);
    for (const section of sectionRefs.current) if (section) observer.observe(section);
    const queries = [window.matchMedia("(min-width: 640px)"), window.matchMedia("(min-width: 1024px)")];
    for (const query of queries) query.addEventListener("change", layout);
    window.addEventListener("resize", layout);
    return () => {
      observer.disconnect();
      for (const query of queries) query.removeEventListener("change", layout);
      window.removeEventListener("resize", layout);
    };
  }, [groupOpen]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="主選單">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 top-0 max-h-dvh overflow-x-hidden overflow-y-auto border-b border-border bg-surface shadow-xl">
        <div className="mx-auto max-w-7xl px-4 pt-4 pb-6 md:px-8">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium text-fg">功能選單</p>
            <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" aria-label="關閉選單">
              <X size={20} />
            </button>
          </div>
          <nav
            ref={navRef}
            aria-label="功能"
            className={cn("relative overflow-x-hidden", !placed && "grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3")}
            style={placed ? { height: placed.height } : undefined}
          >
            {NAV.map((group, index) => {
              const Icon = group.icon;
              const active = cur?.group.key === group.key;
              const opened = !!groupOpen[group.key];
              const box = placed?.items[index];
              return (
                <section
                  key={group.key}
                  ref={(node) => {
                    sectionRefs.current[index] = node;
                  }}
                  aria-label={group.label}
                  className="min-w-0"
                  style={box ? { position: "absolute", top: box.top, left: box.left, width: box.width } : undefined}
                >
                  <button type="button" aria-expanded={opened} onClick={() => setGroupOpen((prev) => ({ ...prev, [group.key]: !opened }))} className={cn("flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium", active ? "bg-primary-soft text-primary" : "text-fg hover:bg-surface-2")}>
                    <Icon size={18} strokeWidth={1.75} aria-hidden />
                    {group.label}
                    <ChevronDown size={16} aria-hidden className={cn("ml-auto transition-transform", opened && "rotate-180")} />
                  </button>
                  {opened && <MenuGroupLinks group={group} currentHref={cur?.link.href} />}
                </section>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}

function MenuGroupLinks({ group, currentHref }: { group: NavGroup; currentHref?: string }) {
  const lastSection = group.sections.length - 1;
  return (
    <>
      {group.sections.map((section, index) => {
        const links = group.key !== "settings" && index === lastSection ? [...section.links, ...group.more] : section.links;
        return (
          <div key={section.title ?? group.key} className="mt-1">
            {section.title && <p className="px-3 pt-2 text-[13px] text-muted">{section.title}</p>}
            <ul>
              {links.map((link) => (
                <li key={link.href}>
                  <MenuLink href={link.href} current={currentHref === link.href}>
                    {link.label}
                  </MenuLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {group.key === "settings" && group.more.length > 0 && (
        <div className="mt-1">
          <div role="separator" className="mx-3 my-2 border-t border-border" />
          <ul>
            {group.more.map((link) => (
              <li key={link.href}>
                <MenuLink href={link.href} current={currentHref === link.href}>
                  {link.label}
                </MenuLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function MenuLink({ href, current, children }: { href: string; current: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={cn("flex min-h-11 items-center rounded-lg px-3 text-sm", current ? "font-medium text-primary" : "text-fg/80 hover:bg-surface-2 hover:text-fg")}>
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

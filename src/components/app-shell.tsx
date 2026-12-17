"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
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

function MainMenu({ path, search, onClose }: { path: string; search: string; onClose: () => void }) {
  const cur = findNav(path, search);
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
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
          <nav aria-label="功能" className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {NAV.map((group) => {
              const Icon = group.icon;
              const active = cur?.group.key === group.key;
              const moreShown = moreOpen[group.key] ?? (active && !!cur?.more);
              const opened = groupOpen[group.key] ?? (narrow ? active : true);
              return (
                <section key={group.key} aria-label={group.label}>
                  <button type="button" aria-expanded={opened} onClick={() => setGroupOpen((prev) => ({ ...prev, [group.key]: !opened }))} className={cn("flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium", active ? "bg-primary-soft text-primary" : "text-fg hover:bg-surface-2")}>
                    <Icon size={18} strokeWidth={1.75} aria-hidden />
                    {group.label}
                    <ChevronDown size={16} aria-hidden className={cn("ml-auto transition-transform", opened && "rotate-180")} />
                  </button>
                  {opened && group.sections.map((section) => (
                    <div key={section.title ?? group.key} className="mt-1">
                      {section.title && <p className="px-3 pt-2 text-[13px] text-muted">{section.title}</p>}
                      <ul>
                        {section.links.map((link) => (
                          <li key={link.href}>
                            <MenuLink href={link.href} current={cur?.link.href === link.href}>
                              {link.label}
                            </MenuLink>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {opened && group.more.length > 0 && (
                    <div className="mt-1">
                      <button
                        type="button"
                        aria-expanded={moreShown}
                        aria-current={active && cur?.more ? "true" : undefined}
                        onClick={() => setMoreOpen((prev) => ({ ...prev, [group.key]: !moreShown }))}
                        className={cn("flex min-h-11 w-full items-center gap-1 rounded-lg px-3 text-sm", active && cur?.more ? "font-medium text-primary" : "text-fg/80 hover:bg-surface-2")}
                      >
                        更多
                        <ChevronDown size={16} aria-hidden className={cn("transition-transform", moreShown && "rotate-180")} />
                      </button>
                      {moreShown && (
                        <ul>
                          {group.more.map((link) => (
                            <li key={link.href}>
                              <MenuLink href={link.href} current={cur?.link.href === link.href}>
                                {link.label}
                              </MenuLink>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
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

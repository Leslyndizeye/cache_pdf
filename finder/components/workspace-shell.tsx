"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, Files, FileOutput, FolderTree, LayoutDashboard, LogOut, PanelLeft, Search, Upload, X } from "lucide-react";
import { FinderLogo } from "@/components/finder-logo";
import { cn } from "@/lib/utils";
import { signOut as endSession } from "@/lib/api";
import { useAuth } from "@/components/workspace-gate";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/convert", label: "Convert to PDF", icon: FileOutput },
  { href: "/search", label: "Search", icon: Search },
  { href: "/documents", label: "All documents", icon: Files },
  { href: "/cases", label: "Cases", icon: Files },
  { href: "/review", label: "File names", icon: ClipboardCheck },
  { href: "/admin/access-requests", label: "Access requests", icon: ClipboardCheck, admin: true },
  { href: "/admin/users", label: "Users", icon: FolderTree, admin: true },
  { href: "/admin/audit", label: "Audit log", icon: LayoutDashboard, admin: true },
];

const BUTTON = "inline-flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors duration-500 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [preferenceReady, setPreferenceReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuth();
  const nav = NAV.filter((item) => (!item.admin || user.role === "admin") && (item.href !== "/upload" && item.href !== "/review" || user.role === "admin"));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setCollapsed(window.localStorage.getItem("finder:sidebar-collapsed") === "1"); }
      catch { /* Storage may be disabled by the browser; keep the expanded default. */ }
      finally { setPreferenceReady(true); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!preferenceReady) return;
    try { window.localStorage.setItem("finder:sidebar-collapsed", collapsed ? "1" : "0"); }
    catch { /* The preference remains usable until this page is closed. */ }
  }, [collapsed, preferenceReady]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) setCollapsed((value) => !value);
        else setMobileOpen((value) => !value);
      }
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function search(event: FormEvent<HTMLFormElement>) { event.preventDefault(); router.push(`/search?q=${encodeURIComponent(query)}`); }
  async function signOut() { try { await endSession(); } finally { router.replace("/"); router.refresh(); } }

  const desktopSidebar = <aside aria-label="Workspace sidebar" className={cn("hidden flex-none flex-col rounded-3xl bg-muted py-5 transition-[width] duration-500 ease-in-out lg:flex motion-reduce:transition-none", collapsed ? "w-16" : "w-60")}>
    <div className={cn("flex items-center", collapsed ? "justify-center px-2" : "justify-between px-4")}>
      {collapsed ? <Link href="/dashboard" title="Finder" aria-label="Finder dashboard" className="grid size-10 cursor-pointer place-items-center rounded-xl text-primary transition-colors duration-500 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><Search className="size-6" strokeWidth={2.5} /></Link> : <Link href="/dashboard" aria-label="Finder dashboard" className="min-w-0 cursor-pointer px-2"><FinderLogo className="w-32" /></Link>}
      <button type="button" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"} className={BUTTON}><PanelLeft className={cn("size-5 transition-transform duration-500", collapsed && "rotate-180")} /></button>
    </div>
    <nav aria-label="Primary" className={cn("mt-7", collapsed ? "px-2" : "px-0")}><ul className="grid gap-1">{nav.map(({ href, label, icon: Icon }) => {
      const on = pathname === href || pathname.startsWith(`${href}/`);
      return <li key={href}><Link href={href} title={collapsed ? label : undefined} aria-label={label} aria-current={on ? "page" : undefined} className={cn("relative flex min-h-11 cursor-pointer items-center rounded-xl text-[15px] transition-colors duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none", collapsed ? "justify-center px-2" : "gap-3.5 px-7", on ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:bg-card/70 hover:text-foreground")}>
        {on && <span aria-hidden className={cn("absolute top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-md bg-primary", collapsed ? "-left-2" : "left-0")} />}
        <Icon className={cn("size-5 shrink-0", on && "text-primary")} strokeWidth={1.8} />{!collapsed && <span className="truncate">{label}</span>}
      </Link></li>;
    })}</ul></nav>
    {!collapsed && <div className="mt-auto px-5 pb-3"><div className="rounded-2xl bg-primary p-4 text-primary-foreground"><p className="text-sm font-semibold">Need a PDF from Word?</p><p className="mt-1 text-xs leading-relaxed text-primary-foreground/80">Save it as PDF before adding it to the workspace.</p></div></div>}
    <div className={cn("mt-auto flex items-center", collapsed ? "justify-center px-2" : "gap-2 px-5 pt-4")}>
      {!collapsed && <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{user.name}</strong><small className="text-xs capitalize text-muted-foreground">{user.role}</small></span>}
      <button type="button" onClick={() => void signOut()} title={collapsed ? "Sign out" : undefined} aria-label="Sign out" className={cn("inline-flex cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors duration-500 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none", collapsed ? "size-10" : "gap-2 px-3 py-2 text-xs")}><LogOut className="size-4" />{!collapsed && "Sign out"}</button>
    </div>
  </aside>;

  return <div className="mx-auto flex min-h-svh max-w-[100rem] gap-3 p-2.5 sm:p-3.5 lg:h-svh">
    {desktopSidebar}

    {mobileOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-50 cursor-pointer bg-slate-950/35 backdrop-blur-[1px] lg:hidden" />}
    <aside id="mobile-workspace-sidebar" aria-label="Workspace navigation" aria-modal={mobileOpen ? true : undefined} aria-hidden={!mobileOpen} inert={!mobileOpen} role={mobileOpen ? "dialog" : undefined} className={cn("fixed inset-y-3 left-3 z-[60] flex w-[min(18rem,calc(100vw-2rem))] flex-col rounded-3xl bg-muted py-5 shadow-2xl transition-transform duration-500 ease-out lg:hidden motion-reduce:transition-none", mobileOpen ? "translate-x-0" : "-translate-x-[120%]")}>
      <div className="flex items-center justify-between px-5"><Link href="/dashboard" aria-label="Finder dashboard" className="cursor-pointer"><FinderLogo className="w-32" /></Link><button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className={BUTTON}><X className="size-5" /></button></div>
      <nav aria-label="Primary mobile drawer" className="mt-7 px-2"><ul className="grid gap-1">{nav.map(({ href, label, icon: Icon }) => { const on = pathname === href || pathname.startsWith(`${href}/`); return <li key={href}><Link href={href} onClick={() => setMobileOpen(false)} aria-current={on ? "page" : undefined} className={cn("flex min-h-11 cursor-pointer items-center gap-3.5 rounded-xl px-4 text-sm transition-colors duration-500 hover:bg-card/70 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none", on ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}><Icon className={cn("size-5", on && "text-primary")} />{label}</Link></li>; })}</ul></nav>
      <div className="mt-auto px-5"><div className="mb-4 flex items-center gap-2 px-1"><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{user.name}</strong><small className="text-xs capitalize text-muted-foreground">{user.role}</small></span></div><button type="button" onClick={() => void signOut()} className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground transition-colors duration-500 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"><LogOut className="size-4" />Sign out</button></div>
    </aside>

    <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-3.5 lg:min-h-0">
      <header className="flex items-center gap-3 rounded-3xl bg-muted p-2.5 sm:px-4 sm:py-3">
        <button type="button" onClick={() => setMobileOpen((value) => !value)} aria-controls="mobile-workspace-sidebar" aria-expanded={mobileOpen} aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"} title="Toggle navigation (Ctrl+B)" className={cn(BUTTON, "lg:hidden")}><PanelLeft className="size-5" /></button>
        <Link href="/dashboard" aria-label="Finder dashboard" className="cursor-pointer lg:hidden"><FinderLogo className="w-24" /></Link>
        <form role="search" className="relative ml-auto min-w-0 max-w-md flex-1 lg:ml-0" onSubmit={search}><label htmlFor="global-search" className="sr-only">Search documents</label><Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2" aria-hidden /><input id="global-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all documents" className="h-12 w-full rounded-full bg-card pl-12 pr-4 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary" /></form>
        <button type="button" onClick={() => void signOut()} className={cn(BUTTON, "lg:hidden")} aria-label="Sign out"><LogOut className="size-4" /></button>
      </header>
      <main className="min-w-0 flex-1 rounded-3xl bg-muted px-3 pb-24 pt-6 sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:pb-6">{children}</main>
    </div>
    <nav aria-label="Primary mobile" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 lg:hidden"><ul className="grid w-full max-w-md grid-cols-6 gap-1 rounded-full bg-card p-1.5 shadow-[0_0_0_1px_var(--border),0_16px_36px_-14px_rgb(16_23_18/0.3)]">{nav.slice(0, 6).map(({ href, label, icon: Icon }) => { const on = pathname === href || pathname.startsWith(`${href}/`); return <li key={href}><Link href={href} aria-label={label} aria-current={on ? "page" : undefined} className={cn("grid h-12 cursor-pointer place-items-center rounded-full transition-colors duration-500 motion-reduce:transition-none", on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-primary")}><Icon className="size-5" strokeWidth={1.8} /></Link></li>; })}</ul></nav>
  </div>;
}

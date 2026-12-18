"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronDown, X } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { Wave } from "@/components/loading-ui/wave";
import { useAuth } from "@/components/workspace-gate";
import { getJobs, getStatus, type JobItem } from "@/lib/api";

type DashboardStats = { total: number; done: number; queued: number; reading: number; needs_checking: number; failed: number };

export default function Dashboard() {
  const user = useAuth();
  const [stats, setStats] = useState<DashboardStats>({ total: 0, done: 0, queued: 0, reading: 0, needs_checking: 0, failed: 0 });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [items, setItems] = useState<JobItem[]>([]);
  const [itemCount, setItemCount] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    getStatus()
      .then((counts) => { setStats((old) => ({ ...old, ...counts })); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load dashboard data."))
      .finally(() => setLoading(false));
  }, []);

  const cards = [
    { key: "total", label: "Total documents", value: stats.total, hero: true },
    { key: "done", label: "Ready", value: stats.done },
    { key: "queued", label: "Queued", value: stats.queued },
    { key: "reading", label: "Reading", value: stats.reading },
    { key: "needs_checking", label: "Needs checking", value: stats.needs_checking },
    { key: "failed", label: "Failed", value: stats.failed },
  ];
  const activeCard = cards.find((card) => card.key === selected);

  async function showDetails(key: string) {
    if (selected === key) { setSelected(null); return; }
    setSelected(key); setItems([]); setItemCount(0); setDetailError(""); setDetailLoading(true);
    try { const response = await getJobs(key); setItems(response.items); setItemCount(response.total); }
    catch (cause) { setDetailError(cause instanceof Error ? cause.message : "Could not load these records."); }
    finally { setDetailLoading(false); }
  }

  return <>
    <PageHead title="Dashboard" sub="A live view of document processing and your archive.">
      {user.role === "admin" && <Link href="/upload" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">Upload PDFs</Link>}
    </PageHead>
    {loading ? <PageLoader /> : error ? <p role="alert" className="rounded-2xl bg-card p-6 text-destructive">{error}</p> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => {
        const active = selected === card.key;
        const content = <article className={`flex min-h-36 flex-col rounded-3xl p-5 transition-[transform,box-shadow,background-color] duration-200 ${card.hero ? "bg-primary text-primary-foreground" : "bg-card"} ${active ? "-translate-y-[5px] shadow-lg ring-2 ring-primary" : "hover:-translate-y-[5px] hover:shadow-lg"}`}>
          <div className="flex items-start justify-between gap-2"><h2 className="font-medium">{card.label}</h2>{card.href ? <ArrowUpRight className="size-5 opacity-70" aria-hidden /> : <ChevronDown className={`size-5 opacity-70 transition-transform ${active ? "rotate-180" : ""}`} aria-hidden />}</div>
          <p className="mt-auto text-5xl font-semibold tracking-tight tabular-nums">{card.value.toLocaleString()}</p>
          <p className="mt-2 text-xs opacity-75">{card.href ? "Open related records" : active ? "Close details" : "View records"}</p>
        </article>;
        return card.href
          ? <Link key={card.key} href={card.href} className="rounded-3xl focus-visible:outline-2 focus-visible:outline-primary">{content}</Link>
          : <button key={card.key} type="button" aria-expanded={active} aria-controls="overview-details" onClick={() => void showDetails(card.key)} className="block w-full rounded-3xl text-left focus-visible:outline-2 focus-visible:outline-primary">{content}</button>;
      })}</div>

      {activeCard && <section id="overview-details" aria-live="polite" className="mt-5 rounded-3xl bg-card p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{activeCard.label}</h2><p className="text-sm text-muted-foreground">{itemCount ? `Showing the latest ${items.length} of ${itemCount.toLocaleString()} records.` : "Recent records for this status."}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="Close overview details" className="grid size-9 flex-none place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button></div>
        {detailLoading ? <div className="flex justify-center py-8"><Wave className="h-8 w-16" /></div> : detailError ? <p role="alert" className="rounded-xl bg-muted p-4 text-sm text-destructive">{detailError}</p> : items.length ? <ul className="grid gap-2">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted px-4 py-3"><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{item.title}</strong><span className="text-xs text-muted-foreground">{item.status === "running" ? "Reading" : item.status}</span></span><Link href={`/documents/${encodeURIComponent(item.id)}`} className="text-sm font-semibold text-primary hover:underline">Open PDF</Link></li>)}</ul> : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">No records in this group yet.</p>}
        {selected === "needs_checking" && <Link href="/review" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Review file names</Link>}
      </section>}

      <section className="mt-5 rounded-3xl bg-card p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-medium">Browse documents</h2><p className="text-sm text-muted-foreground">Open any document in the archive or search its scanned text.</p></div><Link href="/documents" className="text-sm font-semibold text-primary hover:underline">All documents</Link></div></section>
    </>}
  </>;
}

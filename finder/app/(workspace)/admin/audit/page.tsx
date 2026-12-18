"use client";

import { useEffect, useState } from "react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { getAudit, type AuditEvent } from "@/lib/api";

const PAGE_SIZE = 15;

export default function AuditPage() {
  const [rows, setRows] = useState<AuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState("");
  const [username, setUsername] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let live = true;
    if (offset === 0) setLoading(true);
    else setLoadingMore(true);
    setError("");
    getAudit(PAGE_SIZE, offset, action, nameFilter)
      .then((page) => {
        if (!live) return;
        setRows((current) => offset === 0 ? page.items : [...current, ...page.items]);
        setTotal(page.total);
      })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Could not load audit events."); })
      .finally(() => { if (live) { setLoading(false); setLoadingMore(false); } });
    return () => { live = false; };
  }, [offset, action, nameFilter]);

  function changeAction(value: string) {
    setRows([]);
    setOffset(0);
    setAction(value);
  }

  return <>
    <PageHead title="Audit log" sub="Account and document access activity." />
    <div className="mb-4 flex flex-wrap items-end gap-3">
    <label className="grid gap-1 text-sm">Filter action
      <select value={action} onChange={(event) => changeAction(event.target.value)} className="h-10 rounded-xl border border-border bg-white px-3">
        <option value="">All actions</option>
        {["login", "login failed", "login denied", "logout", "register", "register failed", "approve", "reject", "role change", "deactivate", "search", "view", "download", "upload", "review", "access denied"].map((item) => <option key={item}>{item}</option>)}
      </select>
    </label>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); setRows([]); setOffset(0); setNameFilter(username.trim()); }}>
      <label className="grid gap-1 text-sm">Username<input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Search account activity" className="h-10 w-56 rounded-xl border border-border bg-white px-3" /></label>
      <button type="submit" className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-white">Search</button>
      {nameFilter && <button type="button" onClick={() => { setUsername(""); setRows([]); setOffset(0); setNameFilter(""); }} className="h-10 rounded-full border border-border px-4 text-sm">Clear user filter</button>}
    </form>
    </div>
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
    {loading ? <PageLoader /> : <>
      {rows.length ? <ul className="grid gap-2" aria-live="polite">{rows.map((row) => <li key={row.id} className="grid gap-1 rounded-xl bg-card p-4 sm:grid-cols-[180px_140px_1fr]">
        <time className="text-xs text-muted-foreground">{new Date(row.at).toLocaleString()}</time>
        <span className="font-semibold">{row.action}</span>
        <span className="break-words text-sm text-muted-foreground">{row.name || "Unknown account"}{row.detail ? ` | ${row.detail}` : ""}</span>
      </li>)}</ul> : <p className="rounded-2xl bg-card p-8 text-center text-muted-foreground">No audit events found.</p>}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">Showing {rows.length} of {total}</span>
        {rows.length < total && <button type="button" disabled={loadingMore} onClick={() => setOffset(rows.length)} className="rounded-full border border-border px-4 py-2 text-sm font-medium disabled:opacity-50">
          {loadingMore ? "Loading more" : `Load ${Math.min(PAGE_SIZE, total - rows.length)} more`}
        </button>}
      </div>
    </>}
  </>;
}

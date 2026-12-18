"use client";

import { useEffect, useState } from "react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { approve, getPending, reject, type Account, type Role } from "@/lib/api";

export default function AccessRequestsPage() {
  const [rows, setRows] = useState<Account[]>([]); const [roles, setRoles] = useState<Record<string, Role>>({}); const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  async function refresh() { setRows(await getPending()); }
  useEffect(() => { refresh().catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  async function decide(name: string, action: "approve" | "reject") { setBusy(name); setError(""); try { if (action === "approve") await approve(name, roles[name] || "user"); else await reject(name); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); } finally { setBusy(""); } }
  return <><PageHead title="Access requests" sub="Review new account requests and choose their role." />{error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}{loading ? <PageLoader /> : rows.length ? <ul className="grid gap-3">{rows.map((row) => <li key={row.name} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{row.name}</p><p className="text-sm text-muted-foreground">Requested {new Date(row.created_at).toLocaleString()}</p></div><select aria-label={`Role for ${row.name}`} value={roles[row.name] || "user"} onChange={(e) => setRoles((old) => ({ ...old, [row.name]: e.target.value as Role }))} className="h-10 rounded-xl border border-border bg-white px-3 text-sm"><option value="user">User</option><option value="admin">Admin</option></select><button disabled={busy === row.name} onClick={() => decide(row.name, "approve")} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve</button><button disabled={busy === row.name} onClick={() => decide(row.name, "reject")} className="rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">Reject</button></li>)}</ul> : <p className="rounded-2xl bg-card p-8 text-center text-muted-foreground">No pending access requests.</p>}</>;
}

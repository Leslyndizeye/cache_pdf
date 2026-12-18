"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { changeRole, deactivate, deleteUser, getUsers, type Account, type Role } from "@/lib/api";
import { useAuth } from "@/components/workspace-gate";

export default function UsersPage() {
  const currentUser = useAuth();
  const [rows, setRows] = useState<Account[]>([]); const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  async function refresh() { setRows(await getUsers()); }
  useEffect(() => { refresh().catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  async function update(name: string, action: "role" | "deactivate", role?: Role) { setBusy(name); setError(""); try { if (action === "role" && role) await changeRole(name, role); else await deactivate(name); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Update failed."); } finally { setBusy(""); } }
  async function remove(name: string) {
    if (!window.confirm(`Permanently delete the account “${name}”? This cannot be undone.`)) return;
    setBusy(name); setError("");
    try { await deleteUser(name); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this user."); }
    finally { setBusy(""); }
  }
  return <><PageHead title="Users" sub="Manage active, pending, and rejected accounts." />{error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}{loading ? <PageLoader /> : <div className="overflow-x-auto rounded-2xl bg-card"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-muted-foreground"><th className="p-4">Account</th><th className="p-4">Status</th><th className="p-4">Role</th><th className="p-4">Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name} className="border-b border-border last:border-0"><td className="p-4 font-medium">{row.name}</td><td className="p-4 capitalize">{row.status}</td><td className="p-4"><select aria-label={`Role for ${row.name}`} value={row.role} disabled={row.status !== "active" || busy === row.name} onChange={(e) => update(row.name, "role", e.target.value as Role)} className="h-9 rounded-lg border border-border bg-white px-2"><option value="user">User</option><option value="admin">Admin</option></select></td><td className="flex items-center gap-2 p-4">{row.status === "active" && <button disabled={busy === row.name || row.name === currentUser.name} onClick={() => update(row.name, "deactivate")} className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition-colors duration-500 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40">Deactivate</button>}{row.name !== currentUser.name && <button type="button" disabled={busy === row.name} onClick={() => void remove(row.name)} aria-label={`Delete user ${row.name}`} title="Delete user" className="grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors duration-500 hover:bg-red-50 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="size-4" /></button>}</td></tr>)}</tbody></table>{rows.length === 0 && <p className="p-8 text-center text-muted-foreground">No users found.</p>}</div>}</>;
}

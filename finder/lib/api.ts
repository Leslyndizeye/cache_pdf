import { DOCS } from "@/lib/mock-data";
import { searchDocs } from "@/lib/search";

export type Role = "admin" | "user";
export type User = { name: string; role: Role };
export type FinderDoc = { id: string; title: string; status: "ready" | "review" | "processing" | "done" | "needs_checking" | "running" | "queued" | "failed"; page?: number; match?: string };
export type Account = { name: string; role: Role; status: "pending" | "active" | "rejected"; created_at: string };
export type AuditEvent = { id: number; name: string | null; action: string; detail: string; at: string };
export type JobItem = { id: string; title: string; status: string };
export type JobsResponse = { total: number; items: JobItem[] };
export type DocumentsPage = { total: number; limit: number; offset: number; items: JobItem[] };

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { ...init, credentials: "same-origin", cache: "no-store" });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.detail || payload.message || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export const getMe = () => call<User>("/me");
export async function signIn(name: string, password: string) {
  const response = await fetch("/api/login", { method: "POST", body: new URLSearchParams({ name, password }), credentials: "same-origin", cache: "no-store" });
  if (response.status >= 400) { const payload = await response.json().catch(() => ({})); throw new Error(payload.detail || "Sign in failed."); }
  return getMe();
}
export const signOut = () => call<{ message: string }>("/logout", { method: "POST" });
export const register = (name: string, password: string) => call<{ message: string }>("/register", { method: "POST", body: new URLSearchParams({ name, password }) });
export async function getStatus(): Promise<Record<string, number>> {
  if (USE_MOCK) return {
    total: DOCS.length,
    queued: 0,
    reading: 1,
    done: DOCS.filter((doc) => doc.status === "ready").length,
    needs_checking: DOCS.filter((doc) => doc.status === "review").length,
    failed: 0,
  };
  return call<Record<string, number>>("/status");
}

export const getJobs = (status: string, limit = 10): Promise<JobsResponse> => USE_MOCK
  ? Promise.resolve((() => {
      const all = DOCS.map((doc) => ({ id: doc.id, title: doc.title, status: doc.status }));
      const items = all.filter((doc) => status === "total" || status === "done" && doc.status === "ready" || status === "needs_checking" && doc.status === "review" || status === "reading" && doc.status === "processing");
      return { total: items.length, items: items.slice(0, limit) };
    })())
  : call<JobsResponse>(`/jobs?status=${encodeURIComponent(status)}&limit=${limit}`);

export const getDocuments = (q: string, limit: number, offset: number): Promise<DocumentsPage> => {
  const params = new URLSearchParams({ q, limit: String(limit), offset: String(offset) });
  return call<DocumentsPage>(`/documents?${params}`);
};

export type DocumentMetadata = { id: string; title: string; status: string };
export const getDocument = (id: string): Promise<DocumentMetadata> => call(`/document/${encodeURIComponent(id)}`);
export const deleteDocument = (id: string) => call<{ id: string; message: string; storage_cleanup_failed: boolean }>(`/document/${encodeURIComponent(id)}`, { method: "DELETE" });

export type SearchPage = { results: FinderDoc[]; message: string; nextCursor: string | null };
export async function searchDocuments(query: string, cursor?: string | null): Promise<SearchPage> {
  if (USE_MOCK) {
    const rows = searchDocs(DOCS, query);
    const start = cursor ? Number(cursor) : 0;
    const next = start + 50 < rows.length ? String(start + 50) : null;
    return { results: rows.slice(start, start + 50).map((doc) => ({ id: doc.id, title: doc.title, status: doc.status })), message: "", nextCursor: next };
  }
  if (query.trim().length < 3) return { results: [], message: "", nextCursor: null };
  const params = new URLSearchParams({ q: query, limit: "50" });
  if (cursor) params.set("cursor", cursor);
  const payload = await call<{ results: { file: string; page: number; match: string; id: number }[]; next_cursor: string | null; message: string }>(`/search?${params}`);
  return { results: payload.results.map((row) => ({ id: String(row.id), title: row.file, status: "ready", page: row.page, match: row.match })), message: payload.message, nextCursor: payload.next_cursor };
}

export const getPending = () => call<Account[]>("/admin/requests");
export const getUsers = (status = "") => call<Account[]>(`/admin/users${status ? `?status=${encodeURIComponent(status)}` : ""}`);
export const approve = (name: string, role: Role) => call(`/admin/requests/${encodeURIComponent(name)}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
export const reject = (name: string) => call(`/admin/requests/${encodeURIComponent(name)}/reject`, { method: "POST" });
export const changeRole = (name: string, role: Role) => call(`/admin/users/${encodeURIComponent(name)}/role`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
export const deactivate = (name: string) => call(`/admin/users/${encodeURIComponent(name)}/deactivate`, { method: "POST" });
export const deleteUser = (name: string) => call<{ name: string; message: string }>(`/admin/users/${encodeURIComponent(name)}`, { method: "DELETE" });
export const getAudit = (limit: number, offset: number, action = "", name = "") => {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (action) params.set("action", action);
  if (name) params.set("name", name);
  return call<{ total: number; limit: number; offset: number; items: AuditEvent[] }>(`/admin/audit?${params}`);
};
export const saveReview = (id: string, display_name: string) => call(`/review/${encodeURIComponent(id)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ display_name }) });

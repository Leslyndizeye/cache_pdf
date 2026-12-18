"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Download, FileText, Loader2, Pencil, Trash2, X } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { useAuth } from "@/components/workspace-gate";
import { deleteDocument, getDocuments, saveReview, type JobItem } from "@/lib/api";

const PAGE_SIZE = 15;
export function AllDocuments() {
  const user = useAuth();
  const [rows, setRows] = useState<JobItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [displayName, setDisplayName] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getDocuments("", PAGE_SIZE, offset)
      .then((page) => {
        if (!live) return;
        setRows(page.items);
        setTotal(page.total);
      })
      .catch((cause) => { if (live) setError(cause instanceof Error ? cause.message : "Could not load documents."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [offset]);
  async function save(doc: JobItem) {
    setBusy(doc.id);
    setError("");
    try {
      await saveReview(doc.id, displayName[doc.id] ?? doc.title);
      const page = await getDocuments("", PAGE_SIZE, offset);
      setRows(page.items);
      setTotal(page.total);
      setEditing(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the correction."); }
    finally { setBusy(""); }
  }
  async function remove(doc: JobItem) {
    if (!window.confirm(`Permanently delete “${doc.title}” and its PDF? This cannot be undone.`)) return;
    setBusy(doc.id);
    setError("");
    try {
      const result = await deleteDocument(doc.id);
      const page = await getDocuments("", PAGE_SIZE, offset);
      if (result.storage_cleanup_failed) setError("The document record was deleted, but its stored PDF could not be fully removed.");
      if (page.items.length === 0 && offset > 0) {
        setLoading(true);
        setOffset(Math.max(0, offset - PAGE_SIZE));
        return;
      }
      setRows(page.items);
      setTotal(page.total);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this PDF."); }
    finally { setBusy(""); }
  }

  return <>
    <PageHead title="All documents" sub="Browse the archive and open a PDF. Search text inside scans from the Search page." />
    {error && <p role="alert" className="mb-4 rounded-xl bg-card p-4 text-sm text-destructive">{error}</p>}
    {loading ? <PageLoader /> : rows.length ? <>
      <ul className="grid gap-3">{rows.map((doc) => <li key={doc.id} className="grid gap-3 rounded-2xl bg-card p-4 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-[5px] hover:shadow-lg sm:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 flex-none place-items-center rounded-xl bg-accent text-primary"><FileText className="size-5" /></span><span className="min-w-0 flex-1"><Link href={`/documents/${encodeURIComponent(doc.id)}`} className="block truncate font-semibold text-primary hover:underline">{doc.title}</Link><span className="mt-1 block text-sm text-muted-foreground">{doc.status}</span></span></div>
        {user.role === "admin" && editing === doc.id && <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><input autoFocus value={displayName[doc.id] ?? doc.title} onChange={(event) => setDisplayName((current) => ({ ...current, [doc.id]: event.target.value }))} maxLength={80} aria-label={`Correct display name for ${doc.title}`} className="h-10 min-w-48 flex-1 rounded-lg border border-border bg-white px-3 text-sm" /><button type="button" disabled={busy === doc.id} onClick={() => void save(doc)} aria-label="Save document name" className="grid size-10 place-items-center rounded-full bg-primary text-white disabled:opacity-50">{busy === doc.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}</button><button type="button" onClick={() => setEditing(null)} aria-label="Cancel name edit" className="grid size-10 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button></div>}
        <div className="flex items-center justify-end gap-1 sm:col-start-2 sm:row-start-1">
          <a href={`/api/file/${encodeURIComponent(doc.id)}?download=true`} aria-label={`Download ${doc.title}`} title="Download PDF" className="grid size-9 flex-none place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"><Download className="size-4" /></a>
          {user.role === "admin" && editing !== doc.id && <button type="button" onClick={() => { setDisplayName((current) => ({ ...current, [doc.id]: doc.title })); setEditing(doc.id); }} aria-label={`Edit name for ${doc.title}`} title="Edit name" className="grid size-9 flex-none place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"><Pencil className="size-4" /></button>}
          {user.role === "admin" && <button type="button" disabled={busy === doc.id} onClick={() => void remove(doc)} aria-label={`Delete PDF ${doc.title}`} title="Delete PDF" className="grid size-9 flex-none place-items-center rounded-full text-muted-foreground transition-colors duration-500 hover:bg-red-50 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="size-4" /></button>}
        </div>
      </li>)}</ul>
      <div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))} · {total} documents</span><div className="flex gap-2"><button type="button" disabled={offset === 0 || loading} onClick={() => { setError(""); setLoading(true); setOffset(Math.max(0, offset - PAGE_SIZE)); }} className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-40">Previous</button><button type="button" disabled={offset + PAGE_SIZE >= total || loading} onClick={() => { setError(""); setLoading(true); setOffset(offset + PAGE_SIZE); }} className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-40">Next</button></div></div>
    </> : <p className="rounded-2xl bg-card p-8 text-center text-muted-foreground">No documents found.</p>}
  </>;
}

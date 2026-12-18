"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { getJobs, saveReview, type JobItem } from "@/lib/api";

export function ReviewView() {
  const [rows, setRows] = useState<JobItem[]>([]);
  const [displayName, setDisplayName] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const result = await getJobs("needs_checking", 100);
    setRows(result.items);
  }

  useEffect(() => {
    refresh().catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load file names to review."))
      .finally(() => setLoading(false));
  }, []);

  async function save(doc: JobItem) {
    setBusy(doc.id);
    setError("");
    try {
      await saveReview(doc.id, displayName[doc.id] ?? doc.title);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the correction.");
    } finally {
      setBusy("");
    }
  }

  return <>
    <PageHead title="File names to review" sub="Check these document names and correct them where needed." />
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
    {loading ? <PageLoader /> : rows.length ? <ul className="grid gap-3">{rows.map((doc) => <li key={doc.id} className="grid gap-3 rounded-2xl bg-card p-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0"><Link href={`/documents/${encodeURIComponent(doc.id)}`} className="truncate font-semibold text-primary hover:underline">{doc.title}</Link><p className="text-sm text-muted-foreground">Needs checking</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={displayName[doc.id] ?? doc.title} onChange={(event) => setDisplayName((current) => ({ ...current, [doc.id]: event.target.value }))} maxLength={80} aria-label={`Correct display name for ${doc.title}`} placeholder="Display name" className="h-10 min-w-48 rounded-lg border border-border bg-white px-3" />
        <button disabled={busy === doc.id} onClick={() => void save(doc)} className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50">{busy === doc.id ? "Saving" : "Save"}</button>
      </div>
    </li>)}</ul> : <p className="rounded-2xl bg-card p-8 text-center text-muted-foreground">Nothing needs review right now.</p>}
  </>;
}


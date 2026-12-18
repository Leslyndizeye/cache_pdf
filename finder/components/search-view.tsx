"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { DocRow } from "@/components/doc-row";
import { searchDocuments, type FinderDoc } from "@/lib/api";

const PAGE_SIZE = 6;

export function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [debounced, setDebounced] = useState(query);
  const [results, setResults] = useState<FinderDoc[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const sentinel = useRef<HTMLLIElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(query);
      setShown(PAGE_SIZE);
      router.replace(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, router]);

  useEffect(() => {
    let live = true;
    inFlight.current = false;
    setBusy(true); setError(""); setResults([]); setNextCursor(null); setHasMore(false); setShown(PAGE_SIZE);
    searchDocuments(debounced).then((page) => {
      if (live) { setResults(page.results); setNextCursor(page.nextCursor); setHasMore(Boolean(page.nextCursor)); }
    }).catch((cause) => {
      if (live) setError(cause instanceof Error ? cause.message : "Search could not be completed.");
    }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [debounced]);

  useEffect(() => {
    const element = sentinel.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      if (shown < results.length) { setShown((count) => Math.min(count + PAGE_SIZE, results.length)); return; }
      if (!hasMore || !nextCursor || inFlight.current) return;
      inFlight.current = true; setBusy(true);
      searchDocuments(debounced, nextCursor).then((page) => {
        setResults((current) => [...current, ...page.results]);
        setNextCursor(page.nextCursor); setHasMore(Boolean(page.nextCursor));
      }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load more results."))
        .finally(() => { inFlight.current = false; setBusy(false); });
    }, { rootMargin: "240px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [results.length, shown, hasMore, nextCursor, debounced]);

  return <div>
    <section>
      <div className="relative"><label htmlFor="q" className="sr-only">Search documents</label><Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-primary" aria-hidden /><input id="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all document text and details" className="h-14 w-full rounded-full bg-card pl-14 pr-5 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary" /></div>
      <p className="mt-4 text-sm text-muted-foreground" aria-live="polite"><b className="text-foreground">{results.length}{hasMore ? "+" : ""}</b> {results.length === 1 && !hasMore ? "document" : "documents"} loaded{busy ? " · Searching…" : ""}</p>
      {error ? <p role="alert" className="mt-6 rounded-2xl bg-card p-8 text-center text-destructive">{error}</p> : results.length === 0 ? <p className="mt-6 rounded-2xl bg-card p-8 text-center text-muted-foreground">{debounced.trim().length < 3 ? "Enter at least three characters to search." : busy ? "Searching the archive…" : "No documents match. Check the number for typing errors, or try fewer words."}</p> : <ul className="mt-3 grid gap-3">
        {results.slice(0, shown).map((doc) => <DocRow key={`${doc.id}-${doc.page ?? 0}`} doc={doc} />)}
        {(shown < results.length || hasMore) && <li ref={sentinel} aria-hidden className="h-10 animate-pulse rounded-2xl bg-card/60" />}
      </ul>}
    </section>
  </div>;
}

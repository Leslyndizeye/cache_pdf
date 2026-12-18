export function PdfViewerSkeleton() {
  return <div className="flex h-[calc(100svh-14rem)] min-h-[28rem] animate-pulse overflow-hidden rounded-2xl border border-border bg-muted" aria-label="Loading PDF viewer" role="status">
    <aside aria-hidden="true" className="hidden w-52 shrink-0 border-r border-border bg-muted/50 p-3 md:block"><div className="mb-4 h-4 w-24 rounded bg-border" /><div className="grid gap-3">{Array.from({ length: 5 }, (_, i) => <div key={i} className="grid gap-2 rounded-xl border border-border bg-card p-2"><div className="aspect-[3/4] rounded bg-muted" /><div className="mx-auto h-3 w-10 rounded bg-muted" /></div>)}</div></aside>
    <div className="flex min-w-0 flex-1 flex-col"><div className="h-12 border-b border-border bg-card" /><div className="flex-1 p-6 sm:p-10"><div className="mx-auto h-full max-w-2xl rounded-xl bg-card shadow-sm" /></div></div>
  </div>;
}

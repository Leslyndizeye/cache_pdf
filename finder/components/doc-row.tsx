import Link from "next/link";
import { Download, FileText } from "lucide-react";
import type { FinderDoc } from "@/lib/api";

const STATUS: Record<string, string> = { ready: "Ready", done: "Ready", review: "Needs review", needs_checking: "Needs review", processing: "Processing", running: "Reading", queued: "Queued", failed: "Failed" };

export function DocRow({ doc }: { doc: FinderDoc }) {
  const params = new URLSearchParams();
  if (doc.page) params.set("page", String(doc.page));
  const search = params.toString();
  const query = search ? `?${search}` : "";
  return <li className="flex items-start gap-4 rounded-2xl bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
    <span className="grid size-11 flex-none place-items-center rounded-xl bg-accent text-primary"><FileText className="size-5" /></span>
    <div className="min-w-0 flex-1">
      <Link href={`/documents/${doc.id}${query}`} className="block truncate font-semibold hover:underline">{doc.title}</Link>
      <p className="mt-0.5 text-sm text-muted-foreground">{doc.page ? `Page ${doc.page}` : STATUS[doc.status] || doc.status}{doc.match ? ` · ${formatMatch(doc.match)}` : ""}</p>
    </div>
    <div className="flex flex-none flex-col items-end gap-2"><span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{STATUS[doc.status] || doc.status}</span><a href={`/api/file/${encodeURIComponent(doc.id)}?download=true`} aria-label={`Download ${doc.title}`} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"><Download className="size-[18px]" /></a></div>
  </li>;
}

function formatMatch(match: string) {
  if (match.toLowerCase().startsWith("different number")) return "DIFFERENT NUMBER";
  if (match === "exact") return "Exact match";
  if (match === "partial") return "Partial match";
  return "Close match";
}

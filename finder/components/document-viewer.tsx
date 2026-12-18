"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { PageLoader } from "@/components/loading-ui/page-loader";
import type { PdfViewerHandle } from "@/components/ui/pdf-viewer";
import { PdfViewerSkeleton } from "@/components/ui/pdf-viewer-skeleton";
import { getDocument, type DocumentMetadata } from "@/lib/api";
import { useAuth } from "@/components/workspace-gate";

const PdfViewer = dynamic(() => import("@/components/ui/pdf-viewer").then((module) => module.PdfViewer), {
  ssr: false,
  loading: () => <PdfViewerSkeleton />,
});

export function DocumentViewer({ id }: { id: string }) {
  const user = useAuth();
  const params = useSearchParams();
  const initialPage = Math.max(1, Number(params.get("page")) || 1);
  const caseId = params.get("case");
  const viewerRef = useRef<PdfViewerHandle>(null);
  const [doc, setDoc] = useState<DocumentMetadata | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    let pollTimer: number | undefined;
    const load = async () => {
      try {
        const metadata = await getDocument(id);
        if (!live) return;
        setError("");
        setDoc(metadata);
        setLoading(false);
        if (!['done', 'failed'].includes(metadata.status)) pollTimer = window.setTimeout(load, 2000);
      } catch (cause) {
        if (live) { setError(cause instanceof Error ? cause.message : "Could not load this PDF."); setLoading(false); }
      }
    };
    void load();
    return () => { live = false; if (pollTimer) window.clearTimeout(pollTimer); };
  }, [id]);

  useEffect(() => { viewerRef.current?.scrollToPage(initialPage); }, [initialPage]);

  if (error) return <p role="alert" className="rounded-2xl bg-card p-6 text-destructive">{error}</p>;
  if (loading || !doc || doc.id !== id) return <PageLoader />;

  const fileUrl = `/api/file/${encodeURIComponent(id)}`;
  const initialQuery = params.get("q") ?? "";
  return <>
    <PageHead title={doc.title} sub={doc.status === "done" ? "Ready" : doc.status}>
      <Link href={caseId ? `/cases?id=${encodeURIComponent(caseId)}` : "/search"} className="inline-flex h-10 items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />{caseId ? "Back to related documents" : "Back to search"}</Link>
    </PageHead>
    <PdfViewer key={id} ref={viewerRef} src={fileUrl} documentId={id} title={doc.title} status={doc.status} initialPage={initialPage} initialQuery={initialQuery} isAdmin={user.role === "admin"} />
  </>;
}

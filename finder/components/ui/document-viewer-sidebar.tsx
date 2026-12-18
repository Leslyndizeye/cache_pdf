"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useThumbnailCapability } from "@embedpdf/plugin-thumbnail/react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export function useElementWidth<T extends HTMLElement>(elementRef: RefObject<T | null>) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    setWidth(element.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, [elementRef]);
  return width;
}

export function useInlineThumbnailSidebar() {
  const [open, setOpen] = useState(true);
  const [width, setWidth] = useState(196);
  return { open, setOpen, width, setWidth };
}

export function DocumentViewerSidebarSkeleton({ className }: { className?: string }) {
  return <aside aria-hidden="true" className={cn("hidden w-52 shrink-0 border-r border-border bg-muted/50 p-3 md:block", className)}>
    <div className="mb-4 h-4 w-24 animate-pulse rounded bg-border" />
    <div className="grid gap-3">{Array.from({ length: 5 }, (_, i) => <div key={i} className="grid gap-2 rounded-xl border border-border bg-card p-2"><div className="aspect-[3/4] animate-pulse rounded bg-muted" /><div className="mx-auto h-3 w-10 animate-pulse rounded bg-muted" /></div>)}</div>
  </aside>;
}

export function DocumentViewerThumbnailSidebar({
  documentId, totalPages, currentPage, onSelectPage, className,
}: { documentId: string; totalPages: number; currentPage: number; onSelectPage: (page: number) => void; className?: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  useElementWidth(viewportRef);
  const { provides } = useThumbnailCapability();
  const scope = useMemo(() => provides?.forDocument(documentId), [provides, documentId]);
  const renderThumbnail = useCallback((pageIndex: number, dpr: number) => scope?.renderThumb(pageIndex, dpr).toPromise(), [scope]);
  const sidebar = useInlineThumbnailSidebar();
  return <aside aria-label="Document pages" className={cn("hidden shrink-0 border-r border-border bg-muted/50 transition-[width] md:block", className)} style={{ width: sidebar.open ? sidebar.width : 44 }}>
    <div className="flex h-12 items-center gap-2 border-b border-border px-2"><button type="button" onClick={() => sidebar.setOpen(!sidebar.open)} aria-expanded={sidebar.open} aria-label={sidebar.open ? "Collapse page thumbnails" : "Expand page thumbnails"} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted">{sidebar.open ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}</button>{sidebar.open && <><p className="flex-1 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">PAGES <span className="ml-1 tabular-nums">{totalPages}</span></p><input type="range" min={160} max={320} value={sidebar.width} onChange={(event) => sidebar.setWidth(Number(event.target.value))} aria-label="Thumbnail sidebar width" className="w-12 accent-primary" /></>}</div>
    {sidebar.open && <ScrollArea className="h-[calc(100%-3rem)]" viewportRef={viewportRef} scrollFade>
      <ol className="grid gap-2 p-3">{Array.from({ length: totalPages }, (_, index) => {
        const page = index + 1;
        return <li key={page}><button type="button" onClick={() => onSelectPage(page)} aria-current={currentPage === page ? "page" : undefined} className={cn("grid w-full gap-1.5 rounded-xl border p-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-primary", currentPage === page ? "border-primary bg-accent" : "border-border bg-card hover:border-primary/50")}>
          <LazyThumbnail pageIndex={index} pageNumber={page} render={renderThumbnail} />
          <span className="text-[11px] font-medium text-muted-foreground">Page {page}</span>
        </button></li>;
      })}</ol>
    </ScrollArea>}
  </aside>;
}

function LazyThumbnail({ pageIndex, pageNumber, render }: { pageIndex: number; pageNumber: number; render?: (pageIndex: number, dpr: number) => Promise<Blob> | undefined }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState("");
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: "160px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let live = true; let objectUrl = "";
    if (visible && render) render(pageIndex, window.devicePixelRatio || 1)?.then((blob) => { if (live) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } }).catch(() => undefined);
    return () => { live = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [visible, render, pageIndex]);
  return <div ref={hostRef} className="grid aspect-[3/4] place-items-center overflow-hidden rounded-lg bg-muted" aria-label={`Thumbnail for page ${pageNumber}`}>
    {url ? <img src={url} alt="" className="size-full object-contain" loading="lazy" /> : <span className="text-2xl font-semibold text-primary/35">{pageNumber}</span>}
  </div>;
}

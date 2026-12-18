"use client";

import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist/types/src/display/api";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Expand, Maximize, Minus, PanelLeft, Plus, RotateCw, Scan, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { saveReview } from "@/lib/api";
import { PdfViewerSkeleton } from "./pdf-viewer-skeleton";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

export type PdfViewerHandle = { scrollToPage: (page: number) => void };
export type PdfViewerProps = {
  src: string;
  documentId: string;
  title: string;
  status?: string;
  initialPage?: number;
  initialQuery?: string;
  isAdmin?: boolean;
  className?: string;
};

const ICON_BUTTON = "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground transition-colors duration-500 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none";

export const PdfViewer = forwardRef<PdfViewerHandle, PdfViewerProps>(function PdfViewer({ src, documentId, title, status = "done", initialPage = 1, initialQuery = "", isAdmin = false, className }, ref) {
  const searchParams = useSearchParams();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [query, setQuery] = useState(initialQuery);
  const [matchPages, setMatchPages] = useState<number[]>([]);
  const [matchIndex, setMatchIndex] = useState(-1);
  const [thumbsOpen, setThumbsOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [fitMode, setFitMode] = useState<"width" | "page" | null>(null);
  const [displayName, setDisplayName] = useState(title);
  const [savingName, setSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState("");
  const [renderedPages, setRenderedPages] = useState<Set<number>>(() => new Set());
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef(new Map<number, HTMLDivElement>());
  const queryCache = useRef(new Map<number, string>());
  const currentPageRef = useRef(page);
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  useEffect(() => { currentPageRef.current = page; }, [page]);

  const scrollToPage = useCallback((target: number) => {
    const safePage = Math.max(1, Math.min(pdf?.numPages ?? 1, Math.floor(target || 1)));
    setPage(safePage);
    pageRefs.current.get(safePage)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pdf]);

  useImperativeHandle(ref, () => ({ scrollToPage }), [scrollToPage]);

  useEffect(() => {
    if (status !== "done") return;
    let active = true;
    let timer = 0;
    const task = pdfjs.getDocument({
      url: src,
      withCredentials: true,
      rangeChunkSize: 64 * 1024,
      disableRange: false,
      disableStream: false,
      cMapUrl: "/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/pdfjs/standard_fonts/",
      wasmUrl: "/pdfjs/wasm/",
    });
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      if (active && total > 0) setProgress(Math.min(99, Math.round(loaded * 100 / total)));
    };
    timer = window.setTimeout(() => {
      if (!active) return;
      setError("The request took longer than 20 seconds. Check your connection and retry.");
      void task.destroy();
    }, 20_000);
    task.promise.then((document) => {
      if (!active) { void task.destroy(); return; }
      window.clearTimeout(timer);
      setProgress(100);
      setError("");
      setPdf(document);
      setRenderedPages(new Set());
      queryCache.current.clear();
    }).catch((cause: unknown) => {
      if (!active) return;
      window.clearTimeout(timer);
      setError(pdfErrorMessage(cause));
    });
    return () => { active = false; window.clearTimeout(timer); void task.destroy(); };
  }, [src, retry, status]);

  useEffect(() => {
    if (!pdf) return;
    const root = viewportRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        const pageNumber = Number(element.dataset.page);
        setRenderedPages((old) => {
          const next = new Set(old);
          if (entry.isIntersecting) next.add(pageNumber);
          else next.delete(pageNumber);
          return next;
        });
        if (entry.isIntersecting && entry.intersectionRatio > 0.12) {
          setPage(pageNumber);
          updatePageUrl(pageNumber, query, searchParams.toString());
        }
      }
    }, { root, rootMargin: "1000px 0px", threshold: [0, 0.12] });
    for (const node of pageRefs.current.values()) observer.observe(node);
    return () => observer.disconnect();
  }, [pdf, query, searchParams]);

  useEffect(() => {
    if (!pdf) return;
    const frame = window.requestAnimationFrame(() => scrollToPage(initialPage));
    return () => window.cancelAnimationFrame(frame);
  }, [pdf, initialPage, scrollToPage]);

  useEffect(() => {
    if (!pdf) return;
    const container = viewportRef.current;
    if (!container) return;
    let cancelled = false;
    const measure = async () => {
      const first = await pdf.getPage(1);
      if (cancelled) return;
      const base = first.getViewport({ scale: 1, rotation });
      const width = Math.max(240, container.clientWidth - 48);
      const height = Math.max(240, container.clientHeight - 48);
      setScale(fitMode === "page" ? Math.min(width / base.width, height / base.height) : width / base.width);
    };
    if (fitMode) void measure();
    const observer = new ResizeObserver(() => { if (fitMode) void measure(); });
    observer.observe(container);
    return () => { cancelled = true; observer.disconnect(); };
  }, [fitMode, pdf, rotation]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    if (!query.trim()) {
      const timer = window.setTimeout(() => { if (!cancelled) { setMatchPages([]); setMatchIndex(-1); } }, 0);
      return () => { cancelled = true; window.clearTimeout(timer); };
    }
    const find = async () => {
      const found: number[] = [];
      const needle = query.trim().toLocaleLowerCase();
      for (let n = 1; n <= pdf.numPages; n++) {
        let text = queryCache.current.get(n);
        if (text === undefined) {
          const content = await (await pdf.getPage(n)).getTextContent();
          text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
          queryCache.current.set(n, text);
        }
        if (text.toLocaleLowerCase().includes(needle)) found.push(n);
        if (cancelled) return;
      }
      setMatchPages(found);
      setMatchIndex(found.length ? Math.max(0, found.indexOf(currentPageRef.current)) : -1);
    };
    void find().catch(() => { if (!cancelled) { setMatchPages([]); setMatchIndex(-1); } });
    return () => { cancelled = true; };
  }, [pdf, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault(); document.getElementById("pdf-search")?.focus();
      } else if (event.key === "PageDown" || event.key === "ArrowRight") {
        if (!isTyping(event.target)) { event.preventDefault(); scrollToPage(page + 1); }
      } else if (event.key === "PageUp" || event.key === "ArrowLeft") {
        if (!isTyping(event.target)) { event.preventDefault(); scrollToPage(page - 1); }
      } else if ((event.key === "+" || event.key === "=" || event.key === "-" || event.key === "_" ) && !isTyping(event.target)) {
        event.preventDefault(); setFitMode(null); setScale((current) => Math.max(0.35, Math.min(3, current + (event.key === "-" || event.key === "_" ? -0.1 : 0.1))));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [page, scrollToPage]);

  const goToMatch = (direction: -1 | 1) => {
    if (!matchPages.length) return;
    const nextIndex = (matchIndex + direction + matchPages.length) % matchPages.length;
    setMatchIndex(nextIndex);
    scrollToPage(matchPages[nextIndex]);
  };
  const setPageNumber = (value: string) => {
    const number = Number(value);
    if (Number.isFinite(number) && pdf) scrollToPage(number);
  };
  const rotate = () => { setFitMode(null); setRotation((value) => (value + 90) % 360); };
  const saveDisplayName = async () => {
    setSavingName(true); setNameMessage("");
    try { await saveReview(String(documentId), displayName); setNameMessage("Name saved."); }
    catch (cause) { setNameMessage(cause instanceof Error ? cause.message : "Could not save the name."); }
    finally { setSavingName(false); }
  };
  const pageList = pdf ? Array.from({ length: pdf.numPages }, (_, index) => index + 1) : [];
  const downloadUrl = `${src}?download=true`;

  if (status !== "done") return <div role="status" className="grid min-h-96 place-items-center rounded-2xl border border-border bg-card p-8 text-center"><div><p className="font-semibold">{status === "failed" ? "This PDF could not be processed." : "This PDF is still being processed."}</p><p className="mt-2 text-sm text-muted-foreground">Current status: {status}. {status !== "failed" && "Finder will check again automatically."}</p></div></div>;
  if (error) return <section role="alert" className="grid min-h-96 place-items-center rounded-2xl border border-border bg-card p-6 text-center"><div className="max-w-lg"><p className="font-semibold">The PDF could not be opened: {error}</p><div className="mt-5 flex flex-wrap justify-center gap-3"><button type="button" onClick={() => { setError(""); setPdf(null); setRetry((n) => n + 1); }} className="cursor-pointer rounded-full bg-primary px-5 py-2 text-sm font-semibold text-white transition-colors duration-500 hover:bg-primary/90">Retry</button><a href={downloadUrl} className="cursor-pointer rounded-full border border-border px-5 py-2 text-sm font-semibold transition-colors duration-500 hover:bg-accent">Download</a><a href={src} target="_blank" rel="noreferrer" className="cursor-pointer rounded-full border border-border px-5 py-2 text-sm font-semibold transition-colors duration-500 hover:bg-accent">Open in new tab</a></div></div></section>;
  if (!pdf) return <div className="relative"><PdfViewerSkeleton /><p role="status" className="sr-only">Loading PDF {progress}%</p></div>;

  return <section aria-label={`PDF viewer: ${title}`} className={cn("overflow-hidden rounded-2xl border border-border bg-card", className)}>
    <div className="flex min-h-12 flex-wrap items-center gap-1 border-b border-border bg-card p-2" role="toolbar" aria-label="PDF controls">
      <button type="button" className={ICON_BUTTON} title="Show or hide thumbnails" aria-label="Show or hide thumbnails" aria-expanded={thumbsOpen} onClick={() => setThumbsOpen((v) => !v)}><PanelLeft className="size-4" /></button>
      <label className="sr-only" htmlFor="pdf-page-number">Page number</label><input id="pdf-page-number" type="number" min={1} max={pdf.numPages} value={page} onChange={(event) => setPageNumber(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") setPageNumber(event.currentTarget.value); }} className="h-8 w-14 rounded-md border border-border bg-background text-center text-xs tabular-nums" />
      <span className="whitespace-nowrap text-xs text-muted-foreground">of {pdf.numPages}</span>
      <button type="button" className={ICON_BUTTON} title="Zoom out" aria-label="Zoom out" onClick={() => { setFitMode(null); setScale((v) => Math.max(0.35, v - 0.1)); }}><Minus className="size-4" /></button>
      <span className="w-12 text-center text-xs tabular-nums">{Math.round(scale * 100)}%</span>
      <button type="button" className={ICON_BUTTON} title="Zoom in" aria-label="Zoom in" onClick={() => { setFitMode(null); setScale((v) => Math.min(3, v + 0.1)); }}><Plus className="size-4" /></button>
      <button type="button" className={ICON_BUTTON} title="Fit width" aria-label="Fit width" onClick={() => setFitMode("width")}><Scan className="size-4" /></button>
      <button type="button" className={ICON_BUTTON} title="Fit page" aria-label="Fit page" onClick={() => setFitMode("page")}><Maximize className="size-4" /></button>
      <button type="button" className={ICON_BUTTON} title="Rotate pages" aria-label="Rotate pages" onClick={rotate}><RotateCw className="size-4" /></button>
      <div className="flex min-w-32 flex-1 items-center gap-1">
        <Search aria-hidden className="ml-1 size-4 shrink-0 text-muted-foreground" />
        <label className="sr-only" htmlFor="pdf-search">Find text in PDF</label><input id="pdf-search" value={query} onChange={(event) => { setQuery(event.target.value); updatePageUrl(page, event.target.value, searchParams.toString()); }} onKeyDown={(event) => { if (event.key === "Enter") goToMatch(1); }} placeholder="Find in PDF" className="h-8 min-w-16 flex-1 bg-transparent px-1 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary" />
        {query && <span className="whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">{matchPages.length ? `${Math.max(matchIndex + 1, 1)} / ${matchPages.length}` : "0 matches"}</span>}
        <button type="button" className={ICON_BUTTON} title="Previous match" aria-label="Previous match" disabled={!matchPages.length} onClick={() => goToMatch(-1)}><ChevronLeft className="size-4" /></button>
        <button type="button" className={ICON_BUTTON} title="Next match" aria-label="Next match" disabled={!matchPages.length} onClick={() => goToMatch(1)}><ChevronRight className="size-4" /></button>
      </div>
      <button type="button" className={ICON_BUTTON} title="Show or hide document details" aria-label="Show or hide document details" aria-expanded={detailsOpen} onClick={() => setDetailsOpen((v) => !v)}><PanelLeft className="size-4 rotate-180" /></button>
      <button type="button" className={ICON_BUTTON} title="Full screen" aria-label="Full screen" onClick={(event) => { const section = event.currentTarget.closest("section"); if (section?.requestFullscreen) void section.requestFullscreen(); }}><Expand className="size-4" /></button>
      <a href={src} target="_blank" rel="noreferrer" className="inline-flex h-9 cursor-pointer items-center rounded-full px-3 text-xs font-semibold text-primary transition-colors duration-500 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">Open in new tab</a>
      <a href={downloadUrl} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-white transition-colors duration-500 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-primary"><Download className="size-4" />Download</a>
    </div>
    <div className="relative flex h-[min(78vh,900px)] min-h-[28rem]">
      <aside aria-label="PDF page thumbnails" className={cn("absolute inset-y-0 left-0 z-10 w-40 shrink-0 overflow-y-auto border-r border-border bg-muted/95 p-2 shadow-lg backdrop-blur-sm sm:relative sm:z-0 sm:bg-muted/40 sm:shadow-none sm:backdrop-blur-0", thumbsOpen ? "block" : "hidden sm:block", !thumbsOpen && "sm:hidden")}>
        <button type="button" onClick={() => setThumbsOpen(false)} className="mb-2 inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors duration-500 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-primary sm:hidden"><X className="size-4" />Close pages</button>
        {pageList.map((n) => <Thumbnail key={n} pdf={pdf} pageNumber={n} active={n === page} onSelect={() => { scrollToPage(n); setThumbsOpen(false); }} />)}
      </aside>
      <div ref={viewportRef} className="min-w-0 flex-1 overflow-auto bg-[#e8ece9] p-4" onTouchStart={(event) => { if (event.touches.length === 2) pinchRef.current = { distance: touchDistance(event.touches[0], event.touches[1]), scale }; }} onTouchMove={(event) => { if (event.touches.length === 2 && pinchRef.current) { event.preventDefault(); setFitMode(null); setScale(Math.max(0.35, Math.min(3, pinchRef.current.scale * touchDistance(event.touches[0], event.touches[1]) / pinchRef.current.distance))); } }} onTouchEnd={() => { pinchRef.current = null; }}>
        {pageList.map((n) => <div key={n} data-page={n} ref={(node) => { if (node) pageRefs.current.set(n, node); else pageRefs.current.delete(n); }} className="mx-auto mb-5 w-fit max-w-full scroll-mt-4">
          {renderedPages.has(n) ? <PdfPage pdf={pdf} pageNumber={n} scale={scale} rotation={rotation} query={query} /> : <div aria-hidden className="mx-auto aspect-[0.707] w-[min(100%,720px)] min-w-64 animate-pulse rounded-md bg-white shadow-md" />}
          <p className="sr-only">Page {n} of {pdf.numPages}</p>
        </div>)}
      </div>
      {detailsOpen && <aside aria-label="Document details" className="hidden w-64 shrink-0 overflow-y-auto border-l border-border bg-card p-4 xl:block"><h2 className="text-sm font-semibold">Document details</h2><dl className="mt-4 grid gap-3 text-sm"><div><dt className="text-xs text-muted-foreground">Name</dt><dd className="mt-0.5 break-words">{title}</dd></div><div><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-0.5 capitalize">{status}</dd></div></dl>{isAdmin && <div className="mt-6 border-t border-border pt-4"><label htmlFor="correct-display-name" className="text-xs font-medium">Correct display name</label><input id="correct-display-name" value={displayName} maxLength={80} onChange={(event) => setDisplayName(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" /><button type="button" disabled={savingName || !displayName.trim()} onClick={() => void saveDisplayName()} className="mt-2 h-9 w-full cursor-pointer rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors duration-500 hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">{savingName ? "Saving…" : "Save name"}</button>{nameMessage && <p role="status" className="mt-2 break-words text-xs text-muted-foreground">{nameMessage}</p>}</div>}</aside>}
    </div>
    <span className="sr-only" aria-live="polite">Page {page} of {pdf.numPages}</span>
  </section>;
});

function PdfPage({ pdf, pageNumber, scale, rotation, query }: { pdf: PDFDocumentProxy; pageNumber: number; scale: number; rotation: number; query: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [textItems, setTextItems] = useState<Array<{ str: string; left: number; top: number; width: number; height: number; angle: number }>>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let task: RenderTask | undefined;
    const draw = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale, rotation });
        if (cancelled) return;
        setSize({ width: viewport.width, height: viewport.height });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas rendering is unavailable in this browser.");
        task = page.render({ canvas, canvasContext: context, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0], background: "#ffffff" });
        await task.promise;
        const text = await page.getTextContent();
        if (cancelled) return;
        setTextItems(text.items.flatMap((item) => {
          if (!("str" in item) || !item.str) return [];
          const transform = pdfjs.Util.transform(viewport.transform, item.transform);
          const height = Math.hypot(transform[2], transform[3]);
          return [{ str: item.str, left: transform[4], top: transform[5] - height, width: Math.max(1, item.width * viewport.scale), height: Math.max(1, height * 1.2), angle: Math.atan2(transform[1], transform[0]) }];
        }));
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void draw();
    return () => { cancelled = true; task?.cancel(); };
  }, [pdf, pageNumber, scale, rotation]);
  if (failed) return <div role="alert" className="grid h-96 w-[min(80vw,720px)] place-items-center bg-white p-6 text-center text-sm text-destructive">This page could not be rendered. Retry opening the PDF.</div>;
  return <div className="relative mx-auto max-w-full overflow-hidden bg-white shadow-md" style={{ width: size.width || undefined, height: size.height || undefined, minHeight: 160 }}>
    <canvas ref={canvasRef} aria-label={`Page ${pageNumber}`} className="block max-w-full" />
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">{textItems.map((item, i) => {
      const matched = !!query.trim() && item.str.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
      return <span key={i} className={matched ? "pdf-ocr-match" : "pdf-ocr-text"} style={{ left: item.left, top: item.top, width: item.width, height: item.height, fontSize: item.height / 1.2, transform: `rotate(${item.angle}rad)` }}>{item.str}</span>;
    })}</div>
  </div>;
}

function Thumbnail({ pdf, pageNumber, active, onSelect }: { pdf: PDFDocumentProxy; pageNumber: number; active: boolean; onSelect: () => void }) {
  const hostRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { root: node.parentElement, rootMargin: "180px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    const draw = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const scale = 136 / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale });
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        canvas.width = viewport.width; canvas.height = viewport.height;
        const context = canvas.getContext("2d", { alpha: false });
        if (context) { task = page.render({ canvas, canvasContext: context, viewport, background: "#ffffff" }); await task.promise; }
      } catch { /* Keep the thumbnail placeholder; the main page reports render errors. */ }
    };
    void draw();
    return () => { cancelled = true; task?.cancel(); };
  }, [pdf, pageNumber, visible]);
  return <button ref={hostRef} type="button" onClick={onSelect} title={`Go to page ${pageNumber}`} aria-label={`Go to page ${pageNumber}`} aria-current={active ? "page" : undefined} className={cn("mb-2 block w-full cursor-pointer rounded-lg border p-1.5 text-center transition-[border-color,box-shadow,transform] duration-500 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none", active ? "border-primary bg-accent" : "border-border bg-card hover:border-primary/50")}>
    <div className="flex min-h-28 items-center justify-center overflow-hidden rounded bg-muted"><canvas ref={canvasRef} className="max-w-full" /></div><span className="mt-1 block text-[11px] text-muted-foreground">{pageNumber}</span>
  </button>;
}

function pdfErrorMessage(cause: unknown) {
  const error = cause as { name?: string; message?: string };
  const message = error?.message || "The server did not return a readable PDF.";
  if (/401|unauthorized|not authenticated/i.test(message)) return "Your session has ended. Sign in again, then reopen this PDF.";
  if (/403|forbidden/i.test(message)) return "Your account does not have permission to open this PDF.";
  if (/404|not found/i.test(message)) return "This PDF was not found in private storage.";
  if (error?.name === "PasswordException" || /password/i.test(message)) return "This PDF is password protected. Remove its password and upload it again.";
  if (error?.name === "InvalidPDFException" || error?.name === "MissingPDFException" || /invalid pdf|corrupt|format error/i.test(message)) return "The file is damaged or is not a valid PDF.";
  const status = message.match(/(?:server response|status code)\s*\(?([45]\d\d)\)?/i)?.[1];
  if (status === "401") return "Your session has ended. Sign in again, then reopen this PDF.";
  if (status === "403") return "Your account does not have permission to open this PDF.";
  if (status === "404") return "This PDF was not found in private storage.";
  return "The private PDF request failed. Check that Finder is signed in and the file is available, then retry.";
}

function updatePageUrl(page: number, query: string, current: string) {
  const params = new URLSearchParams(current);
  params.set("page", String(page));
  if (query.trim()) params.set("q", query.trim()); else params.delete("q");
  const next = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, "", next);
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

function touchDistance(a: Pick<Touch, "clientX" | "clientY">, b: Pick<Touch, "clientX" | "clientY">) {
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
}

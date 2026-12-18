"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, FileText, Loader2, UploadCloud, X, XCircle } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { useAuth } from "@/components/workspace-gate";
import { takePendingConversionFiles } from "@/lib/pending-conversion";

type ConvertItem = { id: number; file: File; status: "Waiting" | "Converting" | "Done" | "Failed"; error?: string; url?: string; added?: boolean };
let nextConvertId = 1;

export function ConvertView() {
  const user = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ConvertItem[]>([]);
  const [over, setOver] = useState(false);

  const patch = useCallback((id: number, values: Partial<ConvertItem>) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...values } : item));
  }, []);

  const remove = useCallback((item: ConvertItem) => {
    if (item.url) URL.revokeObjectURL(item.url);
    setItems((current) => current.filter((queued) => queued.id !== item.id));
  }, []);

  const convert = useCallback(async (item: ConvertItem, addToFinder = false) => {
    patch(item.id, { status: "Converting", error: undefined });
    try {
      const body = new FormData(); body.append("file", item.file, item.file.name);
      const response = await fetch(`/api/convert${addToFinder ? "?add=true" : ""}`, { method: "POST", body, credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.detail || "This file could not be converted. Check the file and try again.");
      }
      if (addToFinder) {
        patch(item.id, { status: "Done", added: true });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      patch(item.id, { status: "Done", url });
    } catch (cause) {
      patch(item.id, { status: "Failed", error: cause instanceof Error ? cause.message : "Conversion failed. Try again." });
    }
  }, [patch]);

  const add = useCallback((files: FileList | File[]) => {
    const fresh = Array.from(files).map((file) => ({ id: nextConvertId++, file, status: "Waiting" as const }));
    setItems((current) => [...current, ...fresh]);
    for (const item of fresh) void convert(item);
  }, [convert]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const pending = takePendingConversionFiles();
      if (pending.length) add(pending);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [add]);

  return <>
    <PageHead title="Convert to PDF" sub="Convert supported files on this server, then download them or add the PDF to Finder." />
    <div onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); add(event.dataTransfer.files); }} className={`grid place-items-center rounded-3xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors ${over ? "border-primary bg-accent" : "border-border"}`}>
      <UploadCloud className="size-10 text-primary" /><h2 className="mt-3 text-lg font-semibold">Drop files here</h2><p className="mt-1 text-sm text-muted-foreground">Office documents, text files and images · up to 50 MB per file</p>
      <button type="button" onClick={() => input.current?.click()} className="mt-5 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white">Choose files</button><input ref={input} type="file" multiple accept=".doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.tif,.tiff,.webp" className="sr-only" onChange={(event) => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
    </div>
    {items.length > 0 && <ul className="mt-5 grid gap-3" aria-live="polite">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4">
      <FileText className="size-5 flex-none text-primary" /><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{item.file.name}</strong><small className="text-muted-foreground">{(item.file.size / (1024 * 1024)).toFixed(2)} MB</small>{item.error && <span className="mt-1 block text-sm text-destructive">{item.error}</span>}</span>
      {item.status === "Waiting" || item.status === "Converting" ? <span className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{item.status}</span> : item.status === "Failed" ? <XCircle className="size-5 text-destructive" /> : <span className="flex items-center gap-1 text-sm font-medium text-primary"><CheckCircle2 className="size-5" />{item.added ? "Added to Finder" : "Done"}</span>}
      {item.status === "Done" && item.url && <a href={item.url} download={`${item.file.name.replace(/\.[^.]+$/, "")}.pdf`} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-accent"><Download className="size-4" />Download PDF</a>}
      {user.role === "admin" && item.status === "Done" && !item.added && <button type="button" onClick={() => void convert(item, true)} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">Add to Finder</button>}
      {item.status === "Failed" && <button type="button" onClick={() => void convert(item)} className="rounded-full border border-border px-4 py-2 text-sm">Try again</button>}
      <button type="button" onClick={() => remove(item)} aria-label={`Remove ${item.file.name}`} title="Remove file" className="grid size-9 flex-none place-items-center rounded-full text-muted-foreground transition-colors duration-500 hover:bg-red-50 hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>)}</ul>}
  </>;
}

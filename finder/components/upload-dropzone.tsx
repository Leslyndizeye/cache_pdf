"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Loader2, UploadCloud, XCircle } from "lucide-react";
import { setPendingConversionFiles } from "@/lib/pending-conversion";

type Item = { id: number; name: string; progress: number; state: "uploading" | "queued" | "error"; error?: string; file?: File; convertible?: boolean };
let nextId = 1;

export function UploadDropzone() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function update(id: number, patch: Partial<Item>) { setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item)); }
  function upload(file: File, id: number) {
    const body = new FormData(); body.append("files", file);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/upload");
    request.withCredentials = true;
    request.timeout = 120000;
    request.upload.onprogress = (event) => { if (event.lengthComputable) update(id, { progress: Math.round(event.loaded / event.total * 100) }); };
    request.onload = () => {
      try {
        const data = JSON.parse(request.responseText);
        const result = Array.isArray(data) ? data[0] : data;
        if (request.status >= 200 && request.status < 300 && result?.status === "queued") update(id, { state: "queued", progress: 100 });
        else update(id, { state: "error", error: result?.status?.startsWith("error:") ? result.status.slice(6).trim() : result?.status || result?.detail || "Upload failed." });
      } catch { update(id, { state: "error", error: "The server returned an unreadable response." }); }
    };
    request.onerror = () => update(id, { state: "error", error: "Network error while uploading." });
    request.ontimeout = () => update(id, { state: "error", error: "Upload timed out. Check the connection and try again." });
    request.send(body);
  }
  function add(files: FileList | File[]) {
    const fresh: Item[] = [];
    for (const file of Array.from(files)) {
      const id = nextId++;
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      const word = ["doc", "docx", "odt", "rtf", "txt", "xls", "xlsx", "ppt", "pptx", "jpg", "jpeg", "png", "tif", "tiff", "webp"].includes(ext);
      const macro = ["docm", "xlsm", "pptm", "dotm"].includes(ext);
      const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      if (macro) fresh.push({ id, name: file.name, progress: 0, state: "error", error: "This file has macros and cannot be added. Save it as a normal Office file first." });
      else if (word) fresh.push({ id, name: file.name, file, convertible: true, progress: 0, state: "error", error: "This file needs to be converted to PDF before it can be added." });
      else if (!pdf) fresh.push({ id, name: file.name, progress: 0, state: "error", error: "Only PDF files can be uploaded." });
      else { fresh.push({ id, name: file.name, progress: 0, state: "uploading" }); upload(file, id); }
    }
    setItems((current) => [...fresh, ...current]);
  }
  return <div className="grid gap-5"><div onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); add(event.dataTransfer.files); }} className={`grid place-items-center rounded-3xl border-2 border-dashed bg-card px-6 py-14 text-center transition-colors ${over ? "border-primary bg-accent" : "border-border"}`}>
    <UploadCloud className="size-10 text-primary" strokeWidth={1.5} /><p className="mt-3 text-lg font-semibold">Drop PDF files here</p><p className="mt-1 text-sm text-muted-foreground">Select PDF files, or choose another supported file to convert.</p><button type="button" onClick={() => input.current?.click()} className="mt-5 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">Choose files</button><input ref={input} type="file" multiple accept="application/pdf,.pdf,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.tif,.tiff,.webp,.docm,.xlsm,.pptm,.dotm" className="sr-only" onChange={(event) => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
  </div>
  {items.length > 0 && <ul className="grid gap-2.5" aria-live="polite">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-3.5 shadow-sm"><FileText className="size-5 flex-none text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.name}</p>{item.error ? <p className="mt-0.5 text-[13px] text-destructive">{item.error}</p> : <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${item.progress}%` }} /></div>}</div>{item.convertible && item.file && <button type="button" onClick={() => { setPendingConversionFiles([item.file!]); router.push("/convert"); }} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">Convert it here</button>}{item.state === "error" ? <XCircle className="size-5 text-destructive" /> : item.state === "queued" ? <span className="flex items-center gap-1.5 text-sm font-medium text-primary"><CheckCircle2 className="size-5" />Queued</span> : <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{item.progress}%</span>}</li>)}</ul>}</div>;
}

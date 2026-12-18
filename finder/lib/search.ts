import type { FinderDoc } from "./mock-data";

export function searchDocs(docs: FinderDoc[], query: string) {
  const q = query.trim().toLowerCase();
  return docs.filter((doc) => {
    if (!q) return true;
    const fields = [doc.title, doc.snippet, ...doc.registration, ...doc.upis, ...doc.idCodes, ...doc.dates, ...doc.parties.map((p) => p.name)].join(" ").toLowerCase();
    const normalizedId = q.replace(/[\s.-]+/g, "/");
    return q.split(/\s+/).every((part) => fields.includes(part)) || [...doc.registration, ...doc.upis].join(" ").toLowerCase().includes(normalizedId);
  });
}

export function fmtDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}

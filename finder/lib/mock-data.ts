// All records here are invented demonstration data, not real case records.
export type DocStatus = "ready" | "review" | "processing";
export interface FinderDoc {
  id: string; title: string; status: DocStatus; uploadedAt: string;
  uploadedBy: string; pages: number; ocrConfidence: number; registration: string[];
  upis: string[]; idCodes: string[]; parties: { name: string; role: "Owner" | "Debtor" | "Creditor" }[];
  dates: string[]; storageKey: string; snippet: string;
}

export const DOCS: FinderDoc[] = [
  { id: "d1", title: "Certificate for Registration of Mortgage", status: "ready", uploadedAt: "2026-12-15", uploadedBy: "Demo User", pages: 3, ocrConfidence: 98, registration: ["024118/2026/ORG"], upis: ["1/03/02/04/750"], idCodes: ["100000101"], parties: [{ name: "Sample Debtor A", role: "Debtor" }, { name: "Example Bank Ltd", role: "Creditor" }], dates: ["2026-12-10"], storageKey: "demo/d1.pdf", snippet: "Mortgage registered to secure a sample loan." },
  { id: "d2", title: "Certificate of Mortgage Deregistration", status: "ready", uploadedAt: "2026-12-14", uploadedBy: "Demo User", pages: 2, ocrConfidence: 96, registration: ["007338B/2013/ORG"], upis: ["2/08/12/05/6317"], idCodes: ["100000102"], parties: [{ name: "Sample Owner B", role: "Owner" }, { name: "Example Bank Ltd", role: "Creditor" }], dates: ["2026-12-08"], storageKey: "demo/d2.pdf", snippet: "Sample loan repaid and mortgage removed." },
  { id: "d3", title: "Certificate of Ownership of Immovable Property", status: "ready", uploadedAt: "2026-12-14", uploadedBy: "Demo User", pages: 2, ocrConfidence: 94, registration: ["031902/2026/ORG"], upis: ["1/01/05/02/1184"], idCodes: ["100000103"], parties: [{ name: "Sample Owner C", role: "Owner" }], dates: ["2026-11-30"], storageKey: "demo/d3.pdf", snippet: "Sample ownership record." },
  { id: "d4", title: "Public Auction Notice", status: "review", uploadedAt: "2026-12-13", uploadedBy: "Demo User", pages: 1, ocrConfidence: 71, registration: ["018220/2026/ORG"], upis: ["3/04/06/03/902"], idCodes: ["100000104"], parties: [{ name: "Sample Debtor D", role: "Debtor" }], dates: ["2026-12-20"], storageKey: "demo/d4.pdf", snippet: "Sample public auction notice." },
  { id: "d5", title: "Credit Agreement and Mortgage", status: "review", uploadedAt: "2026-12-12", uploadedBy: "Demo User", pages: 9, ocrConfidence: 68, registration: ["A 010/KIG"], upis: ["1/03/04/01/233"], idCodes: [], parties: [{ name: "Sample Client E", role: "Debtor" }, { name: "Example Bank Ltd", role: "Creditor" }], dates: ["2026-12-01"], storageKey: "demo/d5.pdf", snippet: "Sample credit agreement secured by a mortgage." },
  { id: "d6", title: "Property Valuation Report", status: "ready", uploadedAt: "2026-12-11", uploadedBy: "Demo User", pages: 14, ocrConfidence: 97, registration: ["024118/2026/ORG"], upis: ["1/03/02/04/750"], idCodes: [], parties: [{ name: "Sample Owner A", role: "Owner" }], dates: ["2026-12-04"], storageKey: "demo/d6.pdf", snippet: "Sample valuation of property and improvements." },
  { id: "d7", title: "Board Resolution Authorising Mortgage", status: "ready", uploadedAt: "2026-12-11", uploadedBy: "Demo User", pages: 2, ocrConfidence: 95, registration: ["027745/2026/ORG"], upis: ["4/02/09/04/121"], idCodes: ["100000107"], parties: [{ name: "Example Company Ltd", role: "Debtor" }], dates: ["2026-11-27"], storageKey: "demo/d7.pdf", snippet: "Sample board resolution approving a mortgage." },
  { id: "d8", title: "Mortgage Abstract", status: "processing", uploadedAt: "2026-12-17", uploadedBy: "Demo User", pages: 5, ocrConfidence: 0, registration: [], upis: [], idCodes: [], parties: [], dates: [], storageKey: "demo/d8.pdf", snippet: "Sample document processing." },
];

export const UPLOADS_PER_DAY = [
  { day: "Fri", n: 14 }, { day: "Sat", n: 3 }, { day: "Sun", n: 1 }, { day: "Mon", n: 22 },
  { day: "Tue", n: 18 }, { day: "Wed", n: 26 }, { day: "Thu", n: 12 },
];

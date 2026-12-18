import { mkdir, writeFile } from "node:fs/promises";
import pdfLib from "pdf-lib";

const { PDFDocument, StandardFonts, rgb } = pdfLib;

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (let number = 1; number <= 14; number++) {
  const page = pdf.addPage([612, 792]);
  page.drawText("FINDER SAMPLE DOCUMENT", { x: 64, y: 710, size: 20, font, color: rgb(0.08, 0.34, 0.24) });
  page.drawText(`Synthetic page ${number} of 14 - no personal or case data.`, { x: 64, y: 675, size: 12, font, color: rgb(0.25, 0.3, 0.27) });
  page.drawText("Registration number: 000001/2026/ORG", { x: 64, y: 635, size: 12, font });
  page.drawText("UPI: 1/01/01/01/1", { x: 64, y: 612, size: 12, font });
}
await mkdir(new URL("../public/", import.meta.url), { recursive: true });
await writeFile(new URL("../public/sample.pdf", import.meta.url), await pdf.save());

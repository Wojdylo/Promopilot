import path from "node:path";
import PDFDocument from "pdfkit";
import { formatDateTime } from "@/domain/dates";
import type { Report } from "@/domain/reports";

/** Inter z pełnym zestawem polskich znaków. Wbudowane fonty PDF ich nie mają. */
const FONTS = path.join(process.cwd(), "node_modules", "@expo-google-fonts", "inter");
const REGULAR = path.join(FONTS, "400Regular", "Inter_400Regular.ttf");
const BOLD = path.join(FONTS, "600SemiBold", "Inter_600SemiBold.ttf");

const BRAND = "#80CBEA";
const DARK = "#197499";
const INK = "#12303D";
const MUTED = "#4D6673";

/** Raport na jednej lub kilku stronach A4. Podział na strony robi pdfkit. */
export function renderReportPdf(report: Report): Promise<Buffer> {
  const { event } = report;
  const doc = new PDFDocument({
    size: "A4",
    margin: 56,
    font: REGULAR,
    lang: "pl-PL",
    displayTitle: true,
    info: { Title: `Raport: ${event.name}`, Author: "PromoPilot" },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const heading = (text: string) => doc.moveDown(1.2).font(BOLD).fontSize(13).fillColor(DARK).text(text).moveDown(0.4);
  const body = () => doc.font(REGULAR).fontSize(11).fillColor(INK);

  doc.rect(0, 0, doc.page.width, 14).fill(BRAND);
  doc.y = 56;
  doc.font(REGULAR).fontSize(10).fillColor(MUTED).text("Raport po wydarzeniu");
  doc.moveDown(0.3).font(BOLD).fontSize(22).fillColor(INK).text(event.name);
  doc.moveDown(0.3).font(REGULAR).fontSize(11).fillColor(MUTED).text(`${formatDateTime(event.startsAt)}, ${event.location}`);
  if (report.status !== "APPROVED") doc.moveDown(0.3).text("Wersja robocza, jeszcze niezatwierdzona");

  heading("Cel");
  body().text(event.goal);
  heading("Wyniki");
  body().list(report.facts, { bulletRadius: 2, textIndent: 12, lineGap: 4 });
  heading("Podsumowanie");
  body().text(report.summary, { lineGap: 3 });
  heading("Wnioski na następny raz");
  body().list(report.lessons, { listType: "numbered", textIndent: 20, lineGap: 4 });
  if (report.notes) {
    heading("Uwagi zespołu");
    body().text(report.notes, { lineGap: 3 });
  }
  doc.end();
  return finished;
}

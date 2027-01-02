// The wallet statement a person downloads on the phone: which lines a period holds, how many pages they
// fill (the price is per page), and the PDF itself. Pure, so the page count quoted is the page count drawn.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";

import { UGANDA_OFFSET_MS } from "./priceRequest";
import { statementFeeForPages } from "./statementFees";
import { transactionTitle } from "./staffHome";
import { isDirectAllowance } from "./walletStatement";

export const STATEMENT_PERIODS = ["this_month", "last_month", "last_3_months"] as const;
export type StatementPeriod = (typeof STATEMENT_PERIODS)[number];

export const ROWS_FIRST_PAGE = 28;
export const ROWS_NEXT_PAGE = 34;
// The fee routine accepts at most 200 pages.
export const MAX_PAGES = 200;

export interface StatementEntry {
  id: string;
  created_at: string;
  entry_type: string;
  amount: number | string;
  reference: string | null;
  metadata: unknown;
}

const ugandaDayOf = (at: Date) => new Date(at.getTime() + UGANDA_OFFSET_MS).toISOString().slice(0, 10);

/** The first and last Uganda day of a period, both included. */
export function periodDays(period: StatementPeriod, now: Date): { from: string; to: string } {
  const local = new Date(now.getTime() + UGANDA_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  if (period === "last_month") return { from: day(year, month - 1, 1), to: day(year, month, 0) };
  if (period === "last_3_months") return { from: day(year, month - 2, 1), to: ugandaDayOf(now) };
  return { from: day(year, month, 1), to: ugandaDayOf(now) };
}

/** The period's lines oldest first with the balance after each, and the balance carried in from before it. */
export function statementLines(entries: StatementEntry[], from: string, to: string) {
  const seen = new Set<string>();
  const ordered = entries
    .filter((entry) => !isDirectAllowance(entry) && !seen.has(entry.id) && Boolean(seen.add(entry.id)))
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  let running = 0;
  let opening = 0;
  let moneyIn = 0;
  let moneyOut = 0;
  const lines: { at: string; title: string; reference: string | null; amount: number; balanceAfter: number }[] = [];
  for (const entry of ordered) {
    const amount = Number(entry.amount) || 0;
    const day = ugandaDayOf(new Date(entry.created_at));
    if (day > to) break;
    running += amount;
    if (day < from) {
      opening = running;
      continue;
    }
    if (amount >= 0) moneyIn += amount;
    else moneyOut += -amount;
    lines.push({ at: entry.created_at, title: transactionTitle(entry), reference: entry.reference || null, amount, balanceAfter: running });
  }
  return { opening, closing: lines.length ? running : opening, moneyIn, moneyOut, lines };
}

/** Pages a statement of this many lines fills; an empty statement is still one page. */
export function statementPages(lineCount: number): number {
  const count = Math.max(0, Math.floor(lineCount));
  return count <= ROWS_FIRST_PAGE ? 1 : 1 + Math.ceil((count - ROWS_FIRST_PAGE) / ROWS_NEXT_PAGE);
}

/** What the statement costs: the website's price per page. */
export function statementPrice(lineCount: number): { pages: number; fee: number } {
  const pages = statementPages(lineCount);
  return { pages, fee: statementFeeForPages(pages) };
}

const money = (amount: number) => Math.round(amount).toLocaleString("en-US");
// The built-in PDF lettering holds Western characters only; anything else would stop the file being made.
const plain = (value: string) => value.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

function fit(font: PDFFont, value: string, size: number, width: number): string {
  let text = plain(value);
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  while (text.length > 1 && font.widthOfTextAtSize(`${text}...`, size) > width) text = text.slice(0, -1);
  return `${text}...`;
}

export interface StatementDocument {
  name: string;
  walletAccount: string | null;
  from: string;
  to: string;
  madeAt: Date;
  verificationCode: string;
  verificationUrl: string;
  statement: ReturnType<typeof statementLines>;
}

const INK = rgb(0.1, 0.12, 0.11);
const MUTED = rgb(0.4, 0.43, 0.42);
const EMERALD = rgb(0.02, 0.31, 0.23);
const RULE = rgb(0.82, 0.84, 0.83);

export async function buildStatementPdf(document: StatementDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const { lines } = document.statement;
  const pages = statementPages(lines.length);
  const qr = QRCode.create(document.verificationUrl, { errorCorrectionLevel: "M" }).modules;
  const madeAt = new Date(document.madeAt.getTime() + UGANDA_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
  const [W, H, LEFT, RIGHT] = [595, 842, 40, 555];
  const right = (page: PDFPage, text: string, x: number, y: number, size: number, font = regular, color = INK) =>
    page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, size, font, color });

  let index = 0;
  for (let number = 1; number <= pages; number += 1) {
    const page = pdf.addPage([W, H]);
    let y = H - 48;
    if (number === 1) {
      page.drawText("GREAT AGRO COFFEE", { x: LEFT, y, size: 18, font: bold, color: EMERALD });
      page.drawText("a member of YEDA COFFEE COMPANY LIMITED", { x: LEFT, y: y - 15, size: 9, font: regular, color: MUTED });
      page.drawText("P.O Box 431420, Kasese, Uganda", { x: LEFT, y: y - 27, size: 9, font: regular, color: MUTED });
      right(page, "WALLET STATEMENT", RIGHT, y, 13, bold);
      right(page, `${document.from} to ${document.to}`, RIGHT, y - 15, 9, regular, MUTED);
      y -= 52;
      page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 1, color: EMERALD });
      y -= 18;
      page.drawText(fit(bold, document.name, 11, 300), { x: LEFT, y, size: 11, font: bold, color: INK });
      if (document.walletAccount) right(page, plain(`Wallet account ${document.walletAccount}`), RIGHT, y, 9, regular, MUTED);
      y -= 22;
      const figures: [string, number][] = [
        ["Balance brought in", document.statement.opening],
        ["Money in", document.statement.moneyIn],
        ["Money out", document.statement.moneyOut],
        ["Closing balance", document.statement.closing],
      ];
      figures.forEach(([label, value], at) => {
        const x = LEFT + at * 130;
        page.drawText(label, { x, y, size: 8, font: regular, color: MUTED });
        page.drawText(`UGX ${money(value)}`, { x, y: y - 13, size: 10.5, font: bold, color: INK });
      });
      y -= 36;
    } else {
      page.drawText("GREAT AGRO COFFEE", { x: LEFT, y, size: 11, font: bold, color: EMERALD });
      right(page, plain(`Wallet statement, ${document.name}`), RIGHT, y, 9, regular, MUTED);
      y -= 20;
    }

    page.drawRectangle({ x: LEFT, y: y - 6, width: RIGHT - LEFT, height: 18, color: rgb(0.93, 0.96, 0.94) });
    page.drawText("Date", { x: LEFT + 4, y, size: 8.5, font: bold, color: INK });
    page.drawText("Details", { x: LEFT + 84, y, size: 8.5, font: bold, color: INK });
    right(page, "Money in", 400, y, 8.5, bold);
    right(page, "Money out", 475, y, 8.5, bold);
    right(page, "Balance", RIGHT - 4, y, 8.5, bold);
    y -= 22;

    const rows = number === 1 ? ROWS_FIRST_PAGE : ROWS_NEXT_PAGE;
    if (lines.length === 0) page.drawText("No wallet transactions in this period.", { x: LEFT + 4, y, size: 9.5, font: regular, color: MUTED });
    for (let row = 0; row < rows && index < lines.length; row += 1, index += 1) {
      const line = lines[index];
      if (!line) break;
      const when = new Date(new Date(line.at).getTime() + UGANDA_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
      page.drawText(when, { x: LEFT + 4, y, size: 8, font: regular, color: INK });
      page.drawText(fit(regular, line.title, 8.5, 235), { x: LEFT + 84, y, size: 8.5, font: regular, color: INK });
      if (line.amount >= 0) right(page, money(line.amount), 400, y, 8.5);
      else right(page, money(-line.amount), 475, y, 8.5);
      right(page, money(line.balanceAfter), RIGHT - 4, y, 8.5, bold);
      page.drawLine({ start: { x: LEFT, y: y - 6 }, end: { x: RIGHT, y: y - 6 }, thickness: 0.4, color: RULE });
      y -= 19;
    }

    // Every page says who made it and carries the verification mark.
    const cell = 42 / qr.size;
    for (let r = 0; r < qr.size; r += 1)
      for (let c = 0; c < qr.size; c += 1)
        if (qr.get(r, c)) page.drawRectangle({ x: LEFT + c * cell, y: 30 + (qr.size - 1 - r) * cell, width: cell, height: cell, color: INK });
    page.drawText(fit(regular, `Printed by ${document.name} on ${madeAt} (Uganda time)`, 8, 380), { x: LEFT + 52, y: 58, size: 8, font: regular, color: INK });
    page.drawText(`Verification code ${document.verificationCode}. Scan to verify this document.`, { x: LEFT + 52, y: 46, size: 8, font: regular, color: MUTED });
    page.drawText("Amounts in Uganda shillings (UGX).", { x: LEFT + 52, y: 34, size: 8, font: regular, color: MUTED });
    right(page, `Page ${number} of ${pages}`, RIGHT, 34, 8, regular, MUTED);
  }
  return pdf.save();
}

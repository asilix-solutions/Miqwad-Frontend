/**
 * Client-side PDF reports for finance lists (sales, account transactions),
 * in Miqwad's brand identity.
 *
 * The backend has no PDF for these lists (requested; only the monthly
 * statement has one), so the report is laid out here as A4 landscape pages in
 * the DOM, using the app's own fonts, then each page is drawn to a canvas and
 * placed in the PDF. Going through the browser's text engine is deliberate:
 * PDF text writers (jsPDF's built-in bidi/shaping included) mis-order mixed
 * Arabic + digits + Latin (dates, order numbers, product names), which is not
 * acceptable on a financial document. Trade-off: the PDF text is an image and
 * cannot be selected or searched.
 *
 * Layout (from the Miqwad identity guide: navy #043168 field, orange #F45E2B
 * accent, white logo on navy, steering-wheel mark as the graphic device):
 * - navy header band with the white/orange logo and the document title,
 *   an orange rule under it; a compact band on the following pages;
 * - account + statement details, then the key figures (page 1);
 * - the table with a totals row on the last page;
 * - the wheel mark as a faint watermark on every page;
 * - footer: issuer line, currency note, page x of y.
 *
 * The renderer and the PDF writer are loaded on demand, only when the user
 * exports. Every value is set with `textContent` (never HTML).
 */
import logoLightUrl from "../assets/miqwad-logo-light.svg";
import markUrl from "../assets/miqwad-mark.svg";
import markWhiteUrl from "../assets/miqwad-mark-white.svg";
import { setBidiText } from "./pdfBidiText";

export type PdfAlign = "start" | "end" | "center";
export type PdfTone = "danger" | "success" | "muted";

export interface PdfColumn<T> {
  header: string;
  align?: PdfAlign;
  /** CSS width of the column, e.g. "18%". Others share what is left. */
  width?: string;
  value: (row: T) => string;
  tone?: (row: T) => PdfTone | undefined;
  /** Value for the totals row at the end of the table (all rows). */
  total?: string;
}

export interface PdfField {
  label: string;
  value: string;
  tone?: PdfTone;
  /** The figure the reader looks for first (orange accent). */
  highlight?: boolean;
}

export interface FinancePdfReport<T> {
  dir: "rtl" | "ltr";
  lang: string;
  /** Brand name for document properties ("مقود" / "Miqwad"). */
  brand: string;
  title: string;
  /** Short line under the title, e.g. "Dealer finance". */
  subtitle: string;
  /** Whose statement this is; printed as the first detail. */
  account?: PdfField;
  /** Period, filters, rows, generated-at… */
  meta: PdfField[];
  /** Key figures under the details on page 1. */
  summary?: { title: string; fields: PdfField[] };
  columns: PdfColumn<T>[];
  rows: T[];
  /** Label of the totals row; the row shows only when a column has `total`. */
  totalsLabel?: string;
  /** e.g. "Issued electronically by the Miqwad platform". */
  issuer: string;
  footerNote: string;
  pageLabel: (page: number, pages: number) => string;
}

// A4 landscape at 96 CSS px per inch; drawn at 2× for print-quality text.
const PAGE_WIDTH = 1123;
const PAGE_HEIGHT = 794;
const PAGE_GUTTER = 36;
const RENDER_SCALE = 2;

const COLORS = {
  ink: "#0F1222",
  muted: "#7A7E95",
  divider: "#ECECF1",
  surface2: "#FAFAFC",
  blue: "#043168",
  blueDeep: "#021E42",
  orange: "#F45E2B",
  orangeSoft: "#FEF1EC",
  danger: "#D92D20",
  success: "#12805C",
};
const FONT = '"IBM Plex Sans Arabic", "Tajawal", system-ui, sans-serif';

type Dir = FinancePdfReport<unknown>["dir"];

function toneColor(tone: PdfTone | undefined): string {
  if (tone === "danger") return COLORS.danger;
  if (tone === "success") return COLORS.success;
  if (tone === "muted") return COLORS.muted;
  return COLORS.ink;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: Partial<CSSStyleDeclaration> = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  return node;
}

/** A text element: own direction (`dir="auto"`), canvas-safe brackets. */
function text<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: Partial<CSSStyleDeclaration>,
  value: string,
): HTMLElementTagNameMap[K] {
  const node = el(tag, style);
  setBidiText(node, value);
  return node;
}

/**
 * Values take their own direction, so alignment is physical (left/right),
 * derived from the report direction, never `start`/`end`.
 */
function cellAlign(align: PdfAlign | undefined, dir: Dir): string {
  if (align === "center") return "center";
  const startSide = dir === "rtl" ? "right" : "left";
  const endSide = dir === "rtl" ? "left" : "right";
  return align === "end" ? endSide : startSide;
}

/** Physical side for "start" / "end" of the report direction. */
function side(edge: "start" | "end", dir: Dir): "left" | "right" {
  return (edge === "start") === (dir === "rtl") ? "right" : "left";
}

function fieldBlock(field: PdfField, dir: Dir, size: "md" | "lg" = "md"): HTMLElement {
  const box = el("div", {
    display: "flex",
    flexDirection: "column",
    gap: "3px",
    minWidth: "0",
    textAlign: cellAlign("start", dir),
  });
  box.append(
    text("span", { fontSize: "11px", color: COLORS.muted }, field.label),
    text(
      "span",
      {
        fontSize: size === "lg" ? "17px" : "13px",
        fontWeight: size === "lg" ? "700" : "600",
        color: field.highlight ? COLORS.orange : toneColor(field.tone),
        overflowWrap: "anywhere",
      },
      field.value,
    ),
  );
  return box;
}

function image(src: string, style: Partial<CSSStyleDeclaration>): HTMLImageElement {
  const img = el("img", style);
  img.src = src;
  img.alt = "";
  return img;
}

// ── Page parts ──────────────────────────────────────────────────────────────

function buildHeader<T>(report: FinancePdfReport<T>, first: boolean): HTMLElement {
  const band = el("div", {
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "24px",
    height: first ? "104px" : "64px",
    flex: "0 0 auto",
    padding: `0 ${PAGE_GUTTER}px`,
    background: `linear-gradient(135deg, ${COLORS.blue} 0%, ${COLORS.blueDeep} 100%)`,
    borderBottom: `4px solid ${COLORS.orange}`,
    color: "#FFFFFF",
    overflow: "hidden",
  });
  // Oversized, cropped wheel near the logo: the identity's graphic device.
  const device = image(markWhiteUrl, {
    position: "absolute",
    top: first ? "-48px" : "-32px",
    height: first ? "200px" : "128px",
    opacity: "0.08",
  });
  device.style[side("end", report.dir)] = first ? "200px" : "150px";
  band.append(device);

  const titles = el("div", {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    textAlign: cellAlign("start", report.dir),
  });
  titles.append(
    text(
      "span",
      { fontSize: first ? "26px" : "18px", fontWeight: "700", lineHeight: "1.25" },
      report.title,
    ),
    text(
      "span",
      { fontSize: first ? "13px" : "11px", color: "rgba(255,255,255,0.75)" },
      report.subtitle,
    ),
  );
  band.append(
    titles,
    image(logoLightUrl, { position: "relative", height: first ? "54px" : "34px" }),
  );
  return band;
}

function buildDetails<T>(report: FinancePdfReport<T>): HTMLElement {
  const row = el("div", { display: "flex", gap: "14px", alignItems: "stretch" });
  if (report.account) {
    const account = el("div", {
      flex: "0 0 24%",
      minWidth: "0",
      border: `1px solid ${COLORS.divider}`,
      borderRadius: "12px",
      padding: "14px 16px",
      background: "#FFFFFF",
      display: "flex",
      alignItems: "center",
    });
    account.style[side("start", report.dir) === "right" ? "borderRight" : "borderLeft"] =
      `4px solid ${COLORS.orange}`;
    account.append(fieldBlock(report.account, report.dir, "lg"));
    row.append(account);
  }
  const meta = el("div", {
    flex: "1 1 auto",
    display: "grid",
    // The period (first) and the issue time (last) are the longest values.
    gridTemplateColumns: report.meta
      .slice(0, 4)
      .map((_, index, shown) =>
        index === 0
          ? "minmax(0, 1.6fr)"
          : index === shown.length - 1 && index > 0
            ? "minmax(0, 1.5fr)"
            : "minmax(0, 1fr)",
      )
      .join(" "),
    gap: "10px 18px",
    border: `1px solid ${COLORS.divider}`,
    borderRadius: "12px",
    padding: "14px 16px",
    background: COLORS.surface2,
  });
  report.meta.forEach((field) => meta.append(fieldBlock(field, report.dir)));
  row.append(meta);
  return row;
}

function buildSummary(
  summary: NonNullable<FinancePdfReport<unknown>["summary"]>,
  dir: Dir,
): HTMLElement {
  const box = el("div", { display: "flex", flexDirection: "column", gap: "8px" });
  box.append(
    text(
      "span",
      {
        fontSize: "12px",
        fontWeight: "700",
        color: COLORS.blue,
        textAlign: cellAlign("start", dir),
      },
      summary.title,
    ),
  );
  const grid = el("div", {
    display: "grid",
    gridTemplateColumns: `repeat(${summary.fields.length}, minmax(0, 1fr))`,
    gap: "10px",
  });
  summary.fields.forEach((field) => {
    const card = el("div", {
      border: `1px solid ${field.highlight ? COLORS.orange : COLORS.divider}`,
      borderTop: `3px solid ${field.highlight ? COLORS.orange : COLORS.blue}`,
      borderRadius: "10px",
      padding: "10px 12px",
      background: field.highlight ? COLORS.orangeSoft : "#FFFFFF",
    });
    card.append(fieldBlock(field, dir, "lg"));
    grid.append(card);
  });
  box.append(grid);
  return box;
}

function buildFooter<T>(report: FinancePdfReport<T>): {
  footer: HTMLElement;
  pageLabel: HTMLElement;
} {
  const footer = el("div", {
    flex: "0 0 auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    margin: `0 ${PAGE_GUTTER}px`,
    padding: "8px 0 14px",
    borderTop: `1px solid ${COLORS.divider}`,
    fontSize: "10px",
    color: COLORS.muted,
  });
  const issuer = el("div", { display: "flex", alignItems: "center", gap: "8px" });
  issuer.append(
    image(markUrl, { height: "16px" }),
    text("span", { color: COLORS.blue, fontWeight: "600" }, report.issuer),
    text("span", {}, "·"),
    text("span", {}, report.footerNote),
  );
  const pageLabel = el("span", { fontWeight: "600", color: COLORS.blue });
  footer.append(issuer, pageLabel);
  return { footer, pageLabel };
}

interface PageParts {
  page: HTMLElement;
  body: HTMLElement;
  table: HTMLTableElement;
  tbody: HTMLTableSectionElement;
  pageLabel: HTMLElement;
}

function buildPage<T>(report: FinancePdfReport<T>, first: boolean): PageParts {
  const page = el("div", {
    position: "relative",
    width: `${PAGE_WIDTH}px`,
    height: `${PAGE_HEIGHT}px`,
    boxSizing: "border-box",
    background: "#FFFFFF",
    color: COLORS.ink,
    fontFamily: FONT,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  });
  page.dir = report.dir;
  page.lang = report.lang;

  // Watermark: the wheel mark, centred under the content, barely visible.
  page.append(
    image(markUrl, {
      position: "absolute",
      top: first ? "58%" : "52%",
      left: "50%",
      width: "360px",
      transform: "translate(-50%, -50%)",
      opacity: "0.05",
    }),
  );

  const content = el("div", {
    position: "relative",
    flex: "1 1 auto",
    minHeight: "0",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: `18px ${PAGE_GUTTER}px 10px`,
  });
  if (first) {
    content.append(buildDetails(report));
    if (report.summary) content.append(buildSummary(report.summary, report.dir));
  }
  const body = el("div", { flex: "1 1 auto", minHeight: "0", overflow: "hidden" });
  content.append(body);

  const table = el("table", {
    width: "100%",
    borderCollapse: "collapse",
    tableLayout: "fixed",
    fontSize: "12px",
  });
  const colgroup = el("colgroup");
  report.columns.forEach((column) => {
    const col = el("col");
    if (column.width) col.style.width = column.width;
    colgroup.append(col);
  });
  const thead = el("thead");
  const headRow = el("tr", { background: COLORS.blue, color: "#FFFFFF" });
  report.columns.forEach((column) =>
    headRow.append(
      text(
        "th",
        { textAlign: cellAlign(column.align, report.dir), padding: "9px 8px", fontWeight: "600" },
        column.header,
      ),
    ),
  );
  thead.append(headRow);
  const tbody = el("tbody");
  table.append(colgroup, thead, tbody);
  body.append(table);

  const { footer, pageLabel } = buildFooter(report);
  page.append(buildHeader(report, first), content, footer);
  return { page, body, table, tbody, pageLabel };
}

function buildRow<T>(report: FinancePdfReport<T>, row: T, index: number): HTMLTableRowElement {
  const tr = el("tr", {
    // Translucent zebra so the watermark stays visible through the rows.
    background: index % 2 === 1 ? "rgba(4,49,104,0.035)" : "transparent",
    borderBottom: `1px solid ${COLORS.divider}`,
  });
  report.columns.forEach((column) =>
    tr.append(
      text(
        "td",
        {
          textAlign: cellAlign(column.align, report.dir),
          padding: "6px 8px",
          verticalAlign: "top",
          color: toneColor(column.tone?.(row)),
          overflowWrap: "anywhere",
          lineHeight: "1.5",
        },
        column.value(row),
      ),
    ),
  );
  return tr;
}

function buildTotalsRow<T>(report: FinancePdfReport<T>): HTMLTableSectionElement | null {
  const lead = report.columns.findIndex((column) => column.total !== undefined);
  if (lead < 0) return null;
  const tfoot = el("tfoot");
  const tr = el("tr", {
    background: COLORS.orangeSoft,
    borderTop: `2px solid ${COLORS.orange}`,
    fontWeight: "700",
    color: COLORS.blue,
  });
  // The label spans the leading columns that have no total.
  const labelCell = text(
    "td",
    { textAlign: cellAlign("start", report.dir), padding: "9px 8px" },
    report.totalsLabel ?? "",
  );
  labelCell.colSpan = Math.max(1, lead);
  tr.append(labelCell);
  report.columns
    .slice(Math.max(1, lead))
    .forEach((column) =>
      tr.append(
        text(
          "td",
          { textAlign: cellAlign(column.align, report.dir), padding: "9px 8px" },
          column.total ?? "",
        ),
      ),
    );
  tfoot.append(tr);
  return tfoot;
}

const overflows = (body: HTMLElement) => body.scrollHeight > body.clientHeight + 1;

/** Lays the report out into fixed-size pages inside `host`. */
function paginate<T>(report: FinancePdfReport<T>, host: HTMLElement): PageParts[] {
  const pages: PageParts[] = [];
  const startPage = () => {
    const parts = buildPage(report, pages.length === 0);
    host.append(parts.page);
    pages.push(parts);
    return parts;
  };

  let current = startPage();
  report.rows.forEach((row, index) => {
    const tr = buildRow(report, row, index);
    current.tbody.append(tr);
    if (overflows(current.body) && current.tbody.rows.length > 1) {
      tr.remove();
      current = startPage();
      current.tbody.append(tr);
    }
  });

  const totals = buildTotalsRow(report);
  if (totals) {
    current.table.append(totals);
    if (overflows(current.body) && current.tbody.rows.length > 1) {
      // Never leave the totals alone: carry the last row over with them.
      const last = current.tbody.rows[current.tbody.rows.length - 1];
      totals.remove();
      last.remove();
      current = startPage();
      current.tbody.append(last);
      current.table.append(totals);
    }
  }

  pages.forEach((parts, index) => {
    setBidiText(parts.pageLabel, report.pageLabel(index + 1, pages.length));
  });
  return pages;
}

async function fontsReady(): Promise<void> {
  if (!("fonts" in document)) return;
  await Promise.all(
    ["400", "600", "700"].map((weight) =>
      document.fonts.load(`${weight} 14px "IBM Plex Sans Arabic"`, "مقود 0123").catch(() => []),
    ),
  );
  await document.fonts.ready;
}

/** Logo and watermark images must be decoded before the canvas pass. */
async function imagesReady(host: HTMLElement): Promise<void> {
  await Promise.all(
    [...host.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)),
  );
}

/** Builds the PDF and returns it as a Blob (A4 landscape, one image per page). */
export async function renderFinancePdf<T>(report: FinancePdfReport<T>): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
    fontsReady(),
  ]);

  const host = el("div", {
    position: "fixed",
    top: "0",
    left: "-20000px",
    width: `${PAGE_WIDTH}px`,
    pointerEvents: "none",
    zIndex: "-1",
  });
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);

  try {
    const pages = paginate(report, host);
    await imagesReady(host);
    const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    for (const [index, parts] of pages.entries()) {
      const canvas = await html2canvas(parts.page, {
        scale: RENDER_SCALE,
        backgroundColor: "#FFFFFF",
        logging: false,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
      });
      if (index > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pdfWidth, pdfHeight);
    }
    pdf.setProperties({ title: report.title, subject: report.subtitle, creator: report.brand });
    return pdf.output("blob");
  } finally {
    host.remove();
  }
}

/** `sales-2026-12-01_2026-12-31.pdf`-style names from the filter period. */
export function financePdfFileName(prefix: string, from?: string, to?: string): string {
  const period = [from, to].filter(Boolean).join("_");
  return `${prefix}${period ? `-${period}` : ""}.pdf`;
}

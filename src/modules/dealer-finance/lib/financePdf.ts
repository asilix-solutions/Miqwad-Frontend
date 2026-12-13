/**
 * Client-side PDF reports for finance lists (sales, account transactions).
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
 * The renderer and the PDF writer are loaded on demand, only when the user
 * exports. Every value is set with `textContent` (never HTML).
 */

export type PdfAlign = "start" | "end" | "center";
export type PdfTone = "danger" | "success" | "muted";

export interface PdfColumn<T> {
  header: string;
  align?: PdfAlign;
  /** CSS width of the column, e.g. "18%". Others share what is left. */
  width?: string;
  value: (row: T) => string;
  tone?: (row: T) => PdfTone | undefined;
}

export interface PdfField {
  label: string;
  value: string;
  tone?: PdfTone;
}

export interface FinancePdfReport<T> {
  dir: "rtl" | "ltr";
  lang: string;
  brand: string;
  title: string;
  /** Account, period, filters, generated-at… shown under the title on page 1. */
  meta: PdfField[];
  columns: PdfColumn<T>[];
  rows: T[];
  /** Shown after the last row. */
  totals?: { title: string; fields: PdfField[] };
  footerNote: string;
  pageLabel: (page: number, pages: number) => string;
}

// A4 landscape at 96 CSS px per inch; drawn at 2× for print-quality text.
const PAGE_WIDTH = 1123;
const PAGE_HEIGHT = 794;
const PAGE_PADDING = 36;
const RENDER_SCALE = 2;

const COLORS = {
  ink: "#0F1222",
  muted: "#7A7E95",
  divider: "#ECECF1",
  surface2: "#FAFAFC",
  blue: "#043168",
  orange: "#F45E2B",
  danger: "#D92D20",
  success: "#12805C",
};
const FONT = '"IBM Plex Sans Arabic", "Tajawal", system-ui, sans-serif';

function toneColor(tone: PdfTone | undefined): string {
  if (tone === "danger") return COLORS.danger;
  if (tone === "success") return COLORS.success;
  if (tone === "muted") return COLORS.muted;
  return COLORS.ink;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: Partial<CSSStyleDeclaration> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Values take their own direction (`dir="auto"`): a Latin-first product name
 * is laid out LTR, so its brackets are not mirrored when drawn to the canvas
 * (the canvas uses the element's computed direction). Alignment is therefore
 * physical, from the report direction, not `start`/`end`.
 */
function autoDir<E extends HTMLElement>(node: E): E {
  node.dir = "auto";
  return node;
}

type Dir = FinancePdfReport<unknown>["dir"];

function cellAlign(align: PdfAlign | undefined, dir: Dir): string {
  if (align === "center") return "center";
  const startSide = dir === "rtl" ? "right" : "left";
  const endSide = dir === "rtl" ? "left" : "right";
  return align === "end" ? endSide : startSide;
}

function fieldBlock(field: PdfField, dir: Dir, emphasis = false): HTMLElement {
  const box = el("div", { display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" });
  box.style.textAlign = cellAlign("start", dir);
  box.append(
    el("span", { fontSize: "11px", color: COLORS.muted }, field.label),
    autoDir(
      el(
        "span",
        {
          fontSize: emphasis ? "15px" : "13px",
          fontWeight: emphasis ? "700" : "600",
          color: toneColor(field.tone),
          overflowWrap: "anywhere",
        },
        field.value,
      ),
    ),
  );
  return box;
}

interface PageParts {
  page: HTMLElement;
  body: HTMLElement;
  tbody: HTMLTableSectionElement | null;
  footerLabel: HTMLElement;
}

function buildPage<T>(report: FinancePdfReport<T>, first: boolean, withTable: boolean): PageParts {
  const page = el("div", {
    width: `${PAGE_WIDTH}px`,
    height: `${PAGE_HEIGHT}px`,
    padding: `${PAGE_PADDING}px`,
    boxSizing: "border-box",
    background: "#FFFFFF",
    color: COLORS.ink,
    fontFamily: FONT,
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    overflow: "hidden",
  });
  page.dir = report.dir;
  page.lang = report.lang;

  // Header: brand bar + title on every page; the meta grid on the first page only.
  const header = el("div", {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottom: `3px solid ${COLORS.orange}`,
    paddingBottom: "10px",
  });
  header.append(
    el(
      "span",
      { fontSize: first ? "22px" : "16px", fontWeight: "700", color: COLORS.blue },
      report.title,
    ),
    el("span", { fontSize: "18px", fontWeight: "700", color: COLORS.orange }, report.brand),
  );
  page.append(header);

  if (first && report.meta.length > 0) {
    const meta = el("div", {
      display: "grid",
      gridTemplateColumns: `repeat(${Math.min(4, report.meta.length)}, minmax(0, 1fr))`,
      gap: "10px 18px",
      background: COLORS.surface2,
      border: `1px solid ${COLORS.divider}`,
      borderRadius: "10px",
      padding: "12px 14px",
    });
    report.meta.forEach((field) => meta.append(fieldBlock(field, report.dir)));
    page.append(meta);
  }

  const body = el("div", { flex: "1 1 auto", minHeight: "0", overflow: "hidden" });
  page.append(body);

  let tbody: HTMLTableSectionElement | null = null;
  if (withTable) {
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
        el(
          "th",
          {
            textAlign: cellAlign(column.align, report.dir),
            padding: "8px 8px",
            fontWeight: "600",
            fontSize: "12px",
          },
          column.header,
        ),
      ),
    );
    thead.append(headRow);
    tbody = el("tbody");
    table.append(colgroup, thead, tbody);
    body.append(table);
  }

  const footer = el("div", {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "10px",
    color: COLORS.muted,
    borderTop: `1px solid ${COLORS.divider}`,
    paddingTop: "6px",
  });
  const footerLabel = el("span");
  footer.append(el("span", {}, report.footerNote), footerLabel);
  page.append(footer);

  return { page, body, tbody, footerLabel };
}

function buildRow<T>(report: FinancePdfReport<T>, row: T, index: number): HTMLTableRowElement {
  const tr = el("tr", {
    background: index % 2 === 1 ? COLORS.surface2 : "#FFFFFF",
    borderBottom: `1px solid ${COLORS.divider}`,
  });
  report.columns.forEach((column) => {
    const td = el("td", {
      textAlign: cellAlign(column.align, report.dir),
      padding: "6px 8px",
      verticalAlign: "top",
      color: toneColor(column.tone?.(row)),
      overflowWrap: "anywhere",
      lineHeight: "1.5",
    });
    td.append(autoDir(el("span", {}, column.value(row))));
    tr.append(td);
  });
  return tr;
}

function buildTotals(
  totals: NonNullable<FinancePdfReport<unknown>["totals"]>,
  dir: Dir,
): HTMLElement {
  const box = el("div", {
    marginTop: "12px",
    border: `1px solid ${COLORS.divider}`,
    borderRadius: "10px",
    padding: "12px 14px",
    background: COLORS.surface2,
  });
  box.append(
    el(
      "div",
      { fontSize: "12px", fontWeight: "700", color: COLORS.blue, marginBottom: "8px" },
      totals.title,
    ),
  );
  const grid = el("div", {
    display: "grid",
    gridTemplateColumns: `repeat(${Math.min(5, totals.fields.length)}, minmax(0, 1fr))`,
    gap: "10px 18px",
  });
  totals.fields.forEach((field) => grid.append(fieldBlock(field, dir, true)));
  box.append(grid);
  return box;
}

const overflows = (body: HTMLElement) => body.scrollHeight > body.clientHeight + 1;

/** Lays the report out into fixed-size pages inside `host`. */
function paginate<T>(report: FinancePdfReport<T>, host: HTMLElement): PageParts[] {
  const pages: PageParts[] = [];
  const startPage = (withTable: boolean) => {
    const parts = buildPage(report, pages.length === 0, withTable);
    host.append(parts.page);
    pages.push(parts);
    return parts;
  };

  let current = startPage(true);
  report.rows.forEach((row, index) => {
    const tr = buildRow(report, row, index);
    current.tbody?.append(tr);
    if (overflows(current.body) && (current.tbody?.rows.length ?? 0) > 1) {
      tr.remove();
      current = startPage(true);
      current.tbody?.append(tr);
    }
  });

  if (report.totals) {
    const block = buildTotals(report.totals, report.dir);
    current.body.append(block);
    if (overflows(current.body)) {
      block.remove();
      current = startPage(false);
      current.body.append(block);
    }
  }

  pages.forEach((parts, index) => {
    parts.footerLabel.textContent = report.pageLabel(index + 1, pages.length);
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
    pdf.setProperties({ title: report.title, creator: report.brand });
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

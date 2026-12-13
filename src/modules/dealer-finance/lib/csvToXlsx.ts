/**
 * Turns the backend's sales CSV (guide §3.5) into a real `.xlsx` workbook.
 * The backend stays the single source of the rows and headers; this only
 * changes the file format, so Excel shows numbers as numbers and lays Arabic
 * out right to left. The writer is loaded on demand to keep it out of the
 * main bundle.
 */

/** RFC 4180 parser: quoted fields, `""` escapes, CRLF/LF line ends, leading BOM. */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/** RFC 4180 writer (the inverse of {@link parseCsv}); CRLF line ends like the server file. */
export function toCsv(rows: string[][]): string {
  const quote = (cell: string) => (/[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
  return rows.map((cells) => cells.map(quote).join(",")).join("\r\n") + "\r\n";
}

/** Plain invariant numbers only (`1234`, `-40.5`); ids with leading zeros stay text. */
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?$/;

export type XlsxCell =
  | { value: string; type: StringConstructor; fontWeight?: "bold" }
  | { value: number; type: NumberConstructor; format?: string };

export function toXlsxRows(rows: string[][]): XlsxCell[][] {
  return rows.map((cells, rowIndex) =>
    cells.map((cell): XlsxCell => {
      if (rowIndex > 0 && NUMBER.test(cell.trim())) {
        const value = Number(cell.trim());
        return cell.includes(".")
          ? { value, type: Number, format: "#,##0.00" }
          : { value, type: Number };
      }
      return rowIndex === 0
        ? { value: cell, type: String, fontWeight: "bold" }
        : { value: cell, type: String };
    }),
  );
}

export function xlsxFileName(csvFileName: string | null, fallback: string): string {
  const base = (csvFileName ?? fallback).replace(/\.csv$/i, "");
  return `${base}.xlsx`;
}

export async function csvBlobToXlsx(csv: Blob, rightToLeft: boolean): Promise<Blob> {
  const rows = toXlsxRows(parseCsv(await csv.text()));
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const widths = (rows[0] ?? []).map((_, column) => ({
    width: Math.min(
      40,
      Math.max(10, ...rows.slice(0, 200).map((row) => String(row[column]?.value ?? "").length + 2)),
    ),
  }));
  return writeXlsxFile(rows, {
    columns: widths,
    stickyRowsCount: 1,
    rightToLeft,
  }).toBlob();
}

// Browser-side Excel helpers. SheetJS is loaded on first use to keep it out of the page bundle.

type SheetRow = Record<string, string | number>;

// Downloads rows as an .xlsx file; the first row's keys become the header row, e.g.:
//   downloadSheet([{ "Student ID": 12345, "First Name": "Aang" }], "Members.xlsx")
export async function downloadSheet(rows: SheetRow[], fileName: string, headers?: string[]): Promise<void> {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.json_to_sheet(rows, { header: headers });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
  XLSX.writeFile(book, fileName);
}

export type SheetCell = string | number | boolean | null;

/** One sheet of a report: a header row, then rows of cells in the same order. */
export type SheetData = { name: string; headers: string[]; rows: SheetCell[][] };

export type ExportFormat = "CSV" | "Excel";

// Characters Windows and Excel refuse in file and sheet names
const unsafeName = (name: string) => name.replace(/[\\/:*?"<>|[\]]+/g, "").replace(/\s+/g, " ").trim();

// Excel sheet names are at most 31 characters and must be unique in the workbook
const sheetNames = (sheets: SheetData[]): string[] => {
  const used = new Set<string>();
  return sheets.map((sheet) => {
    const base = (unsafeName(sheet.name) || "Sheet").slice(0, 31);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - ` (${n})`.length)} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
};

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Downloads sheets as one .xlsx workbook, or as CSV: one sheet is a .csv file and more than
// one is a .zip of .csv files. Returns the file name it saved, e.g.:
//   downloadSheets([{ name: "Club Totals", headers: ["Club"], rows: [["Key Club"]] }], "Club Totals", "Excel")
export async function downloadSheets(sheets: SheetData[], baseName: string, format: ExportFormat): Promise<string> {
  const XLSX = await import("xlsx");
  const fileBase = unsafeName(baseName) || "Report";
  const names = sheetNames(sheets);
  const toSheet = (sheet: SheetData) => XLSX.utils.aoa_to_sheet([sheet.headers, ...sheet.rows]);

  if (format === "Excel") {
    const book = XLSX.utils.book_new();
    sheets.forEach((sheet, i) => {
      const ws = toSheet(sheet);
      // Fit each column to its longest value, within reason
      ws["!cols"] = sheet.headers.map((header, col) => ({
        wch: Math.min(60, Math.max(header.length, ...sheet.rows.map((row) => String(row[col] ?? "").length)) + 2),
      }));
      XLSX.utils.book_append_sheet(book, ws, names[i]);
    });
    const fileName = `${fileBase}.xlsx`;
    XLSX.writeFile(book, fileName);
    return fileName;
  }

  // The byte order mark tells Excel the CSV is UTF-8, so names with accents open correctly
  const csvOf = (sheet: SheetData) => `﻿${XLSX.utils.sheet_to_csv(toSheet(sheet))}`;

  if (sheets.length === 1) {
    const fileName = `${fileBase}.csv`;
    saveBlob(new Blob([csvOf(sheets[0])], { type: "text/csv;charset=utf-8" }), fileName);
    return fileName;
  }

  const { zipSync, strToU8 } = await import("fflate");
  const files = Object.fromEntries(sheets.map((sheet, i) => [`${names[i]}.csv`, strToU8(csvOf(sheet))]));
  const fileName = `${fileBase}.zip`;
  saveBlob(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), fileName);
  return fileName;
}

// Reads the first sheet of an uploaded .xlsx, .xls or .csv file into one object per row,
// keyed by the header row. Blank cells come back as "".
export async function readSheet(file: File): Promise<Record<string, unknown>[]> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer());
  const sheet = book.Sheets[book.SheetNames[0]];
  return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: "" }) : [];
}

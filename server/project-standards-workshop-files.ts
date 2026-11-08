import ExcelJS from "exceljs";
import yauzl from "yauzl";
import {
  WORKSHOP_COLUMNS,
  WORKSHOP_HEADERS,
  WORKSHOP_ENUMS,
  WORKSHOP_REFERENCES,
  WORKSHOP_THEMES,
  summarizeWorkshop,
  workshopRowsSchema,
  type WorkshopRow,
} from "../shared/project-standards-workshop";

export const MAX_WORKSHOP_FILE_BYTES = 2 * 1024 * 1024;
/** Refuse archive bombs before ExcelJS expands the workbook. */
async function inspectWorkbookZip(buffer: Buffer) {
  await new Promise<void>((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip)
        return reject(error || new Error("Invalid XLSX archive"));
      let size = 0,
        entries = 0;
      zip.on("error", reject);
      zip.on("entry", entry => {
        size += entry.uncompressedSize;
        if (
          ++entries > 1000 ||
          size > 16 * 1024 * 1024 ||
          entry.generalPurposeBitFlag & 1
        ) {
          zip.close();
          reject(new Error("XLSX exceeds safe expansion limits"));
          return;
        }
        zip.readEntry();
      });
      zip.on("end", resolve);
      zip.readEntry();
    });
  });
}
function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const first = source.split(/\r?\n/)[0];
  const delimiter = first.includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quote = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"') {
      if (quote && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (!quote && field.length) throw new Error("Invalid CSV quoting");
      else quote = !quote;
    } else if (!quote && ch === delimiter) {
      row.push(field);
      field = "";
    } else if (!quote && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (quote) throw new Error("Unclosed CSV quote");
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
function normaliseEnum(value: string) {
  return value.replace(/\s+/g, " ").replace(/\s+\)/g, ")").trim();
}
function rowsFromCells(cells: (string | null)[][], header: (string | null)[]) {
  const normaliseHeader = (value: string | null) =>
    (value || "").replace(/\s+/g, " ").trim();
  if (
    header.length !== 18 ||
    !header.every(
      (value, i) =>
        normaliseHeader(value) === WORKSHOP_COLUMNS[i] ||
        normaliseHeader(value) === WORKSHOP_HEADERS[i]
    )
  )
    throw new Error(
      "Expected 18 workshop columns in the original order / Esperadas 18 colunas do workshop na ordem original"
    );
  const enumColumns = new Set([
    "gapStatus",
    "stageFixed",
    "lead",
    "cluster",
    "sin04",
    "sin05",
    "sin06",
    "sin07",
  ]);
  const raw = cells
    .filter(row => row.some(value => value !== null && value !== ""))
    .map(row => {
      if (row.length > 18 && row.slice(18).some(Boolean))
        throw new Error("Unexpected extra columns");
      return Object.fromEntries(
        WORKSHOP_COLUMNS.map((key, i) => {
          let value = row[i] === undefined || row[i] === "" ? null : row[i];
          // Excel Lists contain wrapped cluster labels; preserve all narrative source text.
          if (value !== null && enumColumns.has(key))
            value = normaliseEnum(value);
          // CSV export protects executable spreadsheet prefixes; remove that exact escape only.
          if (value !== null && /^'[=+@\-\t]/.test(value))
            value = value.slice(1);
          return [key, value];
        })
      );
    });
  return workshopRowsSchema.parse(raw);
}
export async function importWorkshopFile(
  format: "csv" | "xlsx",
  content: string
): Promise<WorkshopRow[]> {
  const buffer =
    format === "xlsx"
      ? Buffer.from(content, "base64")
      : Buffer.from(content, "utf8");
  if (!buffer.length || buffer.length > MAX_WORKSHOP_FILE_BYTES)
    throw new Error("File exceeds 2 MB / Ficheiro excede 2 MB");
  if (format === "csv") {
    const rows = parseCsv(content);
    return rowsFromCells(rows.slice(1), rows[0] || []);
  }
  await inspectWorkbookZip(buffer);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    buffer as unknown as Parameters<typeof book.xlsx.load>[0]
  );
  const sheet = book.getWorksheet("Matrix");
  if (!sheet || sheet.rowCount > 550 || sheet.columnCount > 40)
    throw new Error("Invalid Matrix sheet / Folha Matrix inválida");
  const get = (r: number, c: number): string | null => {
    const value = sheet.getCell(r, c).value;
    if (value === null || value === undefined) return null;
    if (typeof value === "object") {
      if ("richText" in value)
        return value.richText.map(item => item.text).join("");
      throw new Error(
        `Formula or unsupported cell: ${r}:${c} / Fórmula ou célula não suportada`
      );
    }
    return String(value);
  };
  const header = WORKSHOP_COLUMNS.map((_, i) => get(4, i + 1));
  const cells = Array.from(
    { length: Math.max(0, sheet.rowCount - 4) },
    (_, i) => WORKSHOP_COLUMNS.map((_, j) => get(i + 5, j + 1))
  ).filter(row => {
    // The original template has two merged narrative footer rows after the data.
    // Exclude only these known footer signatures with no other populated cells.
    return !(
      row.slice(1).every(value => value === null || value === row[0]) &&
      /^(Sources:|Strictly private and confidential\s*\|)/.test(row[0] || "")
    );
  });
  return rowsFromCells(cells, header);
}
export function exportWorkshopCsv(rows: WorkshopRow[]) {
  const quote = (value: string | null) => {
    const text = value ?? "";
    const safe = /^[=+@\-\t]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return (
    "\uFEFF" +
    [
      WORKSHOP_COLUMNS,
      ...rows.map(row => WORKSHOP_COLUMNS.map(key => row[key])),
    ]
      .map(row => row.map(quote).join(","))
      .join("\r\n") +
    "\r\n"
  );
}
export async function exportWorkshopExcel(rows: WorkshopRow[]) {
  const book = new ExcelJS.Workbook();
  book.creator = "NorthStart";
  const sheet = book.addWorksheet("Matrix", {
    views: [{ state: "frozen", xSplit: 3, ySplit: 4 }],
  });
  sheet.addRow(["Construction requirements workshop · PROPOSTA"]);
  sheet.addRow([
    "Source baseline SIN04 — Orange source text applies only to SIN04; review applicability for other projects. Human review required.",
  ]);
  sheet.addRow([]);
  sheet.addRow([...WORKSHOP_HEADERS]);
  rows.forEach(row => sheet.addRow(WORKSHOP_COLUMNS.map(key => row[key])));
  sheet.autoFilter = { from: "A4", to: `R${rows.length + 4}` };
  sheet.columns.forEach((col, i) => {
    col.width = [2, 3, 4, 5, 6, 7, 17].includes(i) ? 48 : 22;
  });
  sheet.getRow(4).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(4).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF173C35" },
  };
  sheet.eachRow(row => {
    row.alignment = { vertical: "top", wrapText: true };
  });
  const summary = book.addWorksheet("Summary");
  summary.addRow(["Theme", ...WORKSHOP_ENUMS.gapStatus, "Total"]);
  summarizeWorkshop(rows).forEach(group =>
    summary.addRow([
      group.theme,
      ...WORKSHOP_ENUMS.gapStatus.map(status => group.counts[status]),
      group.total,
    ])
  );
  summary.columns.forEach(col => {
    col.width = 24;
  });
  const refs = book.addWorksheet("References");
  refs.addRow(["Reference", "What matters", "Matrix themes"]);
  WORKSHOP_REFERENCES.forEach(ref =>
    refs.addRow([ref.reference, ref.whatMatters, ref.matrixThemes])
  );
  refs.columns.forEach(col => {
    col.width = 55;
  });
  const lists = book.addWorksheet("Lists");
  const enumGroups = [
    WORKSHOP_ENUMS.gapStatus,
    WORKSHOP_ENUMS.stageFixed,
    WORKSHOP_ENUMS.lead,
    WORKSHOP_ENUMS.cluster,
    WORKSHOP_ENUMS.buildingState,
    [...WORKSHOP_THEMES],
  ];
  lists.addRow([
    "Gap status",
    "Stage fixed",
    "Lead",
    "Cluster",
    "Building",
    "Theme",
  ]);
  for (let i = 0; i < 13; i++)
    lists.addRow(enumGroups.map(group => group[i] ?? null));
  for (let r = 5; r <= rows.length + 4; r++)
    for (const [col, listCol, length] of [
      [9, "A", 5],
      [10, "B", 7],
      [11, "C", 4],
      [13, "D", 4],
      [14, "E", 4],
      [15, "E", 4],
      [16, "E", 4],
      [17, "E", 4],
      [2, "F", 13],
    ] as const) {
      sheet.getCell(r, col).dataValidation = {
        type: "list",
        allowBlank: col !== 9 && col !== 2,
        formulae: [`Lists!$${listCol}$2:$${listCol}$${length + 1}`],
        showErrorMessage: true,
        errorStyle: "stop",
        error: "Use the provided workshop values",
      };
    }
  return Buffer.from(await book.xlsx.writeBuffer());
}

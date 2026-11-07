import {
  GAMMA_MODULES,
  type GammaColumn,
  type GammaRecord,
  type GammaSection,
  type GammaWorkbook,
  type GammaScalar,
} from "@shared/gamma-workbook";
import {
  gammaText,
  type GammaLanguage,
  type GammaTextKey,
} from "@/lib/gamma-text";
import { gammaCatalogueLabel, gammaDisplayValue } from "@shared/gamma-catalog";

export type GammaCoverageFilter = "all" | "missing" | "filled";
export const gammaHasValue = (value: GammaScalar | undefined) =>
  value !== null &&
  value !== undefined &&
  (typeof value !== "string" || value.trim().length > 0);
export function recordCoverage(
  section: GammaSection,
  row: GammaRecord,
  values = row.values
) {
  const inputs = section.columns
    .map(column => editorColumn(section, row, column))
    .filter(column => column.editable && !isFormula(row, column));
  const missingKeys = inputs
    .filter(column => !gammaHasValue(values[column.key]))
    .map(column => column.key);
  return {
    total: inputs.length,
    filled: inputs.length - missingKeys.length,
    missing: missingKeys.length,
    missingKeys,
    unconfirmed: inputs.filter(column =>
      ["To be confirmed", "PENDING CONFIRMATION"].includes(
        String(values[column.key])
      )
    ).length,
    pending: section.columns.filter(
      column => isFormula(row, column) && !gammaHasValue(values[column.key])
    ).length,
  };
}
export function sectionCoverage(section: GammaSection) {
  return section.rows.reduce(
    (total, row) => {
      const coverage = recordCoverage(section, row);
      return {
        records: total.records + 1,
        total: total.total + coverage.total,
        filled: total.filled + coverage.filled,
        missing: total.missing + coverage.missing,
        unconfirmed: total.unconfirmed + coverage.unconfirmed,
        pending: total.pending + coverage.pending,
      };
    },
    { records: 0, total: 0, filled: 0, missing: 0, unconfirmed: 0, pending: 0 }
  );
}
export function chapterCoverage(workbook: GammaWorkbook, id: string) {
  const sections = moduleSections(workbook, id);
  return sections.reduce(
    (total, section) => {
      const coverage = sectionCoverage(section);
      return {
        available: true,
        records: total.records + coverage.records,
        total: total.total + coverage.total,
        filled: total.filled + coverage.filled,
        missing: total.missing + coverage.missing,
        unconfirmed: total.unconfirmed + coverage.unconfirmed,
        pending: total.pending + coverage.pending,
      };
    },
    {
      available: sections.length > 0,
      records: 0,
      total: 0,
      filled: 0,
      missing: 0,
      unconfirmed: 0,
      pending: 0,
    }
  );
}
export function displayCell(
  row: GammaRecord,
  column: GammaColumn,
  language: GammaLanguage,
  value = cellValue(row, column.key)
) {
  const display = gammaDisplayValue(row, column.key, language, value);
  return typeof display === "string" &&
    (column.options?.includes(display) || column.computed)
    ? gammaCatalogueLabel(display, language)
    : display;
}

export type GammaGroup = "overview" | "programme" | "selection" | "monitoring";
export const gammaGroups: GammaGroup[] = [
  "overview",
  "programme",
  "selection",
  "monitoring",
];
const overview = new Set(["dashboard", "decisions", "lessons", "timeline"]);
const selection = new Set([
  "application",
  "assessment",
  "portfolio",
  "question-bank",
]);
const delivery = new Set(["support-plan", "contracts-payments", "monitoring"]);
export function moduleGroup(id: string): GammaGroup {
  return overview.has(id)
    ? "overview"
    : selection.has(id)
      ? "selection"
      : delivery.has(id)
        ? "monitoring"
        : "programme";
}
export function sectionModule(section: GammaSection): string {
  const direct = GAMMA_MODULES.find(
    module =>
      module.id === section.id ||
      module.sheet === section.sheet ||
      module.sheet === section.id
  );
  if (direct) return direct.id;
  return (
    GAMMA_MODULES.find(
      module =>
        section.id.startsWith(`${module.id}-`) ||
        section.id.startsWith(`${module.id}_`)
    )?.id ?? "programme"
  );
}
export function moduleSections(workbook: GammaWorkbook, moduleId: string) {
  return workbook.sections.filter(
    section => sectionModule(section) === moduleId
  );
}
export const isConfiguration = (section: GammaSection) =>
  ["programme", "lists"].includes(sectionModule(section)) ||
  ["assessment-criteria", "assessment-eligibility"].includes(section.id);
export const isReadOnlySection = (section: GammaSection) =>
  ["dashboard", "lessons", "sources"].includes(sectionModule(section)) ||
  !section.columns.some(column => column.editable);
export const isFormula = (row: GammaRecord, column: GammaColumn) =>
  column.computed ||
  Boolean(row.cells?.[column.key]?.formula) ||
  Boolean(
    (row as GammaRecord & { readOnlyKeys?: string[] }).readOnlyKeys?.includes(
      column.key
    )
  );
export function editorColumn(
  section: GammaSection,
  row: GammaRecord,
  column: GammaColumn
): GammaColumn {
  if (section.id !== "programme") return column;
  if (["A", "B", "F"].includes(column.key))
    return { ...column, editable: false };
  if (column.key === "C") {
    const value = row.values.C;
    return {
      ...column,
      type:
        typeof value === "number"
          ? "number"
          : typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
            ? "date"
            : "text",
    };
  }
  return column;
}
export function cellValue(row: GammaRecord, key: string): GammaScalar {
  const value = row.values[key];
  return typeof value === "string" && value.trim().startsWith("=")
    ? null
    : (value ?? null);
}
export function formatCell(
  value: GammaScalar,
  language: GammaLanguage,
  column?: GammaColumn
): string {
  if (value === null || value === "") return "—";
  if (column?.type === "date" && typeof value === "string") {
    const date = dateValue(value);
    if (date !== null)
      return new Date(date).toLocaleDateString(
        language === "en" ? "en-GB" : "pt-PT",
        { timeZone: "UTC" }
      );
  }
  return typeof value === "number"
    ? value.toLocaleString(language === "en" ? "en-GB" : "pt-PT", {
        maximumFractionDigits: 3,
      })
    : value;
}
export function filterRows(
  section: GammaSection,
  query: string,
  filterKey: string,
  filterValue: string,
  language?: GammaLanguage,
  coverage: GammaCoverageFilter = "all"
): GammaRecord[] {
  const needle = query.toLocaleLowerCase().trim();
  return section.rows.filter(
    row =>
      (!needle ||
        [
          ...Object.values(row.values),
          ...(language
            ? section.columns.map(column => displayCell(row, column, language))
            : []),
        ].some(value =>
          String(value ?? "")
            .toLocaleLowerCase()
            .includes(needle)
        )) &&
      (!filterKey ||
        !filterValue ||
        String(row.values[filterKey] ?? "") === filterValue) &&
      (coverage === "all" ||
        (coverage === "missing"
          ? recordCoverage(section, row).missing > 0
          : recordCoverage(section, row).total > 0 &&
            recordCoverage(section, row).missing === 0))
  );
}
export function dateValue(value: GammaScalar | undefined): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value))
    return null;
  const timestamp = Date.parse(value.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(timestamp) ? timestamp : null;
}
function columnKey(
  section: GammaSection,
  keys: string[],
  label: RegExp
): string | undefined {
  return (
    keys.find(key => section.columns.some(column => column.key === key)) ??
    section.columns.find(column => label.test(column.label.en))?.key
  );
}
export interface GammaTimelineItem {
  id: string;
  title: string;
  phase: string;
  start: number | null;
  end: number | null;
  actualStart: number | null;
  actualEnd: number | null;
  status: string;
  row: GammaRecord;
  section: GammaSection;
}
export function timelineItems(workbook: GammaWorkbook): GammaTimelineItem[] {
  return moduleSections(workbook, "timeline").flatMap(section => {
    const title = columnKey(section, ["task", "title", "name"], /^Task$/i);
    const phase = columnKey(section, ["phase"], /^Phase$/i);
    const start = columnKey(
      section,
      ["start", "plannedStart", "baselineStart"],
      /^Start$|^Planned start/i
    );
    const end = columnKey(
      section,
      ["end", "plannedEnd", "baselineEnd"],
      /^End$|^Planned end/i
    );
    const actualStart = columnKey(section, ["actualStart"], /^Actual start/i);
    const actualEnd = columnKey(section, ["actualEnd"], /^Actual end/i);
    const status = columnKey(section, ["status", "taskStatus"], /^Status$/i);
    return section.rows
      .filter(row => row.recordKind !== "template")
      .map(row => ({
        id: row.id,
        title: String(title ? (cellValue(row, title) ?? row.id) : row.id),
        phase: String(phase ? (cellValue(row, phase) ?? "") : ""),
        start: dateValue(start ? cellValue(row, start) : null),
        end: dateValue(end ? cellValue(row, end) : null),
        actualStart: dateValue(
          actualStart ? cellValue(row, actualStart) : null
        ),
        actualEnd: dateValue(actualEnd ? cellValue(row, actualEnd) : null),
        status: String(status ? (cellValue(row, status) ?? "") : ""),
        row,
        section,
      }));
  });
}
export function timelineLabel(
  item: GammaTimelineItem,
  language: GammaLanguage,
  phase = false
): string {
  const column = item.section.columns.find(
    column =>
      /^(Phase|Task)$/.test(column.label.en) &&
      (phase ? column.label.en === "Phase" : column.label.en === "Task")
  );
  return column && (!phase || item.phase)
    ? String(
        displayCell(item.row, column, language) ??
          (phase ? item.phase : item.title)
      )
    : phase
      ? item.phase || item.title
      : item.title;
}
export function upcomingMilestones(
  workbook: GammaWorkbook,
  asOf: number,
  limit = 5
) {
  const day = Date.parse(
    new Date(asOf).toISOString().slice(0, 10) + "T00:00:00Z"
  );
  return timelineItems(workbook)
    .filter(
      item =>
        item.end !== null &&
        item.end >= day &&
        !/^Completed$|^Concluído$/i.test(item.status)
    )
    .sort((a, b) => (a.end ?? 0) - (b.end ?? 0))
    .slice(0, limit);
}
export function timelineGeometry(items: GammaTimelineItem[]) {
  const valid = items.filter(
    item => item.start !== null && item.end !== null && item.end >= item.start
  );
  if (!valid.length) return null;
  const min = Math.min(...valid.map(item => item.start!));
  const max = Math.max(...valid.map(item => item.end!));
  const span = Math.max(86400000, max - min + 86400000);
  return {
    min,
    max,
    span,
    position: (value: number) =>
      Math.max(0, Math.min(100, ((value - min) / span) * 100)),
    width: (start: number, end: number) =>
      Math.max(0.3, ((end - start + 86400000) / span) * 100),
  };
}
export function programmeParameter(
  workbook: GammaWorkbook,
  key: string
): GammaScalar {
  const parameter =
    workbook.rules?.parameters[
      key as keyof NonNullable<GammaWorkbook["rules"]>["parameters"]
    ];
  if (parameter) return parameter.value;
  for (const section of moduleSections(workbook, "programme")) {
    const row = section.rows.find(
      record =>
        record.id === key ||
        record.values.key === key ||
        record.values.parameterKey === key
    );
    if (row) return cellValue(row, "value");
  }
  return null;
}
export function dashboardMetrics(workbook: GammaWorkbook) {
  const decisions = moduleSections(workbook, "decisions").flatMap(section => {
    const status = columnKey(section, ["status", "H"], /^status$|state/i);
    return section.rows
      .filter(
        row => row.recordKind !== "template" && row.recordKind !== "historical"
      )
      .map(row => ({ row, status: status ? cellValue(row, status) : null }));
  });
  const tasks = timelineItems(workbook);
  const applicationRows = moduleSections(workbook, "application")
    .flatMap(section => section.rows)
    .filter(
      row =>
        row.recordKind !== "template" &&
        row.recordKind !== "reference" &&
        row.recordKind !== "historical"
    );
  const portfolioRows = moduleSections(workbook, "portfolio")
    .flatMap(section => section.rows)
    .filter(
      row => row.recordKind !== "template" && row.recordKind !== "historical"
    );
  const candidates = applicationRows.length ? applicationRows : portfolioRows;
  const amounts = (label: RegExp) =>
    moduleSections(workbook, "contracts-payments").flatMap(section => {
      const columns = section.columns.filter(column =>
        label.test(column.key + " " + column.label.en)
      );
      return section.rows
        .filter(
          row =>
            row.recordKind !== "template" && row.recordKind !== "historical"
        )
        .flatMap(row => columns.map(column => cellValue(row, column.key)))
        .map(value =>
          typeof value === "number"
            ? value
            : typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim())
              ? Number(value)
              : null
        )
        .filter((value): value is number => value !== null);
    });
  const commitment = amounts(
    /^awarded$|^commitment$|contractAmount|amount committed|amount awarded|awarded amount|grant amount/i
  );
  const payment = amounts(
    /actual.*paid|paid.*amount|amount.*paid|paidAmount|total paid/i
  );
  return {
    pendingDecisions: decisions.filter(
      item => !/^Decided$|^Closed$|^Concluída$/i.test(String(item.status ?? ""))
    ).length,
    totalDecisions: decisions.length,
    tasks: tasks.length,
    completedTasks: tasks.filter(task =>
      /^Completed$|^Concluído$/i.test(task.status)
    ).length,
    applications: candidates.length,
    proposedFund: programmeParameter(workbook, "totalFund"),
    commitments: commitment.length
      ? commitment.reduce((a, b) => a + b, 0)
      : null,
    payments: payment.length ? payment.reduce((a, b) => a + b, 0) : null,
  };
}
export function sourceNoteKey(moduleId: string): GammaTextKey | null {
  return (
    (
      {
        needs: "needsNote",
        assessment: "assessmentNote",
        "support-plan": "supportNote",
        "contracts-payments": "contractsNote",
        monitoring: "impactNote",
        risks: "riskNote",
        application: "applicationNote",
      } as Record<string, GammaTextKey>
    )[moduleId] ?? null
  );
}
export function csvExport(
  section: GammaSection,
  language: GammaLanguage
): string {
  const escape = (value: unknown) => {
    let text = String(value ?? "");
    // Spreadsheet injection protection, while preserving values in a plain CSV.
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      [
        gammaText(language, "record"),
        ...section.columns.map(column => column.label[language]),
        gammaText(language, "source"),
        gammaText(language, "row"),
      ],
      ...section.rows.map(row => [
        row.id,
        ...section.columns.map(column => row.values[column.key] ?? ""),
        row.provenance?.sheet ?? "",
        row.provenance?.row ?? "",
      ]),
    ]
      .map(row => row.map(escape).join(","))
      .join("\r\n")
  );
}
export function downloadGammaFile(
  filename: string,
  content: string,
  type: string
): boolean {
  if (
    typeof window === "undefined" ||
    typeof URL.createObjectURL !== "function"
  )
    return false;
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.dataset.skipLocalBlob = "true";
  anchor.dataset.skipUnsavedGuard = "true";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import type {
  GammaColumn,
  GammaRecord,
  GammaSection,
  GammaScalar,
  GammaApplicationField,
} from "@shared/gamma-workbook";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { gammaText, type GammaLanguage } from "@/lib/gamma-text";
import { gammaCatalogueLabel } from "@shared/gamma-catalog";
import {
  cellValue,
  editorColumn,
  csvExport,
  downloadGammaFile,
  filterRows,
  formatCell,
  isConfiguration,
  isFormula,
  isReadOnlySection,
  sectionModule,
  sourceNoteKey,
  displayCell,
  recordCoverage,
  sectionCoverage,
  type GammaCoverageFilter,
} from "./gamma-ui-model";

export interface GammaEditor {
  section: GammaSection;
  row: GammaRecord;
  values: GammaRecord["values"];
  revision: number;
  isNew: boolean;
  dirty: boolean;
  comparison?: GammaRecord["values"];
}
export function GammaRegister({
  section,
  language,
  canEdit,
  canConfigure,
  onOpen,
  onCreate,
  onExportError,
}: {
  section: GammaSection;
  language: GammaLanguage;
  canEdit: boolean;
  canConfigure: boolean;
  onOpen: (section: GammaSection, row: GammaRecord) => void;
  onCreate: (section: GammaSection) => void;
  onExportError: () => void;
}) {
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(language, key);
  const [query, setQuery] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [coverageFilter, setCoverageFilter] =
    useState<GammaCoverageFilter>("all");
  const coverage = sectionCoverage(section);
  const filterColumn =
    section.columns.find(column => column.type === "status") ??
    section.columns.find(column =>
      /municipality|pillar|phase|estado|município/i.test(
        column.key + " " + column.label.en
      )
    );
  const filterOptions = filterColumn
    ? Array.from(
        new Set(
          section.rows
            .map(row => String(row.values[filterColumn.key] ?? ""))
            .filter(Boolean)
        )
      )
    : [];
  const rows = useMemo(
    () =>
      filterRows(
        section,
        query,
        filterColumn?.key ?? "",
        filterValue,
        language,
        coverageFilter
      ),
    [section, query, filterColumn?.key, filterValue, language, coverageFilter]
  );
  const preferred: Record<string, string[]> = {
    needs: ["B", "C", "H", "I", "J"],
    risks: ["B", "C", "D", "E", "F"],
    timeline: ["C", "D", "E", "F", "H"],
    decisions: ["A", "B", "E", "F", "G"],
    application: ["field_8", "field_9", "field_10", "field_16", "field_24"],
    assessment: [
      "applicationId",
      "assessor",
      "eligibility",
      "score",
      "recommendation",
    ],
    portfolio: ["B", "C", "F", "AD", "AF"],
    "contracts-payments": ["B", "D", "F", "Q", "U"],
    monitoring: ["B", "C", "E", "F", "G"],
    "question-bank": ["A", "B", "C", "D", "H"],
  };
  const columns = preferred[section.id]
    ?.map(key => section.columns.find(column => column.key === key))
    .filter((column): column is GammaColumn => Boolean(column));
  const visibleColumns = columns?.length
    ? columns
    : section.columns.filter(column => column.type !== "longtext").slice(0, 5);
  if (!visibleColumns.length)
    visibleColumns.push(...section.columns.slice(0, 3));
  const writable =
    canEdit &&
    !isReadOnlySection(section) &&
    (!isConfiguration(section) || canConfigure);
  const note = sourceNoteKey(sectionModule(section));
  return (
    <section className="gamma-panel gamma-register" data-section={section.id}>
      <div className="gamma-panel-heading">
        <div>
          <h2>{section.title[language]}</h2>
          <p className="gamma-source-line">
            <FileSpreadsheet size={13} />
            {section.sheet ?? section.rows[0]?.provenance?.sheet ?? section.id}
            <span>Excel WIP</span>
          </p>
        </div>
        <div className="gamma-inline-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (
                !downloadGammaFile(
                  `gamma-${section.id}.csv`,
                  csvExport(section, language),
                  "text/csv;charset=utf-8"
                )
              )
                onExportError();
            }}
          >
            <Download size={14} />
            CSV
          </Button>
          {writable && !["programme", "lists"].includes(section.id) && (
            <Button size="sm" onClick={() => onCreate(section)}>
              <Plus size={14} />
              {t("add")}
            </Button>
          )}
        </div>
      </div>
      {note && (
        <p className="gamma-guidance">
          <ShieldCheck size={15} />
          {t(note)}
        </p>
      )}
      {(section.description || section.notes?.length) && (
        <details className="gamma-source-description">
          <summary>{t("workbookNotes")} · Excel WIP</summary>
          <p>{section.description?.[language]}</p>
          {section.notes?.length ? (
            <div className="gamma-source-notes">
              {section.notes.map((note, index) => (
                <p key={index}>{note}</p>
              ))}
            </div>
          ) : null}
        </details>
      )}
      <div className="gamma-register-coverage" aria-label={t("coverage")}>
        <span>
          {coverage.filled}/{coverage.total} {t("filled")}
        </span>
        <span>
          {coverage.missing} {t("missing")}
        </span>
        {coverage.unconfirmed > 0 && (
          <span>
            {coverage.unconfirmed} {t("unconfirmed")}
          </span>
        )}
        {coverage.pending > 0 && (
          <span>
            {coverage.pending} · {t("pendingCalculation")}
          </span>
        )}
      </div>
      <div className="gamma-register-toolbar">
        <div className="gamma-search">
          <Search size={15} />
          <Input
            value={query}
            onChange={event => setQuery(event.target.value)}
            aria-label={t("search")}
            placeholder={t("search")}
          />
        </div>
        {filterOptions.length > 0 && (
          <select
            className="gamma-select"
            value={filterValue}
            aria-label={`${t("filter")} ${filterColumn?.label[language]}`}
            onChange={event => setFilterValue(event.target.value)}
          >
            <option value="">
              {t("all")} · {filterColumn?.label[language]}
            </option>
            {filterOptions.map(option => (
              <option key={option} value={option}>
                {filterColumn
                  ? String(
                      displayCell(
                        section.rows.find(
                          row => row.values[filterColumn.key] === option
                        ) ?? {
                          id: "filter",
                          values: { [filterColumn.key]: option },
                        },
                        filterColumn,
                        language
                      ) ?? option
                    )
                  : option}
              </option>
            ))}
          </select>
        )}
        {coverage.total > 0 && (
          <select
            className="gamma-select"
            aria-label={t("coverageFilter")}
            value={coverageFilter}
            onChange={event =>
              setCoverageFilter(event.target.value as GammaCoverageFilter)
            }
          >
            <option value="all">{t("all")}</option>
            <option value="missing">{t("withGaps")}</option>
            <option value="filled">{t("allFilled")}</option>
          </select>
        )}
        <span className="gamma-count">
          {rows.length} / {section.rows.length} {t("records")}
        </span>
      </div>
      <div className="gamma-table-scroll">
        <table className="gamma-table">
          <thead>
            <tr>
              {visibleColumns.map(column => (
                <th scope="col" key={column.key}>
                  {column.label[language]}
                </th>
              ))}
              <th scope="col">{t("coverage")}</th>
              <th scope="col">
                <span className="sr-only">{t("details")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                {visibleColumns.map(column => (
                  <td key={column.key}>
                    <CellPreview
                      row={row}
                      column={column}
                      language={language}
                    />
                  </td>
                ))}
                <td className="gamma-row-coverage">
                  {recordCoverage(section, row).filled}/
                  {recordCoverage(section, row).total}
                  {recordCoverage(section, row).missing > 0 && (
                    <small>
                      {recordCoverage(section, row).missing} {t("missing")}
                    </small>
                  )}
                </td>
                <td className="gamma-row-action">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpen(section, row)}
                    aria-label={`${t(writable ? "edit" : "details")} ${row.id}`}
                  >
                    {writable ? (
                      <Pencil size={14} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="gamma-empty">
            {t(section.rows.length ? "noRows" : "noRecords")}
          </div>
        )}
      </div>
      <div className="gamma-register-foot">
        <span>{t("sourceOriginal")}</span>
        {!writable && isConfiguration(section) && (
          <span>{t("configuration")}</span>
        )}
      </div>
    </section>
  );
}
function CellPreview({
  row,
  column,
  language,
}: {
  row: GammaRecord;
  column: GammaColumn;
  language: GammaLanguage;
}) {
  column = editorColumn(
    {
      id: row.provenance?.sheet === "01_Programme" ? "programme" : "",
      columns: [],
      rows: [],
      title: { pt: "", en: "" },
    },
    row,
    column
  );
  const value = cellValue(row, column.key);
  const formula = row.cells?.[column.key]?.formula;
  if (value === null && isFormula(row, column))
    return (
      <span className="gamma-null" title={formula?.text}>
        {gammaText(language, "pendingCalculation")}
      </span>
    );
  const text = formatCell(
    displayCell(row, column, language, value),
    language,
    column
  );
  return (
    <span
      className={
        column.type === "status"
          ? "gamma-status-chip"
          : value === null
            ? "gamma-null"
            : "gamma-cell-preview"
      }
      title={text}
    >
      {text}
    </span>
  );
}
export function GammaRecordDrawer({
  editor,
  language,
  canEdit,
  canConfigure,
  pending,
  error,
  onChange,
  onClose,
  onSave,
  onRefresh,
  applicationFields = [],
  assessmentReferences = [],
}: {
  editor: GammaEditor | null;
  language: GammaLanguage;
  canEdit: boolean;
  canConfigure: boolean;
  pending: boolean;
  error: string | null;
  onChange: (key: string, value: GammaScalar) => void;
  onClose: () => void;
  onSave: () => void;
  onRefresh: () => void;
  applicationFields?: GammaApplicationField[];
  assessmentReferences?: GammaSection[];
}) {
  const t = (key: Parameters<typeof gammaText>[1]) => gammaText(language, key);
  const [fieldGroup, setFieldGroup] = useState("all");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [missingFieldKeys, setMissingFieldKeys] = useState<string[]>([]);
  useEffect(() => {
    setFieldGroup("all");
    setOnlyMissing(false);
    setMissingFieldKeys([]);
  }, [editor?.row.id, editor?.section.id]);
  const fieldChapter = (key: string) =>
    editor?.section.id === "application"
      ? (applicationFields.find(field => field.key === key)?.section ?? "A")
      : editor?.section.id === "assessment"
        ? /^E\d+$/.test(key)
          ? "eligibility"
          : /^C\d+(?:_rationale)?$/.test(key)
            ? "scoring"
            : "details"
        : "details";
  const groupLabels: Record<string, Parameters<typeof gammaText>[1]> = {
    A: "applicationA",
    B: "applicationB",
    C: "applicationC",
    D: "applicationD",
    E: "applicationE",
    eligibility: "eligibilitySection",
    scoring: "scoringSection",
    details: "details",
  };
  const fieldGroupLabel = (key: string) => t(groupLabels[key] ?? "details");
  const groups = editor
    ? Array.from(
        new Set(editor.section.columns.map(column => fieldChapter(column.key)))
      ).sort((a, b) =>
        editor.section.id === "application" ? a.localeCompare(b) : 0
      )
    : [];
  const coverage = editor
    ? recordCoverage(editor.section, editor.row, editor.values)
    : null;
  const columns =
    editor?.section.columns.filter(
      column =>
        (fieldGroup === "all" || fieldChapter(column.key) === fieldGroup) &&
        (!onlyMissing || missingFieldKeys.includes(column.key))
    ) ?? [];
  if (editor?.section.id === "application")
    columns.sort((a, b) =>
      fieldChapter(a.key).localeCompare(fieldChapter(b.key))
    );
  const writable =
    !!editor &&
    canEdit &&
    !isReadOnlySection(editor.section) &&
    (!isConfiguration(editor.section) || canConfigure);
  return (
    <Sheet
      open={Boolean(editor)}
      onOpenChange={open => {
        if (!open && !pending) onClose();
      }}
    >
      <SheetContent
        className="gamma-drawer w-full sm:max-w-2xl"
        onPointerDownOutside={event => {
          if (pending) event.preventDefault();
        }}
        onEscapeKeyDown={event => {
          if (pending) event.preventDefault();
        }}
      >
        <SheetHeader>
          <SheetTitle>
            {editor?.section.title[language]}
            <span className="gamma-drawer-id">{editor?.row.id}</span>
          </SheetTitle>
          <SheetDescription>
            {t("revision")} {editor?.revision} ·{" "}
            {editor?.dirty ? t("dirty") : t("details")}
          </SheetDescription>
        </SheetHeader>
        {editor && (
          <>
            <div className="gamma-drawer-source">
              <FileSpreadsheet size={15} />
              <div>
                <strong>
                  Excel WIP ·{" "}
                  {editor.row.provenance?.sheet ??
                    editor.section.sheet ??
                    editor.section.id}
                  {editor.row.provenance?.row
                    ? ` · ${t("row")} ${editor.row.provenance.row}`
                    : ""}
                </strong>
                <p>{t("sourceOriginal")}</p>
              </div>
            </div>
            <div className="gamma-form-navigation">
              <p>
                {coverage?.filled}/{coverage?.total} {t("filled")} ·{" "}
                {coverage?.missing} {t("missing")} · {coverage?.unconfirmed}{" "}
                {t("unconfirmed")}
              </p>
              <p className="gamma-coverage-note">{t("coverageNote")}</p>
              {groups.length > 1 && (
                <select
                  className="gamma-select"
                  aria-label={t("chapter")}
                  value={fieldGroup}
                  onChange={event => setFieldGroup(event.target.value)}
                >
                  <option value="all">{t("showAllFields")}</option>
                  {groups.map(key => (
                    <option key={key} value={key}>
                      {fieldGroupLabel(key)} ·{" "}
                      {
                        editor.section.columns.filter(
                          column =>
                            fieldChapter(column.key) === key &&
                            coverage?.missingKeys.includes(column.key)
                        ).length
                      }{" "}
                      {t("missing")}
                    </option>
                  ))}
                </select>
              )}
              <label className="gamma-missing-toggle">
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={event => {
                    setMissingFieldKeys(coverage?.missingKeys ?? []);
                    setOnlyMissing(event.target.checked);
                  }}
                />
                {t("withGaps")}
              </label>
              {coverage && coverage.missing > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFieldGroup(fieldChapter(coverage.missingKeys[0]));
                    setMissingFieldKeys(coverage.missingKeys);
                    setOnlyMissing(true);
                    window.setTimeout(
                      () =>
                        document
                          .getElementById(
                            `gamma-field-${coverage.missingKeys[0]}`
                          )
                          ?.focus(),
                      0
                    );
                  }}
                >
                  {t("firstMissing")}
                </Button>
              )}
            </div>
            <form
              className="gamma-editor-form"
              id="gamma-record-form"
              onSubmit={event => {
                event.preventDefault();
                if (writable && !pending) onSave();
              }}
            >
              {columns.map((sourceColumn, columnIndex) => {
                const column = editorColumn(
                  editor.section,
                  editor.row,
                  sourceColumn
                );
                const formula = editor.row.cells?.[column.key]?.formula;
                const readOnly =
                  !writable ||
                  !column.editable ||
                  isFormula(editor.row, column);
                const value = editor.values[column.key] ?? null;
                const id = `gamma-field-${column.key}`;
                const reference =
                  editor.section.id === "assessment"
                    ? assessmentReferences
                        .flatMap(section =>
                          section.rows.map(row => ({ section, row }))
                        )
                        .find(({ row }) => row.values.A === column.key)
                    : undefined;
                const referenceQuestion = reference?.section.columns.find(
                  column => column.key === "C"
                );
                const guidance =
                  editor.section.id === "application"
                    ? applicationFields.find(field => field.key === column.key)
                        ?.guidance?.[language]
                    : reference && referenceQuestion
                      ? String(
                          displayCell(
                            reference.row,
                            referenceQuestion,
                            language
                          ) ?? ""
                        )
                      : undefined;
                const currentSection = applicationFields.find(
                  field => field.key === column.key
                )?.section;
                const previousKey = columns[columnIndex - 1]?.key;
                const previousSection = applicationFields.find(
                  field => field.key === previousKey
                )?.section;
                const heading =
                  editor.section.id === "application" &&
                  currentSection &&
                  currentSection !== previousSection
                    ? t(
                        (
                          {
                            A: "applicationA",
                            B: "applicationB",
                            C: "applicationC",
                            D: "applicationD",
                            E: "applicationE",
                          } as const
                        )[currentSection]
                      )
                    : editor.section.id === "assessment" && column.key === "E1"
                      ? t("eligibilitySection")
                      : editor.section.id === "assessment" &&
                          column.key === "C1"
                        ? t("scoringSection")
                        : null;
                const numeric =
                  column.type === "number" || typeof value === "number";
                const date = column.type === "date";
                const score =
                  editor.section.id === "assessment" &&
                  /^C\d+$/.test(column.key);
                const risk =
                  editor.section.id === "risks" &&
                  ["C", "D"].includes(column.key);
                return (
                  <React.Fragment key={column.key}>
                    {heading && (
                      <h3 className="gamma-editor-section">{heading}</h3>
                    )}
                    <div
                      className={`gamma-editor-field ${column.type === "longtext" ? "gamma-field-wide" : ""}`}
                    >
                      <label htmlFor={id}>{column.label[language]}</label>
                      {guidance && (
                        <p
                          id={`${id}-guidance`}
                          className="gamma-field-guidance"
                        >
                          {guidance}
                        </p>
                      )}
                      {reference?.section.id === "assessment-criteria" &&
                        typeof reference.row.values.D === "number" && (
                          <p className="gamma-field-guidance">
                            {t("weight")}:{" "}
                            {reference.row.values.D.toLocaleString(
                              language === "en" ? "en-GB" : "pt-PT",
                              { style: "percent" }
                            )}
                          </p>
                        )}
                      {readOnly ? (
                        <div className="gamma-readonly" id={id}>
                          {formatCell(
                            displayCell(editor.row, column, language, value),
                            language,
                            column
                          )}
                          <small>
                            {isFormula(editor.row, column)
                              ? value === null
                                ? t("pendingCalculation")
                                : t("calculated")
                              : t("details")}
                          </small>
                          {formula && (
                            <details>
                              <summary>{t("formula")}</summary>
                              <code>{formula.text}</code>
                            </details>
                          )}
                        </div>
                      ) : column.options?.length ? (
                        <select
                          className="gamma-select"
                          id={id}
                          aria-describedby={
                            guidance ? `${id}-guidance` : undefined
                          }
                          value={String(value ?? "")}
                          onChange={event =>
                            onChange(
                              column.key,
                              event.target.value === ""
                                ? null
                                : column.type === "number"
                                  ? Number(event.target.value)
                                  : event.target.value
                            )
                          }
                        >
                          <option value="">{t("empty")}</option>
                          {Array.from(
                            new Set([
                              ...column.options,
                              ...(value !== null &&
                              !column.options.includes(String(value))
                                ? [String(value)]
                                : []),
                            ])
                          ).map(option => (
                            <option key={option} value={option}>
                              {gammaCatalogueLabel(option, language)}
                            </option>
                          ))}
                        </select>
                      ) : column.type === "longtext" ? (
                        <Textarea
                          id={id}
                          aria-describedby={
                            guidance ? `${id}-guidance` : undefined
                          }
                          rows={4}
                          maxLength={4000}
                          value={String(value ?? "")}
                          onChange={event =>
                            onChange(column.key, event.target.value || null)
                          }
                          placeholder={t("empty")}
                        />
                      ) : (
                        <Input
                          id={id}
                          aria-describedby={
                            guidance ? `${id}-guidance` : undefined
                          }
                          type={date ? "date" : numeric ? "number" : "text"}
                          step={score || risk ? 1 : numeric ? "any" : undefined}
                          min={score || risk ? 1 : undefined}
                          max={score || risk ? 5 : undefined}
                          maxLength={4000}
                          value={
                            date && typeof value === "string"
                              ? value.slice(0, 10)
                              : String(value ?? "")
                          }
                          onChange={event =>
                            onChange(
                              column.key,
                              event.target.value === ""
                                ? null
                                : numeric
                                  ? Number(event.target.value)
                                  : event.target.value
                            )
                          }
                          placeholder={t("empty")}
                        />
                      )}
                      {column.sourceColumn && (
                        <small className="gamma-field-source">
                          Excel WIP · {column.sourceColumn}
                        </small>
                      )}
                      {editor.comparison &&
                        editor.comparison[column.key] !== value && (
                          <small className="gamma-comparison">
                            {t("currentServer")}:{" "}
                            {formatCell(
                              editor.comparison[column.key] ?? null,
                              language,
                              column
                            )}
                          </small>
                        )}
                    </div>
                  </React.Fragment>
                );
              })}
              {!columns.length && <p>{t("noRows")}</p>}
            </form>
            <div className="gamma-drawer-footer">
              {error && (
                <div className="gamma-form-error" role="alert">
                  {error}
                  <Button size="sm" variant="outline" onClick={onRefresh}>
                    {t("compareVersion")}
                  </Button>
                </div>
              )}
              <div>
                <span>{editor.dirty ? t("dirty") : t("details")}</span>
                <Button variant="outline" onClick={onClose} disabled={pending}>
                  {t("cancel")}
                </Button>
                {writable && (
                  <Button
                    type="submit"
                    form="gamma-record-form"
                    disabled={pending || (!editor.dirty && !editor.isNew)}
                  >
                    {pending ? t("saving") : t("save")}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

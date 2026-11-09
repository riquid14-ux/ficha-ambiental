import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Blocks,
  ClipboardList,
  Download,
  Droplets,
  FileText,
  Layers3,
  Loader2,
  Plus,
  Search,
  Settings,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MATRIX_AREAS,
  MATRIX_STATUSES,
  emptyMatrixCell,
  matrixCellKey,
  matrixHasMatch,
  matrixLeedColumnKey,
  matrixRowLabel,
  knownMatrixColumnClients,
  projectMatrixClient,
  type MatrixCellInput,
  type MatrixColumn,
  type MatrixConfig,
  type MatrixRow,
} from "@shared/project-standards-matrix";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import ProjectStandardsRequirementDetail from "./ProjectStandardsRequirementDetail";
import MatrixRequirementLinks from "./MatrixRequirementLinks";
import ProjectStandardsConsolidated from "./ProjectStandardsConsolidated";
import ProjectStandardsReferenceEditor from "./ProjectStandardsReferenceEditor";
import { projectDefinitionText } from "@shared/project-standards-definitions";
import MatrixNeedsSummary from "./MatrixNeedsSummary";
import { compactMatrixText } from "./compact-matrix-text";
import MatrixNumericRequirements, {
  validNumericRequirement,
} from "./MatrixNumericRequirements";
import {
  isMatrixNumericSourceUrl,
  type MatrixNumericRequirement,
} from "@shared/project-standards-constraints";
import {
  compileMatrixRowNeeds,
  matrixRowNeedsText,
} from "@shared/project-standards-summary";
import {
  projectStandardsText,
  type ProjectStandardsTextKey,
} from "@/lib/project-standards-text";
import StandardsElementWorkspace from "./standards-element-workspace";
import { elementWorkspaceText } from "./standards-element-workspace-text";
import "./project-standards-matrix.css";

type CellDraft = {
  row: MatrixRow;
  column: MatrixColumn;
  value: MatrixCellInput;
  revision: number;
  certificationId: number | null;
  certificationSystem: string | null;
  focusCheckId?: string;
};
const defaultColumnKeys: Record<string, ProjectStandardsTextKey> = {
  standards: "defaultStandardsColumn",
  directives: "defaultDirectivesColumn",
};
const areaIcon = (area: string) =>
  area === "agua"
    ? Droplets
    : ["eletrico", "geradores"].includes(area)
      ? Zap
      : ["estrutura", "fachada", "cobertura"].includes(area)
        ? Layers3
        : Blocks;

/** Explicitly copy optional arrays, including legacy cells whose empty defaults lack the key. */
export function cloneMatrixCellDraft(saved: MatrixCellInput): MatrixCellInput {
  return {
    ...emptyMatrixCell(),
    status: saved.status,
    requirement: saved.requirement,
    reference: saved.reference,
    sourceUrl: saved.sourceUrl,
    evidence: saved.evidence,
    gap: saved.gap,
    responsible: saved.responsible,
    humanReviewed: saved.humanReviewed,
    numericRequirements: structuredClone(saved.numericRequirements || []),
  };
}
export function LegacyProjectStandardsMatrix({
  projectId,
  projectCode,
  context,
}: {
  projectId: number;
  projectCode: string;
  context: string;
}) {
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "pt";
  const tx = (key: ProjectStandardsTextKey) => projectStandardsText(lang, key);
  const cx = (key: Parameters<typeof compactMatrixText>[1]) =>
    compactMatrixText(lang, key);
  const ex = (key: Parameters<typeof elementWorkspaceText>[1]) =>
    elementWorkspaceText(lang, key);
  const definitionText = (key: Parameters<typeof projectDefinitionText>[1]) =>
    projectDefinitionText(lang, key);
  const query = trpc.projectStandards.workspace.useQuery(
    { projectId },
    { staleTime: 30000, retry: 1 }
  );
  const workspace = query.data;
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"element" | "matrix">("matrix");
  const [selectedElementId, setSelectedElementId] = useState<string | null>(
    null
  );
  const [area, setArea] = useState("all");
  const [config, setConfig] = useState<MatrixConfig | null>(null);
  const [summaryRow, setSummaryRow] = useState<MatrixRow | null>(null);
  const [configRevision, setConfigRevision] = useState(0);
  const [draft, setDraft] = useState<CellDraft | null>(null);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState("");
  const [columnName, setColumnName] = useState("");
  const [columnKind, setColumnKind] = useState<
    "standard" | "directive" | "client"
  >("standard");
  const [rowName, setRowName] = useState("");
  const [rowArea, setRowArea] = useState("eletrico");
  const [templateId, setTemplateId] = useState("custom");
  const [referenceRowId, setReferenceRowId] = useState("");
  const [referenceColumnId, setReferenceColumnId] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);
  const configure = trpc.projectStandards.configure.useMutation({
    onError: e => setError(e.message),
  });
  const saveCell = trpc.projectStandards.saveCell.useMutation({
    onError: e => setError(e.message),
  });
  const busy = configure.isPending || saveCell.isPending;
  const columns: MatrixColumn[] = useMemo(() => {
    if (!workspace) return [];
    const entries: MatrixColumn[] = workspace.config.columns.map(column => {
      const labelKey = defaultColumnKeys[column.id];
      return {
        ...column,
        label:
          labelKey && column.label === projectStandardsText("pt", labelKey)
            ? tx(labelKey)
            : column.label,
      };
    });
    const iso = entries.filter(column => column.kind === "iso");
    return [
      ...iso,
      ...(workspace.config.includeLeed
        ? [
            {
              id: "leed" as const,
              kind: "leed" as const,
              label: workspace.leed?.leedSystem || tx("leedMissing"),
            },
          ]
        : []),
      ...entries.filter(column => column.kind !== "iso"),
    ];
  }, [workspace, lang]);
  const rows = (workspace?.config.rows || []).filter(
    row =>
      (area === "all" || row.area === area) &&
      `${matrixRowLabel(row, lang)} ${MATRIX_AREAS[row.area]?.[lang]}`
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase())
  );
  const summaries = useMemo(
    () =>
      new Map(
        (workspace?.config.rows || []).map(row => [
          row.id,
          compileMatrixRowNeeds({
            row,
            columns,
            cells: workspace?.cells || {},
            projectCode,
            leed: workspace?.leed || null,
            language: lang,
            referenceDefinitions: workspace?.config.referenceDefinitions,
          }),
        ])
      ),
    [workspace, columns, projectCode, lang]
  );
  function cellFor(row: MatrixRow, column: MatrixColumn) {
    const columnId =
      column.id === "leed"
        ? matrixLeedColumnKey(
            workspace?.leed?.id ?? null,
            workspace?.leed?.leedSystem ?? null
          )
        : column.id;
    return (
      workspace?.cells[matrixCellKey(row.id, columnId)] || emptyMatrixCell()
    );
  }
  function openCell(
    row: MatrixRow,
    column: MatrixColumn,
    focusCheckId?: string
  ) {
    if (!workspace) return;
    setSelectedElementId(row.id);
    setSummaryRow(null);
    setConfig(null);
    const saved = cellFor(row, column);
    setDraft({
      row,
      column,
      value: cloneMatrixCellDraft(saved),
      revision: workspace.revision,
      certificationId: workspace.leed?.id || null,
      certificationSystem: workspace.leed?.leedSystem || null,
      focusCheckId,
    });
    setError("");
    setChanged(false);
  }
  function close() {
    if (busy || (changed && !window.confirm(tx("dirtyConfirm")))) return;
    setDraft(null);
    setConfig(null);
    setSummaryRow(null);
    setError("");
    setChanged(false);
  }
  function patchCell(
    key: keyof MatrixCellInput,
    value: string | boolean | MatrixNumericRequirement[]
  ) {
    if (!workspace?.canWrite || busy) return;
    setDraft(previous =>
      previous
        ? {
            ...previous,
            value: {
              ...previous.value,
              [key]: value,
              ...(key !== "humanReviewed" ? { humanReviewed: false } : {}),
            },
          }
        : previous
    );
    setChanged(true);
  }
  async function persistCell() {
    if (!draft || !workspace?.canWrite || busy) return;
    if (
      draft.value.status === "verified" &&
      (!draft.value.humanReviewed ||
        !draft.value.requirement.trim() ||
        !draft.value.reference.trim() ||
        !isMatrixNumericSourceUrl(draft.value.sourceUrl) ||
        !draft.value.evidence.trim() ||
        !!draft.value.gap.trim())
    ) {
      setError(tx("verifiedFieldsMissing"));
      return;
    }
    try {
      await saveCell.mutateAsync({
        projectId,
        expectedRevision: draft.revision,
        rowId: draft.row.id,
        columnId: draft.column.id,
        certificationId: draft.certificationId,
        certificationSystem: draft.certificationSystem,
        cell: draft.value,
      });
      setDraft(null);
      setChanged(false);
      await query.refetch();
      toast.success(tx("saved"));
    } catch {
      /* Persistent mutation error. */
    }
  }
  const visibleSummaries = rows
    .map(row => summaries.get(row.id)!)
    .filter(Boolean);
  const overview = {
    checks: visibleSummaries.reduce(
      (total, summary) =>
        total +
        summary.references.reduce(
          (count, reference) =>
            count +
            (reference.cell.status === "not_applicable"
              ? 0
              : new Set(reference.guidance.checks.map(check => check.id)).size +
                (reference.cell.requirement.trim() &&
                reference.cell.requirement.trim() !==
                  reference.generatedRequirement.trim()
                  ? 1
                  : 0) +
                (reference.cell.numericRequirements?.length || 0)),
          0
        ),
      0
    ),
    sources: new Set(
      visibleSummaries
        .flatMap(summary =>
          summary.references.flatMap(reference => [
            reference.cell.sourceUrl,
            ...(reference.cell.numericRequirements || []).map(
              item => item.sourceUrl
            ),
            ...reference.guidance.sources.map(source => source.url),
          ])
        )
        .filter(isMatrixNumericSourceUrl)
    ).size,
    pending: visibleSummaries.reduce(
      (total, summary) =>
        total +
        summary.reviewPending +
        summary.unresolved.length +
        (summary.numericConstraints?.pending.length || 0),
      0
    ),
    conflicts: visibleSummaries.reduce(
      (total, summary) =>
        total +
        (summary.numericConstraints?.requirements.filter(
          item => item.status === "conflict"
        ).length || 0),
      0
    ),
  };
  async function persistConfig() {
    if (!config || !workspace?.canConfigure || busy) return;
    try {
      await configure.mutateAsync({
        projectId,
        expectedRevision: configRevision,
        config,
      });
      setConfig(null);
      setChanged(false);
      await query.refetch();
      toast.success(tx("saved"));
    } catch {
      /* Persistent mutation error. */
    }
  }
  function uniqueId(prefix: string) {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  function addColumn() {
    if (!columnName.trim() || !config || config.columns.length >= 28 || busy)
      return;
    setConfig({
      ...config,
      columns: [
        ...config.columns,
        {
          id: uniqueId(columnKind),
          label: columnName.trim(),
          kind: columnKind,
        },
      ],
    });
    setColumnName("");
    setChanged(true);
  }
  function addRow() {
    if (!config || config.rows.length >= 120 || busy) return;
    const item = LEED_MATERIAL_LIBRARY.find(item => item.id === templateId);
    if (!item && !rowName.trim()) return;
    setConfig({
      ...config,
      rows: [
        ...config.rows,
        {
          id: uniqueId("element"),
          area: item?.area || rowArea,
          label: rowName.trim() || item!.elementName,
          ...(item ? { templateId: item.id } : {}),
        },
      ],
    });
    setRowName("");
    setChanged(true);
  }
  function exportCsv() {
    const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const data = [
      [
        context,
        ...columns.map(column => column.label),
        tx("consolidatedNeeds"),
      ],
      ...rows.map(row => [
        `${MATRIX_AREAS[row.area][lang]} · ${matrixRowLabel(row, lang)}`,
        ...columns.map(column => {
          const cell = cellFor(row, column);
          return `${matrixHasMatch(row, column, cell, projectCode, !!workspace?.leed) ? "×" : "—"} · ${tx(cell.status)}${cell.reference ? ` · ${cell.reference}` : ""}${cell.requirement ? ` · ${cell.requirement}` : ""}${cell.gap ? ` · ${cell.gap}` : ""}`;
        }),
        matrixRowNeedsText(summaries.get(row.id)!, lang),
      ]),
    ];
    const safe = (value: string) =>
      /^[=+@-]/.test(value) ? `'${value}` : value;
    const url = URL.createObjectURL(
      new Blob(
        [
          "\uFEFF",
          data
            .map(row => row.map(value => esc(safe(value))).join(";"))
            .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8;" }
      )
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `North Start-${projectCode}-standards.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="psm-root">
      <header className="psm-header">
        <div>
          <p className="psm-context">{context}</p>
          <div className="psm-title-row">
            <h1>{tx("title")}</h1>
            {workspace?.canConfigure && (
              <Button
                type="button"
                variant="outline"
                className="psm-settings-trigger"
                aria-haspopup="dialog"
                onClick={() => {
                  setDraft(null);
                  setSummaryRow(null);
                  setConfig(structuredClone(workspace.config));
                  setConfigRevision(workspace.revision);
                  setChanged(false);
                  setError("");
                }}
              >
                <Settings size={18} aria-hidden="true" />
                {cx("settings")}
              </Button>
            )}
          </div>
          <p>{tx("subtitle")}</p>
        </div>
        <div className="psm-actions">
          <Button
            variant="outline"
            disabled={!workspace || !!query.error}
            onClick={() => {
              setView("matrix");
              const table = tableRef.current;
              if (table) {
                table.scrollTo({ left: table.scrollWidth, behavior: "auto" });
                table.focus();
              }
            }}
          >
            {tx("showNeeds")}
          </Button>
          <Button
            variant="outline"
            disabled={!workspace || !!query.error}
            onClick={exportCsv}
          >
            <Download size={16} />
            {tx("export")}
          </Button>
        </div>
      </header>
      {query.isLoading ? (
        <p role="status">
          <Loader2 className="animate-spin" size={18} />
          {tx("loading")}
        </p>
      ) : query.error ? (
        <div role="alert" className="psm-error">
          <p>{tx("error")}</p>
          <p>{query.error.message}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {tx("retry")}
          </Button>
        </div>
      ) : (
        workspace && (
          <>
            <div
              className="nov8-element-view-switch"
              role="group"
              aria-label={ex("view")}
            >
              <Button
                type="button"
                variant={view === "element" ? "default" : "outline"}
                aria-pressed={view === "element"}
                onClick={() => setView("element")}
              >
                <Blocks size={17} aria-hidden="true" />
                {ex("byElement")}
              </Button>
              <Button
                type="button"
                variant={view === "matrix" ? "default" : "outline"}
                aria-pressed={view === "matrix"}
                onClick={() => setView("matrix")}
              >
                <Layers3 size={17} aria-hidden="true" />
                {ex("matrix")}
              </Button>
            </div>
            {view === "matrix" && (
              <>
                <div className="mb-4 grid gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-foreground md:grid-cols-3" aria-label={cx("legend")}>
                  <div><strong className="block">{lang === "en" ? "1 · Read the matrix" : "1 · Ler a matriz"}</strong><span className="mt-1 block text-xs leading-5 text-muted-foreground">{lang === "en" ? "Each row is a project element and each column is an applicable reference." : "Cada linha é um elemento do projeto e cada coluna é um referencial aplicável."}</span></div>
                  <div><strong className="block">{lang === "en" ? "2 · Open the cell" : "2 · Abrir a célula"}</strong><span className="mt-1 block text-xs leading-5 text-muted-foreground">{lang === "en" ? "The cross means linked requirements exist. Open it to see limits, sources, evidence and concrete gaps." : "A cruz mostra que há requisitos ligados. Clica para ver limites, fontes, evidência e pendências concretas."}</span></div>
                  <div><strong className="block">{lang === "en" ? "3 · Confirm the end goal" : "3 · Confirmar o end goal"}</strong><span className="mt-1 block text-xs leading-5 text-muted-foreground">{lang === "en" ? "The final result only consolidates confirmed comparable limits; missing information is not treated as compliance." : "O resultado final só consolida limites comparáveis confirmados; informação em falta não é tratada como conformidade."}</span></div>
                </div>
                <div className="psm-overview" aria-label={ex("overview")}>
                  {[
                    {
                      value: overview.checks,
                      label: "requirementsCount" as const,
                      Icon: ClipboardList,
                    },
                    {
                      value: overview.sources,
                      label: "sourcesCount" as const,
                      Icon: FileText,
                    },
                    {
                      value: overview.pending,
                      label: "pendingCount" as const,
                      Icon: AlertTriangle,
                    },
                    {
                      value: overview.conflicts,
                      label: "conflictsCount" as const,
                      Icon: Layers3,
                    },
                  ].map(({ value, label, Icon }) => (
                    <div
                      className={`psm-overview-card ${label === "conflictsCount" && value > 0 ? "psm-overview-conflict" : ""}`}
                      key={label}
                    >
                      <Icon size={21} aria-hidden="true" />
                      <strong>{value}</strong>
                      <span>
                        {label === "requirementsCount"
                          ? ex("inventory")
                          : tx(label)}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="psm-note">{ex("overview")}</p>
              </>
            )}
            <div className="psm-filter">
              <label>
                <Search size={17} />
                <Input
                  aria-label={tx("search")}
                  placeholder={tx("search")}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </label>
              <select
                aria-label={tx("area")}
                value={area}
                onChange={e => setArea(e.target.value)}
              >
                <option value="all">{tx("allAreas")}</option>
                {Object.entries(MATRIX_AREAS)
                  .filter(([key]) =>
                    workspace.config.rows.some(row => row.area === key)
                  )
                  .map(([key, title]) => (
                    <option key={key} value={key}>
                      {title[lang]}
                    </option>
                  ))}
              </select>
              <Button variant="ghost" onClick={() => void query.refetch()}>
                {tx("refresh")}
              </Button>
            </div>
            {!columns.some(column => column.kind === "iso") &&
              workspace.canConfigure && (
                <p className="psm-note">{tx("isoPrompt")}</p>
              )}
            {!workspace.canWrite && (
              <p className="psm-note">{tx("readOnly")}</p>
            )}
            {view === "element" && (
              <StandardsElementWorkspace
                key={projectId}
                rows={rows}
                summaries={summaries}
                language={lang}
                onOpen={openCell}
                selectedId={selectedElementId}
                onSelect={setSelectedElementId}
              />
            )}
            <details
              className="nov8-element-matrix-panel"
              open={view === "matrix"}
            >
              <summary
                onClick={event => {
                  event.preventDefault();
                  setView(view === "matrix" ? "element" : "matrix");
                }}
              >
                {ex("matrix")}
              </summary>
              <div
                className="psm-table-wrap psm-compact-matrix"
                ref={tableRef}
                tabIndex={0}
                aria-label={tx("scroll")}
              >
                <table className="psm-table">
                  <thead>
                    <tr>
                      <th scope="col">{tx("area")}</th>
                      {columns.map(column => (
                        <th scope="col" key={column.id}>
                          <span className={`psm-kind psm-kind-${column.kind}`}>
                            {column.kind === "iso"
                              ? "ISO"
                              : column.kind === "leed"
                                ? "LEED"
                                : tx(column.kind)}
                          </span>
                          <strong>{column.label}</strong>
                        </th>
                      ))}
                      <th scope="col" className="psm-needs-column">
                        <strong>{cx("endGoal")}</strong>
                        <span className="psm-kind">{cx("comparable")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(MATRIX_AREAS).flatMap(areaId => {
                      const group = rows.filter(row => row.area === areaId);
                      if (!group.length) return [];
                      const AreaIcon = areaIcon(areaId);
                      return [
                        <tr className="psm-group" key={`area-${areaId}`}>
                          <th scope="rowgroup" colSpan={columns.length + 2}>
                            <AreaIcon size={19} aria-hidden="true" />
                            {MATRIX_AREAS[areaId][lang]}
                            <span>{group.length}</span>
                          </th>
                        </tr>,
                        ...group.map(row => (
                          <tr key={row.id}>
                            <th scope="row">
                              <button
                                type="button"
                                className="psm-element-trigger"
                                aria-haspopup="dialog"
                                aria-label={`${cx("openElement")} · ${matrixRowLabel(row, lang)}`}
                                onClick={() => setSummaryRow(row)}
                              >
                                {matrixRowLabel(row, lang)}
                              </button>
                            </th>
                            {columns.map(column => {
                              const cell = cellFor(row, column);
                              return (
                                <td key={column.id}>
                                  <MatrixRequirementLinks
                                    rowId={row.templateId || row.id}
                                    rowLabel={matrixRowLabel(row, lang)}
                                    column={column}
                                    cell={cell}
                                    reference={summaries
                                      .get(row.id)
                                      ?.references.find(
                                        item => item.column.id === column.id
                                      )}
                                    language={lang}
                                    excludedReason={
                                      summaries
                                        .get(row.id)
                                        ?.excluded.find(
                                          item => item.column.id === column.id
                                        )?.reason
                                    }
                                    onOpen={checkId =>
                                      openCell(row, column, checkId)
                                    }
                                  />
                                </td>
                              );
                            })}
                            <td className="psm-needs-column">
                              <ProjectStandardsConsolidated
                                summary={summaries.get(row.id)!}
                                rowId={row.templateId || row.id}
                                rowLabel={matrixRowLabel(row, lang)}
                                language={lang}
                                onDetails={() => setSummaryRow(row)}
                                onOpen={(column, checkId) =>
                                  openCell(row, column, checkId)
                                }
                              />
                            </td>
                          </tr>
                        )),
                      ];
                    })}
                    {!rows.length && (
                      <tr>
                        <td colSpan={columns.length + 2}>{tx("noRows")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="psm-cross-legend">{cx("legend")}</p>
              <p className="psm-note">{cx("endGoalHelp")}</p>
            </details>
            <p className="psm-boundary">{tx("boundary")}</p>
          </>
        )
      )}
      <Dialog
        open={!!config}
        onOpenChange={open => {
          if (!open) close();
        }}
      >
        <DialogContent className="psm-dialog">
          <DialogHeader>
            <DialogTitle>{cx("settings")}</DialogTitle>
            <DialogDescription>
              {definitionText("settingsHelp")}
            </DialogDescription>
          </DialogHeader>
          {config && (
            <div className="psm-settings">
              <div className="psm-settings-intro">
                <span className="psm-settings-kicker">{lang === "en" ? "ADMIN SETUP" : "CONFIGURAÇÃO ADMIN"}</span>
                <h3>{lang === "en" ? "Build this project's matrix" : "Constrói a matriz deste projeto"}</h3>
                <p>{lang === "en" ? "Choose what the team sees, organize the project elements, then define the concrete requirements. Nothing is applied until you save." : "Escolhe o que a equipa vê, organiza os elementos do projeto e depois define os requisitos concretos. Nada é aplicado até guardares."}</p>
                <div className="psm-settings-steps"><span><b>1</b>{lang === "en" ? "References" : "Referenciais"}</span><span><b>2</b>{lang === "en" ? "Elements" : "Elementos"}</span><span><b>3</b>{lang === "en" ? "Requirements" : "Requisitos"}</span></div>
                <div className="psm-settings-impact">{config.columns.length} {lang === "en" ? "columns" : "colunas"} · {config.rows.length} {lang === "en" ? "elements" : "elementos"} · {changed ? (lang === "en" ? "unsaved changes" : "alterações por guardar") : (lang === "en" ? "saved version" : "versão guardada")}</div>
              </div>
              <section>
                <h3><span className="psm-settings-step-number">1</span>{tx("iso")}</h3>
                <p className="psm-note">{tx("isoNote")}</p>
                <div className="psm-iso-options">
                  {workspace?.isoOptions.map(option => (
                    <label key={option.id}>
                      <input
                        type="checkbox"
                        disabled={
                          busy ||
                          (!config.columns.some(
                            column => column.id === option.id
                          ) &&
                            config.columns.length >= 28)
                        }
                        checked={config.columns.some(
                          column => column.id === option.id
                        )}
                        onChange={e => {
                          setConfig({
                            ...config,
                            columns: e.target.checked
                              ? [
                                  ...config.columns,
                                  {
                                    id: option.id,
                                    standardId: option.id,
                                    label: option.code,
                                    kind: "iso",
                                  },
                                ]
                              : config.columns.filter(
                                  column => column.id !== option.id
                                ),
                          });
                          setChanged(true);
                        }}
                      />
                      {option.code}
                    </label>
                  ))}
                </div>
                <label className="psm-check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={config.includeLeed}
                    onChange={e => {
                      setConfig({ ...config, includeLeed: e.target.checked });
                      setChanged(true);
                    }}
                  />
                  {tx("leed")}
                </label>
                <p className="psm-note">
                  {workspace?.leed?.leedSystem || tx("leedMissingHelp")}
                </p>
              </section>
              <section>
                <h3><span className="psm-settings-step-number">2</span>{tx("columns")}</h3>
                {projectMatrixClient(projectCode) && (
                  <p className="psm-note">
                    {tx("projectClientHelp")}:{" "}
                    {projectMatrixClient(projectCode) === "orange"
                      ? "Orange"
                      : "NSCALE"}{" "}
                    · {tx("projectClientHelpScope")}
                  </p>
                )}
                {config.columns
                  .filter(column => column.kind !== "iso")
                  .map(column => (
                    <div className="psm-config-line" key={column.id}>
                      <Input
                        aria-label={tx("columnName")}
                        value={column.label}
                        maxLength={140}
                        disabled={
                          busy || knownMatrixColumnClients(column).length > 0
                        }
                        onChange={e => {
                          setConfig({
                            ...config,
                            columns: config.columns.map(c =>
                              c.id === column.id
                                ? { ...c, label: e.target.value }
                                : c
                            ),
                          });
                          setChanged(true);
                        }}
                      />
                      <span>{tx(column.kind)}</span>
                      <Button
                        variant="ghost"
                        aria-label={`${tx("remove")} ${column.label}`}
                        disabled={
                          busy || knownMatrixColumnClients(column).length > 0
                        }
                        onClick={() => {
                          setConfig({
                            ...config,
                            columns: config.columns.filter(
                              c => c.id !== column.id
                            ),
                          });
                          setChanged(true);
                        }}
                      >
                        <X size={16} />
                      </Button>
                    </div>
                  ))}
                <div className="psm-add">
                  <Input
                    aria-label={tx("columnName")}
                    placeholder={tx("columnName")}
                    value={columnName}
                    onChange={e => setColumnName(e.target.value)}
                    maxLength={140}
                  />
                  <select
                    value={columnKind}
                    onChange={e =>
                      setColumnKind(e.target.value as typeof columnKind)
                    }
                  >
                    {["standard", "directive", "client"].map(kind => (
                      <option key={kind} value={kind}>
                        {tx(kind as ProjectStandardsTextKey)}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    disabled={!columnName.trim() || config.columns.length >= 28}
                    onClick={addColumn}
                  >
                    <Plus size={16} />
                    {tx("addColumn")}
                  </Button>
                </div>
              </section>
              <section>
                <h3><span className="psm-settings-step-number">3</span>{tx("rows")}</h3>
                {config.rows.map(row => (
                  <div className="psm-config-line" key={row.id}>
                    <Input
                      aria-label={tx("rowName")}
                      value={row.label}
                      maxLength={140}
                      disabled={busy}
                      onChange={e => {
                        setConfig({
                          ...config,
                          rows: config.rows.map(r =>
                            r.id === row.id
                              ? { ...r, label: e.target.value }
                              : r
                          ),
                        });
                        setChanged(true);
                      }}
                    />
                    <select
                      aria-label={tx("area")}
                      value={row.area}
                      onChange={e => {
                        setConfig({
                          ...config,
                          rows: config.rows.map(r =>
                            r.id === row.id ? { ...r, area: e.target.value } : r
                          ),
                        });
                        setChanged(true);
                      }}
                    >
                      {Object.entries(MATRIX_AREAS).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name[lang]}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="ghost"
                      disabled={busy || config.rows.length <= 1}
                      aria-label={`${tx("remove")} ${row.label}`}
                      onClick={() => {
                        setConfig({
                          ...config,
                          rows: config.rows.filter(r => r.id !== row.id),
                          hiddenRowIds: Array.from(
                            new Set([...(config.hiddenRowIds || []), row.id])
                          ),
                        });
                        setChanged(true);
                      }}
                    >
                      <X size={16} />
                    </Button>
                  </div>
                ))}
                <div className="psm-add">
                  <select
                    aria-label={tx("library")}
                    value={templateId}
                    onChange={e => setTemplateId(e.target.value)}
                  >
                    <option value="custom">{tx("custom")}</option>
                    {LEED_MATERIAL_LIBRARY.map(item => (
                      <option key={item.id} value={item.id}>
                        {lang === "en"
                          ? item.elementNameEn || item.elementName
                          : item.elementName}
                      </option>
                    ))}
                  </select>
                  <Input
                    aria-label={tx("rowName")}
                    placeholder={tx("rowName")}
                    value={rowName}
                    onChange={e => setRowName(e.target.value)}
                    maxLength={140}
                  />
                  {templateId === "custom" && (
                    <select
                      aria-label={tx("area")}
                      value={rowArea}
                      onChange={e => setRowArea(e.target.value)}
                    >
                      {Object.entries(MATRIX_AREAS).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name[lang]}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button
                    variant="outline"
                    disabled={
                      config.rows.length >= 120 ||
                      (templateId === "custom" && !rowName.trim())
                    }
                    onClick={addRow}
                  >
                    <Plus size={16} />
                    {tx("addRow")}
                  </Button>
                </div>
              </section>
              <section>
                <h3><span className="psm-settings-step-number">4</span>{lang === "en" ? "Define final requirements" : "Definir requisitos finais"}</h3>
                <p className="psm-note">{definitionText("referenceHelp")}</p>
                {changed && (
                  <p className="psm-source-pending">
                    {cx("saveStructureFirst")}
                  </p>
                )}
                <div className="psm-add">
                  <select
                    aria-label={tx("rowName")}
                    value={
                      referenceRowId || workspace?.config.rows[0]?.id || ""
                    }
                    onChange={event => setReferenceRowId(event.target.value)}
                  >
                    {workspace?.config.rows.map(row => (
                      <option key={row.id} value={row.id}>
                        {matrixRowLabel(row, lang)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={tx("columnName")}
                    value={referenceColumnId || columns[0]?.id || ""}
                    onChange={event => setReferenceColumnId(event.target.value)}
                  >
                    {columns.map(column => (
                      <option key={column.id} value={column.id}>
                        {column.label}
                      </option>
                    ))}
                  </select>
                  {workspace &&
                    workspace.config.rows.length > 0 &&
                    columns.length > 0 && (
                      <ProjectStandardsReferenceEditor
                        workspace={workspace}
                        projectId={projectId}
                        projectCode={projectCode}
                        row={
                          workspace.config.rows.find(
                            row => row.id === referenceRowId
                          ) || workspace.config.rows[0]
                        }
                        column={
                          columns.find(
                            column => column.id === referenceColumnId
                          ) || columns[0]
                        }
                        language={lang}
                        disabled={changed || busy}
                        onSaved={async () => {
                          const result = await query.refetch();
                          if (result.data) {
                            setConfig(structuredClone(result.data.config));
                            setConfigRevision(result.data.revision);
                          }
                        }}
                      />
                    )}
                </div>
              </section>
              {error && (
                <p role="alert" className="psm-error">
                  {error}
                </p>
              )}
              <div className="psm-dialog-actions">
                <Button variant="outline" disabled={busy} onClick={close}>
                  {tx("cancel")}
                </Button>
                <Button
                  disabled={busy || !changed}
                  onClick={() => void persistConfig()}
                >
                  {tx(busy ? "saving" : "save")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!summaryRow}
        onOpenChange={open => {
          if (!open) setSummaryRow(null);
        }}
      >
        <DialogContent className="psm-dialog psm-element-dialog">
          <DialogHeader>
            <DialogTitle>
              {summaryRow &&
                `${matrixRowLabel(summaryRow, lang)} · ${cx("endGoal")}`}
            </DialogTitle>
            <DialogDescription>{tx("summaryScope")}</DialogDescription>
          </DialogHeader>
          {summaryRow && summaries.get(summaryRow.id) && (
            <MatrixNeedsSummary
              key={summaryRow.id}
              summary={summaries.get(summaryRow.id)!}
              rowLabel={matrixRowLabel(summaryRow, lang)}
              language={lang}
              detail
              onOpen={(column, checkId) =>
                openCell(summaryRow, column, checkId)
              }
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!draft}
        onOpenChange={open => {
          if (!open) close();
        }}
      >
        <DialogContent className="psm-dialog psm-cell-dialog">
          <DialogHeader>
            <DialogTitle>
              {draft &&
                `${matrixRowLabel(draft.row, lang)} · ${draft.column.label}`}
            </DialogTitle>
            <DialogDescription>{tx("detail")}</DialogDescription>
          </DialogHeader>
          {draft && (
            <>
              <div className="psm-cell-layout">
                {workspace?.canConfigure && (
                  <ProjectStandardsReferenceEditor
                    workspace={workspace}
                    projectId={projectId}
                    projectCode={projectCode}
                    row={draft.row}
                    column={draft.column}
                    language={lang}
                    disabled={changed || busy}
                    onSaved={async () => {
                      await query.refetch();
                      setDraft(null);
                    }}
                  />
                )}
                <ProjectStandardsRequirementDetail
                  key={`${draft.row.id}:${draft.column.id}:${draft.focusCheckId || ""}`}
                  projectId={projectId}
                  projectCode={projectCode}
                  row={draft.row}
                  column={draft.column}
                  value={draft.value}
                  leedSystem={draft.certificationSystem}
                  language={lang}
                  canWrite={!!workspace?.canWrite}
                  focusCheckId={draft.focusCheckId}
                  definition={
                    workspace?.config.referenceDefinitions?.[
                      matrixCellKey(
                        draft.row.id,
                        draft.column.kind === "leed"
                          ? matrixLeedColumnKey(
                              draft.certificationId,
                              draft.certificationSystem
                            )
                          : draft.column.id
                      )
                    ]
                  }
                  onUseGuidance={input => {
                    if (!workspace?.canWrite || busy) return;
                    setDraft(previous =>
                      previous
                        ? {
                            ...previous,
                            value: {
                              ...previous.value,
                              requirement: input.requirement,
                              reference:
                                input.reference || previous.value.reference,
                              sourceUrl:
                                input.sourceUrl || previous.value.sourceUrl,
                              humanReviewed: false,
                            },
                          }
                        : previous
                    );
                    setChanged(true);
                  }}
                />
                <MatrixNumericRequirements
                  requirements={draft.value.numericRequirements || []}
                  language={lang}
                  canWrite={!!workspace?.canWrite}
                  busy={busy}
                  onChange={requirements =>
                    patchCell("numericRequirements", requirements)
                  }
                />
                <details className="psm-assessment-panel">
                  <summary>
                    {tx("projectAssessment")} · {tx(draft.value.status)}
                  </summary>
                  <fieldset
                    className="psm-cell-form"
                    disabled={!workspace?.canWrite || busy}
                  >
                    <label>
                      {tx("status")}
                      <select
                        value={draft.value.status}
                        onChange={e => patchCell("status", e.target.value)}
                      >
                        {MATRIX_STATUSES.map(status => (
                          <option key={status} value={status}>
                            {tx(status)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tx("requirement")}
                      <Textarea
                        rows={4}
                        value={draft.value.requirement}
                        maxLength={5000}
                        onChange={e => patchCell("requirement", e.target.value)}
                      />
                    </label>
                    <label>
                      {tx("reference")}
                      <Input
                        value={draft.value.reference}
                        maxLength={1000}
                        onChange={e => patchCell("reference", e.target.value)}
                      />
                    </label>
                    <label>
                      {tx("source")}
                      <Input
                        type="url"
                        value={draft.value.sourceUrl}
                        maxLength={2048}
                        onChange={e => patchCell("sourceUrl", e.target.value)}
                      />
                    </label>
                    <label>
                      {tx("evidence")}
                      <Textarea
                        rows={3}
                        value={draft.value.evidence}
                        maxLength={3000}
                        onChange={e => patchCell("evidence", e.target.value)}
                      />
                    </label>
                    <label>
                      {tx("gap")}
                      <Textarea
                        rows={3}
                        value={draft.value.gap}
                        maxLength={3000}
                        onChange={e => patchCell("gap", e.target.value)}
                      />
                    </label>
                    <label>
                      {tx("owner")}
                      <Input
                        value={draft.value.responsible}
                        maxLength={255}
                        onChange={e => patchCell("responsible", e.target.value)}
                      />
                    </label>
                    {draft.value.status === "verified" && (
                      <label className="psm-check">
                        <input
                          type="checkbox"
                          checked={draft.value.humanReviewed}
                          onChange={e =>
                            patchCell("humanReviewed", e.target.checked)
                          }
                        />
                        {tx("review")}
                      </label>
                    )}
                    <small>{tx("reviewNote")}</small>
                  </fieldset>
                </details>
              </div>
              {error && (
                <p role="alert" className="psm-error">
                  {error}
                </p>
              )}
              <div className="psm-dialog-actions">
                <Button variant="outline" disabled={busy} onClick={close}>
                  {tx("cancel")}
                </Button>
                {workspace?.canWrite && (
                  <Button
                    disabled={
                      busy ||
                      !changed ||
                      (draft.value.numericRequirements || []).some(
                        requirement => !validNumericRequirement(requirement)
                      ) ||
                      (draft.column.kind === "leed" && !draft.certificationId)
                    }
                    onClick={() => void persistCell()}
                  >
                    {tx(busy ? "saving" : "save")}
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Materials × project references is the main panel; workshop persistence stays untouched. */
export default function ProjectStandardsMatrix(props: {
  projectId: number;
  projectCode: string;
  context: string;
}) {
  return <LegacyProjectStandardsMatrix key={props.projectId} {...props} />;
}

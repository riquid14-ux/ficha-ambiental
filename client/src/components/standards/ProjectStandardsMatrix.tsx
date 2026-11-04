import { useMemo, useState } from "react";
import { Download, Loader2, Plus, Search, Settings2, X } from "lucide-react";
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
  orangeReference,
  type MatrixCellInput,
  type MatrixColumn,
  type MatrixConfig,
  type MatrixRow,
} from "@shared/project-standards-matrix";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import { getMaterialGuides } from "@shared/leed-material-guides";
import { getStandard } from "@shared/standards-catalog";
import {
  projectStandardsText,
  type ProjectStandardsTextKey,
} from "@/lib/project-standards-text";
import "./project-standards-matrix.css";

type CellDraft = {
  row: MatrixRow;
  column: MatrixColumn;
  value: MatrixCellInput;
  revision: number;
  certificationId: number | null;
  certificationSystem: string | null;
};
const defaultColumnLabels: Record<string, [string, string]> = {
  standards: ["Standards técnicos", "Technical standards"],
  directives: ["Diretivas e obrigações", "Directives and obligations"],
};
export default function ProjectStandardsMatrix({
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
  const query = trpc.projectStandards.workspace.useQuery(
    { projectId },
    { staleTime: 30000, retry: 1 }
  );
  const workspace = query.data;
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("all");
  const [config, setConfig] = useState<MatrixConfig | null>(null);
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
      const labels = defaultColumnLabels[column.id];
      return {
        ...column,
        label:
          labels && column.label === labels[0]
            ? labels[lang === "en" ? 1 : 0]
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
  function openCell(row: MatrixRow, column: MatrixColumn) {
    if (!workspace) return;
    const saved = cellFor(row, column);
    setDraft({
      row,
      column,
      value: Object.fromEntries(
        Object.keys(emptyMatrixCell()).map(key => [
          key,
          saved[key as keyof MatrixCellInput],
        ])
      ) as MatrixCellInput,
      revision: workspace.revision,
      certificationId: workspace.leed?.id || null,
      certificationSystem: workspace.leed?.leedSystem || null,
    });
    setError("");
    setChanged(false);
  }
  function close() {
    if (busy || (changed && !window.confirm(tx("dirtyConfirm")))) return;
    setDraft(null);
    setConfig(null);
    setError("");
    setChanged(false);
  }
  function patchCell(key: keyof MatrixCellInput, value: string | boolean) {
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
    if (!draft || !workspace?.canWrite) return;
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
  async function persistConfig() {
    if (!config || !workspace?.canConfigure) return;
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
    if (!columnName.trim() || !config) return;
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
    if (!config) return;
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
      [context, ...columns.map(column => column.label)],
      ...rows.map(row => [
        `${MATRIX_AREAS[row.area][lang]} · ${matrixRowLabel(row, lang)}`,
        ...columns.map(column => {
          const cell = cellFor(row, column);
          return `${matrixHasMatch(row, column, cell, projectCode, !!workspace?.leed) ? "×" : "—"} · ${tx(cell.status)}${cell.reference ? ` · ${cell.reference}` : ""}${cell.requirement ? ` · ${cell.requirement}` : ""}${cell.gap ? ` · ${cell.gap}` : ""}`;
        }),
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
    link.download = `STAND-${projectCode}-standards.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === draft?.row.templateId
  );
  const guides = draft
    ? getMaterialGuides({
        buildingArea: draft.row.area,
        elementName: template?.elementName || draft.row.label,
        materialFamily: template?.materialFamily,
      }).filter(guide => guide.id !== "epd-carbon")
    : [];
  const iso =
    draft?.column.kind === "iso"
      ? getStandard(draft.column.standardId || "")
      : undefined;
  const isoRequirements =
    iso?.requirements
      .filter(r =>
        [
          "operational-control",
          "procurement",
          "monitoring",
          "technical-design",
          "inventory",
        ].includes(r.familyKey)
      )
      .slice(0, 4) || [];
  const orange =
    draft?.column.id === "orange"
      ? orangeReference(draft.row, projectCode, lang)
      : null;
  const hint =
    draft?.column.kind === "leed"
      ? guides[0]?.checks[0]?.detail[lang] ||
        (draft?.row.id === "waste"
          ? tx("leedWasteHelp")
          : draft?.row.id === "environment-handover"
            ? tx("leedHandoverHelp")
            : template
              ? lang === "en"
                ? template.evidenceEn || template.evidence
                : template.evidence
              : tx("noAutomatic"))
      : iso
        ? tx("isoHelp")
        : orange?.text ||
          (draft?.column.id === "orange" ? tx("orangeNone") : tx("otherHelp"));
  return (
    <section className="psm-root">
      <header className="psm-header">
        <div>
          <p className="psm-context">{context}</p>
          <h1>{tx("title")}</h1>
          <p>{tx("subtitle")}</p>
        </div>
        <div className="psm-actions">
          <Button
            variant="outline"
            disabled={!workspace || !!query.error}
            onClick={exportCsv}
          >
            <Download size={16} />
            {tx("export")}
          </Button>
          {workspace?.canConfigure && (
            <Button
              onClick={() => {
                setConfig(structuredClone(workspace.config));
                setConfigRevision(workspace.revision);
                setChanged(false);
                setError("");
              }}
            >
              <Settings2 size={17} />
              {tx("configure")}
            </Button>
          )}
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
            <div
              className="psm-table-wrap"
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
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(MATRIX_AREAS).flatMap(areaId => {
                    const group = rows.filter(row => row.area === areaId);
                    if (!group.length) return [];
                    return [
                      <tr className="psm-group" key={`area-${areaId}`}>
                        <th scope="rowgroup" colSpan={columns.length + 1}>
                          {MATRIX_AREAS[areaId][lang]}
                          <span>{group.length}</span>
                        </th>
                      </tr>,
                      ...group.map(row => (
                        <tr key={row.id}>
                          <th scope="row">{matrixRowLabel(row, lang)}</th>
                          {columns.map(column => {
                            const cell = cellFor(row, column);
                            const matched = matrixHasMatch(
                              row,
                              column,
                              cell,
                              projectCode,
                              !!workspace.leed
                            );
                            return (
                              <td key={column.id}>
                                <button
                                  type="button"
                                  className={`psm-cell psm-cross-cell psm-state-${cell.status} ${matched ? "psm-matched" : "psm-unmatched"}`}
                                  onClick={() => openCell(row, column)}
                                  title={`${tx(matched ? "match" : "undefinedMatch")} · ${tx(cell.status)}`}
                                  aria-label={`${matrixRowLabel(row, lang)} · ${column.label} · ${tx(matched ? "match" : "undefinedMatch")}`}
                                >
                                  <span
                                    className="psm-cross"
                                    aria-hidden="true"
                                  >
                                    {matched ? "×" : "—"}
                                  </span>
                                  {matched && cell.status !== "to_define" && (
                                    <span
                                      className="psm-cross-status"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      )),
                    ];
                  })}
                  {!rows.length && (
                    <tr>
                      <td colSpan={columns.length + 1}>{tx("noRows")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="psm-cross-legend">{tx("crossLegend")}</p>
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
            <DialogTitle>{tx("configure")}</DialogTitle>
            <DialogDescription>{tx("configureNote")}</DialogDescription>
          </DialogHeader>
          {config && (
            <div className="psm-settings">
              <section>
                <h3>{tx("iso")}</h3>
                <p className="psm-note">{tx("isoNote")}</p>
                <div className="psm-iso-options">
                  {workspace?.isoOptions.map(option => (
                    <label key={option.id}>
                      <input
                        type="checkbox"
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
                <h3>{tx("columns")}</h3>
                {config.columns
                  .filter(column => column.kind !== "iso")
                  .map(column => (
                    <div className="psm-config-line" key={column.id}>
                      <Input
                        aria-label={tx("columnName")}
                        value={column.label}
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
                <h3>{tx("rows")}</h3>
                {config.rows.map(row => (
                  <div className="psm-config-line" key={row.id}>
                    <Input
                      aria-label={tx("rowName")}
                      value={row.label}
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
                      disabled={config.rows.length <= 1}
                      aria-label={`${tx("remove")} ${row.label}`}
                      onClick={() => {
                        setConfig({
                          ...config,
                          rows: config.rows.filter(r => r.id !== row.id),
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
                <aside className="psm-guidance">
                  <h3>{tx("help")}</h3>
                  {draft.column.id === "orange" && (
                    <p className="psm-source-pending">
                      {tx("sourcePending")}
                      {orange ? ` · ${orange.ids}` : ""}
                    </p>
                  )}
                  <p>{hint}</p>
                  {orange && <p className="psm-note">{orange.scope}</p>}
                  {iso && (
                    <ul>
                      {isoRequirements.map(requirement => (
                        <li key={requirement.id}>
                          <strong>
                            {requirement.clause} · {requirement.title[lang]}
                          </strong>
                          <p>{requirement.overview[lang]}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  {draft.column.kind === "leed" && (
                    <>
                      <p className="psm-note">
                        {workspace?.leed?.leedSystem || tx("leedMissingHelp")}
                      </p>
                      <h4>{tx("documents")}</h4>
                      <p>
                        {template
                          ? lang === "en"
                            ? template.evidenceEn || template.evidence
                            : template.evidence
                          : tx("noAutomatic")}
                      </p>
                      {guides.slice(0, 2).map(guide => (
                        <details key={guide.id}>
                          <summary>{guide.title[lang]}</summary>
                          {guide.checks.slice(0, 4).map(check => (
                            <div key={check.id}>
                              <strong>{check.title[lang]}</strong>
                              <p>{check.detail[lang]}</p>
                            </div>
                          ))}
                        </details>
                      ))}
                    </>
                  )}
                  {workspace?.canWrite && draft.value.requirement === "" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        patchCell(
                          "requirement",
                          [
                            hint,
                            ...isoRequirements.map(
                              r =>
                                `${r.clause} · ${r.title[lang]}\n${r.overview[lang]}`
                            ),
                          ]
                            .join("\n\n")
                            .slice(0, 5000)
                        );
                        if (iso) {
                          patchCell(
                            "reference",
                            `${iso.code}:${iso.edition} · ${isoRequirements.map(r => r.clause).join(", ")}`
                          );
                          patchCell("sourceUrl", iso.sources[0]?.url || "");
                        }
                        if (orange)
                          patchCell(
                            "reference",
                            `Orange ${orange.ids} · BRIEF interno`
                          );
                      }}
                    >
                      {tx("useHint")}
                    </Button>
                  )}
                  <p className="psm-note">{tx("noAutomatic")}</p>
                </aside>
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

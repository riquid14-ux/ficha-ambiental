import React, { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  WORKSHOP_ENUMS,
  WORKSHOP_THEMES,
  WORKSHOP_REFERENCES,
  filterWorkshop,
  workshopChanges,
  type WorkshopRow,
} from "@shared/project-standards-workshop";
import {
  workshopText,
  workshopStatusText,
  workshopThemeText,
} from "./workshop-text";
import {
  WorkshopMatrixTable,
  WorkshopRowFields,
  WorkshopSummary,
} from "./WorkshopMatrixTable";
import "./project-standards-workshop.css";
type View = "compact" | "full" | "summary" | "references" | "history";
type Building = "sin04" | "sin05" | "sin06" | "sin07";
export default function ProjectStandardsWorkshop({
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
  const tx = (key: Parameters<typeof workshopText>[1]) =>
    workshopText(lang, key);
  const query = trpc.projectStandards.workshop.workspace.useQuery(
    { projectId },
    { staleTime: 30000, retry: 1 }
  );
  const history = trpc.projectStandards.workshop.history.useQuery(
    { projectId },
    { enabled: false }
  );
  const ws = query.data;
  const [view, setView] = useState<View>("compact"),
    [theme, setTheme] = useState(""),
    [status, setStatus] = useState(""),
    [lead, setLead] = useState(""),
    [building, setBuilding] = useState(""),
    [buildingState, setBuildingState] = useState(""),
    [search, setSearch] = useState("");
  const [error, setError] = useState(""),
    [preview, setPreview] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [overwrite, setOverwrite] = useState(false);
  const [selected, setSelected] = useState<{
    row: WorkshopRow;
    revision: number;
    changed: boolean;
  } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const onError = (e: { message: string }) => setError(e.message);
  const stage = trpc.projectStandards.workshop.stage.useMutation({ onError });
  const confirm = trpc.projectStandards.workshop.confirm.useMutation({
    onError,
  });
  const discard = trpc.projectStandards.workshop.discard.useMutation({
    onError,
  });
  const save = trpc.projectStandards.workshop.saveRow.useMutation({ onError });
  const exportFile = trpc.projectStandards.workshop.export.useMutation({
    onError,
  });
  const busy =
    stage.isPending ||
    confirm.isPending ||
    discard.isPending ||
    save.isPending ||
    exportFile.isPending;
  const sourceRows = preview && ws?.draft ? ws.draft.rows : ws?.rows || [];
  const rows = useMemo(
    () =>
      filterWorkshop(sourceRows, {
        theme,
        gapStatus: status,
        lead,
        building: (building || undefined) as Building | undefined,
        buildingState,
        search,
      }),
    [sourceRows, theme, status, lead, building, buildingState, search]
  );
  const changes = ws?.draft
    ? workshopChanges(ws.persisted ? ws.rows : [], ws.draft.rows)
    : null;
  async function reload() {
    setConfirmed(false);
    setOverwrite(false);
    await query.refetch();
  }
  async function stageSeed() {
    if (!ws || !ws.canWrite || busy) return;
    const replaceDraftConfirmed =
      !!ws.draft && window.confirm(tx("replaceDraft"));
    if (ws.draft && !replaceDraftConfirmed) return;
    setError("");
    try {
      await stage.mutateAsync({
        projectId,
        expectedRevision: ws.revision,
        source: "seed",
        replaceDraftConfirmed,
      });
      setPreview(true);
      await reload();
    } catch {
      /* persistent error */
    }
  }
  async function importFile(file?: File) {
    if (!file || !ws || !ws.canWrite || busy) return;
    if (file.size > 2 * 1024 * 1024) {
      setError(tx("tooLarge"));
      return;
    }
    const replaceDraftConfirmed =
      !!ws.draft && window.confirm(tx("replaceDraft"));
    if (ws.draft && !replaceDraftConfirmed) return;
    const source = file.name.toLowerCase().endsWith(".xlsx")
      ? "xlsx"
      : file.name.toLowerCase().endsWith(".csv")
        ? "csv"
        : "json";
    setError("");
    try {
      let content: string;
      if (source === "xlsx") {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(
            ...Array.from(bytes.subarray(i, i + 8192))
          );
        content = btoa(binary);
      } else content = await file.text();
      await stage.mutateAsync({
        projectId,
        expectedRevision: ws.revision,
        source,
        filename: file.name,
        content,
        replaceDraftConfirmed,
      });
      setPreview(true);
      await reload();
    } catch (e) {
      if (e instanceof Error) setError(e.message);
    }
  }
  async function applyDraft() {
    if (
      !ws?.draft ||
      !confirmed ||
      !ws.canWrite ||
      (ws.persisted && !overwrite)
    )
      return;
    try {
      await confirm.mutateAsync({
        projectId,
        expectedRevision: ws.revision,
        draftId: ws.draft.id,
        confirmed: true,
        overwriteConfirmed: overwrite,
      });
      setPreview(false);
      await reload();
      toast.success(tx("saved"));
    } catch {
      /* persistent error */
    }
  }
  async function download(format: "csv" | "xlsx") {
    try {
      const file = await exportFile.mutateAsync({
        projectId,
        format,
        ...(preview && ws?.draft ? { draftId: ws.draft.id } : {}),
      });
      const binary = atob(file.base64);
      const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      /* persistent error */
    }
  }
  function closeDetail() {
    if (busy || (selected?.changed && !window.confirm(tx("dirty")))) return;
    setSelected(null);
  }
  return (
    <section className="workshop-root">
      <header className="workshop-header">
        <div>
          <p className="workshop-eyebrow">
            {context} · {projectCode}
          </p>
          <h1>{tx("title")}</h1>
          <p>{tx("intro")}</p>
        </div>
        <div className="workshop-actions">
          <Button
            variant="outline"
            disabled={!ws || busy}
            onClick={() => void download("csv")}
          >
            {tx("exportCsv")}
          </Button>
          <Button
            variant="outline"
            disabled={!ws || busy}
            onClick={() => void download("xlsx")}
          >
            {tx("exportExcel")}
          </Button>
        </div>
      </header>
      <p className="workshop-provenance">{tx("provenance")}</p>
      {query.isLoading ? (
        <p role="status">{tx("loading")}</p>
      ) : query.error ? (
        <div role="alert">
          <p>{tx("error")}</p>
          <p>{query.error.message}</p>
          <Button onClick={() => void query.refetch()}>{tx("refresh")}</Button>
        </div>
      ) : (
        ws && (
          <>
            <div className="workshop-meta">
              <span>
                {tx("revision")}: {ws.revision}
              </span>
              <span>
                {tx("source")}:{" "}
                {(preview ? ws.draft?.origin : ws.origin)?.source}
              </span>
              <span>
                {sourceRows.length} / {rows.length}
              </span>
            </div>
            {!ws.persisted && <p className="workshop-note">{tx("unsaved")}</p>}
            {!ws.canWrite && <p className="workshop-note">{tx("readOnly")}</p>}
            {ws.canWrite && (
              <div className="workshop-actions">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void stageSeed()}
                >
                  {tx("seed")}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  {tx("import")}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx,.csv,.json"
                  hidden
                  onChange={event => {
                    void importFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <small>{tx("fileLimit")}</small>
              </div>
            )}
            {ws.draft && (
              <section className="workshop-draft" aria-label={tx("draft")}>
                <h2>{tx("draft")}</h2>
                <p>{tx("draftHelp")}</p>
                <p>
                  {ws.draft.origin.source} · {ws.draft.rows.length}
                </p>
                {changes && (
                  <div className="workshop-diff">
                    <span>
                      {tx("added")}: {changes.added.length}
                    </span>
                    <span>
                      {tx("changed")}: {changes.changed.length}
                    </span>
                    <span>
                      {tx("removed")}: {changes.removed.length}
                    </span>
                  </div>
                )}
                <details>
                  <summary>{tx("changed")}</summary>
                  <p>{changes?.changed.join(", ") || tx("identical")}</p>
                  <p>
                    {tx("added")}: {changes?.added.join(", ") || "—"}
                  </p>
                  <p>
                    {tx("removed")}: {changes?.removed.join(", ") || "—"}
                  </p>
                </details>
                <div className="workshop-actions">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setPreview(!preview);
                      setView("full");
                      setConfirmed(false);
                      setOverwrite(false);
                    }}
                  >
                    {tx(preview ? "current" : "preview")}
                  </Button>
                  {ws.canWrite && (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={async () => {
                        try {
                          await discard.mutateAsync({
                            projectId,
                            expectedRevision: ws.revision,
                            draftId: ws.draft!.id,
                          });
                          setPreview(false);
                          await reload();
                        } catch {
                          /* persistent error */
                        }
                      }}
                    >
                      {tx("discard")}
                    </Button>
                  )}
                </div>
                {ws.canWrite && (
                  <div className="workshop-confirm">
                    <label>
                      <input
                        type="checkbox"
                        checked={confirmed}
                        disabled={busy}
                        onChange={e => setConfirmed(e.target.checked)}
                      />
                      {tx("confirmed")}
                    </label>
                    {ws.persisted && (
                      <label>
                        <input
                          type="checkbox"
                          checked={overwrite}
                          disabled={busy}
                          onChange={e => setOverwrite(e.target.checked)}
                        />
                        {tx("overwrite")}
                      </label>
                    )}
                    <Button
                      disabled={
                        busy || !confirmed || (ws.persisted && !overwrite)
                      }
                      onClick={() => void applyDraft()}
                    >
                      {tx("confirm")}
                    </Button>
                  </div>
                )}
              </section>
            )}
            <nav className="workshop-views" aria-label={tx("title")}>
              {(
                [
                  "compact",
                  "full",
                  "summary",
                  "references",
                  "history",
                ] as View[]
              ).map(value => (
                <Button
                  key={value}
                  variant={view === value ? "default" : "outline"}
                  aria-pressed={view === value}
                  onClick={() => {
                    setView(value);
                    if (value === "history") void history.refetch();
                  }}
                >
                  {tx(value)}
                </Button>
              ))}
            </nav>
            <div className="workshop-filters">
              <Input
                aria-label={tx("search")}
                placeholder={tx("search")}
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {[
                ["theme", theme, setTheme, WORKSHOP_THEMES],
                ["status", status, setStatus, WORKSHOP_ENUMS.gapStatus],
                ["lead", lead, setLead, WORKSHOP_ENUMS.lead],
                [
                  "building",
                  building,
                  setBuilding,
                  ["sin04", "sin05", "sin06", "sin07"],
                ],
                [
                  "buildingState",
                  buildingState,
                  setBuildingState,
                  WORKSHOP_ENUMS.buildingState,
                ],
              ].map(([key, value, setter, options]) => (
                <label key={key as string}>
                  <span>
                    {tx(
                      key as
                        | "theme"
                        | "status"
                        | "lead"
                        | "building"
                        | "buildingState"
                    )}
                  </span>
                  <select
                    disabled={key === "buildingState" && !building}
                    aria-label={tx(
                      key as
                        | "theme"
                        | "status"
                        | "lead"
                        | "building"
                        | "buildingState"
                    )}
                    value={value as string}
                    onChange={e => {
                      (setter as (value: string) => void)(e.target.value);
                      if (key === "building") setBuildingState("");
                    }}
                  >
                    <option value="">
                      {tx(key === "buildingState" ? "applicable" : "all")}
                    </option>
                    {(options as readonly string[]).map(option => (
                      <option key={option} value={option}>
                        {key === "theme"
                          ? workshopThemeText(lang, option)
                          : key === "status"
                            ? workshopStatusText(lang, option)
                            : option.toUpperCase().startsWith("SIN")
                              ? option.toUpperCase()
                              : option}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void reload()}
              >
                {tx("refresh")}
              </Button>
            </div>
            {(view === "compact" || view === "full") && (
              <WorkshopMatrixTable
                rows={rows}
                full={view === "full"}
                lang={lang}
                onOpen={row =>
                  setSelected({
                    row: structuredClone(row),
                    revision: ws.revision,
                    changed: false,
                  })
                }
              />
            )}
            {view === "summary" && <WorkshopSummary rows={rows} lang={lang} />}
            {view === "references" && (
              <div className="workshop-references">
                <h2>{tx("references")} · 21</h2>
                {WORKSHOP_REFERENCES.filter(
                  ref =>
                    !theme ||
                    ref.themes.includes(
                      theme as (typeof WORKSHOP_THEMES)[number]
                    )
                ).map(ref => (
                  <article key={ref.reference}>
                    <h3>{ref.reference}</h3>
                    <p>{ref.whatMatters}</p>
                    <div>
                      {ref.themes.map(value => (
                        <button key={value} onClick={() => setTheme(value)}>
                          {workshopThemeText(lang, value)}
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {view === "history" && (
              <section>
                <p>{tx("historyLimit")}</p>
                {history.isFetching ? (
                  <p role="status">{tx("loading")}</p>
                ) : history.error ? (
                  <p role="alert">{history.error.message}</p>
                ) : history.data?.length ? (
                  history.data.map(entry => (
                    <details key={entry.id}>
                      <summary>
                        #{entry.id} · {entry.userId} · {entry.action} ·{" "}
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleString()
                          : "—"}
                      </summary>
                      <div className="workshop-audit">
                        <div>
                          <h3>{tx("oldValue")}</h3>
                          <pre>{entry.oldValue}</pre>
                        </div>
                        <div>
                          <h3>{tx("newValue")}</h3>
                          <pre>{entry.newValue}</pre>
                        </div>
                      </div>
                    </details>
                  ))
                ) : (
                  <p>{tx("historyEmpty")}</p>
                )}
              </section>
            )}
          </>
        )
      )}
      {error && (
        <p role="alert" className="workshop-error">
          {error}
        </p>
      )}
      <p className="workshop-boundary">{tx("boundary")}</p>
      <Dialog
        open={!!selected}
        onOpenChange={open => {
          if (!open) closeDetail();
        }}
      >
        <DialogContent className="workshop-dialog">
          <DialogHeader>
            <DialogTitle>
              {selected?.row.id} · {tx("details")}
            </DialogTitle>
            <DialogDescription>{tx("provenance")}</DialogDescription>
          </DialogHeader>
          {selected && (
            <>
              <WorkshopRowFields
                row={selected.row}
                lang={lang}
                editable={!!ws?.canWrite && !!ws.persisted && !preview}
                busy={busy}
                onChange={row =>
                  setSelected({ ...selected, row, changed: true })
                }
              />
              {error && (
                <p role="alert" className="workshop-error">
                  {error}
                </p>
              )}
              <footer className="workshop-actions">
                <Button variant="outline" disabled={busy} onClick={closeDetail}>
                  {tx("close")}
                </Button>
                {ws?.canWrite && ws.persisted && !preview && (
                  <Button
                    disabled={busy || !selected.changed}
                    onClick={async () => {
                      setError("");
                      try {
                        await save.mutateAsync({
                          projectId,
                          expectedRevision: selected.revision,
                          row: selected.row,
                        });
                        setSelected(null);
                        await reload();
                        toast.success(tx("saved"));
                      } catch {
                        /* persistent error */
                      }
                    }}
                  >
                    {tx("save")}
                  </Button>
                )}
              </footer>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

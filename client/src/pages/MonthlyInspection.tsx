import { useEffect, useMemo, useState } from "react";
import { createTRPCReact } from "@trpc/react-query";
import type { MonthlyInspectionRootRouter } from "../../../server/monthly-inspection-router";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Save,
  FileDown,
  Camera,
  CheckCircle2,
  RotateCcw,
  Plus,
  ListChecks,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import {
  canEditMonthly,
  canReadMonthly,
  monthKey,
  monthlySummary,
  MONTHLY_PHOTO_MAX_BYTES,
  inspectionStatuses,
} from "@shared/monthly-inspection";
import type {
  InspectionStatus,
  MonthlyCompilation,
  MonthlyWorkspace,
} from "@shared/monthly-inspection";
import type { MonthlyInspectionCatalog } from "../../../drizzle/schema";
import { monthlyText, monthlySourceText } from "@/lib/monthly-inspection-text";
import { initialInspectionMonth } from "@/lib/monthly-inspection-navigation";
import "./monthly-inspection.css";

// Shares the existing tRPC provider/client; isolated type bridge while parent
// integrates appRouter. No REST/fetch wrapper or second QueryClient is created.
const monthlyRpc = createTRPCReact<MonthlyInspectionRootRouter>();
const api = monthlyRpc.monthlyInspection;
type ItemDraft = { itemId: number; status: InspectionStatus; comment: string };
function downloadWord(result: {
  base64: string;
  mimeType: string;
  filename: string;
  warnings: string[];
}) {
  const data = Uint8Array.from(atob(result.base64), char => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([data], { type: result.mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  for (const warning of result.warnings) toast.warning(warning);
}
function utcInput(value: number | null) {
  return value ? new Date(value).toISOString().slice(0, 16) : "";
}

export default function MonthlyInspection() {
  const { user } = useAuth();
  const { activeProject, projects, setActiveProjectId } = useProject();
  const { language } = useLanguage();
  const tx = (key: Parameters<typeof monthlyText>[1]) =>
    monthlyText(language, key);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    initialInspectionMonth(window.location.search)
  );
  const [year, month] = selectedMonth.split("-").map(Number);
  const projectId = activeProject?.id ?? 0;
  const allowed =
    !!user &&
    canReadMonthly(user.role) &&
    !!activeProject &&
    activeProject.code !== "SIN01" &&
    (() => {
      try {
        return JSON.parse(activeProject.enabledModules).includes("ficha");
      } catch {
        return false;
      }
    })();
  const editableRole = !!user && canEditMonthly(user.role);
  const [filter, setFilter] = useState<"all" | "pendente" | "NC">("all");
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, ItemDraft>>({});
  const [conclusion, setConclusion] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [dirty, setDirty] = useState(false);
  const [historyRevision, setHistoryRevision] = useState<number | null>(null);
  const [preview, setPreview] = useState<{
    url: string;
    caption: string;
  } | null>(null);
  const [linkedOnly, setLinkedOnly] = useState(true);
  const [candidateCaption, setCandidateCaption] = useState("");
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const [catalogueDraft, setCatalogueDraft] = useState<
    Partial<MonthlyInspectionCatalog>
  >({});
  const [startMonth, setStartMonth] = useState(() => {
    const now = new Date();
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
    );
    return monthKey(start.getUTCFullYear(), start.getUTCMonth() + 1);
  });
  const [endMonth, setEndMonth] = useState(selectedMonth);
  const [compilation, setCompilation] = useState<MonthlyCompilation | null>(
    null
  );
  const [captionDrafts, setCaptionDrafts] = useState<Record<number, string>>(
    {}
  );
  const reports = api.list.useQuery({ projectId, year }, { enabled: allowed });
  const report = reports.data?.find(row => row.month === month);
  const reportId = report?.id ?? 0;
  const workspace = api.workspace.useQuery(
    { reportId },
    { enabled: allowed && !!reportId }
  );
  const catalogue = api.catalogue.useQuery(
    { projectId },
    { enabled: allowed && editableRole }
  );
  const revisions = api.revisions.useQuery(
    { reportId },
    { enabled: allowed && !!reportId }
  );
  const historical = api.revision.useQuery(
    { reportId, revision: historyRevision ?? 1 },
    { enabled: allowed && !!reportId && !!historyRevision }
  );
  const utils = monthlyRpc.useUtils();
  const refresh = async () => {
    await Promise.all([
      utils.monthlyInspection.list.invalidate(),
      utils.monthlyInspection.workspace.invalidate(),
      utils.monthlyInspection.revisions.invalidate(),
      utils.monthlyInspection.catalogue.invalidate(),
    ]);
  };
  const showError = (error: { message: string }) =>
    toast.error(error.message || tx("error"));
  const create = api.create.useMutation({
    onSuccess: async () => {
      await refresh();
      toast.success(tx("created"));
    },
    onError: showError,
  });
  const save = api.save.useMutation({ onError: showError });
  const finalize = api.finalize.useMutation({ onError: showError });
  const reopen = api.reopen.useMutation({ onError: showError });
  const upload = api.uploadPhoto.useMutation({
    onSuccess: async () => {
      toast.success(tx("photoAdded"));
      await refresh();
    },
    onError: showError,
  });
  const selectGc = api.selectGcPhoto.useMutation({
    onSuccess: async () => {
      toast.success(tx("photoAdded"));
      await refresh();
    },
    onError: showError,
  });
  const updatePhoto = api.updatePhoto.useMutation({
    onSuccess: refresh,
    onError: showError,
  });
  const removePhoto = api.removePhoto.useMutation({
    onSuccess: refresh,
    onError: showError,
  });
  const sync = api.syncCatalogue.useMutation({
    onSuccess: refresh,
    onError: showError,
  });
  const importWeekly = api.importWeeklyCatalogue.useMutation({
    onSuccess: async () => {
      toast.success(tx("catalogueReady"));
      await refresh();
    },
    onError: showError,
  });
  const saveCatalogue = api.catalogueSave.useMutation({
    onSuccess: async () => {
      toast.success(tx("catalogueSaved"));
      setCatalogueDraft({});
      await refresh();
    },
    onError: showError,
  });
  const word = api.exportWord.useMutation({
    onSuccess: downloadWord,
    onError: showError,
  });
  const compilationWord = api.exportCompilation.useMutation({
    onSuccess: downloadWord,
    onError: showError,
  });
  const busy =
    create.isPending ||
    save.isPending ||
    finalize.isPending ||
    reopen.isPending ||
    upload.isPending ||
    selectGc.isPending ||
    updatePhoto.isPending ||
    removePhoto.isPending ||
    sync.isPending;
  useEffect(() => {
    setDirty(false);
    setSelectedItemId(null);
    setHistoryRevision(null);
    setCompilation(null);
    setDrafts({});
    create.reset();
  }, [projectId, selectedMonth]);
  useEffect(() => {
    if (!workspace.data || dirty) return;
    const data = workspace.data;
    setDrafts(
      Object.fromEntries(
        data.items.map(item => [
          item.id,
          { itemId: item.id, status: item.status, comment: item.comment ?? "" },
        ])
      )
    );
    setConclusion(data.report.conclusion ?? "");
    setOwnerId(data.report.ownerId?.toString() ?? "");
    setDueAt(utcInput(data.report.dueAt));
    setCaptionDrafts(
      Object.fromEntries(
        data.evidence.map(photo => [photo.id, photo.caption ?? ""])
      )
    );
  }, [workspace.data, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);
  const historicalData = historical.data;
  const data: MonthlyWorkspace | undefined =
    historyRevision && historicalData
      ? {
          ...workspace.data!,
          report: historicalData.report,
          items: historicalData.items,
          evidence: historicalData.evidence,
          catalogue: [],
          candidates: [],
          canEdit: false,
        }
      : workspace.data;
  const canEdit = !!data?.canEdit && !historyRevision;
  const currentItems = useMemo(
    () =>
      (data?.items ?? []).map(item =>
        canEdit
          ? {
              ...item,
              status: drafts[item.id]?.status ?? item.status,
              comment: drafts[item.id]?.comment ?? item.comment,
            }
          : item
      ),
    [data?.items, canEdit, drafts]
  );
  const summary = monthlySummary(currentItems);
  const filtered = currentItems.filter(
    item => filter === "all" || item.status === filter
  );
  const selectedItem =
    filtered.find(item => item.id === selectedItemId) ?? filtered[0];
  const itemEvidence =
    data?.evidence.filter(photo => photo.itemId === selectedItem?.id) ?? [];
  const mapped = data?.catalogue.find(
    row => row.id === selectedItem?.catalogId
  )?.linkedWeeklyMeasureId;
  const candidatePhotos =
    data?.candidates.filter(
      photo => !linkedOnly || !mapped || photo.measureId === mapped
    ) ?? [];
  const writeInput = { reportId, expectedRevision: data?.report.revision ?? 1 };
  function safeChange(action: () => void) {
    if (dirty && !window.confirm(tx("discard"))) return;
    setDirty(false);
    action();
  }
  function changeItem(id: number, change: Partial<ItemDraft>) {
    setDrafts(previous => ({
      ...previous,
      [id]: { ...previous[id], ...change },
    }));
    setDirty(true);
  }
  async function persist() {
    if (!canEdit) return;
    await save.mutateAsync({
      ...writeInput,
      items: Object.values(drafts),
      conclusion,
      ownerId: ownerId ? Number(ownerId) : null,
      dueAt: dueAt ? Date.parse(`${dueAt}:00Z`) : null,
    });
    setDirty(false);
    await refresh();
  }
  async function finalizeNow() {
    if (!window.confirm(tx("finalizedConfirm"))) return;
    try {
      await persist();
      await finalize.mutateAsync(writeInput);
      await refresh();
    } catch {
      /* Mutation displays error. */
    }
  }
  async function uploadFile(file?: File) {
    if (!file || !selectedItem) return;
    if (
      !["image/jpeg", "image/png"].includes(file.type) ||
      file.size > MONTHLY_PHOTO_MAX_BYTES
    )
      return toast.error(tx("photoTooLarge"));
    const reader = new FileReader();
    reader.onload = () =>
      upload.mutate({
        ...writeInput,
        itemId: selectedItem.id,
        filename: file.name,
        mimeType: file.type as "image/jpeg" | "image/png",
        base64: String(reader.result).split(",")[1],
        caption: candidateCaption,
      });
    reader.readAsDataURL(file);
  }
  async function previewCompilation() {
    try {
      setCompilation(
        await utils.monthlyInspection.compile.fetch({
          projectId,
          startMonth,
          endMonth,
        })
      );
    } catch (error) {
      showError(error as Error);
    }
  }
  function saveMeasure() {
    if (
      !catalogueDraft.number ||
      !catalogueDraft.description ||
      !catalogueDraft.sectionName
    )
      return;
    saveCatalogue.mutate({
      projectId,
      catalogId: catalogueDraft.id,
      number: catalogueDraft.number,
      description: catalogueDraft.description,
      sectionName: catalogueDraft.sectionName,
      active: catalogueDraft.active ?? true,
      orderIndex: catalogueDraft.orderIndex ?? 0,
      linkedWeeklyMeasureId: catalogueDraft.linkedWeeklyMeasureId,
    });
  }
  return (
    <AppLayout>
      <main className="monthly-inspection">
        <header className="mi-header">
          <div>
            <div className="mi-eyebrow">PAAO · RAA</div>
            <h1>{tx("title")}</h1>
            <p>{tx("subtitle")}</p>
          </div>
          <div className="mi-toolbar">
            <label>
              {tx("project")}
              <select
                value={projectId || ""}
                onChange={event =>
                  safeChange(() =>
                    setActiveProjectId(Number(event.target.value))
                  )
                }
              >
                <option value="">{tx("selectProject")}</option>
                {projects
                  .filter(project => {
                    if (project.code === "SIN01") return false;
                    try {
                      const modules = JSON.parse(project.enabledModules);
                      return (
                        Array.isArray(modules) && modules.includes("ficha")
                      );
                    } catch {
                      return false;
                    }
                  })
                  .map(project => (
                    <option key={project.id} value={project.id}>
                      {project.code} · {project.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {tx("month")}
              <Input
                type="month"
                min="2000-01"
                max="2100-12"
                value={selectedMonth}
                onChange={event =>
                  event.target.value &&
                  safeChange(() => setSelectedMonth(event.target.value))
                }
              />
            </label>
          </div>
        </header>
        {!user || !canReadMonthly(user.role) ? (
          <p role="alert">{tx("restricted")}</p>
        ) : !allowed ? (
          <p className="mi-empty">
            {activeProject ? tx("unavailable") : tx("selectProject")}
          </p>
        ) : (
          <>
            <div className="mi-toolbar mi-top-actions">
              <p>
                {(catalogue.data?.length ?? data?.items.length ?? 0) > 0
                  ? `${catalogue.data?.length ?? data?.items.length} ${tx("weeklyCatalogue")}`
                  : tx("cataloguePending")}
              </p>
              {user.role === "admin" && (
                <Button
                  variant="outline"
                  onClick={() => setCatalogueOpen(true)}
                >
                  <ListChecks size={16} />
                  {tx("catalogue")}
                </Button>
              )}
            </div>
            {reports.isLoading || workspace.isLoading ? (
              <p aria-live="polite">{tx("loading")}</p>
            ) : reports.error || workspace.error ? (
              <section className="mi-empty" role="alert">
                <p>{reports.error?.message ?? workspace.error?.message}</p>
                <Button variant="outline" onClick={() => void refresh()}>
                  <RotateCcw size={16} /> {tx("retryLoad")}
                </Button>
              </section>
            ) : !report ? (
              <section className="mi-empty">
                <Camera size={36} />
                <h2>{tx("emptyMonth")}</h2>
                <p>
                  {editableRole ? tx("cataloguePending") : tx("finalizedOnly")}
                </p>
                {editableRole && (
                  <Button
                    disabled={busy}
                    aria-busy={create.isPending}
                    onClick={() => create.mutate({ projectId, year, month })}
                  >
                    <Plus size={16} />
                    {tx(
                      create.isPending
                        ? "creating"
                        : create.isError
                          ? "retryCreate"
                          : "create"
                    )}
                  </Button>
                )}
                {create.isError && (
                  <div role="alert" className="mi-create-error">
                    <strong>{tx("createFailed")}</strong>
                    <p>{create.error.message || tx("error")}</p>
                    <p>{tx("createRecovery")}</p>
                  </div>
                )}
              </section>
            ) : (
              data && (
                <>
                  <section className="mi-report-bar">
                    <div>
                      <strong>
                        {tx(
                          data.report.status === "finalized"
                            ? "finalized"
                            : "draft"
                        )}
                      </strong>{" "}
                      · {tx("revision")} {data.report.revision}
                      {dirty && (
                        <span className="mi-unsaved"> · {tx("changed")}</span>
                      )}
                      <p>
                        {tx("updated")}:{" "}
                        {new Date(data.report.updatedAt).toLocaleString(
                          language === "pt" ? "pt-PT" : "en-GB"
                        )}
                      </p>
                    </div>
                    <div className="mi-toolbar">
                      <select
                        aria-label={tx("history")}
                        value={historyRevision ?? ""}
                        onChange={event =>
                          safeChange(() =>
                            setHistoryRevision(
                              event.target.value
                                ? Number(event.target.value)
                                : null
                            )
                          )
                        }
                      >
                        <option value="">{tx("current")}</option>
                        {revisions.data?.map(row => (
                          <option value={row.revision} key={row.revision}>
                            {tx("revision")} {row.revision} ·{" "}
                            {new Date(row.finalizedAt).toLocaleDateString()}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="outline"
                        disabled={word.isPending || dirty}
                        onClick={() =>
                          word.mutate({
                            reportId,
                            language,
                            revision: historyRevision ?? undefined,
                          })
                        }
                      >
                        <FileDown size={16} />
                        {tx("word")}
                      </Button>
                      {canEdit && (
                        <>
                          <Button
                            disabled={busy}
                            onClick={() =>
                              persist()
                                .then(() => toast.success(tx("saved")))
                                .catch(() => {})
                            }
                          >
                            <Save size={16} />
                            {tx("save")}
                          </Button>
                          <Button
                            disabled={
                              busy ||
                              !summary.total ||
                              summary.evaluated !== summary.total
                            }
                            onClick={finalizeNow}
                          >
                            <CheckCircle2 size={16} />
                            {tx("finalize")}
                          </Button>
                        </>
                      )}
                      {editableRole &&
                        workspace.data?.report.status === "finalized" &&
                        !historyRevision && (
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              window.confirm(tx("reopenConfirm")) &&
                              reopen
                                .mutateAsync(writeInput)
                                .then(refresh)
                                .catch(() => {})
                            }
                          >
                            <RotateCcw size={16} />
                            {tx("reopen")}
                          </Button>
                        )}
                    </div>
                  </section>
                  <div className="mi-progress">
                    <strong>
                      {summary.evaluated}/{summary.total} {tx("progress")}
                    </strong>
                    <progress
                      max={Math.max(summary.total, 1)}
                      value={summary.evaluated}
                    />
                    <span>
                      {summary.C} C · {summary.NC} NC · {summary.NA} NA ·{" "}
                      {summary.pendente} {tx("pendente")}
                    </span>
                  </div>
                  <p className="mi-hint">
                    {tx(
                      summary.evaluated === summary.total && summary.total
                        ? "finalizationReady"
                        : "finalizationPending"
                    )}
                  </p>
                  <div className="mi-workspace">
                    <aside className="mi-measures">
                      <div className="mi-filter">
                        {(["all", "pendente", "NC"] as const).map(value => (
                          <button
                            type="button"
                            aria-pressed={filter === value}
                            key={value}
                            onClick={() => setFilter(value)}
                          >
                            {tx(value)}
                          </button>
                        ))}
                      </div>
                      <nav aria-label={tx("assessment")}>
                        {filtered.length ? (
                          filtered.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              className={
                                selectedItem?.id === item.id
                                  ? "mi-measure mi-selected"
                                  : "mi-measure"
                              }
                              onClick={() => {
                                setSelectedItemId(item.id);
                                setCandidateCaption("");
                              }}
                            >
                              <span
                                className={`mi-status mi-status-${item.status}`}
                              >
                                {item.status === "pendente" ? "…" : item.status}
                              </span>
                              <span>
                                <strong>{item.numberSnapshot}</strong>
                                <small>{item.descriptionSnapshot}</small>
                              </span>
                            </button>
                          ))
                        ) : (
                          <p>{tx("noMeasures")}</p>
                        )}
                      </nav>
                    </aside>
                    <article className="mi-editor">
                      {selectedItem && (
                        <>
                          <div className="mi-section">
                            {selectedItem.sectionNameSnapshot}
                          </div>
                          <h2>
                            {tx("measure")} {selectedItem.numberSnapshot}
                          </h2>
                          <p className="mi-description">
                            {selectedItem.descriptionSnapshot}
                          </p>
                          <fieldset
                            disabled={!canEdit || busy}
                            className="mi-assessment"
                          >
                            <legend>{tx("assessment")}</legend>
                            {inspectionStatuses.map(status => (
                              <label
                                key={status}
                                className={`mi-assessment-${status}`}
                              >
                                <input
                                  type="radio"
                                  name={`assessment-${selectedItem.id}`}
                                  checked={selectedItem.status === status}
                                  onChange={() =>
                                    changeItem(selectedItem.id, { status })
                                  }
                                />
                                {tx(status)}
                              </label>
                            ))}
                          </fieldset>
                          <label className="mi-field">
                            {tx("comment")}
                            <Textarea
                              rows={5}
                              disabled={!canEdit || busy}
                              value={selectedItem.comment ?? ""}
                              onChange={event =>
                                changeItem(selectedItem.id, {
                                  comment: event.target.value,
                                })
                              }
                            />
                            <small>{tx("commentHelp")}</small>
                          </label>
                          <section className="mi-evidence">
                            <h3>
                              <Camera size={20} />
                              {tx("photos")}
                            </h3>
                            <div className="mi-photo-grid">
                              {itemEvidence.map(photo => (
                                <figure key={photo.id}>
                                  <button
                                    type="button"
                                    className="mi-photo-button"
                                    aria-label={tx("expand")}
                                    onClick={() =>
                                      setPreview({
                                        url: photo.url,
                                        caption:
                                          photo.caption ?? photo.filename,
                                      })
                                    }
                                  >
                                    <img
                                      loading="lazy"
                                      src={photo.url}
                                      alt={photo.caption || photo.filename}
                                    />
                                    <ZoomIn size={18} />
                                  </button>
                                  <figcaption>
                                    {photo.sourceEvidenceId
                                      ? `${tx("sourceState")}: ${monthlySourceText(language, photo.sourceStatus ?? "")} · S${photo.sourceWeekNumber}/${photo.sourceWeekYear}`
                                      : tx("ownPhoto")}
                                  </figcaption>
                                  {canEdit ? (
                                    <>
                                      <Input
                                        aria-label={tx("caption")}
                                        value={
                                          captionDrafts[photo.id] ??
                                          photo.caption ??
                                          ""
                                        }
                                        onChange={event =>
                                          setCaptionDrafts(previous => ({
                                            ...previous,
                                            [photo.id]: event.target.value,
                                          }))
                                        }
                                      />
                                      <div className="mi-toolbar">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={busy}
                                          onClick={() =>
                                            updatePhoto.mutate({
                                              ...writeInput,
                                              evidenceId: photo.id,
                                              caption:
                                                captionDrafts[photo.id] ??
                                                photo.caption ??
                                                "",
                                            })
                                          }
                                        >
                                          {tx("saveCaption")}
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          disabled={busy}
                                          onClick={() =>
                                            window.confirm(
                                              tx("removeConfirm")
                                            ) &&
                                            removePhoto.mutate({
                                              ...writeInput,
                                              evidenceId: photo.id,
                                            })
                                          }
                                        >
                                          <X size={14} />
                                          {tx("remove")}
                                        </Button>
                                      </div>
                                    </>
                                  ) : (
                                    <p>{photo.caption}</p>
                                  )}
                                </figure>
                              ))}
                            </div>
                            {!itemEvidence.length && (
                              <p className="mi-hint">{tx("noPhotos")}</p>
                            )}
                            {canEdit && (
                              <>
                                <label className="mi-field">
                                  {tx("caption")}
                                  <Input
                                    value={candidateCaption}
                                    onChange={event =>
                                      setCandidateCaption(event.target.value)
                                    }
                                    maxLength={2000}
                                  />
                                </label>
                                <label className="mi-upload">
                                  <Camera size={18} />
                                  {tx("upload")}
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png"
                                    disabled={busy}
                                    onChange={event => {
                                      uploadFile(event.target.files?.[0]);
                                      event.target.value = "";
                                    }}
                                  />
                                  <small>{tx("photoLimit")}</small>
                                </label>
                                <h3>{tx("candidates")}</h3>
                                <p className="mi-hint">{tx("convention")}</p>
                                {mapped && (
                                  <label className="mi-checkbox">
                                    <input
                                      type="checkbox"
                                      checked={linkedOnly}
                                      onChange={event =>
                                        setLinkedOnly(event.target.checked)
                                      }
                                    />
                                    {tx("mappedOnly")}
                                  </label>
                                )}
                                <div className="mi-candidate-grid">
                                  {candidatePhotos.map(photo => {
                                    const already = itemEvidence.some(
                                      e => e.sourceEvidenceId === photo.id
                                    );
                                    return (
                                      <figure key={photo.id}>
                                        <button
                                          className="mi-photo-button"
                                          aria-label={tx("expand")}
                                          type="button"
                                          onClick={() =>
                                            setPreview({
                                              url: photo.url,
                                              caption: `${photo.companyName} · S${photo.weekNumber} · ${photo.measureNumber}`,
                                            })
                                          }
                                        >
                                          <img
                                            src={photo.url}
                                            loading="lazy"
                                            alt={
                                              photo.filename ??
                                              `${photo.measureNumber} · GC`
                                            }
                                          />
                                        </button>
                                        <figcaption>
                                          {photo.companyName} · S
                                          {photo.weekNumber}/{photo.weekYear} ·{" "}
                                          {photo.measureNumber}
                                          <small>
                                            {monthlySourceText(
                                              language,
                                              photo.sourceStatus
                                            )}
                                          </small>
                                        </figcaption>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={busy || already}
                                          onClick={() =>
                                            selectGc.mutate({
                                              ...writeInput,
                                              itemId: selectedItem.id,
                                              sourceEvidenceId: photo.id,
                                              caption: candidateCaption,
                                            })
                                          }
                                        >
                                          {tx(
                                            already ? "selected" : "selectPhoto"
                                          )}
                                        </Button>
                                      </figure>
                                    );
                                  })}
                                </div>
                                {!candidatePhotos.length && (
                                  <p className="mi-hint">{tx("noPhotos")}</p>
                                )}
                              </>
                            )}
                          </section>
                        </>
                      )}
                    </article>
                  </div>
                  <section className="mi-conclusion">
                    <label className="mi-field">
                      {tx("conclusion")}
                      <Textarea
                        disabled={!canEdit || busy}
                        rows={4}
                        value={
                          canEdit ? conclusion : (data.report.conclusion ?? "")
                        }
                        onChange={event => {
                          setConclusion(event.target.value);
                          setDirty(true);
                        }}
                      />
                    </label>
                    <div className="mi-toolbar">
                      <label>
                        {tx("owner")}
                        <Input
                          type="number"
                          min={1}
                          disabled={!canEdit || busy}
                          value={
                            canEdit ? ownerId : (data.report.ownerId ?? "")
                          }
                          onChange={event => {
                            setOwnerId(event.target.value);
                            setDirty(true);
                          }}
                        />
                      </label>
                      <label>
                        {tx("due")}
                        <Input
                          type="datetime-local"
                          disabled={!canEdit || busy}
                          value={canEdit ? dueAt : utcInput(data.report.dueAt)}
                          onChange={event => {
                            setDueAt(event.target.value);
                            setDirty(true);
                          }}
                        />
                      </label>
                    </div>
                    <small>{tx("dueHelp")}</small>
                    {canEdit && (
                      <Button
                        variant="outline"
                        disabled={busy || dirty}
                        onClick={() =>
                          window.confirm(tx("syncConfirm")) &&
                          sync.mutate(writeInput)
                        }
                      >
                        {tx("syncCatalogue")}
                      </Button>
                    )}
                  </section>
                </>
              )
            )}
            <section className="mi-compilation">
              <h2>{tx("compile")}</h2>
              <p className="mi-hint">{tx("compilationInfo")}</p>
              <div className="mi-toolbar">
                <label>
                  {tx("start")}
                  <Input
                    type="month"
                    min="2000-01"
                    max="2100-12"
                    value={startMonth}
                    onChange={event => {
                      setStartMonth(event.target.value);
                      setCompilation(null);
                    }}
                  />
                </label>
                <label>
                  {tx("end")}
                  <Input
                    type="month"
                    min="2000-01"
                    max="2100-12"
                    value={endMonth}
                    onChange={event => {
                      setEndMonth(event.target.value);
                      setCompilation(null);
                    }}
                  />
                </label>
                <Button
                  variant="outline"
                  onClick={previewCompilation}
                  disabled={!startMonth || !endMonth || startMonth > endMonth}
                >
                  {tx("preview")}
                </Button>
                <Button
                  disabled={
                    compilationWord.isPending ||
                    !startMonth ||
                    !endMonth ||
                    startMonth > endMonth
                  }
                  onClick={() =>
                    compilationWord.mutate({
                      projectId,
                      startMonth,
                      endMonth,
                      language,
                    })
                  }
                >
                  <FileDown size={16} />
                  {tx("compileWord")}
                </Button>
              </div>
              {compilation && (
                <div aria-live="polite">
                  <p>
                    {compilation.months.length} {tx("monthsIncluded")} ·{" "}
                    {compilation.measures.length} {tx("progress")}
                  </p>
                  <p
                    className={
                      compilation.missingMonths.length
                        ? "mi-warning"
                        : "mi-hint"
                    }
                  >
                    {compilation.missingMonths.length
                      ? `${tx("missing")}: ${compilation.missingMonths.join(", ")}`
                      : tx("complete")}
                  </p>
                  <div className="mi-toolbar">
                    {compilation.months.map(month => (
                      <Button
                        key={month.id}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          safeChange(() => {
                            setSelectedMonth(monthKey(month.year, month.month));
                          })
                        }
                      >
                        {monthKey(month.year, month.month)} · R{month.revision}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </>
        )}
        <Dialog
          open={!!preview}
          onOpenChange={open => !open && setPreview(null)}
        >
          <DialogContent className="mi-lightbox">
            <DialogHeader>
              <DialogTitle>{preview?.caption || tx("viewPhoto")}</DialogTitle>
            </DialogHeader>
            {preview && <img src={preview.url} alt={preview.caption} />}
          </DialogContent>
        </Dialog>
        <Dialog open={catalogueOpen} onOpenChange={setCatalogueOpen}>
          <DialogContent className="mi-catalogue-dialog">
            <DialogHeader>
              <DialogTitle>{tx("catalogue")}</DialogTitle>
            </DialogHeader>
            <p className="mi-hint">{tx("independent")}</p>
            <div className="mi-toolbar">
              <Button
                variant="outline"
                disabled={importWeekly.isPending}
                onClick={() =>
                  window.confirm(tx("importConfirm")) &&
                  importWeekly.mutate({ projectId, confirmed: true })
                }
              >
                {tx("importWeekly")}
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  setCatalogueDraft({
                    active: true,
                    orderIndex: catalogue.data?.length ?? 0,
                  })
                }
              >
                {tx("addMeasure")}
              </Button>
            </div>
            <div className="mi-catalogue-list">
              {catalogue.data?.map(row => (
                <button
                  type="button"
                  key={row.id}
                  onClick={() => setCatalogueDraft(row)}
                >
                  {row.number} · {row.sectionName}
                  <small>{row.description}</small>
                </button>
              ))}
            </div>
            <label>
              {tx("number")}
              <Input
                value={catalogueDraft.number ?? ""}
                maxLength={50}
                onChange={event =>
                  setCatalogueDraft(previous => ({
                    ...previous,
                    number: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              {tx("section")}
              <Input
                value={catalogueDraft.sectionName ?? ""}
                maxLength={500}
                onChange={event =>
                  setCatalogueDraft(previous => ({
                    ...previous,
                    sectionName: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              {tx("description")}
              <Textarea
                rows={4}
                value={catalogueDraft.description ?? ""}
                onChange={event =>
                  setCatalogueDraft(previous => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
              />
            </label>
            <div className="mi-toolbar">
              <label>
                {tx("order")}
                <Input
                  type="number"
                  min={0}
                  value={catalogueDraft.orderIndex ?? 0}
                  onChange={event =>
                    setCatalogueDraft(previous => ({
                      ...previous,
                      orderIndex: Number(event.target.value),
                    }))
                  }
                />
              </label>
              <label className="mi-checkbox">
                <input
                  type="checkbox"
                  checked={catalogueDraft.active ?? true}
                  onChange={event =>
                    setCatalogueDraft(previous => ({
                      ...previous,
                      active: event.target.checked,
                    }))
                  }
                />
                {tx("active")}
              </label>
              <Button
                disabled={
                  saveCatalogue.isPending ||
                  !catalogueDraft.number ||
                  !catalogueDraft.description ||
                  !catalogueDraft.sectionName
                }
                onClick={saveMeasure}
              >
                {tx("save")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </AppLayout>
  );
}

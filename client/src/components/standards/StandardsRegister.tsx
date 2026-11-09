import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Download,
  ExternalLink,
  Layers3,
  Loader2,
  LockKeyhole,
  Plus,
  Radar,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import { trpc } from "@/lib/trpc";
import { standardsText } from "@/lib/standards-ui-text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { StandardWorkspace } from "@shared/standards-types";
import {
  REGISTER_KINDS,
  REGISTER_STATUSES,
  registerSummary,
  type RegisterInput,
  type RegisterKind,
  type StandardsRegisterRecord,
  type RegulatoryDossier,
} from "@shared/standards-register-types";
import {
  registerText,
  registerStatusText,
  registerSnapshotCsv,
  regulatoryStatusText,
  regulatoryTopicText,
  type RegisterTextKey,
} from "@/lib/standards-register-ui-text";
import {
  dateInput,
  dateTimestamp,
  isSafeHttps,
  localDate,
} from "./StandardsPrimitives";
import { BuildingMaterialReference } from "./BuildingMaterialReference";
import "./standards-register-ui.css";

type Section = "overview" | "iso" | "material-references" | RegisterKind;
export const REGISTER_SECTIONS: Section[] = [
  "overview",
  "iso",
  ...REGISTER_KINDS,
];
export function visibleRegisterSections(
  isAllProjects: boolean,
  canRead = true
): Section[] {
  // Material references are a library, not a regulatory record kind or ISO child.
  const sections: Section[] = [...REGISTER_SECTIONS, "material-references"];
  return sections.filter(
    section => section !== "iso" || (isAllProjects && canRead)
  );
}
export function scopedRegisterRecords(
  records: StandardsRegisterRecord[],
  projectId?: number
) {
  return records.filter(
    record => projectId === undefined || record.projectId === projectId
  );
}
export function registerDraft(
  projectId: number,
  kind: RegisterKind,
  dossier?: RegulatoryDossier
): RegisterInput {
  return {
    projectId,
    kind,
    title: dossier?.title.pt || "",
    status: "planned",
    jurisdiction: dossier?.jurisdiction || "PT",
    authority: dossier?.authority || null,
    legalReference: null,
    sourceUrl: dossier?.officialUrl || null,
    dossierId: dossier?.id || null,
    linkedIsoIds: dossier?.linkedIsoIds || [],
    responsible: null,
    dueAt: null,
    nextReviewAt: null,
    decision: null,
    notes: null,
    capacityMw: null,
    capacityKind: "none",
  };
}
export function draftFromRecord(
  record: StandardsRegisterRecord
): RegisterInput {
  let linkedIsoIds: string[] = [];
  try {
    const ids: unknown = JSON.parse(record.linkedIsoIdsJson || "[]");
    if (Array.isArray(ids))
      linkedIsoIds = ids.filter((id): id is string => typeof id === "string");
  } catch {
    /* malformed legacy references are not approvals */
  }
  const {
    id,
    projectId,
    kind,
    title,
    status,
    jurisdiction,
    authority,
    legalReference,
    sourceUrl,
    dossierId,
    responsible,
    dueAt,
    nextReviewAt,
    decision,
    notes,
    capacityMw,
    capacityKind,
  } = record;
  return {
    id,
    projectId,
    kind,
    title,
    status,
    jurisdiction,
    authority,
    legalReference,
    sourceUrl,
    dossierId,
    responsible,
    dueAt,
    nextReviewAt,
    decision,
    notes,
    capacityMw,
    capacityKind,
    linkedIsoIds,
  };
}
export function validRegisterDraft(
  draft: RegisterInput,
  manual: boolean
): boolean {
  return (
    draft.title.trim().length >= 3 &&
    (!draft.sourceUrl || isSafeHttps(draft.sourceUrl)) &&
    (draft.status !== "confirmed" ||
      (isSafeHttps(draft.sourceUrl || "") &&
        (draft.decision || "").trim().length >= 15 &&
        manual)) &&
    (draft.status !== "not_applicable" ||
      (draft.decision || "").trim().length >= 15) &&
    (draft.kind !== "grid" ||
      draft.capacityKind === "none" ||
      (draft.capacityMw !== null &&
        Number.isFinite(draft.capacityMw) &&
        draft.capacityMw >= 0)) &&
    (draft.capacityKind !== "confirmed" || draft.status === "confirmed")
  );
}

export function StandardsRegister({
  projectId,
  isAllProjects,
  workspace,
  isoStats,
  children,
}: {
  projectId?: number;
  isAllProjects: boolean;
  workspace: StandardWorkspace;
  isoStats: { verified: number; applicable: number };
  children?: ReactNode;
}) {
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "pt";
  const text = registerText(language);
  const isoText = standardsText(lang);
  const showIso = isAllProjects && workspace.canRead !== false;
  const { user } = useAuth();
  const { activeProject, projects: contextProjects } = useProject();
  // ISO workspace intentionally has no projects; regulatory labels use authorised context.
  const registerProjects = contextProjects || workspace.projects;
  const [section, setSection] = useState<Section>(showIso ? "iso" : "overview");
  const [draft, setDraft] = useState<RegisterInput | null>(null);
  const [manual, setManual] = useState(false);
  const [formError, setFormError] = useState("");
  const [jurisdiction, setJurisdiction] = useState("all");
  const [topic, setTopic] = useState("all");
  const input = useMemo(
    () => (isAllProjects ? {} : { projectId }),
    [isAllProjects, projectId]
  );
  const query = trpc.standardsRegister.workspace.useQuery(input, {
    enabled: isAllProjects || !!projectId,
    staleTime: 30000,
    retry: 1,
  });
  const records = scopedRegisterRecords(
    query.data?.records || [],
    isAllProjects ? undefined : projectId
  );
  const stats = registerSummary(records);
  const canWrite =
    !!query.data?.canWrite &&
    !!projectId &&
    !isAllProjects &&
    user?.role !== "raa";
  const visiblePaths = getVisibleNavigationPaths({
    role: user?.role || "user",
    isAllProjects,
    isOperationOnly: !isAllProjects && activeProject?.code === "SIN01",
    enabledModules: activeProject?.enabledModules,
    pmAccessModules: activeProject?.pmAccessModules,
  });
  // Public supplier guidance follows Standards access, never confidential ISO access.
  const canReadMaterialReferences = visiblePaths.includes("/standards");
  const canOpenLeed =
    !isAllProjects &&
    ["admin", "dono_obra", "pm"].includes(user?.role || "") &&
    !!projectId &&
    activeProject?.id === projectId &&
    activeProject.active === 1 &&
    /^SIN0[2-7]$/.test(activeProject.code) &&
    visiblePaths.includes("/leed");
  const materialReferencesLabel =
    lang === "en" ? "Material references" : "Referenciais de materiais";
  const followPath = activeProject?.code === "SIN01" ? "/fases" : "/timeline";
  const save = trpc.standardsRegister.save.useMutation({
    onSuccess: async () => {
      await query.refetch();
      setDraft(null);
      toast.success(text("saved"));
    },
    onError: error => setFormError(error.message),
  });
  const panelRecords = records.filter(r => r.kind === section);
  const dated = records
    .flatMap(record => [
      record.dueAt !== null
        ? { record, at: record.dueAt, label: "dueAt" as const }
        : null,
      record.nextReviewAt !== null
        ? { record, at: record.nextReviewAt, label: "nextReviewAt" as const }
        : null,
    ])
    .filter((event): event is NonNullable<typeof event> => event !== null)
    .sort((a, b) => a.at - b.at);
  function create(kind: RegisterKind, dossier?: RegulatoryDossier) {
    if (!canWrite || !projectId) return;
    const value = registerDraft(projectId, kind, dossier);
    if (dossier) value.title = dossier.title[lang];
    setDraft(value);
    setManual(false);
    setFormError("");
  }
  function edit(record: StandardsRegisterRecord) {
    if (!canWrite || record.projectId !== projectId) return;
    setDraft(draftFromRecord(record));
    setManual(false);
    setFormError("");
  }
  function patch<K extends keyof RegisterInput>(
    key: K,
    value: RegisterInput[K]
  ) {
    setDraft(current => (current ? { ...current, [key]: value } : null));
  }
  function exportCsv() {
    const url = URL.createObjectURL(
      new Blob(
        [
          registerSnapshotCsv(
            records,
            registerProjects,
            isAllProjects ? undefined : projectId,
            lang
          ),
        ],
        { type: "text/csv;charset=utf-8;" }
      )
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `North Start-register-${projectId || "portfolio"}-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const notice = (
    <div className="flex items-start gap-2 text-xs leading-6 text-muted-foreground">
      <LockKeyhole className="mt-1 size-4 shrink-0" />
      <p>
        <strong>{text("readOnly")}</strong> ·{" "}
        {text(isAllProjects || !projectId ? "selectProject" : "permission")}
      </p>
    </div>
  );
  function renderRecord(record: StandardsRegisterRecord) {
    const project = registerProjects.find(p => p.id === record.projectId);
    const summary = registerSummary([record]);
    return (
      <article key={record.id} className="register-record">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge variant="outline">
                {registerStatusText[record.status][lang]}
              </Badge>
              <Badge variant="secondary">{record.jurisdiction}</Badge>
              {isAllProjects && (
                <Badge variant="outline">
                  {project?.code || record.projectId}
                </Badge>
              )}
            </div>
            <h3 className="font-semibold leading-6">{record.title}</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {record.authority || "—"}{" "}
              {record.legalReference && `· ${record.legalReference}`}
            </p>
          </div>
          {canWrite && record.projectId === projectId && (
            <Button variant="outline" size="sm" onClick={() => edit(record)}>
              {text("edit")}
            </Button>
          )}
        </div>
        <dl className="register-record-facts">
          <div>
            <dt>{text("responsible")}</dt>
            <dd>{record.responsible || "—"}</dd>
          </div>
          <div>
            <dt>{text("dueAt")}</dt>
            <dd className={summary.overdue ? "text-amber-700" : ""}>
              {localDate(record.dueAt, lang)}{" "}
              {summary.overdue > 0 && `· ${text("overdue")}`}
            </dd>
          </div>
          <div>
            <dt>{text("nextReviewAt")}</dt>
            <dd className={summary.reviewsDue ? "text-amber-700" : ""}>
              {localDate(record.nextReviewAt, lang)}{" "}
              {summary.reviewsDue > 0 && `· ${text("reviews")}`}
            </dd>
          </div>
        </dl>
        {record.kind === "grid" && (
          <div className="register-capacity">
            <div>
              <p>{text("requested")}</p>
              <strong>
                {record.capacityKind === "requested" &&
                record.capacityMw !== null
                  ? record.capacityMw
                  : "—"}
              </strong>
            </div>
            <div>
              <p>{text("confirmedCapacity")}</p>
              <strong>
                {record.capacityKind === "confirmed" &&
                record.capacityMw !== null
                  ? record.capacityMw
                  : "—"}
              </strong>
            </div>
            {record.capacityMw === null && (
              <p className="col-span-2 text-xs text-muted-foreground">
                {text("noCapacity")}
              </p>
            )}
          </div>
        )}
        {record.decision && (
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6">
            <strong>{text("decision")}: </strong>
            {record.decision}
          </p>
        )}
        {record.notes && (
          <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-muted-foreground">
            {record.notes}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {record.sourceUrl && isSafeHttps(record.sourceUrl) && (
            <a
              className="standards-source-link"
              href={record.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="size-3.5" />
              <span>
                {text("sourceUrl")} · {record.sourceUrl}
              </span>
            </a>
          )}
          {showIso &&
            draftFromRecord(record).linkedIsoIds.map(id => (
              <Badge variant="outline" key={id}>
                {workspace.catalog.find(s => s.id === id)?.code || id}
              </Badge>
            ))}
          <span>
            {text("updated")}:{" "}
            {localDate(new Date(record.updatedAt).getTime(), lang)}
          </span>
          {record.reviewedAt && (
            <span>
              {text("reviewed")}: {localDate(record.reviewedAt, lang)} · #
              {record.reviewedBy}
            </span>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className="register-workspace">
      <nav className="register-section-nav" aria-label={text("title")}>
        {visibleRegisterSections(isAllProjects, workspace.canRead !== false)
          .filter(
            key => key !== "material-references" || canReadMaterialReferences
          )
          .map(key => (
            <button
              key={key}
              aria-current={section === key ? "page" : undefined}
              className={section === key ? "is-active" : ""}
              onClick={() => setSection(key)}
            >
              {key === "radar" ? (
                <Radar className="size-4" />
              ) : key === "iso" ? (
                <Layers3 className="size-4" />
              ) : (
                <span className="register-nav-dot" />
              )}
              <span>
                {key === "iso"
                  ? isoText("corporateIso")
                  : key === "material-references"
                    ? materialReferencesLabel
                    : text(key)}
              </span>
              {REGISTER_KINDS.includes(key as RegisterKind) && (
                <span className="register-nav-count">
                  {key === "radar"
                    ? (query.data?.dossiers.length ?? 0)
                    : records.filter(r => r.kind === key).length}
                </span>
              )}
            </button>
          ))}
      </nav>
      <div className="min-w-0 space-y-5">
        {section === "iso" && showIso ? (
          children
        ) : section === "material-references" ? (
          canReadMaterialReferences && (
            <section
              className="space-y-5"
              aria-labelledby="material-references-heading"
            >
              <header className="register-heading">
                <div>
                  <p className="standards-kicker text-muted-foreground">
                    North Start ·{" "}
                    {isAllProjects
                      ? isoText("corporateScope")
                      : activeProject?.code}
                  </p>
                  <h2
                    id="material-references-heading"
                    className="mt-2 text-2xl font-semibold tracking-tight"
                  >
                    {lang === "en"
                      ? "Material references · not an ISO assessment"
                      : "Referenciais de materiais · não é uma avaliação ISO"}
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                    {lang === "en"
                      ? "Voluntary public guidance from Amazon Sustainability Exchange for supplier data and material evidence. This is not an Orange requirement, an automatic project obligation or an ISO assessment; consulting it does not change ISO scores or LEED credits."
                      : "Orientações públicas voluntárias da Amazon Sustainability Exchange para dados de fornecedores e evidências de materiais. Não são requisitos da Orange, obrigações automáticas do projeto ou uma avaliação ISO; a consulta não altera pontuações ISO nem créditos LEED."}
                  </p>
                  <div className="mt-4 text-sm leading-6">
                    {canOpenLeed ? (
                      <Link className="standards-source-link" href="/leed">
                        {lang === "en"
                          ? "Open this project's LEED workspace"
                          : "Ir ao LEED deste projeto"}
                        <ArrowUpRight className="size-4" aria-hidden />
                      </Link>
                    ) : (
                      <p className="text-muted-foreground">
                        {lang === "en"
                          ? "To record product datasheets and EPDs, select a construction project (SIN02–SIN07) and open LEED if your navigation permissions allow it. If LEED is unavailable, ask an authorised project manager."
                          : "Para registar fichas de produto e EPD, selecione um projeto de construção (SIN02–SIN07) e abra LEED se as suas permissões de navegação o permitirem. Se LEED não estiver disponível, peça apoio a um gestor autorizado do projeto."}
                      </p>
                    )}
                  </div>
                </div>
              </header>
              <BuildingMaterialReference />
            </section>
          )
        ) : (
          <>
            <header
              className={`register-heading ${section === "radar" ? "register-radar-heading" : ""}`}
            >
              <div>
                <p className="standards-kicker text-muted-foreground">
                  North Start ·{" "}
                  {isAllProjects ? text("readOnly") : activeProject?.code}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                  {text(section)}
                  {section === "radar" && (
                    <span className="ml-3 text-sm font-normal text-muted-foreground">
                      EU & UK · PT
                    </span>
                  )}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                  {section === "overview"
                    ? isoText(
                        isAllProjects
                          ? "corporateRegisterIntro"
                          : "projectRegisterIntro"
                      )
                    : text(
                        section === "radar"
                          ? "manual"
                          : (`${section}Note` as RegisterTextKey)
                      )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportCsv}
                  disabled={!query.data || !!query.error}
                >
                  <Download className="size-4" />
                  {text("snapshot")}
                </Button>
                {section !== "overview" && canWrite && (
                  <Button
                    size="sm"
                    onClick={() => create(section as RegisterKind)}
                  >
                    <Plus className="size-4" />
                    {text("new")}
                  </Button>
                )}
              </div>
            </header>
            {!canWrite && notice}
            {query.isLoading ? (
              <div
                role="status"
                className="standards-content-panel flex items-center gap-2"
              >
                <Loader2 className="size-4 animate-spin" />
                {text("loading")}
              </div>
            ) : query.error ? (
              <div role="alert" className="standards-content-panel">
                <p>{text("error")}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {query.error.message}
                </p>
                <Button
                  className="mt-4"
                  variant="outline"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  {text("retry")}
                </Button>
              </div>
            ) : (
              <>
                {section === "overview" && (
                  <>
                    <div
                      className={`register-overview-grid ${showIso ? "" : "register-overview-without-iso"}`}
                    >
                      {showIso && (
                        <button
                          className="register-overview-iso"
                          onClick={() => setSection("iso")}
                        >
                          <Layers3 className="size-6 text-indigo-600" />
                          <h3 className="mt-4 text-lg font-semibold">
                            {isoText("corporateIso")}
                          </h3>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {isoText("corporateIsoSummary")}
                          </p>
                          <strong className="mt-3 block text-3xl tabular-nums">
                            {isoStats.verified}
                            <span className="text-base font-normal text-muted-foreground">
                              {" "}
                              / {isoStats.applicable}
                            </span>
                          </strong>
                          <span className="mt-5 flex items-center gap-2 text-sm font-medium text-indigo-700 dark:text-indigo-200">
                            {text("openIso")}
                            <ArrowUpRight className="size-4" />
                          </span>
                        </button>
                      )}
                      <div className="register-overview-stats">
                        {(
                          [
                            ["pending", stats.open],
                            ["overdue", stats.overdue],
                            ["reviews", stats.reviewsDue],
                          ] as const
                        ).map(([key, count]) => (
                          <div key={key} className="standards-stat">
                            <div>
                              <p>{text(key)}</p>
                              <strong>{count}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <section className="standards-content-panel">
                      <h3 className="standards-section-title">
                        <CalendarClock className="size-4" />
                        {text("dates")}
                      </h3>
                      {!dated.length ? (
                        <p className="mt-4 text-sm leading-6 text-muted-foreground">
                          {text("noDates")}
                        </p>
                      ) : (
                        <ol className="register-dates">
                          {dated.slice(0, 12).map(event => (
                            <li key={`${event.record.id}-${event.label}`}>
                              <time
                                className={
                                  event.at < Date.now() ? "text-amber-700" : ""
                                }
                              >
                                {localDate(event.at, lang)}
                              </time>
                              <button
                                onClick={() => setSection(event.record.kind)}
                                className="text-left"
                              >
                                <strong>{event.record.title}</strong>
                                <span className="block text-xs text-muted-foreground">
                                  {isAllProjects &&
                                    `${registerProjects.find(p => p.id === event.record.projectId)?.code || event.record.projectId} · `}
                                  {text(event.label)} ·{" "}
                                  {event.record.responsible || "—"}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  </>
                )}
                {section === "radar" && (
                  <>
                    <div className="register-manual-note">
                      <ShieldCheck className="size-5 shrink-0 text-indigo-600" />
                      <p>{text("boundary")}</p>
                    </div>
                    <div className="standards-filter-bar">
                      <label className="text-xs font-medium">
                        {text("jurisdiction")}
                        <select
                          className="standards-select ml-2"
                          value={jurisdiction}
                          onChange={e => setJurisdiction(e.target.value)}
                        >
                          <option value="all">{text("all")}</option>
                          {["PT", "EU", "UK"].map(key => (
                            <option key={key}>{key}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-medium">
                        {text("topic")}
                        <select
                          className="standards-select ml-2"
                          value={topic}
                          onChange={e => setTopic(e.target.value)}
                        >
                          <option value="all">{text("all")}</option>
                          {Object.entries(regulatoryTopicText).map(
                            ([key, value]) => (
                              <option key={key} value={key}>
                                {value[lang]}
                              </option>
                            )
                          )}
                        </select>
                      </label>
                    </div>
                    <div className="register-dossiers">
                      {(query.data?.dossiers || [])
                        .filter(
                          d =>
                            (jurisdiction === "all" ||
                              d.jurisdiction === jurisdiction) &&
                            (topic === "all" || d.topic === topic)
                        )
                        .map(d => (
                          <article key={d.id} className="register-dossier">
                            <div className="flex flex-wrap gap-2">
                              <Badge variant="outline">{d.jurisdiction}</Badge>
                              <Badge
                                className={
                                  d.legalStatus === "proposal"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-indigo-50 text-indigo-700"
                                }
                              >
                                {regulatoryStatusText[d.legalStatus][lang]}
                              </Badge>
                              <Badge variant="secondary">
                                {regulatoryTopicText[d.topic][lang]}
                              </Badge>
                            </div>
                            <p className="mt-3 text-xs text-muted-foreground">
                              {d.authority}
                            </p>
                            <h3 className="mt-1 font-semibold leading-6">
                              {d.title[lang]}
                            </h3>
                            <p className="mt-3 text-sm leading-6 text-muted-foreground">
                              {d.summary[lang]}
                            </p>
                            <div className="register-applicability mt-4 rounded-xl p-3 text-xs leading-6">
                              <strong>{text("applicability")}</strong>
                              <p>{d.applicability[lang]}</p>
                            </div>
                            <p className="mt-4 text-xs leading-6">
                              <strong>{text("action")}: </strong>
                              {d.actionHints[lang]}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-1">
                              {showIso &&
                                d.linkedIsoIds.map(id => (
                                  <Badge variant="outline" key={id}>
                                    {workspace.catalog.find(s => s.id === id)
                                      ?.code || id}
                                  </Badge>
                                ))}
                            </div>
                            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                              {isSafeHttps(d.officialUrl) && (
                                <a
                                  className="standards-source-link text-xs"
                                  href={d.officialUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {text("official")}
                                  <ExternalLink className="size-3.5" />
                                </a>
                              )}
                              {canWrite && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => create("radar", d)}
                                >
                                  {text("assess")}
                                </Button>
                              )}
                            </div>
                          </article>
                        ))}
                    </div>
                    <h3 className="standards-section-title">
                      {text("assessments")}
                    </h3>
                  </>
                )}
                {section !== "overview" &&
                  (panelRecords.length ? (
                    <div className="space-y-3">
                      {panelRecords.map(renderRecord)}
                    </div>
                  ) : (
                    <section className="standards-empty">
                      <h3 className="font-semibold">{text("empty")}</h3>
                      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                        {text("emptyNote")}
                      </p>
                      {canWrite ? (
                        <Button
                          className="mt-5"
                          onClick={() => create(section as RegisterKind)}
                        >
                          <Plus className="size-4" />
                          {text("new")}
                        </Button>
                      ) : (
                        <p className="mt-4 text-xs text-muted-foreground">
                          {text(isAllProjects ? "selectProject" : "permission")}
                        </p>
                      )}
                    </section>
                  ))}
              </>
            )}
            <div className="flex flex-wrap gap-3 text-xs">
              {visiblePaths.includes(followPath) && (
                <Link
                  className="standards-source-link rounded-lg border bg-card px-3 py-2"
                  href={followPath}
                >
                  {text("existing")}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              )}
              {visiblePaths.includes("/calendario") && (
                <Link
                  className="standards-source-link rounded-lg border bg-card px-3 py-2"
                  href="/calendario"
                >
                  {text("calendar")}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              )}
              {visiblePaths.includes("/documentacao") && (
                <Link
                  className="standards-source-link rounded-lg border bg-card px-3 py-2"
                  href="/documentacao"
                >
                  {text("documents")}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              )}
            </div>
          </>
        )}
      </div>
      <Dialog
        open={!!draft}
        onOpenChange={open => {
          if (!open && !save.isPending) setDraft(null);
        }}
      >
        <DialogContent className="register-dialog">
          <DialogHeader>
            <DialogTitle>{text(draft?.id ? "edit" : "new")}</DialogTitle>
            <DialogDescription>{text("validation")}</DialogDescription>
          </DialogHeader>
          {draft && (
            <form
              onSubmit={event => {
                event.preventDefault();
                if (
                  !canWrite ||
                  draft.projectId !== projectId ||
                  !validRegisterDraft(draft, manual)
                ) {
                  setFormError(text("validation"));
                  return;
                }
                save.mutate({
                  ...draft,
                  capacityMw: draft.kind === "grid" ? draft.capacityMw : null,
                  capacityKind:
                    draft.kind === "grid" ? draft.capacityKind : "none",
                });
              }}
            >
              <fieldset
                disabled={!canWrite || save.isPending}
                className="register-form-grid"
              >
                <label className="col-span-2">
                  <span className="standards-field-label">{text("title")}</span>
                  <Input
                    required
                    value={draft.title}
                    onChange={e => patch("title", e.target.value)}
                  />
                </label>
                <label>
                  <span className="standards-field-label">
                    {text("status")}
                  </span>
                  <select
                    className="standards-select w-full"
                    value={draft.status}
                    onChange={e => {
                      patch(
                        "status",
                        e.target.value as RegisterInput["status"]
                      );
                      setManual(false);
                    }}
                  >
                    {REGISTER_STATUSES.map(key => (
                      <option key={key} value={key}>
                        {registerStatusText[key][lang]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="standards-field-label">
                    {text("jurisdiction")}
                  </span>
                  <select
                    className="standards-select w-full"
                    value={draft.jurisdiction}
                    onChange={e =>
                      patch(
                        "jurisdiction",
                        e.target.value as RegisterInput["jurisdiction"]
                      )
                    }
                  >
                    {["PT", "EU", "UK"].map(key => (
                      <option key={key}>{key}</option>
                    ))}
                  </select>
                </label>
                {(
                  [
                    "authority",
                    "legalReference",
                    "sourceUrl",
                    "responsible",
                  ] as const
                ).map(key => (
                  <label
                    key={key}
                    className={key === "sourceUrl" ? "col-span-2" : ""}
                  >
                    <span className="standards-field-label">{text(key)}</span>
                    <Input
                      type={key === "sourceUrl" ? "url" : "text"}
                      value={draft[key] || ""}
                      onChange={e => {
                        patch(key, e.target.value || null);
                        setManual(false);
                      }}
                    />
                  </label>
                ))}
                {(["dueAt", "nextReviewAt"] as const).map(key => (
                  <label key={key}>
                    <span className="standards-field-label">{text(key)}</span>
                    <Input
                      type="date"
                      value={dateInput(draft[key])}
                      onChange={e => patch(key, dateTimestamp(e.target.value))}
                    />
                  </label>
                ))}
                {draft.kind === "grid" && (
                  <>
                    <label>
                      <span className="standards-field-label">
                        {text("capacityKind")}
                      </span>
                      <select
                        className="standards-select w-full"
                        value={draft.capacityKind}
                        onChange={e => {
                          patch(
                            "capacityKind",
                            e.target.value as RegisterInput["capacityKind"]
                          );
                          patch("capacityMw", null);
                        }}
                      >
                        {(["none", "requested", "confirmed"] as const).map(
                          key => (
                            <option key={key} value={key}>
                              {text(
                                key === "confirmed" ? "confirmedCapacity" : key
                              )}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                    <label>
                      <span className="standards-field-label">
                        {text(
                          draft.capacityKind === "confirmed"
                            ? "confirmedCapacity"
                            : "requested"
                        )}
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="0.001"
                        disabled={draft.capacityKind === "none"}
                        value={draft.capacityMw ?? ""}
                        onChange={e =>
                          patch(
                            "capacityMw",
                            e.target.value === ""
                              ? null
                              : Number(e.target.value)
                          )
                        }
                      />
                    </label>
                  </>
                )}
                {(["decision", "notes"] as const).map(key => (
                  <label className="col-span-2" key={key}>
                    <span className="standards-field-label">{text(key)}</span>
                    <Textarea
                      rows={3}
                      value={draft[key] || ""}
                      onChange={e => {
                        patch(key, e.target.value || null);
                        setManual(false);
                      }}
                    />
                  </label>
                ))}
                {showIso && (
                  <div className="col-span-2">
                    <span className="standards-field-label">
                      {text("linkedIso")}
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {workspace.catalog.map(standard => (
                        <label
                          key={standard.id}
                          className="flex items-center gap-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={draft.linkedIsoIds.includes(standard.id)}
                            onChange={e =>
                              patch(
                                "linkedIsoIds",
                                e.target.checked
                                  ? [...draft.linkedIsoIds, standard.id]
                                  : draft.linkedIsoIds.filter(
                                      id => id !== standard.id
                                    )
                              )
                            }
                          />
                          {standard.code}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                {draft.status === "confirmed" && (
                  <label className="standards-check-row col-span-2">
                    <input
                      type="checkbox"
                      checked={manual}
                      onChange={e => setManual(e.target.checked)}
                    />
                    <span className="text-sm leading-6">{text("verify")}</span>
                  </label>
                )}
                {formError && (
                  <p className="standards-error col-span-2" role="alert">
                    {formError}
                  </p>
                )}
                <div className="col-span-2 flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDraft(null)}
                  >
                    {text("cancel")}
                  </Button>
                  <Button type="submit">
                    {save.isPending && (
                      <Loader2 className="size-4 animate-spin" />
                    )}
                    {text("save")}
                  </Button>
                </div>
              </fieldset>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FolderOpen,
  Layers3,
  Loader2,
  LockKeyhole,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
  StandardWorkspace,
} from "@shared/standards-types";
import { STANDARD_STATUSES } from "@shared/standards-types";
import {
  assessmentFor,
  isExcluded,
  readinessForStandard,
  requirementIsVerified,
} from "@shared/standards-progress";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  standardKindText,
  standardPhaseText,
  standardStatusText,
  standardsText,
  type StandardsLanguage,
} from "@/lib/standards-ui-text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AssessmentBadge,
  EmptyState,
  isSafeHttps,
  localDate,
  ReadinessBar,
  visualFor,
} from "@/components/standards/StandardsPrimitives";
import { StandardsReview } from "@/components/standards/StandardsReview";
import { StandardsDocuments } from "@/components/standards/StandardsDocuments";
import { StandardsRegister } from "@/components/standards/StandardsRegister";
import {
  standardsSnapshotCsv,
  StandardsPrintReport,
} from "@/components/standards/StandardsSnapshot";
import "@/components/standards/standards.css";

type CheckpointRow = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
};
type ReviewTarget = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  tab?: "review" | "analysis";
};
const priorityRank = { high: 0, medium: 1, low: 2 };

function RequirementList({
  rows,
  evidence,
  onOpen,
  closure = false,
}: {
  rows: CheckpointRow[];
  evidence: StandardEvidence[];
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement
  ) => void;
  closure?: boolean;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const filtered = rows.filter(({ standard, requirement, assessment }) => {
    const terms =
      `${standard.code} ${requirement.title[language]} ${requirement.overview[language]} ${assessment?.responsible || ""} ${assessment?.gap || ""}`.toLocaleLowerCase(
        language
      );
    return (
      terms.includes(search.toLocaleLowerCase(language)) &&
      (status === "all" || (assessment?.status || "not_started") === status) &&
      (priority === "all" || requirement.priority === priority)
    );
  });
  return (
    <div className="space-y-4">
      <div className="standards-filter-bar">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
          />
          <Input
            className="h-10 bg-background pl-10"
            aria-label={text("search")}
            placeholder={text("search")}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <label className="sr-only" htmlFor="standards-filter-status">
          {text("status")}
        </label>
        <select
          id="standards-filter-status"
          className="standards-select"
          value={status}
          onChange={e => setStatus(e.target.value)}
        >
          <option value="all">{text("allStatuses")}</option>
          {STANDARD_STATUSES.map(key => (
            <option key={key} value={key}>
              {standardStatusText[key][language]}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="standards-filter-priority">
          {text("priority")}
        </label>
        <select
          id="standards-filter-priority"
          className="standards-select"
          value={priority}
          onChange={e => setPriority(e.target.value)}
        >
          <option value="all">{text("allPriorities")}</option>
          {(["high", "medium", "low"] as const).map(key => (
            <option key={key} value={key}>
              {text(key)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-xs text-muted-foreground">
          {filtered.length} / {rows.length} {text("checkpoints")}
        </p>
        {(search || status !== "all" || priority !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              setSearch("");
              setStatus("all");
              setPriority("all");
            }}
          >
            <SlidersHorizontal className="size-3.5" />
            {text("clearFilters")}
          </Button>
        )}
      </div>
      {!filtered.length ? (
        <EmptyState
          title={text(
            rows.length ? "noResults" : closure ? "closureEmpty" : "noCatalog"
          )}
        />
      ) : (
        <div className="standards-requirement-list">
          {filtered.map(({ standard, requirement, assessment }) => (
            <button
              key={`${standard.id}-${requirement.id}`}
              className="standards-requirement-row"
              onClick={() => onOpen(standard, requirement)}
            >
              <div className="standards-check-icon">
                {requirementIsVerified(requirement, assessment, evidence) ? (
                  <CheckCircle2
                    aria-hidden
                    className="size-5 text-emerald-600 dark:text-emerald-400"
                  />
                ) : (
                  <FileCheck2 aria-hidden className="size-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="standards-kicker text-muted-foreground">
                    {closure
                      ? standard.code
                      : `${text("clause")} ${requirement.clause.split(/[—–]/)[0].trim()}`}
                  </span>
                  <span
                    className={`standards-priority standards-priority-${requirement.priority}`}
                  >
                    {text(requirement.priority)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {standardPhaseText[requirement.phase][language]}
                  </span>
                </div>
                <h3 className="text-sm font-semibold leading-6">
                  {requirement.title[language]}
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {closure
                    ? assessment?.gap || text("noGap")
                    : requirement.overview[language]}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {text("owner")}:{" "}
                    <span className="text-foreground">
                      {assessment?.responsible || text("unassigned")}
                    </span>
                  </span>
                  <span
                    className={
                      assessment?.dueAt &&
                      assessment.dueAt < Date.now() &&
                      !requirementIsVerified(
                        requirement,
                        assessment,
                        evidence
                      ) &&
                      !isExcluded(assessment)
                        ? "font-medium text-amber-700 dark:text-amber-300"
                        : ""
                    }
                  >
                    {text("due")}:{" "}
                    {assessment?.dueAt
                      ? localDate(assessment.dueAt, language)
                      : text("noDue")}
                  </span>
                  {closure && (
                    <span>
                      {text("latestReview")}:{" "}
                      {assessment?.reviewedAt
                        ? localDate(assessment.reviewedAt, language)
                        : text("notReviewed")}
                    </span>
                  )}
                </div>
              </div>
              <div className="standards-row-status">
                <AssessmentBadge
                  requirement={requirement}
                  assessment={assessment}
                  evidence={evidence}
                />
                <ChevronRight
                  aria-hidden
                  className="size-4 text-muted-foreground"
                />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StandardsCatalog({
  workspace,
  projectId,
  onSelect,
}: {
  workspace: StandardWorkspace;
  projectId: number;
  onSelect: (standard: StandardDefinition) => void;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const [search, setSearch] = useState("");
  const catalog = workspace.catalog.filter(standard =>
    `${standard.code} ${standard.title[language]} ${standard.domain[language]}`
      .toLocaleLowerCase(language)
      .includes(search.toLocaleLowerCase(language))
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {text("catalogHeading")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {text("catalogIntro")}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden
            className="absolute left-3 top-3 size-4 text-muted-foreground"
          />
          <Input
            className="h-10 bg-card pl-10"
            placeholder={text("searchStandards")}
            aria-label={text("searchStandards")}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>
      {!catalog.length ? (
        <EmptyState
          title={text(workspace.catalog.length ? "noStandards" : "noCatalog")}
        />
      ) : (
        <div className="standards-catalog-grid">
          {catalog.map(standard => {
            const { tone, Icon } = visualFor(standard);
            const ready = readinessForStandard(
              standard,
              workspace.assessments,
              workspace.evidence,
              projectId
            );
            return (
              <article
                key={standard.id}
                className={`standards-standard-card standards-tone-${tone}`}
              >
                <button
                  className="standards-standard-select"
                  onClick={() => onSelect(standard)}
                  aria-label={`${text("viewStandard")}: ${standard.code}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="standards-domain-icon">
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-4 text-muted-foreground"
                    />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">
                    {standard.code}
                  </h3>
                  <p className="standards-standard-title">
                    {standard.title[language]}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant="outline" className="standards-kind-badge">
                      {standardKindText[standard.kind][language]}
                    </Badge>
                  </div>
                  <p className="standards-edition">
                    <span className="mr-1">{text("edition")}:</span>
                    {standard.edition}
                  </p>
                  <div className="mt-auto pt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {ready.verified} / {ready.applicable}{" "}
                        {text("verified").toLocaleLowerCase(language)}
                      </span>
                      <strong className="text-lg font-semibold tabular-nums">
                        {ready.percent}%
                      </strong>
                    </div>
                    <ReadinessBar
                      percent={ready.percent}
                      label={`${text("readiness")}: ${standard.code}`}
                    />
                    <div className="mt-2.5 flex justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {ready.open} {text("open")}
                      </span>
                      <span>
                        {ready.total} {text("checkpoints")}
                      </span>
                    </div>
                  </div>
                </button>
                {standard.sources[0] &&
                  isSafeHttps(standard.sources[0].url) && (
                    <a
                      className="standards-card-source"
                      href={standard.sources[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>{text("officialSources")}</span>
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                  )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StandardDetail({
  workspace,
  projectId,
  standard,
  onSelect,
  onBack,
  onOpen,
}: {
  workspace: StandardWorkspace;
  projectId: number;
  standard: StandardDefinition;
  onSelect: (standard: StandardDefinition) => void;
  onBack: () => void;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement
  ) => void;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const ready = readinessForStandard(
    standard,
    workspace.assessments,
    workspace.evidence,
    projectId
  );
  const { tone, Icon } = visualFor(standard);
  const rows = standard.requirements.map(requirement => ({
    standard,
    requirement,
    assessment: assessmentFor(
      workspace.assessments,
      projectId,
      standard.id,
      requirement.id
    ),
  }));
  return (
    <div className="space-y-4">
      <Button variant="ghost" onClick={onBack} className="px-0">
        <ArrowLeft className="size-4" />
        {text("backCatalog")}
      </Button>
      <div className="standards-detail-layout">
        <aside
          className="standards-standard-nav"
          aria-label={text("standards")}
        >
          <p className="standards-kicker px-4 pb-3 text-muted-foreground">
            {text("standards")}
          </p>
          {workspace.catalog.map(item => {
            const itemReady = readinessForStandard(
              item,
              workspace.assessments,
              workspace.evidence,
              projectId
            );
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item)}
                aria-current={item.id === standard.id ? "page" : undefined}
                className={item.id === standard.id ? "is-active" : ""}
              >
                <span className="text-xs font-semibold">{item.code}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {itemReady.percent}%
                </span>
              </button>
            );
          })}
        </aside>
        <div className="min-w-0 space-y-5">
          <section
            className={`standards-detail-overview standards-tone-${tone}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <div className="flex items-center gap-3">
                  <span className="standards-domain-icon">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <h2 className="text-2xl font-semibold tracking-tight">
                    {standard.code}
                  </h2>
                  <Badge variant="outline" className="standards-kind-badge">
                    {standardKindText[standard.kind][language]}
                  </Badge>
                </div>
                <p className="mt-3 text-base font-medium leading-7">
                  {standard.title[language]}
                </p>
                <p className="mt-2 text-xs leading-6 text-muted-foreground">
                  {text("edition")}: {standard.edition}
                </p>
              </div>
              <div className="standards-detail-percent">
                <span className="text-4xl font-semibold tracking-tight tabular-nums">
                  {ready.percent}
                  <span className="text-xl">%</span>
                </span>
                <p className="mt-1 text-xs text-muted-foreground">
                  {text("readiness")}
                </p>
              </div>
            </div>
            <div className="mt-5">
              <ReadinessBar percent={ready.percent} label={text("readiness")} />
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span>
                  {ready.verified} / {ready.applicable} {text("applicable")}
                </span>
                <span>
                  {ready.open} {text("open")}
                </span>
                <span>
                  {ready.excluded} {text("excluded")}
                </span>
                {ready.applicable === 0 && <span>{text("noApplicable")}</span>}
              </div>
            </div>
          </section>
          <Tabs defaultValue="requirements" key={standard.id}>
            <TabsList>
              <TabsTrigger value="requirements">
                {text("requirements")}
                <Badge variant="secondary" className="ml-2">
                  {standard.requirements.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="overview">{text("overview")}</TabsTrigger>
              <TabsTrigger value="sources">
                {text("officialSources")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="requirements" className="mt-5">
              <RequirementList
                key={standard.id}
                rows={rows}
                evidence={workspace.evidence}
                onOpen={onOpen}
              />
            </TabsContent>
            <TabsContent value="overview" className="mt-5 space-y-5">
              <section className="standards-content-panel">
                <h3 className="standards-section-title">{text("overview")}</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                  {standard.summary[language]}
                </p>
              </section>
              <section className="standards-content-panel">
                <h3 className="standards-section-title">{text("scope")}</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                  {standard.scopeNote[language]}
                </p>
              </section>
            </TabsContent>
            <TabsContent value="sources" className="mt-5">
              <div className="standards-content-panel">
                <h3 className="standards-section-title">
                  {text("officialSources")}
                </h3>
                <div className="mt-4 space-y-3">
                  {standard.sources.map(source => (
                    <div key={source.url} className="rounded-xl border p-4">
                      {isSafeHttps(source.url) ? (
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="standards-source-link text-sm font-medium"
                        >
                          <span>{source.title}</span>
                          <ExternalLink
                            aria-hidden
                            className="size-4 shrink-0"
                          />
                        </a>
                      ) : (
                        <p className="text-sm">{source.title}</p>
                      )}
                      <p className="mt-2 break-all text-xs text-muted-foreground">
                        {source.url}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function PortfolioMatrix({ workspace }: { workspace: StandardWorkspace }) {
  const { language } = useLanguage();
  const text = standardsText(language);
  return (
    <section className="standards-content-panel p-0">
      <header className="p-6">
        <h2 className="text-xl font-semibold">{text("portfolioTitle")}</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-muted-foreground">
          {text("portfolioNote")}
        </p>
      </header>
      {!workspace.projects.length ? (
        <EmptyState title={text("portfolioEmpty")} />
      ) : (
        <div className="standards-matrix-scroll">
          <table className="standards-matrix">
            <caption className="sr-only">{text("portfolioTitle")}</caption>
            <thead>
              <tr>
                <th className="standards-matrix-project">{text("project")}</th>
                {workspace.catalog.map(standard => (
                  <th key={standard.id}>
                    <span>{standard.code}</span>
                    <span className="mt-1 block text-[10px] font-normal text-muted-foreground">
                      {standardKindText[standard.kind][language]}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {workspace.projects.map(project => {
                const evidence = workspace.evidence.filter(
                  item => item.projectId === project.id
                );
                const assessments = workspace.assessments.filter(
                  item => item.projectId === project.id
                );
                return (
                  <tr key={project.id}>
                    <th scope="row" className="standards-matrix-project">
                      <span className="block font-semibold">
                        {project.code}
                      </span>
                      <span className="mt-1 block max-w-52 text-xs font-normal text-muted-foreground">
                        {project.name}
                      </span>
                    </th>
                    {workspace.catalog.map(standard => {
                      const ready = readinessForStandard(
                        standard,
                        assessments,
                        evidence,
                        project.id
                      );
                      return (
                        <td key={standard.id}>
                          <strong
                            className={`text-xl tabular-nums ${ready.percent === 100 ? "text-emerald-700 dark:text-emerald-300" : ""}`}
                          >
                            {ready.percent}%
                          </strong>
                          <ReadinessBar
                            percent={ready.percent}
                            label={`${project.code} · ${standard.code} · ${text("readiness")}`}
                          />
                          <p className="mt-2 text-xs text-muted-foreground">
                            {ready.verified} / {ready.applicable}
                          </p>
                          {ready.overdue > 0 && (
                            <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
                              {ready.overdue} {text("overdue")}
                            </p>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <footer className="border-t p-5 text-xs leading-6 text-muted-foreground">
        {text("boundary")}
      </footer>
    </section>
  );
}

function StandardsWorkspace({
  projectId,
  isAllProjects,
  context,
}: {
  projectId?: number;
  isAllProjects: boolean;
  context: string;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const image = useBrandImage("certificacoes");
  const input = useMemo(
    () => (isAllProjects ? {} : { projectId }),
    [isAllProjects, projectId]
  );
  const query = trpc.standards.workspace.useQuery(input, {
    enabled: isAllProjects || !!projectId,
    staleTime: 30000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const workspace: StandardWorkspace | undefined = query.data;
  const [tab, setTab] = useState("standards");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const canWrite = !!workspace?.canWrite && !!projectId && !isAllProjects;
  const selected = workspace?.catalog.find(
    standard => standard.id === selectedId
  );
  const projects =
    workspace?.projects.filter(
      project => isAllProjects || project.id === projectId
    ) || [];
  const stats = useMemo(() => {
    const total = {
      verified: 0,
      applicable: 0,
      missingEvidence: 0,
      overdue: 0,
    };
    if (!workspace) return total;
    for (const project of projects)
      for (const standard of workspace.catalog) {
        const ready = readinessForStandard(
          standard,
          workspace.assessments,
          workspace.evidence.filter(item => item.projectId === project.id),
          project.id
        );
        total.verified += ready.verified;
        total.applicable += ready.applicable;
        total.missingEvidence += ready.missingEvidence;
        total.overdue += ready.overdue;
      }
    return total;
  }, [workspace, projectId, isAllProjects]);
  const rows =
    workspace?.catalog.flatMap(standard =>
      standard.requirements.map(requirement => ({
        standard,
        requirement,
        assessment: assessmentFor(
          workspace.assessments,
          projectId || 0,
          standard.id,
          requirement.id
        ),
      }))
    ) || [];
  const openRows = rows
    .filter(
      ({ requirement, assessment }) =>
        !isExcluded(assessment) &&
        !requirementIsVerified(
          requirement,
          assessment,
          workspace?.evidence || []
        )
    )
    .sort((a, b) => {
      const now = Date.now();
      const aOver = !!a.assessment?.dueAt && a.assessment.dueAt < now;
      const bOver = !!b.assessment?.dueAt && b.assessment.dueAt < now;
      return (
        Number(bOver) - Number(aOver) ||
        priorityRank[a.requirement.priority] -
          priorityRank[b.requirement.priority] ||
        (a.assessment?.dueAt || Infinity) - (b.assessment?.dueAt || Infinity)
      );
    });
  function onOpen(
    standard: StandardDefinition,
    requirement: StandardRequirement,
    initialTab?: "review" | "analysis"
  ) {
    if (!projectId || isAllProjects) return;
    setReviewTarget({ standard, requirement, tab: initialTab });
  }
  async function refresh() {
    const result = await query.refetch();
    if (result.error) throw result.error;
    return result;
  }
  function exportCsv() {
    if (!workspace) return;
    const csv = standardsSnapshotCsv(
      workspace,
      isAllProjects ? undefined : projectId,
      language === "en" ? "en" : "pt"
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `STAND-standards-${projectId || "portfolio"}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(text("snapshotSaved"));
  }
  return (
    <div className="standards-root stand-page-enter">
      <div className="standards-screen space-y-6">
        <StandPageHeader
          eyebrow={text("eyebrow")}
          title={text("title")}
          description={text("description")}
          context={context}
          tone="governance"
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
          actions={
            <>
              <Button
                variant="outline"
                className="bg-card/90"
                onClick={exportCsv}
                disabled={!workspace || query.isLoading || !!query.error}
              >
                <Download className="size-4" />
                {text("snapshot")}
              </Button>
              <Button
                variant="outline"
                className="bg-card/90"
                onClick={() => window.print()}
                disabled={!workspace || query.isLoading || !!query.error}
              >
                <Printer className="size-4" />
                {text("print")}
              </Button>
            </>
          }
        />
        {!projectId && !isAllProjects ? (
          <EmptyState title={text("selectProject")} />
        ) : query.isLoading ? (
          <div role="status" aria-label={text("loading")} className="space-y-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {text("loading")}
            </div>
            <div className="standards-stat-grid">
              {[0, 1, 2, 3].map(index => (
                <div
                  key={index}
                  className="h-28 animate-pulse rounded-2xl border bg-muted/40"
                />
              ))}
            </div>
            <div className="standards-catalog-grid">
              {Array.from({ length: 15 }, (_, index) => (
                <div
                  key={index}
                  className="h-64 animate-pulse rounded-2xl border bg-muted/30"
                />
              ))}
            </div>
          </div>
        ) : query.error ? (
          <div role="alert" className="standards-content-panel">
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden
                className="size-5 shrink-0 text-destructive"
              />
              <div>
                <h2 className="font-semibold">{text("error")}</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {query.error.message}
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  {query.isFetching && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  {text("retry")}
                </Button>
              </div>
            </div>
          </div>
        ) : workspace ? (
          <>
            <div className="standards-stat-grid">
              <div className="standards-stat">
                <span className="standards-stat-icon standards-stat-blue">
                  <Layers3 className="size-5" />
                </span>
                <div>
                  <p>{text("catalogCount")}</p>
                  <strong>{workspace.catalog.length}</strong>
                </div>
                <span className="standards-stat-foot">ISO</span>
              </div>
              <div className="standards-stat">
                <span className="standards-stat-icon standards-stat-teal">
                  <CheckCircle2 className="size-5" />
                </span>
                <div>
                  <p>{text("verified")}</p>
                  <strong>
                    {stats.verified}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                      / {stats.applicable}
                    </span>
                  </strong>
                </div>
              </div>
              <div className="standards-stat">
                <span className="standards-stat-icon standards-stat-slate">
                  <FolderOpen className="size-5" />
                </span>
                <div>
                  <p>{text("missing")}</p>
                  <strong>{stats.missingEvidence}</strong>
                </div>
              </div>
              <div className="standards-stat">
                <span className="standards-stat-icon standards-stat-amber">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <p>{text("overdue")}</p>
                  <strong>{stats.overdue}</strong>
                </div>
              </div>
            </div>
            <div className="standards-boundary">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong>{text("shortBoundary")}</strong>
                <span className="ml-2">{text("boundary")}</span>
              </p>
            </div>
            {!canWrite && (
              <div className="flex items-start gap-2 text-xs leading-6 text-muted-foreground">
                <LockKeyhole aria-hidden className="mt-1 size-3.5 shrink-0" />
                <p>
                  <strong className="font-medium text-foreground">
                    {text("readOnly")}
                  </strong>{" "}
                  · {text(isAllProjects ? "portfolioNote" : "readOnlyNote")}
                </p>
              </div>
            )}
            <StandardsRegister
              projectId={projectId}
              isAllProjects={isAllProjects}
              workspace={workspace}
              isoStats={stats}
            >
              {isAllProjects ? (
                <PortfolioMatrix workspace={workspace} />
              ) : projectId ? (
                <Tabs
                  value={tab}
                  onValueChange={setTab}
                  className="standards-main-tabs"
                >
                  <TabsList className="standards-top-tabs">
                    <TabsTrigger value="standards">
                      <Layers3 className="mr-2 size-4" />
                      {text("standards")}
                      <span className="standards-tab-count">
                        {workspace.catalog.length}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="documents">
                      <FolderOpen className="mr-2 size-4" />
                      {text("documents")}
                      <span className="standards-tab-count">
                        {
                          workspace.evidence.filter(
                            item => item.projectId === projectId
                          ).length
                        }
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="closure">
                      <ClipboardList className="mr-2 size-4" />
                      {text("closure")}
                      <span className="standards-tab-count">
                        {openRows.length}
                      </span>
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="standards" className="mt-6">
                    {selected ? (
                      <StandardDetail
                        workspace={workspace}
                        projectId={projectId}
                        standard={selected}
                        onSelect={standard => setSelectedId(standard.id)}
                        onBack={() => setSelectedId(null)}
                        onOpen={onOpen}
                      />
                    ) : (
                      <StandardsCatalog
                        workspace={workspace}
                        projectId={projectId}
                        onSelect={standard => setSelectedId(standard.id)}
                      />
                    )}
                  </TabsContent>
                  <TabsContent value="documents" className="mt-6">
                    <StandardsDocuments
                      projectId={projectId}
                      catalog={workspace.catalog}
                      evidence={workspace.evidence}
                      canWrite={canWrite}
                      onSaved={refresh}
                      onRequirement={onOpen}
                    />
                  </TabsContent>
                  <TabsContent value="closure" className="mt-6 space-y-5">
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight">
                        {text("closure")}
                      </h2>
                      <p className="mt-2 max-w-4xl text-sm leading-6 text-muted-foreground">
                        {text("closureIntro")}
                      </p>
                    </div>
                    <RequirementList
                      rows={openRows}
                      evidence={workspace.evidence}
                      onOpen={onOpen}
                      closure
                    />
                  </TabsContent>
                </Tabs>
              ) : null}
            </StandardsRegister>
          </>
        ) : (
          <EmptyState title={text("error")} />
        )}
        {reviewTarget && workspace && projectId && !isAllProjects && (
          <StandardsReview
            key={`${projectId}-${reviewTarget.standard.id}-${reviewTarget.requirement.id}`}
            projectId={projectId}
            standard={reviewTarget.standard}
            requirement={reviewTarget.requirement}
            assessment={assessmentFor(
              workspace.assessments,
              projectId,
              reviewTarget.standard.id,
              reviewTarget.requirement.id
            )}
            evidence={workspace.evidence}
            canWrite={canWrite}
            onClose={() => setReviewTarget(null)}
            onSaved={refresh}
            initialTab={reviewTarget.tab}
          />
        )}
      </div>
      {workspace && !query.error && (
        <StandardsPrintReport
          workspace={workspace}
          projectId={isAllProjects ? undefined : projectId}
          language={language as StandardsLanguage}
        />
      )}
    </div>
  );
}

export default function Standards() {
  const { activeProject, isAllProjects, loading } = useProject();
  const { language } = useLanguage();
  const text = standardsText(language);
  // Keyed scope unmounts the old draft/dialog/analysis immediately on project changes.
  // This also prevents asynchronous mutation results from becoming a draft for another project.
  return (
    <AppLayout>
      {loading ? (
        <div
          className="flex items-center gap-2 p-8 text-sm text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-4 animate-spin" />
          {text("loading")}
        </div>
      ) : (
        <StandardsWorkspace
          key={isAllProjects ? "portfolio" : activeProject?.id || "no-project"}
          projectId={isAllProjects ? undefined : activeProject?.id}
          isAllProjects={isAllProjects}
          context={
            isAllProjects
              ? text("portfolio")
              : activeProject
                ? `${activeProject.code} · ${activeProject.name}`
                : ""
          }
        />
      )}
    </AppLayout>
  );
}

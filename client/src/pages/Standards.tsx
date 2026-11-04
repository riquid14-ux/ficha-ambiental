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
  Link2,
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
import {
  latestStandardReview,
  nextStandardAction,
  standardStepRows,
} from "@shared/standards-steps";
import { useAuth } from "@/_core/hooks/useAuth";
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
import { StandardsPlan } from "@/components/standards/StandardsPlan";
import { StandardsRoadmap } from "@/components/standards/StandardsRoadmap";
import { StandardsTraining } from "@/components/standards/StandardsTraining";
import { StandardsConnections } from "@/components/standards/StandardsConnections";
import { StandardsSteps } from "@/components/standards/StandardsSteps";
import {
  standardPlanLabel,
  standardsWorkflowText,
} from "@/lib/standards-workflow-text";
import {
  standardsSnapshotCsv,
  StandardsPrintReport,
} from "@/components/standards/StandardsSnapshot";
import "@/components/standards/standards.css";
import "@/components/standards/standards-workflow.css";

type CheckpointRow = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
};
type ReviewTarget = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  tab?: "review" | "analysis" | "connections";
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
  projectId: number | null;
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
                    {workspace.plans?.find(
                      plan => plan.standardId === standard.id
                    )?.selected && (
                      <Badge variant="secondary">
                        {language === "en"
                          ? "Selected programme"
                          : "Programa selecionado"}
                      </Badge>
                    )}
                    {workspace.plans?.find(
                      plan => plan.standardId === standard.id
                    )?.mandatory && (
                      <Badge className="bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                        {language === "en"
                          ? "Internally mandatory"
                          : "Obrigatória internamente"}
                      </Badge>
                    )}
                  </div>
                  <span className="standards-catalog-goal">
                    {standardsWorkflowText(language)("goal")}:{" "}
                    {standardPlanLabel(
                      workspace.plans?.find(
                        plan => plan.standardId === standard.id
                      ),
                      language
                    )}
                  </span>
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
                  <span className="mt-4 flex items-center justify-between gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                    {text("continue")}
                    <ChevronRight aria-hidden className="size-4" />
                  </span>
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
  onSaved,
}: {
  workspace: StandardWorkspace;
  projectId: number | null;
  standard: StandardDefinition;
  onSelect: (standard: StandardDefinition) => void;
  onBack: () => void;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement
  ) => void;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const flow = standardsWorkflowText(language);
  const ready = readinessForStandard(
    standard,
    workspace.assessments,
    workspace.evidence,
    projectId
  );
  const { tone, Icon } = visualFor(standard);
  const rows = standardStepRows(
    standard,
    workspace.assessments,
    workspace.evidence
  );
  const latest = latestStandardReview(rows);
  const next = nextStandardAction(rows);
  const reviewed = rows.filter(row => row.reviewed).length;
  const notReviewed = rows.filter(row => !row.reviewed && !row.excluded).length;
  return (
    <div className="std-workflow">
      <div className="std-workflow-toolbar">
        <Button variant="ghost" onClick={onBack} className="px-0">
          <ArrowLeft aria-hidden className="size-4" />
          {text("backCatalog")}
        </Button>
        <label className="std-workflow-switch">
          <span className="text-muted-foreground">
            {flow("changeStandard")}
          </span>
          <select
            className="standards-select"
            value={standard.id}
            onChange={event => {
              const item = workspace.catalog.find(
                item => item.id === event.target.value
              );
              if (item) onSelect(item);
            }}
          >
            {workspace.catalog.map(item => (
              <option value={item.id} key={item.id}>
                {item.code}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className={`std-workflow-overview standards-tone-${tone}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-3">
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
            <p className="mt-2 text-muted-foreground">
              {text("edition")}: {standard.edition}
            </p>
          </div>
          <div className="text-right">
            <strong className="text-3xl font-semibold tabular-nums">
              {ready.percent}%
            </strong>
            <p className="text-muted-foreground">{text("readiness")}</p>
          </div>
        </div>
        <div className="std-workflow-progress">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">{flow("reviewProgress")}</span>
            <span className="text-muted-foreground">
              {flow("reviewedCount", { count: reviewed, total: rows.length })}
            </span>
          </div>
          <ReadinessBar percent={ready.percent} label={text("readiness")} />
        </div>
        <div className="std-workflow-counters">
          <div className="std-workflow-counter">
            <p>{text("verified")}</p>
            <strong>
              {ready.verified} / {ready.applicable}
            </strong>
            <span>{flow("verifiedHint")}</span>
          </div>
          <div className="std-workflow-counter">
            <p>{flow("needsAttention")}</p>
            <strong>{ready.open}</strong>
            <span>
              {ready.overdue} {text("overdue").toLocaleLowerCase(language)} ·{" "}
              {ready.missingEvidence}{" "}
              {text("missing").toLocaleLowerCase(language)}
            </span>
          </div>
          <div className="std-workflow-counter">
            <p>{flow("notReviewed")}</p>
            <strong>{notReviewed}</strong>
            <span>
              {ready.excluded} {text("excluded")}
            </span>
          </div>
        </div>
        <p className="mt-4 text-muted-foreground">
          {flow("assessmentBoundary")}
        </p>
      </section>
      <StandardsPlan
        key={`plan-${standard.id}`}
        standardId={standard.id}
        plan={workspace.plans?.find(plan => plan.standardId === standard.id)}
        canPlan={workspace.canRead !== false && workspace.canPlan === true}
        onSaved={onSaved}
      />
      <StandardsRoadmap
        workspace={workspace}
        standardId={standard.id}
        onOpen={onOpen}
        onSelect={onSelect}
      />
      <section className="std-workflow-review">
        <article>
          <h3 className="font-semibold">{flow("latestAssessment")}</h3>
          {latest ? (
            <>
              <p className="mt-2 font-medium">
                {latest.requirement.title[language]}
              </p>
              <p className="mt-1 text-muted-foreground">
                {text("latestReview")}:{" "}
                {localDate(latest.assessment?.reviewedAt, language, true)} ·{" "}
                {text("reviewBy")}: #{latest.assessment?.reviewedBy}
              </p>
              <div className="mt-2">
                <AssessmentBadge
                  requirement={latest.requirement}
                  assessment={latest.assessment}
                  evidence={workspace.evidence}
                />
              </div>
              <blockquote aria-label={flow("reviewConclusion")}>
                {latest.assessment?.notes || flow("noConclusion")}
              </blockquote>
              <Button
                variant="ghost"
                className="mt-2 px-0"
                onClick={() => onOpen(standard, latest.requirement)}
              >
                {flow("openRequirement")}
              </Button>
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">{flow("noAssessment")}</p>
          )}
        </article>
        <article>
          <h3 className="font-semibold">{flow("nextAction")}</h3>
          {next ? (
            <>
              <p className="mt-2 font-medium">
                {next.requirement.title[language]}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                {next.assessment?.gap || flow("reviewNext")}
              </p>
              <p className="mt-2 text-muted-foreground">
                {text("owner")}:{" "}
                {next.assessment?.responsible || text("unassigned")} ·{" "}
                {text("due")}:{" "}
                {next.assessment?.dueAt
                  ? localDate(next.assessment.dueAt, language)
                  : text("noDue")}
              </p>
              <Button
                variant="outline"
                className="mt-3"
                onClick={() => onOpen(standard, next.requirement)}
              >
                {flow("openRequirement")}
              </Button>
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">
              {flow(ready.applicable ? "allVerified" : "noApplicable")}
            </p>
          )}
        </article>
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
          <TabsTrigger value="connections">
            {language === "en" ? "ISO connections" : "Conexões ISO"}
          </TabsTrigger>
          <TabsTrigger value="sources">{text("officialSources")}</TabsTrigger>
        </TabsList>
        <TabsContent value="requirements" className="mt-5">
          <StandardsSteps
            key={standard.id}
            standard={standard}
            rows={rows}
            evidence={workspace.evidence}
            onOpen={onOpen}
          />
        </TabsContent>
        <TabsContent value="connections" className="mt-5">
          <StandardsConnections
            key={standard.id}
            workspace={workspace}
            standardId={standard.id}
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
                      <ExternalLink aria-hidden className="size-4 shrink-0" />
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
  );
}

const emptyRegisterWorkspace: StandardWorkspace = {
  catalog: [],
  projects: [],
  assessments: [],
  evidence: [],
  scope: "corporate",
  canRead: false,
  canWrite: false,
};

/** Project licences remain independent: this component makes no ISO requests. */
function ProjectStandardsWorkspace({
  projectId,
  context,
}: {
  projectId?: number;
  context: string;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const image = useBrandImage("certificacoes");
  return (
    <div className="standards-root stand-page-enter">
      <div className="standards-screen space-y-6">
        <StandPageHeader
          eyebrow={text("eyebrow")}
          title={text("title")}
          description={text("projectDescription")}
          context={context}
          tone="governance"
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
        />
        {projectId === undefined ? (
          <EmptyState title={text("selectProject")} />
        ) : (
          <StandardsRegister
            projectId={projectId}
            isAllProjects={false}
            workspace={emptyRegisterWorkspace}
            isoStats={{ verified: 0, applicable: 0 }}
          >
            {null}
          </StandardsRegister>
        )}
      </div>
    </div>
  );
}

function CorporateStandardsWorkspace() {
  const { language } = useLanguage();
  const text = standardsText(language);
  const image = useBrandImage("certificacoes");
  const { user } = useAuth();
  const authorised = user?.role === "admin" || user?.role === "dono_obra";
  const query = trpc.standards.workspace.useQuery(
    {},
    {
      enabled: authorised,
      staleTime: 30000,
      refetchOnWindowFocus: true,
      retry: 1,
    }
  );
  const workspace: StandardWorkspace | undefined = query.data;
  const canRead =
    authorised && !!workspace && workspace.canRead !== false && !query.error;
  const canWrite = canRead && !!workspace?.canWrite;
  const [tab, setTab] = useState("standards");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const selected = canRead
    ? workspace?.catalog.find(standard => standard.id === selectedId)
    : undefined;
  const stats = useMemo(() => {
    const total = {
      verified: 0,
      applicable: 0,
      missingEvidence: 0,
      overdue: 0,
    };
    if (!canRead || !workspace) return total;
    // Corporate checkpoints count once, never once per building.
    for (const standard of workspace.catalog) {
      if (
        !workspace.plans?.some(
          plan => plan.standardId === standard.id && plan.selected
        )
      )
        continue;
      const ready = readinessForStandard(
        standard,
        workspace.assessments,
        workspace.evidence,
        null
      );
      total.verified += ready.verified;
      total.applicable += ready.applicable;
      total.missingEvidence += ready.missingEvidence;
      total.overdue += ready.overdue;
    }
    return total;
  }, [workspace, canRead]);
  const rows =
    canRead && workspace
      ? workspace.catalog.flatMap(standard =>
          standard.requirements.map(requirement => ({
            standard,
            requirement,
            assessment: assessmentFor(
              workspace.assessments,
              null,
              standard.id,
              requirement.id
            ),
          }))
        )
      : [];
  const openRows = rows
    .filter(({ standard }) =>
      workspace?.plans?.some(
        plan => plan.standardId === standard.id && plan.selected
      )
    )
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
    initialTab?: "review" | "analysis" | "connections"
  ) {
    if (!canRead) return;
    setReviewTarget({ standard, requirement, tab: initialTab });
  }
  async function refresh() {
    const result = await query.refetch();
    if (result.error) throw result.error;
    return result;
  }
  function exportCsv() {
    if (!workspace || !canRead) return;
    const csv = standardsSnapshotCsv(
      workspace,
      null,
      language === "en" ? "en" : "pt"
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `STAND-standards-corporate-${new Date().toISOString().slice(0, 10)}.csv`;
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
          context={text("corporateScope")}
          tone="governance"
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
          actions={
            canRead ? (
              <>
                <Button
                  variant="outline"
                  className="bg-card/90"
                  onClick={exportCsv}
                  disabled={query.isLoading}
                >
                  <Download className="size-4" />
                  {text("snapshot")}
                </Button>
                <Button
                  variant="outline"
                  className="bg-card/90"
                  onClick={() => window.print()}
                  disabled={query.isLoading}
                >
                  <Printer className="size-4" />
                  {text("print")}
                </Button>
              </>
            ) : undefined
          }
        />
        {authorised && query.isLoading ? (
          <div
            role="status"
            aria-label={text("loading")}
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            {text("loading")}
          </div>
        ) : authorised && query.error ? (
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
        ) : !authorised || workspace?.canRead === false ? (
          <div
            role="note"
            className="standards-content-panel flex items-start gap-3"
          >
            <LockKeyhole
              aria-hidden
              className="mt-1 size-5 shrink-0 text-muted-foreground"
            />
            <div>
              <h2 className="font-semibold">{text("corporateAccessTitle")}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {text("corporateAccessNotice")}
              </p>
            </div>
          </div>
        ) : null}
        {canRead && workspace && (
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
                    {stats.applicable > 0 ? (
                      <>
                        {stats.verified}
                        <span className="ml-2 text-sm font-normal text-muted-foreground">
                          / {stats.applicable}
                        </span>
                      </>
                    ) : (
                      "—"
                    )}
                  </strong>
                  {stats.applicable === 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {language === "en"
                        ? "Choose standards in Audit preparation"
                        : "Escolha as normas em Preparação de auditoria"}
                    </p>
                  )}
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
                  · {text("readOnlyNote")}
                </p>
              </div>
            )}
          </>
        )}
        <StandardsRegister
          key={canRead ? "corporate-readable" : "corporate-register"}
          isAllProjects
          workspace={canRead && workspace ? workspace : emptyRegisterWorkspace}
          isoStats={stats}
        >
          {canRead && workspace ? (
            <Tabs
              value={tab}
              onValueChange={setTab}
              className="standards-main-tabs"
            >
              <TabsList className="standards-top-tabs">
                <TabsTrigger value="roadmap">
                  {language === "en"
                    ? "Audit preparation"
                    : "Preparação de auditoria"}
                </TabsTrigger>
                <TabsTrigger value="standards">
                  <Layers3 className="mr-2 size-4" />
                  {text("standards")}
                  <span className="standards-tab-count">
                    {workspace.catalog.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="connections">
                  <Link2 className="mr-2 size-4" />
                  {language === "en" ? "ISO connections" : "Conexões ISO"}
                </TabsTrigger>
                <TabsTrigger value="documents">
                  <FolderOpen className="mr-2 size-4" />
                  {text("documents")}
                  <span className="standards-tab-count">
                    {workspace.evidence.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="closure">
                  <ClipboardList className="mr-2 size-4" />
                  {text("closure")}
                  <span className="standards-tab-count">{openRows.length}</span>
                </TabsTrigger>
                <TabsTrigger value="training">
                  {language === "en" ? "Training" : "Formação"}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="roadmap" className="mt-6">
                <StandardsRoadmap
                  workspace={workspace}
                  onOpen={onOpen}
                  onSelect={standard => {
                    setSelectedId(standard.id);
                    setTab("standards");
                  }}
                />
              </TabsContent>
              <TabsContent value="training" className="mt-6">
                <StandardsTraining />
              </TabsContent>
              <TabsContent value="connections" className="mt-6">
                <StandardsConnections workspace={workspace} onOpen={onOpen} />
              </TabsContent>
              <TabsContent value="standards" className="mt-6">
                {selected ? (
                  <StandardDetail
                    key={selected.id}
                    workspace={workspace}
                    projectId={null}
                    standard={selected}
                    onSelect={standard => setSelectedId(standard.id)}
                    onBack={() => setSelectedId(null)}
                    onOpen={onOpen}
                    onSaved={refresh}
                  />
                ) : (
                  <StandardsCatalog
                    workspace={workspace}
                    projectId={null}
                    onSelect={standard => setSelectedId(standard.id)}
                  />
                )}
              </TabsContent>
              <TabsContent value="documents" className="mt-6">
                <StandardsDocuments
                  projectId={null}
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
                    {language === "en"
                      ? "Open requirements for the selected ISO programmes. Set owners and deadlines before the audit; choosing a target never completes a requirement."
                      : "Requisitos em aberto das ISO escolhidas para o programa. Defina responsáveis e prazos antes da auditoria; escolher uma meta nunca conclui um requisito."}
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
        {reviewTarget && canRead && workspace && (
          <StandardsReview
            key={`corporate-${reviewTarget.standard.id}-${reviewTarget.requirement.id}`}
            projectId={null}
            standard={reviewTarget.standard}
            requirement={reviewTarget.requirement}
            assessment={assessmentFor(
              workspace.assessments,
              null,
              reviewTarget.standard.id,
              reviewTarget.requirement.id
            )}
            evidence={workspace.evidence}
            catalog={workspace.catalog}
            assessments={workspace.assessments}
            plans={workspace.plans}
            canWrite={canWrite}
            onClose={() => setReviewTarget(null)}
            onSaved={refresh}
            initialTab={reviewTarget.tab}
          />
        )}
      </div>
      {canRead && workspace && (
        <StandardsPrintReport
          workspace={workspace}
          projectId={null}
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
      ) : isAllProjects ? (
        <CorporateStandardsWorkspace key="corporate" />
      ) : (
        <ProjectStandardsWorkspace
          key={activeProject?.id || "no-project"}
          projectId={activeProject?.id}
          context={
            activeProject ? `${activeProject.code} · ${activeProject.name}` : ""
          }
        />
      )}
    </AppLayout>
  );
}

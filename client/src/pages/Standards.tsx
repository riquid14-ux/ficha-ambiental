import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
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
import { standardStepRows } from "@shared/standards-steps";
import type {
  StandardsReuseLink,
  StandardsReuseOffer,
} from "@shared/standards-reuse";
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
import { StandardsDocumentReview } from "@/components/standards/StandardsDocumentReview";
import ProjectStandardsMatrix from "@/components/standards/ProjectStandardsMatrix";
import StandardsMatrixEntry from "@/components/standards/StandardsMatrixEntry";
import { StandardsPlan } from "@/components/standards/StandardsPlan";
import { StandardsRoadmap } from "@/components/standards/StandardsRoadmap";
import {
  StandardsPreparationTimeline,
  orderPreparationStandards,
  preparationText,
} from "@/components/standards/StandardsPreparationTimeline";
import { StandardsTraining } from "@/components/standards/StandardsTraining";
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
import "@/components/standards/standards-simple.css";

type CheckpointRow = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
};
type ReviewTarget = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  tab?: "review" | "analysis" | "connections";
  jointTarget?: { standardId: string; requirementId: string };
  reuseEvidenceIds?: number[];
};
const priorityRank = { high: 0, medium: 1, low: 2 };
const shortStandardTitles: Record<string, { pt: string; en: string }> = {
  "iso-9001": { pt: "Qualidade", en: "Quality" },
  "iso-14001": { pt: "Ambiente", en: "Environment" },
  "iso-27001": { pt: "Segurança da informação", en: "Information security" },
  "iso-42001": { pt: "Governação de IA", en: "AI governance" },
  "iso-45001": { pt: "Saúde e segurança", en: "Health and safety" },
  "iso-50001": { pt: "Energia", en: "Energy" },
  "iso-14064": { pt: "Inventário GEE", en: "GHG inventory" },
  "iso-22237": {
    pt: "Infraestrutura de data center",
    en: "Data centre infrastructure",
  },
  "iso-22301": { pt: "Continuidade do negócio", en: "Business continuity" },
  "iso-14090": { pt: "Adaptação climática", en: "Climate adaptation" },
  "iso-31000": { pt: "Gestão do risco", en: "Risk management" },
  "iso-37001": { pt: "Antissuborno", en: "Anti-bribery" },
  "iso-20400": { pt: "Compras sustentáveis", en: "Sustainable procurement" },
  "iso-14040": { pt: "Ciclo de vida", en: "Life cycle assessment" },
  "iso-14060": { pt: "Gestão de carbono", en: "Carbon management" },
};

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
  onPrepare,
  canPlan,
}: {
  workspace: StandardWorkspace;
  projectId: number | null;
  onSelect: (standard: StandardDefinition) => void;
  onPrepare: (standard: StandardDefinition) => void;
  canPlan: boolean;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const preparation = preparationText(language);
  const [search, setSearch] = useState("");
  // Browsing never selects a programme or writes a plan.
  const [filter, setFilter] = useState("all");
  const [draftStandardId, setDraftStandardId] = useState("");
  const isChosen = (standard: StandardDefinition) =>
    workspace.plans?.some(
      plan =>
        plan.scopeKey === "corporate" &&
        plan.standardId === standard.id &&
        plan.selected === true
    );
  const matches = (standard: StandardDefinition) =>
    `${standard.code} ${standard.title[language]} ${standard.domain[language]}`
      .toLocaleLowerCase(language)
      .includes(search.trim().toLocaleLowerCase(language));
  const chosen = orderPreparationStandards(
    workspace.catalog.filter(
      standard => isChosen(standard) && matches(standard)
    ),
    workspace.plans
  );
  const options = workspace.catalog.filter(
    standard => !isChosen(standard) && matches(standard)
  );
  const chosenCount = workspace.catalog.filter(isChosen).length;
  const catalog = filter === "selected" ? chosen : [...chosen, ...options];
  const chooseStandardLabel =
    language === "en"
      ? "Choose an ISO standard to prepare"
      : "Escolher ISO a preparar";
  function prepareDraft() {
    const standard = workspace.catalog.find(
      standard => standard.id === draftStandardId
    );
    if (canPlan && standard) onPrepare(standard);
  }
  return (
    <section
      className="std-simple-catalog std-preparation-catalog"
      aria-label={text("catalogHeading")}
    >
      {canPlan && (
        <div className="std-preparation-admin">
          <label htmlFor="standards-prepare-selector">
            {chooseStandardLabel}
          </label>
          <select
            id="standards-prepare-selector"
            className="standards-select"
            value={draftStandardId}
            onChange={event => setDraftStandardId(event.target.value)}
          >
            <option value="">{preparation("choosePlaceholder")}</option>
            {workspace.catalog.map(standard => (
              <option key={standard.id} value={standard.id}>
                {standard.code} · {standard.domain[language]}
              </option>
            ))}
          </select>
          <Button disabled={!draftStandardId} onClick={prepareDraft}>
            {preparation("prepare")}
          </Button>
        </div>
      )}
      <div className="std-simple-catalog-toolbar">
        <label className="std-simple-search">
          <span className="sr-only">{text("searchStandards")}</span>
          <Search aria-hidden className="size-4" />
          <Input
            className="h-10 bg-background pl-10"
            placeholder={text("searchStandards")}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </label>
        <label className="std-simple-catalog-filter">
          <span className="sr-only">
            {language === "en" ? "Catalogue filter" : "Filtrar catálogo"}
          </span>
          <select
            className="standards-select"
            value={filter}
            onChange={event => setFilter(event.target.value)}
          >
            <option value="all">
              {language === "en" ? "All standards" : "Todas as normas"}
            </option>
            <option value="selected">
              {language === "en" ? "Selected standards" : "Normas selecionadas"}
            </option>
          </select>
        </label>
        <span className="std-simple-catalog-count">
          {catalog.length} / {workspace.catalog.length}
        </span>
      </div>
      <section aria-label={preparation("chosen")}>
        <div className="std-preparation-section-heading">
          <h2>
            {preparation("chosen")}{" "}
            <span className="text-muted-foreground">({chosenCount})</span>
          </h2>
          <p>{preparation("chosenHint")}</p>
        </div>
        <div className="std-preparation-selected">
          {chosen.map(standard => (
            <StandardsPreparationTimeline
              key={standard.id}
              standard={standard}
              workspace={workspace}
              canPlan={canPlan}
              onRequirements={() => onSelect(standard)}
              onConfigure={() => onPrepare(standard)}
            />
          ))}
          {!chosenCount && (
            <div className="std-preparation-empty">
              <p>{preparation("empty")}</p>
              <ol
                className="std-preparation-stages"
                aria-label={preparation("timeline")}
              >
                {(
                  ["start", "preparation", "internal", "external"] as const
                ).map(stage => (
                  <li key={stage}>
                    <strong>{preparation(stage)}</strong>
                    <p>— · {preparation("noDate")}</p>
                  </li>
                ))}
              </ol>
              {canPlan && (
                <Button
                  variant="outline"
                  onClick={() =>
                    document
                      .getElementById("standards-prepare-selector")
                      ?.focus()
                  }
                >
                  {preparation("choose")}
                </Button>
              )}
            </div>
          )}
          {chosenCount > 0 && !chosen.length && (
            <EmptyState title={text("noStandards")} />
          )}
        </div>
      </section>
      <p className="std-preparation-boundary">{preparation("boundary")}</p>
      {filter === "all" && (
        <section
          className="std-preparation-options"
          aria-label={preparation("options")}
        >
          <div className="std-preparation-section-heading">
            <h2>{preparation("options")}</h2>
            <p>{preparation("optionsHint")}</p>
          </div>
          <div className="std-preparation-options-list">
            {options.map(standard => (
              <article key={standard.id} className="std-preparation-option">
                <div>
                  <h3>{standard.code}</h3>
                  <p title={standard.title[language]}>
                    {shortStandardTitles[standard.id]?.[language] ||
                      standard.domain[language]}
                  </p>
                  <span className="std-preparation-kind">
                    {preparation(standard.kind)}
                  </span>
                </div>
                <div className="std-preparation-option-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${text("continue")}: ${standard.code}`}
                    onClick={() => onSelect(standard)}
                  >
                    {preparation("requirements")}
                  </Button>
                  {canPlan && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`${preparation("prepare")}: ${standard.code}`}
                      onClick={() => onPrepare(standard)}
                    >
                      {preparation("prepare")}
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!options.length && (
            <EmptyState
              title={text(
                workspace.catalog.length ? "noStandards" : "noCatalog"
              )}
            />
          )}
        </section>
      )}
      {(search || filter !== "all") && (
        <Button
          variant="ghost"
          onClick={() => {
            setSearch("");
            setFilter("all");
          }}
        >
          {text("clearFilters")}
        </Button>
      )}
    </section>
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
  canPlan,
  initialPlanEdit = false,
  onPrepareTogether,
  onReuseSource,
}: {
  workspace: StandardWorkspace;
  projectId: number | null;
  standard: StandardDefinition;
  onSelect: (standard: StandardDefinition) => void;
  onBack: () => void;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    initialTab?: "review" | "analysis" | "connections"
  ) => void;
  onSaved: () => Promise<unknown>;
  canPlan: boolean;
  initialPlanEdit?: boolean;
  onPrepareTogether: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    link: StandardsReuseLink
  ) => void;
  onReuseSource: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    offer: StandardsReuseOffer
  ) => void;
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
  const rows = standardStepRows(
    standard,
    workspace.assessments,
    workspace.evidence
  );
  const { tone, Icon } = visualFor(standard);
  return (
    <div className="std-workflow std-simple-detail">
      <div className="std-workflow-toolbar">
        <Button variant="ghost" onClick={onBack} className="px-0">
          <ArrowLeft aria-hidden className="size-4" />
          {text("backCatalog")}
        </Button>
        <label className="std-workflow-switch">
          <span className="sr-only">{flow("changeStandard")}</span>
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
      <header className={`std-simple-detail-header standards-tone-${tone}`}>
        <div className="std-simple-detail-title">
          <span className="standards-domain-icon">
            <Icon aria-hidden className="size-5" />
          </span>
          <div>
            <h2>{standard.code}</h2>
            <p>{standard.title[language]}</p>
          </div>
        </div>
        <p className="std-simple-detail-progress">
          <strong>
            {ready.verified} / {ready.applicable}
          </strong>{" "}
          {text("verified").toLocaleLowerCase(language)}
          <span>
            {" "}
            · {ready.open} {text("open")}
          </span>
        </p>
      </header>
      <StandardsSteps
        key={standard.id}
        standard={standard}
        rows={rows}
        evidence={workspace.evidence}
        catalog={workspace.catalog}
        assessments={workspace.assessments}
        canWrite={workspace.canWrite}
        onPrepareTogether={onPrepareTogether}
        onReuseSource={onReuseSource}
        onOpen={onOpen}
      />
      <details
        className="std-simple-disclosure"
        open={initialPlanEdit || undefined}
      >
        <summary>
          <ChevronDown aria-hidden className="size-4" />
          {language === "en" ? "Goal and dates" : "Meta e datas"}
        </summary>
        <div className="std-simple-disclosure-content">
          <StandardsPlan
            key={`plan-${standard.id}`}
            standardId={standard.id}
            plan={workspace.plans?.find(
              plan => plan.standardId === standard.id
            )}
            standardKind={standard.kind}
            initialEdit={initialPlanEdit}
            canPlan={canPlan}
            onSaved={onSaved}
          />
        </div>
      </details>
      <details className="std-simple-disclosure">
        <summary>
          <ChevronDown aria-hidden className="size-4" />
          {language === "en"
            ? "About this standard and sources"
            : "Sobre a norma e fontes"}
        </summary>
        <div className="std-simple-disclosure-content space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <Badge variant="outline">
              {standardKindText[standard.kind][language]}
            </Badge>
            <span>
              {text("edition")}: {standard.edition}
            </span>
          </div>
          <section>
            <h3 className="font-semibold">{text("overview")}</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
              {standard.summary[language]}
            </p>
          </section>
          <section>
            <h3 className="font-semibold">{text("scope")}</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
              {standard.scopeNote[language]}
            </p>
          </section>
          <section>
            <h3 className="font-semibold">{text("officialSources")}</h3>
            <ul className="mt-3 space-y-3">
              {standard.sources.map(source => (
                <li key={source.url}>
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
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {source.url}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </details>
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
  projectCode,
  context,
}: {
  projectId?: number;
  projectCode: string;
  context: string;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  if (projectId === undefined)
    return <EmptyState title={text("selectProject")} />;
  return (
    <ProjectStandardsMatrix
      projectId={projectId}
      projectCode={projectCode}
      context={context}
    />
  );
}

function CorporateStandardsWorkspace() {
  const { language } = useLanguage();
  const text = standardsText(language);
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
  const canPlan =
    canRead && user?.role === "admin" && workspace?.canPlan === true;
  const [tab, setTab] = useState("standards");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [initialPlanEdit, setInitialPlanEdit] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const selected = canRead
    ? workspace?.catalog.find(standard => standard.id === selectedId)
    : undefined;
  const stats = useMemo(() => {
    const total = { verified: 0, applicable: 0 };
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
  function prepareTogether(
    standard: StandardDefinition,
    requirement: StandardRequirement,
    link: StandardsReuseLink
  ) {
    if (!canWrite) return;
    setReviewTarget({
      standard,
      requirement,
      jointTarget: {
        standardId: link.targetStandard.id,
        requirementId: link.targetRequirement.id,
      },
    });
  }
  function reuseSource(
    standard: StandardDefinition,
    requirement: StandardRequirement,
    offer: StandardsReuseOffer
  ) {
    if (!canWrite || !offer.documents.length) return;
    setReviewTarget({
      standard,
      requirement,
      reuseEvidenceIds: offer.documents.map(document => document.id),
    });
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
    anchor.download = `NorthStart-standards-corporate-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(text("snapshotSaved"));
  }
  return (
    <div className="standards-root std-simple-root stand-page-enter">
      <div className="standards-screen std-simple-screen">
        <StandardsMatrixEntry />
        <header className="std-simple-page-header">
          <div>
            <h1>{language === "en" ? "ISO standards" : "Normas ISO"}</h1>
            <p>
              {language === "en"
                ? "Start Campus · Corporate"
                : "Start Campus · Corporativo"}
            </p>
          </div>
          {canRead && (
            <details className="std-simple-export">
              <summary>
                {language === "en" ? "Options" : "Opções"}
                <ChevronDown aria-hidden className="size-4" />
              </summary>
              <div className="std-simple-export-menu">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={exportCsv}
                  disabled={query.isLoading}
                >
                  <Download aria-hidden className="size-4" />
                  {text("snapshot")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.print()}
                  disabled={query.isLoading}
                >
                  <Printer aria-hidden className="size-4" />
                  {text("print")}
                </Button>
              </div>
            </details>
          )}
        </header>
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
            {!canWrite && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <LockKeyhole aria-hidden className="size-3.5" />
                {text("readOnly")}
              </p>
            )}
            <Tabs
              value={tab}
              onValueChange={setTab}
              className="standards-main-tabs"
            >
              <TabsList
                className="standards-top-tabs std-simple-top-tabs"
                aria-label={
                  language === "en" ? "ISO workspace" : "Área de Normas ISO"
                }
              >
                <TabsTrigger value="standards">
                  <Layers3 aria-hidden className="size-4" />
                  {text("standards")}
                </TabsTrigger>
                <TabsTrigger value="documents">
                  <FolderOpen aria-hidden className="size-4" />
                  {text("documents")}
                </TabsTrigger>
                <TabsTrigger value="roadmap">
                  <ClipboardList aria-hidden className="size-4" />
                  {language === "en"
                    ? "Audit preparation"
                    : "Preparação de auditoria"}
                </TabsTrigger>
                <TabsTrigger value="training">
                  {language === "en" ? "Training" : "Formação"}
                </TabsTrigger>
                <TabsTrigger value="ai-review">
                  <FileCheck2 aria-hidden className="size-4" />
                  {language === "en" ? "AI review · 0–20" : "Análise IA · 0–20"}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="standards" className="mt-4">
                {selected ? (
                  <StandardDetail
                    key={`${selected.id}-${initialPlanEdit ? "plan" : "requirements"}`}
                    workspace={workspace}
                    projectId={null}
                    standard={selected}
                    onSelect={standard => {
                      setInitialPlanEdit(false);
                      setSelectedId(standard.id);
                    }}
                    onBack={() => {
                      setInitialPlanEdit(false);
                      setSelectedId(null);
                    }}
                    onOpen={onOpen}
                    onSaved={refresh}
                    canPlan={canPlan}
                    initialPlanEdit={initialPlanEdit}
                    onPrepareTogether={prepareTogether}
                    onReuseSource={reuseSource}
                  />
                ) : (
                  <StandardsCatalog
                    workspace={workspace}
                    projectId={null}
                    canPlan={canPlan}
                    onSelect={standard => {
                      setInitialPlanEdit(false);
                      setSelectedId(standard.id);
                    }}
                    onPrepare={standard => {
                      setInitialPlanEdit(true);
                      setSelectedId(standard.id);
                    }}
                  />
                )}
              </TabsContent>
              <TabsContent value="documents" className="mt-4">
                <StandardsDocuments
                  projectId={null}
                  catalog={workspace.catalog}
                  evidence={workspace.evidence}
                  canWrite={canWrite}
                  onSaved={refresh}
                  onRequirement={onOpen}
                />
              </TabsContent>
              <TabsContent value="roadmap" className="mt-4 space-y-4">
                <StandardsRoadmap
                  workspace={workspace}
                  onOpen={onOpen}
                  onSelect={standard => {
                    setInitialPlanEdit(false);
                    setSelectedId(standard.id);
                    setTab("standards");
                  }}
                />
                <details className="std-simple-disclosure">
                  <summary>
                    <ChevronDown aria-hidden className="size-4" />
                    {text("closure")}{" "}
                    <span className="text-muted-foreground">
                      ({openRows.length})
                    </span>
                  </summary>
                  <div className="std-simple-disclosure-content">
                    <RequirementList
                      rows={openRows}
                      evidence={workspace.evidence}
                      onOpen={onOpen}
                      closure
                    />
                  </div>
                </details>
              </TabsContent>
              <TabsContent value="training" className="mt-4">
                <StandardsTraining />
              </TabsContent>
              <TabsContent value="ai-review" className="mt-4">
                {tab === "ai-review" && (
                  <StandardsDocumentReview
                    workspace={workspace}
                    canWrite={canWrite}
                  />
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
        <details
          className="std-simple-disclosure std-simple-secondary"
          onToggle={event => setRegisterOpen(event.currentTarget.open)}
        >
          <summary>
            <ChevronDown aria-hidden className="size-4" />
            {language === "en"
              ? "Other references and registers"
              : "Outros referenciais e registos"}
          </summary>
          {registerOpen && (
            <div className="std-simple-disclosure-content">
              {/* This secondary library is not the ISO system. Keep its existing guards and data. */}
              <StandardsRegister
                isAllProjects
                workspace={emptyRegisterWorkspace}
                isoStats={stats}
              />
            </div>
          )}
        </details>
        {canRead && (
          <p className="std-simple-boundary">
            {language === "en"
              ? "Internal preparation · not external certification."
              : "Preparação interna · não é certificação externa."}
          </p>
        )}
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
            initialJointTarget={reviewTarget.jointTarget}
            initialReuseEvidenceIds={reviewTarget.reuseEvidenceIds}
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
          projectCode={activeProject?.code || ""}
          context={
            activeProject ? `${activeProject.code} · ${activeProject.name}` : ""
          }
        />
      )}
    </AppLayout>
  );
}

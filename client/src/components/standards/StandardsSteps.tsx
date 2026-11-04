import { useId, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Search } from "lucide-react";
import type {
  StandardDefinition,
  StandardEvidence,
} from "@shared/standards-types";
import { STANDARD_STATUSES } from "@shared/standards-types";
import {
  groupStandardSteps,
  type StandardStep,
  type StandardStepRow,
} from "@shared/standards-steps";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  standardFamilyText,
  standardStatusText,
  standardsText,
} from "@/lib/standards-ui-text";
import { standardsWorkflowText } from "@/lib/standards-workflow-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AssessmentBadge, EmptyState, localDate } from "./StandardsPrimitives";
import {
  StandardsRequirementMatch,
  type StandardsRequirementMatchProps,
} from "./StandardsRequirementMatch";

type MatchOptions = Partial<
  Pick<
    StandardsRequirementMatchProps,
    | "catalog"
    | "assessments"
    | "canWrite"
    | "onPrepareTogether"
    | "onReuseSource"
  >
>;

function matchesStatus(row: StandardStepRow, status: string) {
  if (status === "all") return true;
  if (status === "not_reviewed") return !row.reviewed && !row.excluded;
  if (status === "pending") return !row.verified && !row.excluded;
  if (status === "needs_review") return row.needsReview;
  if (status === "verified") return row.verified;
  return (row.assessment?.status || "not_started") === status;
}

function StepSection({
  step,
  visible,
  evidence,
  onOpen,
  open,
  onToggle,
  standard,
  catalog = [],
  assessments = [],
  canWrite = false,
  onPrepareTogether,
  onReuseSource,
}: {
  step: StandardStep;
  visible: StandardStepRow[];
  evidence: StandardEvidence[];
  standard: StandardDefinition;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardStepRow["requirement"]
  ) => void;
  open: boolean;
  onToggle: () => void;
} & MatchOptions) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const flow = standardsWorkflowText(language);
  const id = useId();
  const title =
    step.kind === "clause"
      ? `${flow("clause")} ${step.reference}`
      : step.kind === "parts"
        ? `${flow("parts")} ${step.reference}`
        : step.reference;
  const families = Array.from(
    new Set(step.rows.map(row => row.requirement.familyKey))
  )
    .map(key => standardFamilyText[key][language])
    .join(" · ");
  return (
    <section className={`std-step ${open ? "is-open" : ""}`}>
      <h4>
        <button
          type="button"
          className="std-step-toggle"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-content`}
        >
          <span className="std-step-chevron">
            <ChevronDown aria-hidden className="size-5" />
          </span>
          <span className="std-step-title">
            <strong>{title}</strong>
            <span>{families}</span>
          </span>
          <span className="std-step-counts">
            <span>
              <strong>
                {step.verified} / {step.applicable}
              </strong>{" "}
              {flow("verified")}
            </span>
            <span className={step.pending ? "std-attention-text" : ""}>
              {step.pending} {flow("pending")}
            </span>
            <span>
              {step.notReviewed} {flow("notReviewedShort")}
            </span>
          </span>
        </button>
      </h4>
      {open && (
        <div id={`${id}-content`} className="std-step-content">
          {visible.map(row => (
            <div
              className="std-checkpoint iso-requirement-checkpoint"
              key={row.requirement.id}
            >
              <div className="iso-requirement-checkpoint-header">
                <div className="std-checkpoint-main">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                    <span>{row.requirement.clause}</span>
                    <span
                      className={`standards-priority standards-priority-${row.requirement.priority}`}
                    >
                      {text("priority")}: {text(row.requirement.priority)}
                    </span>
                  </div>
                  <h5 className="mt-1 font-medium leading-6">
                    {row.requirement.title[language]}
                  </h5>
                </div>
                <div className="std-checkpoint-status">
                  <AssessmentBadge
                    requirement={row.requirement}
                    assessment={row.assessment}
                    evidence={evidence}
                  />
                  {!row.reviewed && !row.excluded && (
                    <span className="text-muted-foreground">
                      {flow("notReviewed")}
                    </span>
                  )}
                  {row.reviewed && (
                    <span className="text-muted-foreground">
                      {text("latestReview")}:{" "}
                      {localDate(row.assessment?.reviewedAt, language)}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="std-checkpoint-open"
                  aria-label={`${flow("openRequirement")}: ${row.requirement.title[language]}`}
                  onClick={() => onOpen(standard, row.requirement)}
                >
                  {flow("openRequirement")}
                </Button>
              </div>
              <StandardsRequirementMatch
                standard={standard}
                requirement={row.requirement}
                catalog={catalog}
                assessments={assessments}
                evidence={evidence}
                canWrite={canWrite}
                onPrepareTogether={onPrepareTogether}
                onReuseSource={onReuseSource}
              />
              <div className="std-checkpoint-meta">
                <span>
                  {text("owner")}:{" "}
                  <span className="text-foreground">
                    {row.assessment?.responsible || text("unassigned")}
                  </span>
                </span>
                <span className={row.overdue ? "std-attention-text" : ""}>
                  {text("due")}:{" "}
                  {row.assessment?.dueAt
                    ? localDate(row.assessment.dueAt, language)
                    : text("noDue")}
                  {row.overdue && (
                    <span className="ml-2">· {flow("overdue")}</span>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function StandardsSteps({
  standard,
  rows,
  evidence,
  onOpen,
  catalog = [],
  assessments = [],
  canWrite = false,
  onPrepareTogether,
  onReuseSource,
}: {
  standard: StandardDefinition;
  rows: StandardStepRow[];
  evidence: StandardEvidence[];
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardStepRow["requirement"]
  ) => void;
} & MatchOptions) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const flow = standardsWorkflowText(language);
  const id = useId();
  const steps = useMemo(() => groupStandardSteps(rows), [rows]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const first = steps.find(step => step.pending > 0) || steps[0];
    return new Set(first ? [first.key] : []);
  });
  const visibleSteps = steps
    .map(step => ({
      step,
      visible: step.rows.filter(row => {
        const requirement = row.requirement;
        const haystack =
          `${requirement.title[language]} ${requirement.overview[language]} ${requirement.clause} ${row.assessment?.responsible || ""} ${row.assessment?.gap || ""}`.toLocaleLowerCase(
            language
          );
        return (
          haystack.includes(search.trim().toLocaleLowerCase(language)) &&
          matchesStatus(row, status) &&
          (priority === "all" || requirement.priority === priority)
        );
      }),
    }))
    .filter(({ visible }) => visible.length);
  const filtered = !!search.trim() || status !== "all" || priority !== "all";
  const visibleCount = visibleSteps.reduce(
    (sum, item) => sum + item.visible.length,
    0
  );
  return (
    <section className="std-steps-workspace" aria-label={flow("steps")}>
      <div className="std-steps-heading">
        <div>
          <h3 className="text-lg font-semibold">{flow("steps")}</h3>
          <p className="mt-1 text-muted-foreground">{flow("stepsHint")}</p>
          {catalog.some(
            other =>
              other.id !== standard.id &&
              other.requirements.some(requirement =>
                rows.some(
                  row => row.requirement.familyKey === requirement.familyKey
                )
              )
          ) && (
            <p className="iso-requirement-match-hint">
              {language === "pt"
                ? "Reutilizar exige adaptação; aprovação independente em cada ISO."
                : "Reuse requires adaptation; approval is independent in each ISO."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setExpanded(new Set(steps.map(step => step.key)))}
          >
            {flow("expandAll")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setExpanded(new Set())}
          >
            {flow("collapseAll")}
          </Button>
        </div>
      </div>
      <div className="standards-filter-bar std-steps-filters">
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
            onChange={event => {
              setSearch(event.target.value);
              setExpanded(new Set(steps.map(step => step.key)));
            }}
          />
        </div>
        <label className="sr-only" htmlFor={`${id}-status`}>
          {text("status")}
        </label>
        <select
          id={`${id}-status`}
          className="standards-select"
          value={status}
          onChange={event => {
            setStatus(event.target.value);
            setExpanded(new Set(steps.map(step => step.key)));
          }}
        >
          <option value="all">{text("allStatuses")}</option>
          <option value="pending">{flow("pending")}</option>
          <option value="not_reviewed">{flow("notReviewed")}</option>
          <option value="needs_review">{flow("needsReview")}</option>
          {STANDARD_STATUSES.map(key => (
            <option key={key} value={key}>
              {standardStatusText[key][language]}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor={`${id}-priority`}>
          {text("priority")}
        </label>
        <select
          id={`${id}-priority`}
          className="standards-select"
          value={priority}
          onChange={event => {
            setPriority(event.target.value);
            setExpanded(new Set(steps.map(step => step.key)));
          }}
        >
          <option value="all">{text("allPriorities")}</option>
          {(["high", "medium", "low"] as const).map(key => (
            <option key={key} value={key}>
              {text(key)}
            </option>
          ))}
        </select>
        {filtered && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearch("");
              setStatus("all");
              setPriority("all");
            }}
          >
            {text("clearFilters")}
          </Button>
        )}
      </div>
      <p className="text-muted-foreground">
        {flow("visibleRequirements", {
          visible: visibleCount,
          total: rows.length,
        })}
      </p>
      {!visibleCount ? (
        <EmptyState title={text(rows.length ? "noResults" : "noCatalog")} />
      ) : (
        <div className="std-step-list">
          {visibleSteps.map(({ step, visible }) => (
            <StepSection
              key={step.key}
              step={step}
              visible={visible}
              evidence={evidence}
              standard={standard}
              onOpen={onOpen}
              catalog={catalog}
              assessments={assessments}
              canWrite={canWrite}
              onPrepareTogether={onPrepareTogether}
              onReuseSource={onReuseSource}
              open={expanded.has(step.key)}
              onToggle={() =>
                setExpanded(current => {
                  const next = new Set(current);
                  if (next.has(step.key)) next.delete(step.key);
                  else next.add(step.key);
                  return next;
                })
              }
            />
          ))}
        </div>
      )}
      <p className="flex items-start gap-2 text-muted-foreground">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        {flow("pendingHint")}
      </p>
    </section>
  );
}

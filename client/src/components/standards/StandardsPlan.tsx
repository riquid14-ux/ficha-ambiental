import { useId, useState } from "react";
import { CalendarDays, Flag, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import type {
  StandardDefinition,
  StandardPlan,
  StandardPlanInput,
  StandardPlanMode,
} from "@shared/standards-types";
import { STANDARD_PLAN_MODES } from "@shared/standards-types";
import {
  roadmapDateInput,
  roadmapDateTimestamp,
  standardsRoadmapText,
} from "@shared/standards-roadmap";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { standardsText } from "@/lib/standards-ui-text";
import {
  standardPlanLabel,
  standardPlanModeText,
  standardsWorkflowText,
} from "@/lib/standards-workflow-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  milestoneFields,
  milestoneLabel,
  preparationText,
  type PreparationMilestoneField,
} from "./StandardsPreparationTimeline";
import "./standards-roadmap.css";

/** Date-only preparation goals persist as UTC midnight, not the local due-date convention. */
export function goalDateTimestamp(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const timestamp = Date.UTC(year, month - 1, day);
  const date = new Date(timestamp);
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    year >= 2026 &&
    year <= 2100
    ? timestamp
    : null;
}
export function goalDateInput(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value)
    ? ""
    : new Date(value).toISOString().slice(0, 10);
}

function PlanEditor({
  standardId,
  plan,
  standardKind = "certifiable",
  onCancel,
  onSaved,
}: {
  standardId: string;
  plan?: StandardPlan;
  standardKind?: StandardDefinition["kind"];
  onCancel: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const flow = standardsWorkflowText(language);
  const roadmap = standardsRoadmapText(language);
  const preparation = preparationText(language);
  const id = useId();
  const currentYear = Math.max(2026, new Date().getUTCFullYear());
  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState<StandardPlanMode | undefined>(plan?.mode);
  const [selected, setSelected] = useState(plan?.selected === true);
  const [mandatory, setMandatory] = useState(
    plan?.selected === true && plan?.mandatory === true
  );
  const [start, setStart] = useState(roadmapDateInput(plan?.plannedStartAt));
  const [milestones, setMilestones] = useState(() => ({
    preparationAt: roadmapDateInput(plan?.preparationAt),
    internalAuditAt: roadmapDateInput(plan?.internalAuditAt),
    externalAuditAt: roadmapDateInput(plan?.externalAuditAt),
  }));
  const [changedMilestones, setChangedMilestones] = useState<
    PreparationMilestoneField[]
  >([]);
  const [year, setYear] = useState(
    plan?.targetYear == null ? "" : String(plan.targetYear)
  );
  const [date, setDate] = useState(goalDateInput(plan?.targetAt));
  const [owner, setOwner] = useState(plan?.responsible || "");
  const [notes, setNotes] = useState(plan?.notes || "");
  const [error, setError] = useState("");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const mutation = trpc.standards.savePlan.useMutation();
  const hints = {
    now: "nowHint",
    year: "yearHint",
    date: "dateHint",
    unscheduled: "unscheduledHint",
  } as const;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || mutation.isPending || refreshFailed) return;
    if (!mode) {
      setError(flow("chooseMode"));
      return;
    }
    const targetYear = mode === "year" ? Number(year) : null;
    if (
      mode === "year" &&
      (!Number.isInteger(targetYear) ||
        targetYear! < currentYear ||
        targetYear! > 2100)
    ) {
      setError(flow("yearRange", { year: currentYear }));
      return;
    }
    const targetAt = mode === "date" ? goalDateTimestamp(date) : null;
    if (mode === "date" && targetAt == null) {
      setError(flow("dateRequired"));
      return;
    }
    if (mode === "date" && date < today) {
      setError(flow("futureDateRequired"));
      return;
    }
    const plannedStartAt = start ? roadmapDateTimestamp(start) : null;
    if (start && plannedStartAt == null) {
      setError(roadmap("invalidStart"));
      return;
    }
    const targetEnd =
      mode === "date"
        ? targetAt
        : mode === "year" && targetYear != null
          ? Date.UTC(targetYear, 11, 31)
          : null;
    if (
      plannedStartAt != null &&
      targetEnd != null &&
      plannedStartAt > targetEnd
    ) {
      setError(roadmap("startAfterTarget"));
      return;
    }
    const milestoneValues = {
      preparationAt: milestones.preparationAt
        ? roadmapDateTimestamp(milestones.preparationAt)
        : null,
      internalAuditAt: milestones.internalAuditAt
        ? roadmapDateTimestamp(milestones.internalAuditAt)
        : null,
      externalAuditAt: milestones.externalAuditAt
        ? roadmapDateTimestamp(milestones.externalAuditAt)
        : null,
    };
    if (
      milestoneFields.some(
        field => milestones[field] && milestoneValues[field] == null
      )
    ) {
      setError(preparation("invalidMilestone"));
      return;
    }
    const stageDates = [
      plannedStartAt,
      ...milestoneFields.map(field => milestoneValues[field]),
      targetEnd,
    ].filter((at): at is number => at != null);
    if (
      stageDates.some((at, index) => index > 0 && at < stageDates[index - 1])
    ) {
      setError(preparation("invalidOrder"));
      return;
    }
    const input: StandardPlanInput = {
      projectId: null,
      standardId,
      mode,
      targetYear,
      targetAt,
      responsible: owner.trim() || null,
      notes: notes.trim() || null,
      selected,
      mandatory: selected && mandatory,
      plannedStartAt,
    };
    // Untouched optional dates are omitted: compatible clients preserve server state.
    for (const field of changedMilestones)
      input[field] = milestoneValues[field];
    setBusy(true);
    setError("");
    try {
      await mutation.mutateAsync(input);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("saveError"));
      setBusy(false);
      return;
    }
    try {
      await onSaved();
      toast.success(flow("goalSaved"));
      onCancel();
    } catch {
      setError(flow("goalRefreshFailed"));
      setRefreshFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="std-plan-editor" onSubmit={event => void save(event)}>
      <fieldset
        disabled={busy || mutation.isPending || refreshFailed}
        className="space-y-4"
      >
        <legend className="mb-3 font-medium">{flow("goalTiming")}</legend>
        <div className="std-roadmap-selection-fields">
          <label className="std-roadmap-check" htmlFor={`${id}-selected`}>
            <input
              id={`${id}-selected`}
              type="checkbox"
              checked={selected}
              aria-describedby={`${id}-selected-hint`}
              onChange={event => {
                setSelected(event.target.checked);
                if (!event.target.checked) setMandatory(false);
                setError("");
              }}
            />
            <span>{roadmap("selectLabel")}</span>
          </label>
          <p id={`${id}-selected-hint`} className="text-muted-foreground">
            {roadmap("selectionHint")}
          </p>
          <label className="std-roadmap-check" htmlFor={`${id}-mandatory`}>
            <input
              id={`${id}-mandatory`}
              type="checkbox"
              disabled={!selected}
              checked={selected && mandatory}
              aria-describedby={`${id}-mandatory-hint`}
              onChange={event => setMandatory(event.target.checked)}
            />
            <span>{roadmap("mandatoryLabel")}</span>
          </label>
          <p id={`${id}-mandatory-hint`} className="text-muted-foreground">
            {roadmap("mandatoryHint")}
          </p>
        </div>
        <div className="std-plan-field">
          <label htmlFor={`${id}-start`}>{roadmap("startLabel")}</label>
          <Input
            id={`${id}-start`}
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            value={start}
            aria-describedby={`${id}-start-hint`}
            onChange={event => setStart(event.target.value)}
          />
          <p id={`${id}-start-hint`} className="text-muted-foreground">
            {roadmap("startHint")}
          </p>
          {plan?.mode === "now" && plan.startedAt != null && (
            <p className="text-muted-foreground">
              {roadmap("actualStart")}:{" "}
              {new Date(plan.startedAt).toLocaleString(
                language === "en" ? "en-GB" : "pt-PT"
              )}
            </p>
          )}
        </div>
        <div className="std-plan-milestones">
          {milestoneFields.map(field => (
            <div key={field} className="std-plan-field">
              <label htmlFor={`${id}-${field}`}>
                {preparation(milestoneLabel(field, standardKind))}
              </label>
              <Input
                id={`${id}-${field}`}
                type="date"
                min="2000-01-01"
                max="2100-12-31"
                value={milestones[field]}
                aria-describedby={`${id}-milestones-hint`}
                onChange={event => {
                  setMilestones(current => ({
                    ...current,
                    [field]: event.target.value,
                  }));
                  setChangedMilestones(current =>
                    current.includes(field) ? current : [...current, field]
                  );
                  setError("");
                }}
              />
            </div>
          ))}
        </div>
        <p id={`${id}-milestones-hint`} className="text-muted-foreground">
          {preparation("milestonesHint")}
        </p>
        <div className="std-plan-options">
          {STANDARD_PLAN_MODES.map(option => (
            <label
              className={`std-plan-option ${mode === option ? "is-selected" : ""}`}
              key={option}
            >
              <input
                type="radio"
                name={`${id}-mode`}
                value={option}
                checked={mode === option}
                onChange={() => {
                  setMode(option);
                  setError("");
                }}
              />
              <span>
                <strong>{standardPlanModeText[option][language]}</strong>
                <span>{flow(hints[option])}</span>
              </span>
            </label>
          ))}
        </div>
        {mode === "year" && (
          <div className="std-plan-field">
            <label htmlFor={`${id}-year`}>{flow("targetYear")}</label>
            <Input
              id={`${id}-year`}
              type="number"
              min={currentYear}
              max={2100}
              step={1}
              required
              value={year}
              onChange={event => setYear(event.target.value)}
              aria-describedby={`${id}-year-hint`}
            />
            <p id={`${id}-year-hint`} className="text-muted-foreground">
              {flow("yearRange", { year: currentYear })}
            </p>
          </div>
        )}
        {mode === "date" && (
          <div className="std-plan-field">
            <label htmlFor={`${id}-date`}>{flow("targetDate")}</label>
            <Input
              id={`${id}-date`}
              type="date"
              min={today}
              max="2100-12-31"
              required
              value={date}
              onChange={event => setDate(event.target.value)}
            />
          </div>
        )}
        <div className="std-plan-fields">
          <div className="std-plan-field">
            <label htmlFor={`${id}-owner`}>{flow("goalOwner")}</label>
            <Input
              id={`${id}-owner`}
              maxLength={255}
              placeholder={flow("ownerPlaceholder")}
              value={owner}
              onChange={event => setOwner(event.target.value)}
            />
          </div>
          <div className="std-plan-field">
            <label htmlFor={`${id}-notes`}>{flow("goalNotes")}</label>
            <Textarea
              id={`${id}-notes`}
              maxLength={2000}
              rows={3}
              placeholder={flow("notesPlaceholder")}
              value={notes}
              onChange={event => setNotes(event.target.value)}
            />
          </div>
        </div>
      </fieldset>
      {error && (
        <p className="standards-error" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {text("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={busy || mutation.isPending || refreshFailed}
        >
          {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {busy ? text("saving") : flow("saveGoal")}
        </Button>
      </div>
    </form>
  );
}

export function StandardsPlan({
  standardId,
  plan,
  standardKind = "certifiable",
  initialEdit = false,
  canPlan,
  onSaved,
}: {
  standardId: string;
  plan?: StandardPlan;
  standardKind?: StandardDefinition["kind"];
  initialEdit?: boolean;
  canPlan: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const flow = standardsWorkflowText(language);
  const roadmap = standardsRoadmapText(language);
  const preparation = preparationText(language);
  const [editing, setEditing] = useState(initialEdit && canPlan);
  const today = new Date().toISOString().slice(0, 10);
  const past =
    !!plan &&
    ((plan.mode === "date" &&
      plan.targetAt != null &&
      goalDateInput(plan.targetAt) < today) ||
      (plan.mode === "year" &&
        plan.targetYear != null &&
        plan.targetYear < new Date().getUTCFullYear()));
  return (
    <section className="std-plan-panel" aria-label={flow("goal")}>
      <div className="std-plan-heading">
        <div className="flex items-start gap-3">
          <span className="std-workflow-icon">
            <Flag aria-hidden className="size-5" />
          </span>
          <div>
            <h3 className="font-semibold">{flow("goal")}</h3>
            <p className="mt-1 text-muted-foreground">
              <CalendarDays aria-hidden className="mr-2 inline size-4" />
              {standardPlanLabel(plan, language)}
            </p>
          </div>
        </div>
        {canPlan && !editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil aria-hidden className="size-4" />
            {flow(plan ? "editGoal" : "defineGoal")}
          </Button>
        )}
      </div>
      {plan && !editing && (
        <div className="std-plan-metadata">
          <div className="flex flex-wrap gap-2">
            <span className="std-roadmap-pill">
              {roadmap(plan.selected === true ? "selected" : "unselected")}
            </span>
            {plan.selected === true && (
              <span
                className={`std-roadmap-pill ${plan.mandatory ? "is-mandatory" : ""}`}
              >
                {roadmap(plan.mandatory ? "mandatory" : "optional")}
              </span>
            )}
          </div>
          <p>
            <span className="text-muted-foreground">
              {roadmap("startLabel")}:{" "}
            </span>
            {plan.plannedStartAt == null
              ? roadmap("noDate")
              : new Date(plan.plannedStartAt).toLocaleDateString(
                  language === "en" ? "en-GB" : "pt-PT",
                  { timeZone: "UTC" }
                )}
          </p>
          {milestoneFields.map(field => (
            <p key={field}>
              <span className="text-muted-foreground">
                {preparation(milestoneLabel(field, standardKind))}:{" "}
              </span>
              {plan[field] == null
                ? preparation("noDate")
                : new Date(plan[field]).toLocaleDateString(
                    language === "en" ? "en-GB" : "pt-PT",
                    { timeZone: "UTC" }
                  )}
            </p>
          ))}
          {plan.mode === "now" && plan.startedAt != null && (
            <p className="text-muted-foreground">
              {roadmap("actualStart")}:{" "}
              {new Date(plan.startedAt).toLocaleString(
                language === "en" ? "en-GB" : "pt-PT"
              )}
            </p>
          )}
          {plan.responsible && (
            <p>
              <span className="text-muted-foreground">
                {flow("goalOwner")}:{" "}
              </span>
              {plan.responsible}
            </p>
          )}
          {plan.notes && <p className="whitespace-pre-wrap">{plan.notes}</p>}
          <p className="text-muted-foreground">
            {flow("updated")}:{" "}
            {new Date(plan.updatedAt).toLocaleDateString(
              language === "en" ? "en-GB" : "pt-PT"
            )}
          </p>
        </div>
      )}
      <p className="mt-3 text-muted-foreground">{flow("goalBoundary")}</p>
      <p className="mt-2 text-muted-foreground">{roadmap("mandatoryHint")}</p>
      {past && <p className="mt-2 std-attention-text">{flow("goalPast")}</p>}
      {!canPlan && (
        <p className="mt-2 text-muted-foreground">{flow("adminOnly")}</p>
      )}
      {editing && canPlan && (
        <PlanEditor
          standardId={standardId}
          plan={plan}
          standardKind={standardKind}
          onCancel={() => setEditing(false)}
          onSaved={onSaved}
        />
      )}
    </section>
  );
}

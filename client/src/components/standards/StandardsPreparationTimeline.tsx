import { CalendarDays, Settings2 } from "lucide-react";
import type {
  StandardDefinition,
  StandardPlan,
  StandardWorkspace,
} from "@shared/standards-types";
import { readinessForStandard } from "@shared/standards-progress";
import { validStandardStart } from "@shared/standards-roadmap";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import "./standards-preparation-timeline.css";

/** Feature-local PT/EN vocabulary, independent of the global literal bridge. */
export const preparationTimelineText = {
  chosen: { pt: "Normas a preparar", en: "Standards to prepare" },
  chosenHint: {
    pt: "Objetivos escolhidos pela Administração, por próximo marco com data.",
    en: "Administrator-selected objectives, ordered by the next dated milestone.",
  },
  options: { pt: "Outras normas disponíveis", en: "Other available standards" },
  optionsHint: {
    pt: "Opções para preparar mais tarde. Abrir não inclui no programa.",
    en: "Options to prepare later. Opening does not add them to the programme.",
  },
  empty: {
    pt: "Ainda não há normas escolhidas para preparar.",
    en: "No standards have been selected for preparation yet.",
  },
  choose: { pt: "Preparar uma norma", en: "Prepare a standard" },
  choosePlaceholder: { pt: "Escolher norma…", en: "Choose a standard…" },
  prepare: { pt: "Preparar", en: "Prepare" },
  configure: { pt: "Configurar plano", en: "Configure plan" },
  start: { pt: "Início", en: "Start" },
  preparation: {
    pt: "Preparação / documentação",
    en: "Preparation / documentation",
  },
  internal: { pt: "Auditoria interna", en: "Internal audit" },
  external: { pt: "Auditoria externa / meta", en: "External audit / goal" },
  internalReview: { pt: "Revisão interna", en: "Internal review" },
  externalVerification: {
    pt: "Verificação externa / meta",
    en: "External verification / goal",
  },
  guidanceGoal: {
    pt: "Revisão / meta de implementação",
    en: "Review / implementation goal",
  },
  technicalGoal: {
    pt: "Revisão técnica / meta",
    en: "Technical review / goal",
  },
  noDate: { pt: "Sem data definida", en: "No date set" },
  planned: { pt: "Planeado", en: "Planned" },
  past: { pt: "Data passada · confirmar", en: "Past date · confirm" },
  recorded: { pt: "Início registado", en: "Recorded start" },
  yearOnly: { pt: "Ano apenas", en: "Year only" },
  goal: { pt: "Meta interna", en: "Internal goal" },
  readiness: { pt: "Preparação interna", en: "Internal readiness" },
  notStarted: { pt: "Por iniciar", en: "Not started" },
  inPreparation: { pt: "Em preparação", en: "In preparation" },
  noApplicable: { pt: "Rever âmbito", en: "Review scope" },
  reviewed: { pt: "Requisitos verificados", en: "Checkpoints verified" },
  verified: { pt: "verificados", en: "verified" },
  pending: { pt: "em aberto", en: "open" },
  requirements: { pt: "Abrir requisitos", en: "Open checkpoints" },
  timeline: { pt: "Etapas de preparação", en: "Preparation stages" },
  boundary: {
    pt: "Datas são planos, não resultados. A preparação não garante certificação.",
    en: "Dates are plans, not results. Readiness does not guarantee certification.",
  },
  milestonesHint: {
    pt: "Marcos opcionais; deixe em branco o que ainda não está previsto. Datas passadas não confirmam conclusão.",
    en: "Optional milestones; leave unplanned dates blank. Past dates do not confirm completion.",
  },
  invalidMilestone: {
    pt: "Indique datas válidas entre 2000 e 2100.",
    en: "Enter valid dates between 2000 and 2100.",
  },
  invalidOrder: {
    pt: "Os marcos com data devem seguir a ordem das etapas e não ultrapassar a meta.",
    en: "Dated milestones must follow the stage order and not exceed the goal.",
  },
  certifiable: { pt: "Norma certificável", en: "Certifiable standard" },
  guidance: {
    pt: "Orientação · não certificável",
    en: "Guidance · not certifiable",
  },
  verification: {
    pt: "Verificação · não é certificação do sistema",
    en: "Verification · not system certification",
  },
  technical: {
    pt: "Norma técnica · não é certificação do sistema",
    en: "Technical standard · not system certification",
  },
} as const;
export type PreparationTextKey = keyof typeof preparationTimelineText;
export const preparationText =
  (language: "pt" | "en") => (key: PreparationTextKey) =>
    preparationTimelineText[key][language];
export const milestoneFields = [
  "preparationAt",
  "internalAuditAt",
  "externalAuditAt",
] as const;
export type PreparationMilestoneField = (typeof milestoneFields)[number];

function realDate(value: number | null | undefined): number | null {
  return value != null && validStandardStart(value) ? value : null;
}
/** An annual goal is not an appointment and is never converted into an exact milestone. */
export function nextPreparationMilestone(
  plan?: StandardPlan,
  now = Date.now()
): number | null {
  if (!plan || plan.scopeKey !== "corporate") return null;
  const actualStart =
    plan.mode === "now" &&
    plan.startedAt != null &&
    Number.isSafeInteger(plan.startedAt) &&
    plan.startedAt >= 0 &&
    plan.startedAt <= now;
  const dates = [
    actualStart ? null : realDate(plan.plannedStartAt),
    ...milestoneFields.map(field => realDate(plan[field])),
    plan.mode === "date" ? realDate(plan.targetAt) : null,
  ].filter((value): value is number => value != null);
  const today = Math.floor(now / 86_400_000) * 86_400_000;
  const upcoming = dates.filter(value => value >= today);
  // When all scheduled dates have elapsed, keep the oldest unresolved date visible for review.
  return upcoming.length
    ? Math.min(...upcoming)
    : dates.length
      ? Math.min(...dates)
      : null;
}
export function orderPreparationStandards(
  catalog: StandardDefinition[],
  plans: StandardPlan[] = [],
  now = Date.now()
): StandardDefinition[] {
  return [...catalog].sort((a, b) => {
    const aNext = nextPreparationMilestone(
      plans.find(
        plan => plan.scopeKey === "corporate" && plan.standardId === a.id
      ),
      now
    );
    const bNext = nextPreparationMilestone(
      plans.find(
        plan => plan.scopeKey === "corporate" && plan.standardId === b.id
      ),
      now
    );
    if (aNext == null) return bNext == null ? 0 : 1;
    if (bNext == null) return -1;
    return aNext - bNext;
  });
}
export function milestoneLabel(
  field: PreparationMilestoneField,
  standardKind: StandardDefinition["kind"] = "certifiable"
): PreparationTextKey {
  if (field === "preparationAt") return "preparation";
  if (field === "internalAuditAt")
    return standardKind === "certifiable" ? "internal" : "internalReview";
  return standardKind === "certifiable"
    ? "external"
    : standardKind === "verification"
      ? "externalVerification"
      : standardKind === "guidance"
        ? "guidanceGoal"
        : "technicalGoal";
}
export function StandardsPreparationTimeline({
  standard,
  workspace,
  canPlan,
  onRequirements,
  onConfigure,
}: {
  standard: StandardDefinition;
  workspace: StandardWorkspace;
  canPlan: boolean;
  onRequirements: () => void;
  onConfigure: () => void;
}) {
  const { language } = useLanguage();
  const text = preparationText(language);
  const plan = workspace.plans?.find(
    plan => plan.scopeKey === "corporate" && plan.standardId === standard.id
  );
  const now = Date.now();
  const today = Math.floor(now / 86_400_000) * 86_400_000;
  const ready = readinessForStandard(
    standard,
    workspace.assessments,
    workspace.evidence,
    null,
    now
  );
  const hasWork = workspace.assessments.some(
    row =>
      row.projectId === null &&
      (row.scopeKey === undefined || row.scopeKey === "corporate") &&
      row.standardId === standard.id &&
      row.status !== "not_started" &&
      row.status !== "not_applicable"
  );
  const actualStart =
    plan?.mode === "now" &&
    plan.startedAt != null &&
    Number.isSafeInteger(plan.startedAt) &&
    plan.startedAt >= 0 &&
    plan.startedAt <= now
      ? plan.startedAt
      : null;
  const state = !ready.applicable
    ? "noApplicable"
    : ready.open === 0
      ? "reviewed"
      : hasWork || actualStart != null
        ? "inPreparation"
        : "notStarted";
  const start = actualStart ?? realDate(plan?.plannedStartAt);
  const target = plan?.mode === "date" ? realDate(plan.targetAt) : null;
  const year =
    plan?.mode === "year" &&
    plan.targetYear != null &&
    Number.isInteger(plan.targetYear) &&
    plan.targetYear >= 2000 &&
    plan.targetYear <= 2100
      ? plan.targetYear
      : null;
  const external = realDate(plan?.externalAuditAt);
  const steps: {
    key: string;
    label: PreparationTextKey;
    at: number | null;
    actual?: boolean;
    goal?: boolean;
    year?: number | null;
  }[] = [
    { key: "start", label: "start", at: start, actual: actualStart != null },
    {
      key: "preparationAt",
      label: "preparation",
      at: realDate(plan?.preparationAt),
    },
    {
      key: "internalAuditAt",
      label: milestoneLabel("internalAuditAt", standard.kind),
      at: realDate(plan?.internalAuditAt),
    },
    {
      key: "externalAuditAt",
      label: milestoneLabel("externalAuditAt", standard.kind),
      at: external ?? target,
      goal: external == null && target != null,
      year: external == null && target == null ? year : null,
    },
  ];
  const dateLabel = (at: number) =>
    new Date(at).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT", {
      timeZone: "UTC",
    });
  return (
    <article
      className="std-preparation-card"
      aria-label={`${text("timeline")}: ${standard.code}`}
    >
      <header className="std-preparation-card-header">
        <div>
          <h3>{standard.code}</h3>
          <p>{standard.domain[language]}</p>
          <span className="std-preparation-kind">{text(standard.kind)}</span>
        </div>
        <div className="std-preparation-card-state">
          <span className="std-preparation-status">{text(state)}</span>
          {canPlan && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`${text("configure")}: ${standard.code}`}
              onClick={onConfigure}
            >
              <Settings2 aria-hidden className="size-4" />
              {text("configure")}
            </Button>
          )}
        </div>
      </header>
      <ol className="std-preparation-stages" aria-label={text("timeline")}>
        {steps.map(step => {
          const status = step.actual
            ? "recorded"
            : step.at != null
              ? step.at < today
                ? "past"
                : step.goal
                  ? "goal"
                  : "planned"
              : step.year != null
                ? "yearOnly"
                : "noDate";
          return (
            <li key={step.key} className={status === "past" ? "is-past" : ""}>
              <button
                type="button"
                onClick={canPlan ? onConfigure : onRequirements}
                aria-label={`${text(step.label)}: ${step.at != null ? dateLabel(step.at) : (step.year ?? text("noDate"))} · ${standard.code}`}
              >
                <span className="std-preparation-stage-dot" aria-hidden>
                  <CalendarDays className="size-4" />
                </span>
                <strong>{text(step.label)}</strong>
                <span className="std-preparation-stage-date">
                  {step.at != null ? (
                    <time dateTime={new Date(step.at).toISOString()}>
                      {dateLabel(step.at)}
                    </time>
                  ) : (
                    (step.year ?? "—")
                  )}
                </span>
                <span className="std-preparation-stage-status">
                  {text(status)}
                </span>
                {step.key === "externalAuditAt" &&
                  external != null &&
                  (target != null || year != null) && (
                    <span className="std-preparation-stage-goal">
                      {text("goal")}:{" "}
                      {target != null
                        ? dateLabel(target)
                        : `${year} · ${text("yearOnly")}`}
                    </span>
                  )}
              </button>
            </li>
          );
        })}
      </ol>
      <footer className="std-preparation-card-footer">
        <div className="std-preparation-readiness">
          <div>
            <span>{text("readiness")}</span>
            <strong>{ready.percent}%</strong>
          </div>
          <progress
            value={ready.percent}
            max={100}
            aria-label={`${text("readiness")}: ${standard.code}`}
          />
          <p>
            {ready.verified} / {ready.applicable} {text("verified")} ·{" "}
            {ready.open} {text("pending")}
          </p>
        </div>
        <Button
          variant="outline"
          aria-label={`${language === "en" ? "Continue" : "Continuar"}: ${standard.code}`}
          onClick={onRequirements}
        >
          {text("requirements")}
        </Button>
      </footer>
    </article>
  );
}

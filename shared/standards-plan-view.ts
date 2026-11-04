import type { StandardPlan } from "./standards-types";

export const STANDARD_PLAN_REPORT_TEXT = {
  pt: {
    goal: "Meta de preparação",
    goalOwner: "Responsável pela preparação",
    goalNotes: "Notas da preparação",
    selected: "Selecionada para o programa",
    mandatory: "Obrigatória internamente",
    start: "Data de início planeada",
    none: "Sem meta definida",
    now: "Preparar agora",
    year: "Ano",
    date: "Data-alvo",
  },
  en: {
    goal: "Preparation goal",
    goalOwner: "Preparation owner",
    goalNotes: "Preparation notes",
    selected: "Selected for the programme",
    mandatory: "Internally mandatory",
    start: "Planned start date",
    none: "No goal set",
    now: "Prepare now",
    year: "Year",
    date: "Target date",
  },
} as const;

/** A goal is never evidence of conformity. Corporate preparation has no building ID. */
export function standardPlanSummary(
  plan: StandardPlan | undefined,
  language: "pt" | "en"
): string {
  const text = STANDARD_PLAN_REPORT_TEXT[language];
  if (!plan || plan.scopeKey !== "corporate") return text.none;
  if (plan.mode === "now") return text.now;
  if (plan.mode === "year" && Number.isInteger(plan.targetYear))
    return `${text.year} ${plan.targetYear}`;
  if (
    plan.mode === "date" &&
    plan.targetAt !== null &&
    Number.isFinite(plan.targetAt)
  )
    return `${text.date}: ${new Intl.DateTimeFormat(
      language === "en" ? "en-GB" : "pt-PT",
      {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "UTC",
      }
    ).format(new Date(plan.targetAt))}`;
  return text.none;
}

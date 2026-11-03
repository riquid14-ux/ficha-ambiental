import type {
  LocalText,
  StandardPlan,
  StandardPlanMode,
} from "@shared/standards-types";
import type { StandardsLanguage } from "./standards-ui-text";

const pair = (pt: string, en: string): LocalText => ({ pt, en });
export const standardsWorkflowUIText = {
  goal: pair("Meta de preparação", "Preparation goal"),
  defineGoal: pair("Definir meta", "Set goal"),
  editGoal: pair("Editar meta", "Edit goal"),
  noGoal: pair("Sem meta definida", "No goal set"),
  goalBoundary: pair(
    "Esta meta organiza a preparação interna. Não inicia uma candidatura, auditoria ou certificação.",
    "This goal organises internal preparation. It does not start an application, audit or certification."
  ),
  adminOnly: pair(
    "Apenas a Administração pode definir ou editar esta meta.",
    "Only Administrators can set or edit this goal."
  ),
  goalPast: pair(
    "A data planeada já passou. Reveja o calendário; a meta não altera as avaliações.",
    "The planned target has passed. Review the schedule; the goal does not change assessments."
  ),
  goalTiming: pair(
    "Quando preparar esta norma?",
    "When should this standard be prepared?"
  ),
  nowHint: pair("Começar a preparação agora", "Start preparation now"),
  yearHint: pair("Planear para um ano", "Plan for a year"),
  dateHint: pair("Escolher uma data concreta", "Choose an exact date"),
  unscheduledHint: pair("Manter sem calendário", "Keep without a schedule"),
  targetYear: pair("Ano da meta", "Target year"),
  targetDate: pair("Data da meta", "Target date"),
  yearRange: pair(
    "Indique um ano entre {year} e 2100.",
    "Enter a year between {year} and 2100."
  ),
  goalOwner: pair("Responsável pela meta", "Goal owner"),
  goalNotes: pair("Notas de planeamento", "Planning notes"),
  ownerPlaceholder: pair(
    "Nome ou equipa responsável",
    "Responsible person or team"
  ),
  notesPlaceholder: pair(
    "Âmbito, dependências e próximos passos…",
    "Scope, dependencies and next steps…"
  ),
  saveGoal: pair("Guardar meta", "Save goal"),
  goalSaved: pair("Meta de preparação guardada.", "Preparation goal saved."),
  goalRefreshFailed: pair(
    "A meta foi guardada, mas não foi possível atualizar a vista. Recarregue antes de voltar a editar.",
    "The goal was saved, but the view could not be refreshed. Reload before editing again."
  ),
  chooseMode: pair(
    "Selecione uma opção de planeamento.",
    "Select a planning option."
  ),
  dateRequired: pair(
    "Selecione uma data válida para a meta.",
    "Select a valid target date."
  ),
  futureDateRequired: pair(
    "Escolha hoje ou uma data futura para a meta.",
    "Choose today or a future target date."
  ),
  updated: pair("Atualizada em", "Updated on"),
  steps: pair("Preparação por etapas", "Preparation steps"),
  stepsHint: pair(
    "Requisitos agrupados pelas referências do catálogo. Abra uma etapa e reveja cada requisito com a sua evidência.",
    "Checkpoints grouped by catalogue references. Open a step and review each checkpoint with its evidence."
  ),
  clause: pair("Cláusula", "Clause"),
  parts: pair("Parte(s)", "Part(s)"),
  reference: pair("Referência original", "Original reference"),
  verified: pair("verificados", "verified"),
  pending: pair("pendentes", "pending"),
  notReviewed: pair("Sem revisão humana", "No human review"),
  notReviewedShort: pair("ainda sem revisão", "not reviewed yet"),
  pendingHint: pair(
    "Aplicáveis ainda não verificados; inclui requisitos por iniciar ou em revisão.",
    "Applicable checkpoints not yet verified; includes not-started and under-review checkpoints."
  ),
  openRequirement: pair("Abrir requisito", "Open checkpoint"),
  expandAll: pair("Expandir todas", "Expand all"),
  collapseAll: pair("Recolher todas", "Collapse all"),
  visibleRequirements: pair(
    "{visible} de {total} requisitos",
    "{visible} of {total} checkpoints"
  ),
  needsAttention: pair("Necessitam de atenção", "Need attention"),
  needsReview: pair("Verificação a renovar", "Verification needs renewal"),
  reviewProgress: pair(
    "Progresso da avaliação humana",
    "Human assessment progress"
  ),
  reviewedCount: pair(
    "{count} de {total} com revisão humana registada",
    "{count} of {total} with a recorded human review"
  ),
  verifiedHint: pair(
    "Checklist e fontes válidas, confirmadas por uma pessoa.",
    "Valid checklist and sources, confirmed by a person."
  ),
  latestAssessment: pair(
    "Última avaliação registada",
    "Latest recorded assessment"
  ),
  noAssessment: pair(
    "Ainda não há uma revisão humana registada para esta norma.",
    "No human review has been recorded for this standard yet."
  ),
  reviewConclusion: pair("Conclusão da revisão", "Review conclusion"),
  noConclusion: pair("Sem conclusão registada.", "No recorded conclusion."),
  nextAction: pair("Próxima ação sugerida", "Suggested next action"),
  reviewNext: pair(
    "Rever evidência e definir a ação de fecho deste requisito.",
    "Review evidence and define this checkpoint's closure action."
  ),
  allVerified: pair(
    "Rever regularmente a validade das evidências.",
    "Review evidence validity regularly."
  ),
  noApplicable: pair(
    "Rever as justificações de não aplicabilidade e o âmbito.",
    "Review non-applicability justifications and scope."
  ),
  overdue: pair("Prazo ultrapassado", "Overdue"),
  changeStandard: pair("Mudar de norma", "Switch standard"),
  assessmentBoundary: pair(
    "Progresso manual dos requisitos práticos do catálogo — não é uma certificação nem uma auditoria integral da norma.",
    "Manual progress for practical catalogue checkpoints — not certification or a complete audit of the standard."
  ),
} as const;

export const standardPlanModeText: Record<StandardPlanMode, LocalText> = {
  now: pair("Agora", "Now"),
  year: pair("Ano", "Year"),
  date: pair("Data exata", "Exact date"),
  unscheduled: pair("Sem meta", "No goal"),
};

export function standardsWorkflowText(language: StandardsLanguage) {
  return (
    key: keyof typeof standardsWorkflowUIText,
    values?: Record<string, number | string>
  ) => {
    let value: string =
      standardsWorkflowUIText[key][language === "en" ? "en" : "pt"];
    for (const [name, replacement] of Object.entries(values || {}))
      value = value.replaceAll(`{${name}}`, String(replacement));
    return value;
  };
}

export function standardPlanLabel(
  plan: StandardPlan | undefined,
  language: StandardsLanguage
): string {
  const text = standardsWorkflowText(language);
  if (!plan || plan.mode === "unscheduled") return text("noGoal");
  if (plan.mode === "year")
    return `${standardPlanModeText.year[language]} ${plan.targetYear ?? "—"}`;
  if (plan.mode === "date")
    return plan.targetAt == null
      ? text("noGoal")
      : new Date(plan.targetAt).toLocaleDateString(
          language === "en" ? "en-GB" : "pt-PT",
          { timeZone: "UTC" }
        );
  return standardPlanModeText.now[language];
}

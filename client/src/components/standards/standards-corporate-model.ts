import type { StandardPlan, StandardDefinition } from "@shared/standards-types";
import { validStandardStart } from "@shared/standards-roadmap";
import type { CorporateStandardsWorkspace } from "../../../../server/standards-corporate-types";

/** A recommendation or selection alone cannot start preparation. No readiness is inferred. */
export function hasCorporatePreparationPlan(
  plan?: StandardPlan,
  now = Date.now()
): boolean {
  if (!plan || plan.scopeKey !== "corporate") return false;
  return (
    (plan.plannedStartAt != null && validStandardStart(plan.plannedStartAt)) ||
    (plan.mode === "now" &&
      plan.startedAt != null &&
      Number.isSafeInteger(plan.startedAt) &&
      plan.startedAt >= 0 &&
      plan.startedAt <= now)
  );
}
export function isCorporateStandardInPreparation(
  workspace: CorporateStandardsWorkspace,
  standard: StandardDefinition,
  now = Date.now()
): boolean {
  return (
    workspace.canRead !== false &&
    hasCorporatePreparationPlan(
      workspace.plans?.find(
        plan => plan.scopeKey === "corporate" && plan.standardId === standard.id
      ),
      now
    )
  );
}
export function isCorporateStandardRecommended(
  workspace: CorporateStandardsWorkspace,
  standardId: string
): boolean {
  return (
    workspace.canRead !== false &&
    workspace.recommendations?.some(
      item => item.standardId === standardId && item.recommended === true
    ) === true
  );
}
export function corporateStandardGroups(
  workspace: CorporateStandardsWorkspace,
  now = Date.now()
) {
  const possible: StandardDefinition[] = [],
    recommended: StandardDefinition[] = [],
    preparation: StandardDefinition[] = [];
  for (const standard of workspace.catalog) {
    if (isCorporateStandardInPreparation(workspace, standard, now))
      preparation.push(standard);
    else if (isCorporateStandardRecommended(workspace, standard.id))
      recommended.push(standard);
    else possible.push(standard);
  }
  return { possible, recommended, preparation };
}
export const corporateStandardsUIText = {
  possible: { pt: "Standards possíveis", en: "Possible standards" },
  possibleHint: {
    pt: "Catálogo disponível para avaliar. Abrir uma norma não inicia a preparação.",
    en: "Available catalogue to explore. Opening a standard does not start preparation.",
  },
  recommended: { pt: "Standards recomendados", en: "Recommended standards" },
  recommendedHint: {
    pt: "Recomendações da Administração, ainda sem plano e início definidos.",
    en: "Administrator recommendations, not yet supported by a plan and start date.",
  },
  preparation: {
    pt: "Standards em preparação",
    en: "Standards in preparation",
  },
  preparationHint: {
    pt: "Plano guardado e início definido. A timeline usa os marcos existentes; não confirma certificação.",
    en: "Saved plan and defined start. The timeline uses existing milestones; it does not confirm certification.",
  },
  recommend: { pt: "Recomendar", en: "Recommend" },
  unRecommend: { pt: "Retirar recomendação", en: "Remove recommendation" },
  recommendationBadge: {
    pt: "Recomendado pela Administração",
    en: "Administrator recommended",
  },
  saved: { pt: "Recomendação guardada.", en: "Recommendation saved." },
  saveError: {
    pt: "Não foi possível guardar a recomendação. Tente novamente.",
    en: "Could not save the recommendation. Please retry.",
  },
  refreshError: {
    pt: "Recomendação guardada, mas a lista não foi atualizada. Atualize a página antes de tentar de novo.",
    en: "Recommendation saved, but the list did not refresh. Refresh the page before retrying.",
  },
  noPossible: {
    pt: "Todas as normas estão recomendadas ou em preparação.",
    en: "All standards are recommended or in preparation.",
  },
  noRecommended: {
    pt: "Ainda não há standards recomendados.",
    en: "No recommended standards yet.",
  },
  noPreparation: {
    pt: "Ainda não há standards com plano e início definidos.",
    en: "No standards have both a plan and a defined start yet.",
  },
  draft: {
    pt: "Plano guardado · falta definir o início",
    en: "Saved plan · start date still needed",
  },
  promotionHint: {
    pt: "Guardar um plano com data de início coloca automaticamente a norma em preparação e na timeline. Recomendar não altera os requisitos nem confirma estados.",
    en: "Saving a plan with a start date automatically places the standard in preparation and on the timeline. Recommending changes no checkpoints and confirms no status.",
  },
  summary: {
    pt: "Organização dos standards corporativos",
    en: "Corporate standards overview",
  },
  noResults: {
    pt: "Nenhum standard corresponde à pesquisa.",
    en: "No standards match your search.",
  },
} as const;
export const corporateStandardsText =
  (language: "pt" | "en") => (key: keyof typeof corporateStandardsUIText) =>
    corporateStandardsUIText[key][language];

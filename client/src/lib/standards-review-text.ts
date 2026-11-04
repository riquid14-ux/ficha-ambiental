import type { LocalText } from "@shared/standards-types";
import type { StandardsLanguage } from "./standards-ui-text";

const pair = (pt: string, en: string): LocalText => ({ pt, en });

/** Review-only copy; no changes to the global or shared standards vocabulary. */
export const standardsReviewText = {
  requirement: pair("Requisito", "Requirement"),
  guidance: pair("Orientação", "Guidance"),
  evidence: pair("Evidências", "Evidence"),
  assessment: pair("Avaliação e ações", "Assessment & actions"),
  navigation: pair("Etapas da revisão", "Review steps"),
  readGuidance: pair("Ler orientação", "Read guidance"),
  linkEvidence: pair(
    "Associar e conferir evidências",
    "Link and check evidence"
  ),
  reviewSave: pair("Avaliar e guardar", "Review and save"),
  savedStatus: pair("Estado guardado", "Saved status"),
  draftStatus: pair("Estado do rascunho", "Draft status"),
  draft: pair("Rascunho · ainda não guardado", "Draft · not saved yet"),
  latestAssessment: pair("Última avaliação", "Latest assessment"),
  savedRecord: pair(
    "Registo guardado, independente das alterações abaixo.",
    "Saved record, independent of the changes below."
  ),
  noAssessment: pair(
    "Ainda não existe uma avaliação guardada para este requisito.",
    "No assessment has been saved for this checkpoint yet."
  ),
  noConclusion: pair("Sem conclusão registada.", "No conclusion recorded."),
  noAction: pair("Sem lacuna ou ação registada.", "No gap or action recorded."),
  reviewPurpose: pair(
    "Compreenda o requisito, reveja as fontes e registe uma decisão humana.",
    "Understand the checkpoint, review the sources and record a human decision."
  ),
  referenceNote: pair(
    "Referência do catálogo de preparação; consulte a norma licenciada para o texto normativo completo.",
    "Preparation catalogue reference; consult the licensed standard for the complete normative text."
  ),
  noSources: pair(
    "Não existem fontes registadas neste catálogo.",
    "No sources are recorded in this catalogue."
  ),
  prepare: pair(
    "Preparar documentação para este requisito",
    "Prepare documentation for this checkpoint"
  ),
  guidanceNote: pair(
    "Orientação prática original do catálogo. Não reproduz o texto ISO nem apresenta exemplos fictícios de documentos aprovados.",
    "Original practical catalogue guidance. It does not reproduce ISO text or present fictitious examples of approved documents."
  ),
  outline: pair(
    "Ver os tópicos indicados no guia",
    "View the topics listed in the guide"
  ),
  outlineNote: pair(
    "Os tópicos abaixo são apenas a orientação acima separada pelos seus pontos e vírgulas; não acrescentam requisitos.",
    "The topics below only split the guidance above at its semicolons; they add no requirements."
  ),
  evidencePurpose: pair(
    "Associe o original e confirme separadamente o que encontrou na documentação.",
    "Link the original and separately confirm what you found in the documentation."
  ),
  checklistStep: pair(
    "1 · Conferir itens esperados",
    "1 · Check expected items"
  ),
  sourcesStep: pair(
    "2 · Associar fontes documentais",
    "2 · Link document sources"
  ),
  confirmedCount: pair(
    "{count} de {total} itens confirmados",
    "{count} of {total} items confirmed"
  ),
  linkedCount: pair(
    "{count} referência(s) associada(s)",
    "{count} linked reference(s)"
  ),
  sourceInvalid: pair(
    "Ligação insegura, indisponível ou fora do âmbito: substitua ou remova esta referência.",
    "Unsafe, unavailable or out-of-scope link: replace or remove this reference."
  ),
  expectedRequired: pair("Necessário para verificar", "Required to verify"),
  assessmentPurpose: pair(
    "Documente a conclusão e o plano de fecho. Guardar um estado não verificado não aprova o requisito.",
    "Document the conclusion and closure plan. Saving a non-verified status does not approve the checkpoint."
  ),
  conclusionHint: pair(
    "Para verificar, descreva a revisão em pelo menos 15 caracteres. A análise assistida não preenche esta conclusão.",
    "To verify, describe your review in at least 15 characters. Assisted analysis does not populate this conclusion."
  ),
  actionsHint: pair(
    "Registe lacunas observadas e ações de fecho; não é uma classificação formal de não conformidade de auditoria.",
    "Record observed gaps and closure actions; this is not a formal audit nonconformity classification."
  ),
  humanReview: pair("Confirmação humana", "Human confirmation"),
  humanHint: pair(
    "Fica disponível após checklist completa, fontes válidas e conclusão. Alterar a avaliação exige nova confirmação.",
    "Available after a complete checklist, valid sources and a conclusion. Changing the assessment requires confirmation again."
  ),
  nextAction: pair("Próxima ação", "Next action"),
  goEvidence: pair("Ir para Evidências", "Go to Evidence"),
  goAssessment: pair("Ir para Avaliação e ações", "Go to Assessment & actions"),
  missingChecklist: pair(
    "Confirme todos os itens da checklist em Evidências.",
    "Confirm every checklist item in Evidence."
  ),
  invalidChecklist: pair(
    "A checklist guardada contém itens inválidos. Reveja os itens em Evidências.",
    "The saved checklist contains invalid items. Review the items in Evidence."
  ),
  missingSources: pair(
    "Associe pelo menos uma fonte HTTPS válida em Evidências.",
    "Link at least one valid HTTPS source in Evidence."
  ),
  invalidSources: pair(
    "Reveja as referências: todas devem existir neste âmbito, ter HTTPS seguro e estar em validade.",
    "Review the references: all must exist in this scope, use safe HTTPS and be current."
  ),
  invalidDraftSources: pair(
    "Remova referências indisponíveis ou fora do âmbito antes de guardar.",
    "Remove unavailable or out-of-scope references before saving."
  ),
  missingNotes: pair(
    "Escreva a conclusão da revisão com pelo menos 15 caracteres em Avaliação e ações.",
    "Write a review conclusion of at least 15 characters in Assessment & actions."
  ),
  missingHuman: pair(
    "Confirme pessoalmente a revisão em Avaliação e ações.",
    "Personally confirm the review in Assessment & actions."
  ),
  ready: pair(
    "Evidências conferidas. Registe a conclusão e guarde a sua avaliação.",
    "Evidence checked. Record the conclusion and save your assessment."
  ),
  readyVerify: pair(
    "Revisão completa. Pode guardar a verificação humana.",
    "Review complete. You can save the human verification."
  ),
  verificationPending: pair(
    "Verificação ainda não guardada",
    "Verification not saved yet"
  ),
  verify: pair("Verificar requisito", "Verify checkpoint"),
  saveVerification: pair("Guardar verificação", "Save verification"),
  savedUnchanged: pair(
    "Apenas guardar altera o registo. A análise não verifica nem altera o estado.",
    "Only saving changes the record. Analysis neither verifies nor changes the status."
  ),
  draftSaveHint: pair(
    "Pode guardar a preparação sem verificar. A não aplicabilidade exige justificação.",
    "You can save preparation without verification. Non-applicability requires justification."
  ),
} as const;

export type StandardsReviewKey = keyof typeof standardsReviewText;
export type StandardsReviewTab =
  | "requirement"
  | "guidance"
  | "evidence"
  | "assessment"
  | "connections"
  | "analysis";

export function reviewText(language: StandardsLanguage) {
  return (
    key: StandardsReviewKey,
    values?: Record<string, string | number>
  ) => {
    let result: string =
      standardsReviewText[key][language === "en" ? "en" : "pt"];
    for (const [name, value] of Object.entries(values || {}))
      result = result.replaceAll(`{${name}}`, String(value));
    return result;
  };
}

/** Preserve source wording: do not synthesize ISO clauses, headings or examples. */
export function guidelineOutline(guideline: string): string[] {
  const parts = guideline
    .split(";")
    .map(part => part.trim())
    .filter(Boolean);
  return parts.length >= 3 ? parts : [];
}

export function reviewInitialTab(
  tab: "review" | "analysis" | "connections"
): StandardsReviewTab {
  return tab === "connections"
    ? "connections"
    : tab === "analysis"
      ? "analysis"
      : "assessment";
}

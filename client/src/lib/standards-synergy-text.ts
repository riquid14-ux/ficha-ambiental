import type { LocalText } from "@shared/standards-types";
const pair = (pt: string, en: string): LocalText => ({ pt, en });

/** Local feature copy, intentionally not duplicated in global translation dictionaries. */
export const standardsSynergyText = {
  heading: pair(
    "Apoio entre normas · revisão explícita",
    "Cross-standard support · explicit review"
  ),
  supports: pair(
    "Pode também apoiar {code} · cláusula {clause}",
    "May also support {code} · clause {clause}"
  ),
  boundary: pair(
    "A mesma família indica apenas uma oportunidade de revisão, não equivalência de cláusulas nem conformidade automática. Consulte a norma licenciada. Cada requisito exige decisão humana própria.",
    "A shared family indicates a review opportunity only, not clause equivalence or automatic conformity. Consult the licensed standard. Every checkpoint requires its own human decision."
  ),
  select: pair(
    "Incluir {code} · {title} nesta revisão conjunta",
    "Include {code} · {title} in this joint review"
  ),
  limit: pair(
    "Máximo de 8 normas por revisão (incluindo a principal), um requisito por norma.",
    "At most 8 standards per review (including the primary), one checkpoint per standard."
  ),
  extra: pair(
    "Extra a conferir para esta norma",
    "Additional item to check for this standard"
  ),
  same: pair(
    "Mesmo texto da checklist principal · confirmar novamente",
    "Same primary checklist wording · confirm again"
  ),
  noExtras: pair(
    "Os textos dos itens coincidem; confirme novamente todos os itens e a adequação das fontes a este requisito.",
    "Item wording matches; confirm all items again and source suitability for this checkpoint."
  ),
  allRequired: pair(
    "Todos os itens esperados para {code}",
    "All expected items for {code}"
  ),
  guidance: pair(
    "Orientação completa para {code}",
    "Complete guidance for {code}"
  ),
  reviewTarget: pair(
    "Revisão independente · {code} · {title}",
    "Independent review · {code} · {title}"
  ),
  targetNotes: pair(
    "Conclusão própria para {code} · {title}",
    "Own conclusion for {code} · {title}"
  ),
  targetNotesHint: pair(
    "Descreva o que reviu e como as fontes apoiam este requisito (mínimo 15 caracteres). Partilhar um documento não demonstra que ele cobre cada item.",
    "Describe what you reviewed and how the sources support this checkpoint (at least 15 characters). Sharing a document does not demonstrate that it covers every item."
  ),
  sharedSources: pair(
    "Fontes documentais partilhadas com o requisito principal",
    "Document sources shared with the primary checkpoint"
  ),
  sourceHint: pair(
    "A seleção do principal é partilhada por ID, sem copiar aprovação, checklist ou conclusão. Para juntar fontes, use Evidências; qualquer alteração exige nova confirmação de todos os destinos.",
    "The primary selection is shared by ID, without copying approval, checklist or conclusion. Add sources in Evidence; any change requires every target to be confirmed again."
  ),
  noSources: pair(
    "Sem fontes selecionadas no requisito principal.",
    "No sources selected in the primary checkpoint."
  ),
  targetConfirm: pair(
    "Revi pessoalmente TODOS os itens, a orientação e as fontes para {code} · {title}; esta conclusão é independente.",
    "I personally reviewed ALL items, guidance and sources for {code} · {title}; this conclusion is independent."
  ),
  invalidTarget: pair(
    "Complete todos os itens, use fontes corporativas válidas, registe a conclusão e confirme pessoalmente este destino.",
    "Complete every item, use current corporate sources, record a conclusion and personally confirm this target."
  ),
  batchConfirm: pair(
    "Confirmo a submissão conjunta do requisito principal e de cada destino selecionado, com revisões e conclusões independentes.",
    "I confirm joint submission of the primary checkpoint and every selected target, with independent reviews and conclusions."
  ),
  batchHint: pair(
    "A principal deve estar pedida como Verificada e confirmada. Todos os destinos exigem confirmação própria. Um erro impede a gravação de toda a revisão conjunta.",
    "The primary must be requested as Verified and confirmed. Every target needs its own confirmation. An error prevents the entire joint review from being saved."
  ),
  batchInvalid: pair(
    "Revisão conjunta incompleta. Verifique o principal, cada destino e a confirmação da submissão conjunta; nada foi guardado.",
    "Joint review incomplete. Check the primary, each target and the joint submission confirmation; nothing was saved."
  ),
  saveJoint: pair(
    "Submeter e verificar {count} requisitos",
    "Submit and verify {count} checkpoints"
  ),
  savePrimary: pair(
    "Guardar apenas o requisito principal",
    "Save the primary checkpoint only"
  ),
  requested: pair(
    "Destino selecionado · verificação ainda não guardada",
    "Selected target · verification not saved yet"
  ),
  plan: pair(
    "Meta de preparação (não é prova de conformidade)",
    "Preparation goal (not evidence of conformity)"
  ),
} as const;
export function synergyText(language: "pt" | "en") {
  return (
    key: keyof typeof standardsSynergyText,
    values?: Record<string, string | number>
  ) => {
    let result: string = standardsSynergyText[key][language];
    for (const [name, value] of Object.entries(values || {}))
      result = result.replaceAll(`{${name}}`, String(value));
    return result;
  };
}

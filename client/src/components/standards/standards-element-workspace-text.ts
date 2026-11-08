const text = {
  byElement: ["Por elemento", "By element"],
  matrix: ["Matriz", "Matrix"],
  view: ["Vista dos requisitos", "Requirements view"],
  intro: [
    "Pesquise ou filtre por área, escolha um material e veja os limites e documentos deste projeto.",
    "Search or filter by area, select a material and see this project's limits and documents.",
  ],
  select: ["Selecionar elemento", "Select element"],
  elements: ["Elementos do projeto", "Project elements"],
  selected: ["Elemento selecionado", "Selected element"],
  advanced: [
    "Vista avançada: cruzamentos entre elementos e referenciais",
    "Advanced view: element and reference intersections",
  ],
  comply: ["O que cumprir", "What to meet"],
  deliver: ["O que entregar", "What to deliver"],
  missing: ["O que falta", "What is missing"],
  next: ["Próxima ação", "Next action"],
  registered: [
    "Requisito registado no projeto",
    "Requirement recorded for the project",
  ],
  preparation: [
    "Orientação de preparação — confirmar aplicação ao projeto",
    "Preparation guidance — confirm project applicability",
  ],
  documentsNote: [
    "Lista de documentos a preparar a partir dos referenciais. Não significa que foram entregues, aceites ou que comprovam conformidade.",
    "Documents to prepare from the selected references. This does not mean they were delivered, accepted or prove compliance.",
  ],
  noDocuments: [
    "Ainda não há documentos definidos para este elemento. Confirme-os no referencial aplicável.",
    "No documents are defined for this element yet. Confirm them in the applicable reference.",
  ],
  noLimit: [
    "Sem limite numérico confirmado. Não significa limite zero nem ausência de obrigações.",
    "No confirmed numeric limit. This does not mean a zero limit or no obligations.",
  ],
  noRequirements: [
    "Ainda não há requisitos concretos registados ou orientações associadas. É necessário confirmar o âmbito e a fonte.",
    "No concrete requirements or linked guidance yet. Scope and source need confirmation.",
  ],
  unknown: ["Requisitos por definir", "Requirements undefined"],
  guidanceAvailable: ["Orientações a confirmar", "Guidance to confirm"],
  conflict: [
    "Conflitos entre limites: rever as fontes antes de adotar um valor.",
    "Conflicting limits: review the sources before adopting a value.",
  ],
  pendingLimits: [
    "Limites com fonte ou aplicabilidade por confirmar",
    "Limits with unconfirmed source or applicability",
  ],
  unconfirmed: ["Fonte / âmbito por confirmar", "Source / scope unconfirmed"],
  pendingReview: ["Revisões de projeto pendentes", "Project reviews pending"],
  noRecordedGaps: [
    "Sem pendências registadas. Isto não comprova conformidade nem valida documentos.",
    "No recorded gaps. This does not prove compliance or validate documents.",
  ],
  reviewConflict: ["Rever limites em conflito", "Review conflicting limits"],
  confirmSource: ["Confirmar fonte e âmbito", "Confirm source and scope"],
  resolveGap: ["Tratar pendência registada", "Resolve recorded gap"],
  reviewRequirement: [
    "Rever requisito e documentos",
    "Review requirement and documents",
  ],
  noAction: [
    "Sem referencial associado. Solicite ao administrador a configuração das referências deste elemento.",
    "No linked reference. Ask the administrator to configure this element's references.",
  ],
  openReference: ["Abrir referencial", "Open reference"],
  fullDetail: [
    "Texto integral, âmbito e fontes",
    "Full text, scope and sources",
  ],
  technical: [
    "Referenciais e detalhes técnicos",
    "References and technical details",
  ],
  moreRequirements: [
    "Restantes requisitos e orientações",
    "Remaining requirements and guidance",
  ],
  moreDocuments: [
    "Restantes documentos a preparar",
    "Remaining documents to prepare",
  ],
  recordedEvidence: [
    "Referências de evidência registadas — não validadas aqui",
    "Recorded evidence references — not validated here",
  ],
  excluded: [
    "Referenciais excluídos e justificação",
    "Excluded references and justification",
  ],
  source: ["Fonte", "Source"],
  reference: ["Referência", "Reference"],
  scope: ["Âmbito", "Scope"],
  basis: ["Base de medição", "Measurement basis"],
  applicability: ["Aplicabilidade", "Applicability"],
  applies: [
    "Fonte aplicável segundo o registo; não é aprovação do elemento",
    "Source applicable according to the record; not element approval",
  ],
  checkSource: ["Fonte por confirmar", "Source to confirm"],
  notCompared: [
    "Âmbitos / bases distintos: manter a avaliação separada.",
    "Different scopes / bases: keep assessments separate.",
  ],
  overview: [
    "Inventário de verificações e fontes, não uma avaliação de conformidade.",
    "Inventory of checks and sources, not a compliance assessment.",
  ],
  inventory: ["Verificações inventariadas", "Checks inventoried"],
  assessmentReadOnly: [
    "Registo de avaliação — só leitura",
    "Assessment record — read only",
  ],
  chooseMaterial: [
    "Escolha um material ou elemento",
    "Choose a material or element",
  ],
  emptySelection: [
    "Use a pesquisa e o filtro de área acima. Só são mostrados requisitos depois de escolher um material.",
    "Use the search and area filter above. Requirements appear only after you select a material.",
  ],
  matchingMaterials: [
    "materiais / elementos nos resultados",
    "materials / elements in the results",
  ],
  noMatches: [
    "Sem resultados. Altere a pesquisa ou a área.",
    "No results. Change the search or area.",
  ],
  sheet: ["Folha de requisitos", "Requirements sheet"],
  parameter: ["Parâmetro", "Parameter"],
  finalRequirement: ["Limite / requisito final", "Final limit / requirement"],
  documentColumn: ["Documento a entregar", "Document to deliver"],
  originStatus: ["Origem / status", "Origin / status"],
  qualitative: ["Requisito em texto registado", "Recorded text requirement"],
  limitUndefined: ["Limite por definir", "Limit undefined"],
  noSourceRequirement: [
    "Não há limite final registado nesta referência.",
    "No final limit is recorded in this reference.",
  ],
  noConfirmedLimit: [
    "Sem limite numérico final confirmado",
    "No confirmed final numeric limit",
  ],
  numericStatus: [
    "Limite consolidado · não é aprovação",
    "Consolidated limit · not approval",
  ],
  pendingStatus: [
    "Não contribui para o limite final",
    "Does not contribute to the final limit",
  ],
  recordedStatus: [
    "Texto registado · não validado aqui",
    "Recorded text · not validated here",
  ],
  undefinedStatus: ["Requisito por confirmar", "Requirement to confirm"],
  documentsSuggested: [
    "Preparação sugerida por esta referência",
    "Preparation suggested by this reference",
  ],
  documentUnspecified: [
    "Não definido na referência",
    "Not defined in the reference",
  ],
  sourceDetails: ["Fonte e texto integral", "Source and full text"],
  processGuidance: [
    "Orientações/documentação de processo",
    "Process guidance/documentation",
  ],
  guidanceNote: [
    "Orientações de preparação, não novos limites de produto. Confirme âmbito, edição e documentos na fonte.",
    "Preparation guidance, not new product limits. Confirm scope, edition and documents against the source.",
  ],
  isoProcess: [
    "ISO · processo / sistema de gestão",
    "ISO · process / management system",
  ],
  isoNote: [
    "ISO: orientações de processo, não um limiar universal nem certificação deste produto.",
    "ISO: process guidance, not a universal threshold or certification of this product.",
  ],
  leedOrigin: [
    "LEED · certificação do projeto",
    "LEED · project certification",
  ],
  leedNote: [
    "Confirmar sistema, versão, crédito e opção. Não atribui elegibilidade nem pontos automaticamente.",
    "Confirm system, version, credit and option. No automatic eligibility or points.",
  ],
  clientOrigin: [
    "Cliente · especificação do projeto",
    "Client · project specification",
  ],
  standardOrigin: ["Referência técnica", "Technical reference"],
  directiveOrigin: ["Diretiva / obrigação", "Directive / obligation"],
  noApproval: [
    "Compilação de requisitos e preparação documental. Não avalia o produto nem comprova conformidade.",
    "Compilation of requirements and document preparation. It does not assess the product or prove compliance.",
  ],
  unresolvedShort: ["Fonte / âmbito pendentes", "Source / scope pending"],
  savedGaps: ["Pendências registadas", "Recorded gaps"],
} as const;

export type ElementWorkspaceTextKey = keyof typeof text;
export const elementWorkspaceText = (
  language: "pt" | "en",
  key: ElementWorkspaceTextKey
) => text[key][language === "en" ? 1 : 0];

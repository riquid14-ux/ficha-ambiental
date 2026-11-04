export const leedStrategyCopy = {
  title: { pt: "Estratégia inicial LEED", en: "Initial LEED strategy" },
  eyebrow: {
    pt: "Origem, cenário e oportunidades",
    en: "Source, scenario and opportunities",
  },
  intro: {
    pt: "A importação é a referência inicial. A seleção atual é uma hipótese de trabalho, não uma certificação atribuída.",
    en: "The import is the initial reference. The current selection is a working scenario, not an awarded certification.",
  },
  openScorecard: { pt: "Ajustar no scorecard", en: "Adjust in scorecard" },
  openMaterials: {
    pt: "Ver materiais e evidência",
    en: "View materials and evidence",
  },
  emptyTitle: {
    pt: "Ainda não há uma estratégia documentada",
    en: "No documented strategy yet",
  },
  emptyBody: {
    pt: "Importe o scorecard do projeto ou valide uma estrutura aprovada. Não são criados créditos nem pontos por defeito.",
    en: "Import the project scorecard or validate an approved structure. Credits and points are never created by default.",
  },
  initial: {
    pt: "Referência inicial importada",
    en: "Initial imported reference",
  },
  base: { pt: "Base", en: "Base" },
  gold: { pt: "Gold", en: "Gold" },
  platinum: { pt: "Platinum", en: "Platinum" },
  certified: { pt: "Certified", en: "Certified" },
  silver: { pt: "Silver", en: "Silver" },
  pts: { pt: "pts", en: "pts" },
  sourceNote: {
    pt: "Totais da origem, independentes das inclusões atuais. “Base” ou “pontos confirmados” no CSV não equivalem à revisão documental humana nesta aplicação.",
    en: "Source totals, independent of current selections. “Base” or “confirmed points” in the CSV do not equal human documentary verification in this app.",
  },
  noSource: {
    pt: "Sem origem importada para este projeto. Uma cópia estrutural não transfere pontos confirmados nem evidências de outro projeto.",
    en: "No imported source for this project. A structural copy does not transfer confirmed points or evidence from another project.",
  },
  unavailable: { pt: "Não disponível", en: "Unavailable" },
  partial: { pt: "subtotal numérico", en: "numeric subtotal" },
  unknownCells: {
    pt: "células sem valor numérico",
    en: "cells without a numeric value",
  },
  sourceTotal: {
    pt: "resumo guardado na importação",
    en: "summary saved at import",
  },
  sourceRows: {
    pt: "linhas de créditos importadas",
    en: "imported credit rows",
  },
  mismatch: {
    pt: "O resumo de origem e as linhas numéricas diferem; reveja o CSV antes de usar este total.",
    en: "The source summary and numeric rows differ; review the CSV before using this total.",
  },
  current: { pt: "Pontos no cenário atual", en: "Points in current scenario" },
  currentNote: {
    pt: "Só créditos incluídos, com o valor da coluna do nível escolhido. Zero mantém-se zero; vazios não herdam máximos.",
    en: "Included credits only, using the chosen level’s column. Zero stays zero; blanks do not inherit maxima.",
  },
  selected: { pt: "créditos incluídos", en: "included credits" },
  unknownSelected: {
    pt: "incluídos sem pontos numéricos",
    en: "included without numeric points",
  },
  target: { pt: "Nível-alvo", en: "Target level" },
  chosenColumn: { pt: "Coluna usada", en: "Column used" },
  baseCaution: {
    pt: "Não há coluna específica Certified/Silver no scorecard: é usada a Base, sem extrapolar Gold ou Platinum.",
    en: "There is no dedicated Certified/Silver column: Base is used without extrapolating Gold or Platinum.",
  },
  gap: {
    pt: "pontos em falta para o patamar-alvo",
    en: "points short of target threshold",
  },
  thresholdMet: {
    pt: "Patamar numérico atingido no cenário — sujeito a requisitos, evidências e revisão oficial.",
    en: "Numeric threshold met in the scenario — subject to requirements, evidence and official review.",
  },
  verified: { pt: "Verificados documentalmente", en: "Documentary verified" },
  verifiedNote: {
    pt: "Créditos incluídos com decisão humana “conforme” e ligação explícita de evidência. Não são pontos atribuídos pelo GBCI.",
    en: "Included credits with a human “conform” decision and an explicit evidence link. These are not GBCI-awarded points.",
  },
  unverified: {
    pt: "pts do cenário ainda sem essa verificação",
    en: "scenario pts without that verification yet",
  },
  extras: { pt: "Extras fora do cenário", en: "Extras outside scenario" },
  extrasNote: {
    pt: "Soma teórica dos máximos conhecidos de créditos não incluídos. Não é elegibilidade confirmada nem uma soma garantida.",
    en: "Theoretical sum of known maxima for excluded credits. Not confirmed eligibility or a guaranteed sum.",
  },
  outside: { pt: "créditos fora do cenário", en: "credits outside scenario" },
  unknownMaximum: {
    pt: "máximos desconhecidos excluídos da soma",
    en: "unknown maxima excluded from sum",
  },
  headroom: {
    pt: "Margem nos créditos incluídos",
    en: "Headroom in included credits",
  },
  headroomNote: {
    pt: "Diferença entre máximo conhecido e pontos já contados, no mesmo crédito. Não conta duas vezes o cenário.",
    en: "Difference between known maximum and already-counted points within the same credit. The scenario is not counted twice.",
  },
  unknownHeadroom: {
    pt: "créditos sem margem calculável",
    en: "credits without calculable headroom",
  },
  caution: {
    pt: "Não somamos cenário + extras + margem como previsão. Alternativas, limites por categoria, versão LEED e pré-requisitos precisam de validação pelo LEED AP/GBCI.",
    en: "We do not add scenario + extras + headroom into a forecast. Alternatives, category caps, LEED version and prerequisites require LEED AP/GBCI validation.",
  },
  prerequisites: { pt: "Pré-requisitos", en: "Prerequisites" },
  verifiedPrerequisites: {
    pt: "com decisão humana e evidência",
    en: "with human decision and evidence",
  },
  prerequisiteNote: {
    pt: "Obrigatórios, sempre com zero pontos. A verificação documental não substitui aprovação oficial.",
    en: "Mandatory, always zero points. Documentary verification does not replace official approval.",
  },
  materials: { pt: "Materiais no dossiê", en: "Materials in dossier" },
  conformMaterials: {
    pt: "com decisão humana conforme",
    en: "with human conform decision",
  },
  installed: { pt: "registados como instalados", en: "recorded as installed" },
  materialsNote: {
    pt: "Um material conforme apoia a evidência, mas não atribui automaticamente um crédito.",
    en: "A conform material supports evidence but does not automatically award a credit.",
  },
  contribution: {
    pt: "Contribuição por categoria",
    en: "Contribution by category",
  },
  contributionNote: {
    pt: "Expanda uma categoria e um crédito para ver os requisitos e a estratégia importados. Os textos de origem são preservados no idioma do CSV.",
    en: "Expand a category and a credit to see imported requirements and strategy. Source text is preserved in the CSV’s original language.",
  },
  category: { pt: "Categoria", en: "Category" },
  uncategorized: { pt: "Sem categoria", en: "Uncategorized" },
  share: { pt: "do cenário", en: "of scenario" },
  details: { pt: "Detalhes do crédito", en: "Credit details" },
  included: { pt: "Incluído", en: "Included" },
  excluded: { pt: "Fora do cenário", en: "Outside scenario" },
  prerequisite: { pt: "Pré-requisito · 0 pts", en: "Prerequisite · 0 pts" },
  projectInfo: {
    pt: "Informação de projeto · 0 pts",
    en: "Project information · 0 pts",
  },
  humanVerified: {
    pt: "Verificação documental humana",
    en: "Human documentary verification",
  },
  pendingVerification: {
    pt: "Sem verificação documental humana",
    en: "No human documentary verification",
  },
  noPoints: {
    pt: "Sem valor numérico nesta coluna; não contado",
    en: "No numeric value in this column; not counted",
  },
  maximum: { pt: "Máximo da origem", en: "Source maximum" },
  counted: { pt: "Contado neste cenário", en: "Counted in this scenario" },
  importedPoints: { pt: "Pontos da origem", en: "Source points" },
  zeroNote: {
    pt: "A origem define zero neste cenário. Incluir o crédito não o substitui pelo máximo.",
    en: "The source specifies zero in this scenario. Including the credit does not replace it with the maximum.",
  },
  capNote: {
    pt: "O valor da coluna excede o máximo conhecido; o cenário foi limitado ao máximo e requer revisão.",
    en: "The column value exceeds the known maximum; the scenario has been capped and requires review.",
  },
  capped: {
    pt: "créditos limitados ao máximo conhecido",
    en: "credits capped at known maximum",
  },
  requirement: { pt: "Requisitos importados", en: "Imported requirements" },
  strategy: { pt: "Estratégia importada", en: "Imported strategy" },
  aim: { pt: "Objetivo", en: "Aim" },
  deliverables: { pt: "Entregáveis", en: "Deliverables" },
  responsible: { pt: "Responsável", en: "Responsible party" },
  comments: { pt: "Comentários do projeto", en: "Project comments" },
  evidence: { pt: "Abrir evidência de origem", en: "Open source evidence" },
  noEvidence: {
    pt: "Sem ligação de evidência explícita",
    en: "No explicit evidence link",
  },
  noImportedDetail: {
    pt: "Sem requisitos ou estratégia nesta linha da origem. Consultar o scorecard e o LEED AP.",
    en: "No requirements or strategy in this source row. Consult the scorecard and LEED AP.",
  },
  expandCredits: {
    pt: "Expandir créditos e detalhes",
    en: "Expand credits and details",
  },
  count: { pt: "itens", en: "items" },
  unknownLevel: { pt: "Nível não definido", en: "Level not defined" },
} as const;
export type LeedStrategyCopyKey = keyof typeof leedStrategyCopy;

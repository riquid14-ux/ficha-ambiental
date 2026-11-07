const text = {
  settings: ["Definições da matriz", "Matrix settings"],
  endGoal: ["Objetivo final", "End goal"],
  comparable: ["Só limites comparáveis", "Comparable limits only"],
  noComparableLimit: ["Sem limiar comparável", "No comparable limit"],
  incomparable: [
    "Unidades / âmbito / base não comparáveis",
    "Units / scope / basis not comparable",
  ],
  moreIndicators: ["indicadores no detalhe", "indicators in detail"],
  openElement: ["Ver detalhe do elemento", "View element detail"],
  scopePending: ["Fonte / âmbito por confirmar", "Source / scope unconfirmed"],
  notMapped: ["Sem correspondência mapeada", "No mapped relationship"],
  pendingMark: ["? por confirmar", "? unconfirmed"],
  excluded: ["Não aplicável / fora do âmbito", "Not applicable / out of scope"],
  legend: [
    "× requisitos associados · ? fonte ou âmbito por confirmar · — sem correspondência mapeada · N/A não aplicável ou fora do âmbito. Clique numa célula para consultar requisitos, fontes, versões e documentos. Os indicadores não são aprovações.",
    "× linked requirements · ? source or scope unconfirmed · — no mapped relationship · N/A not applicable or out of scope. Click a cell to view requirements, sources, versions and documents. Indicators are not approvals.",
  ],
  endGoalHelp: [
    "O objetivo mostra apenas limites numéricos confirmados, sem conflito e comparáveis na mesma métrica, unidade, âmbito e base. O detalhe mantém todas as fontes e ressalvas; sem dados não é inferido um valor.",
    "The end goal shows only confirmed, non-conflicting numerical limits comparable within the same metric, unit, scope and basis. Detail retains every source and caveat; missing data never produces an inferred value.",
  ],
  saveStructureFirst: [
    "Guarde as alterações às linhas e colunas antes de editar as respetivas referências e fontes.",
    "Save row and column changes before editing their references and sources.",
  ],
} as const;

export const compactMatrixText = (
  language: "pt" | "en",
  key: keyof typeof text
) => text[key][language === "en" ? 1 : 0];

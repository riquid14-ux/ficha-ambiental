export const LEED_LEVELS = [
  { id: "certified", label: "Certified", minimumPoints: 40, maximumPoints: 49 },
  { id: "silver", label: "Silver", minimumPoints: 50, maximumPoints: 59 },
  { id: "gold", label: "Gold", minimumPoints: 60, maximumPoints: 79 },
  { id: "platinum", label: "Platinum", minimumPoints: 80, maximumPoints: null },
] as const;

export type LeedLevel = (typeof LEED_LEVELS)[number]["id"];
export type LeedLifecycleStage = "strategy" | "design" | "procurement" | "construction" | "commissioning" | "submission";
export type LeedTaskCadence = "one_off" | "biweekly" | "monthly" | "quarterly" | "on_change";
export type LeedScopeState = "whole_complete" | "core_shell" | "interior_fitout" | "operational";

export const LEED_LIFECYCLE_STAGES: Array<{ id: LeedLifecycleStage; label: string; description: string }> = [
  { id: "strategy", label: "Estratégia", description: "Definir âmbito, versão, meta, equipa e pressupostos de registo." },
  { id: "design", label: "Fase de projeto", description: "Coordenar requisitos, modelação, água, energia e documentação de design." },
  { id: "procurement", label: "Aquisição", description: "Confirmar produtos, EPD/HPD, declarações e referências do fornecedor." },
  { id: "construction", label: "Construção", description: "Recolher evidência de obra, resíduos, IAQ, materiais e alterações aprovadas." },
  { id: "commissioning", label: "Commissioning", description: "Planear, testar, registar problemas e fechar a verificação dos sistemas." },
  { id: "submission", label: "Submissão", description: "Rever dossier, validar pré-requisitos e preparar a emissão oficial." },
];

export const LEED_PATHWAYS: Array<{
  id: string;
  system: string;
  scopeStates: LeedScopeState[];
  label: string;
  description: string;
  caution: string;
}> = [
  {
    id: "v5-bdc-nc",
    system: "LEED v5 BD+C: New Construction",
    scopeStates: ["whole_complete"],
    label: "v5 · New Construction",
    description: "Para data center de edifício completo quando a área bruta entregue é maioritariamente utilizável.",
    caution: "Confirmar elegibilidade, prazo de registo e scorecard aplicável com o LEED AP/GBCI.",
  },
  {
    id: "v41-bdc-data-centers",
    system: "LEED v4.1 BD+C: Data Centers",
    scopeStates: ["whole_complete"],
    label: "v4.1 · Data Centers",
    description: "Percurso específico para data centers inteiros; adequado para comparar com o scorecard existente.",
    caution: "Exige scorecard e orientação oficiais da versão escolhida.",
  },
  {
    id: "v4-bdc-data-centers",
    system: "LEED v4 BD+C: Data Centers",
    scopeStates: ["whole_complete"],
    label: "v4 · Data Centers",
    description: "Percurso específico para data centers inteiros, útil quando o projeto está comprometido com esta versão.",
    caution: "Confirmar datas de elegibilidade e energia atualizada antes de registar.",
  },
  {
    id: "v5-bdc-core-shell",
    system: "LEED v5 BD+C: Core and Shell",
    scopeStates: ["core_shell"],
    label: "v5 · Core and Shell",
    description: "Para entregas faseadas onde uma parte material do edifício e MEP fica incompleta no momento de certificação.",
    caution: "A decisão depende da percentagem incompleta e do âmbito contratual efetivo.",
  },
  {
    id: "v41-bdc-core-shell",
    system: "LEED v4.1 BD+C: Core and Shell",
    scopeStates: ["core_shell"],
    label: "v4.1 · Core and Shell",
    description: "Alternativa Core and Shell para um projeto de construção com ocupação ou fit-out adiado.",
    caution: "Validar a regra 40/60 e a adaptação aplicável ao projeto.",
  },
  {
    id: "v4-bdc-core-shell",
    system: "LEED v4 BD+C: Core and Shell",
    scopeStates: ["core_shell"],
    label: "v4 · Core and Shell",
    description: "Alternativa Core and Shell quando a estratégia aprovada permanece em LEED v4.",
    caution: "Validar a regra 40/60 e os prazos da versão antes de registar.",
  },
  {
    id: "v5-idc-commercial-interiors",
    system: "LEED v5 ID+C: Commercial Interiors",
    scopeStates: ["interior_fitout"],
    label: "v5 · Commercial Interiors",
    description: "Para um fit-out interior autónomo dentro de um edifício maior, quando o âmbito não é de edifício completo.",
    caution: "Confirmar a elegibilidade do fit-out e a fronteira do projeto com GBCI.",
  },
  {
    id: "v5-om-existing-buildings",
    system: "LEED v5 O+M: Existing Buildings",
    scopeStates: ["operational"],
    label: "v5 · Operations + Maintenance",
    description: "Para edifícios que já operam; o acompanhamento de desempenho deve ser coordenado com a operação e a fonte de dados corporativa.",
    caution: "Não usar para substituir uma certificação de construção em curso.",
  },
];

export function pathwaysForScope(scope: LeedScopeState) {
  return LEED_PATHWAYS.filter((pathway) => pathway.scopeStates.includes(scope));
}

export function getLeedLevel(points: number) {
  return [...LEED_LEVELS].reverse().find((level) => points >= level.minimumPoints) || null;
}

export function pointsToNextLeedLevel(points: number) {
  const nextLevel = LEED_LEVELS.find((level) => points < level.minimumPoints);
  return nextLevel ? Math.max(0, nextLevel.minimumPoints - points) : 0;
}

export function getLeedTaskTemplates() {
  return [
    {
      title: "Confirmar estratégia, versão e fronteira da certificação",
      lifecycleStage: "strategy" as const,
      cadence: "one_off" as const,
      responsibleName: "LEED AP / Project team",
      externalSystem: "manual" as const,
      notes: "Registar a decisão de sistema LEED, regra 40/60, âmbito de projeto, meta e pressupostos aprovados.",
    },
    {
      title: "Atualizar relatório ESQ",
      lifecycleStage: "design" as const,
      cadence: "biweekly" as const,
      responsibleName: "Equipa ESQ",
      externalSystem: "acc" as const,
      notes: "Consolidar a atualização bi-semanal na fonte documental corporativa e ligar a referência ao scorecard aplicável.",
    },
    {
      title: "Confirmar sistema de aproveitamento de águas pluviais",
      lifecycleStage: "design" as const,
      cadence: "one_off" as const,
      responsibleName: "MEP / Sustentabilidade",
      externalSystem: "acc" as const,
      notes: "Confirmar capacidade, utilização prevista, cálculos, desenho e evidência de produto antes de assumir qualquer ponto.",
    },
    {
      title: "Registo de produtos, EPDs e declarações de materiais",
      lifecycleStage: "procurement" as const,
      cadence: "on_change" as const,
      responsibleName: "Procurement / Empreiteiro",
      externalSystem: "sharepoint" as const,
      notes: "Cada produto efetivamente proposto ou instalado deve ser associado ao material, ao fornecedor e à referência corporativa.",
    },
    {
      title: "Plano de gestão de resíduos e rastreabilidade de obra",
      lifecycleStage: "construction" as const,
      cadence: "monthly" as const,
      responsibleName: "GC / Ambiente",
      externalSystem: "acc" as const,
      notes: "Verificar que a evidência de resíduos, destinos e alterações de material se mantém rastreável na fonte de origem.",
    },
    {
      title: "Plano e evidência de commissioning",
      lifecycleStage: "commissioning" as const,
      cadence: "on_change" as const,
      responsibleName: "CxA / MEP",
      externalSystem: "acc" as const,
      notes: "Ligar OPR, BOD, plano de commissioning, checklists, testes, issues log e relatório final à evidência externa.",
    },
    {
      title: "Revisão de pré-submissão LEED",
      lifecycleStage: "submission" as const,
      cadence: "one_off" as const,
      responsibleName: "LEED AP / Dono de Obra",
      externalSystem: "manual" as const,
      notes: "Fechar pré-requisitos, créditos selecionados, lacunas, responsáveis e referências antes da submissão oficial.",
    },
  ];
}

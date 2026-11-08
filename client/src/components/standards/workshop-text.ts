import type { WorkshopColumn } from "@shared/project-standards-workshop";
const text = {
  title: ["Matriz de Standards · Workshop", "Standards matrix · Workshop"],
  intro: [
    "Atributos de construção, fontes e decisões por projeto. Estados registados pela equipa — sem conclusões automáticas.",
    "Construction attributes, sources and project decisions. Team-recorded states — no automatic conclusions.",
  ],
  boundary: [
    "Matriz técnica independente da avaliação ISO corporativa. Não certifica, não atribui pontos LEED e não mistura construção SIN04 com operação SIN01.",
    "Technical matrix independent from corporate ISO assessment. It does not certify, award LEED points or mix SIN04 construction with SIN01 operations.",
  ],
  provenance: [
    "PROPOSTA · Origem: workshop SIN04. Textos Orange são fonte exclusiva SIN04, não requisitos de SIN02/SIN05–SIN07. As células dos restantes edifícios são transcrição da fonte, não confirmação de aplicabilidade. Rever antes de decidir.",
    "PROPOSAL · Source: SIN04 workshop. Orange text is SIN04-only source material, not SIN02/SIN05–SIN07 requirements. Other building cells transcribe the source, not confirmed applicability. Review before deciding.",
  ],
  unsaved: [
    "Pré-visualização do baseline: nenhuma linha guardada. Admin deve preparar e confirmar o seed antes de editar.",
    "Baseline preview: no rows saved. Admin must stage and confirm the seed before editing.",
  ],
  readOnly: [
    "Apenas consulta. Só Admin pode editar e confirmar importações.",
    "Read-only. Only Admin may edit and confirm imports.",
  ],
  seed: ["Preparar seed (47 atributos)", "Stage seed (47 attributes)"],
  import: ["Importar Excel / CSV / JSON", "Import Excel / CSV / JSON"],
  exportCsv: ["Exportar CSV", "Export CSV"],
  exportExcel: ["Exportar Excel", "Export Excel"],
  compact: ["Matriz compacta", "Compact matrix"],
  full: ["Visão completa · 18 colunas", "Full view · 18 columns"],
  summary: ["Resumo por tema", "Summary by theme"],
  references: ["Referências", "References"],
  history: ["Histórico", "History"],
  legacy: ["Matriz anterior · por elemento", "Previous matrix · by element"],
  workshop: ["Workshop · por atributo", "Workshop · by attribute"],
  all: ["Todos", "All"],
  search: ["Pesquisar atributo / decisão", "Search attribute / decision"],
  theme: ["Tema", "Theme"],
  status: ["Estado", "Status"],
  lead: ["Responsável", "Lead"],
  building: ["Edifício", "Building"],
  buildingState: ["Estado no edifício", "Building state"],
  applicable: ["Core / Option (fonte)", "Core / Option (source)"],
  empty: [
    "Sem atributos para estes filtros.",
    "No attributes match these filters.",
  ],
  loading: ["A carregar matriz…", "Loading matrix…"],
  refresh: ["Atualizar", "Refresh"],
  error: ["Não foi possível carregar a matriz.", "Could not load the matrix."],
  save: ["Guardar revisão", "Save revision"],
  cancel: ["Cancelar", "Cancel"],
  close: ["Fechar", "Close"],
  saved: ["Revisão guardada e auditada.", "Revision saved and audited."],
  total: ["Total", "Total"],
  details: ["Abrir atributo", "Open attribute"],
  blank: ["Vazio na fonte", "Blank in source"],
  draft: [
    "Rascunho de importação · revisão necessária",
    "Import draft · review required",
  ],
  draftHelp: [
    "O rascunho não substitui as linhas guardadas. Compare alterações, reveja as 18 colunas e confirme explicitamente. A matriz anterior por elemento será preservada.",
    "The draft does not replace saved rows. Compare changes, review all 18 columns and explicitly confirm. The previous element matrix will be preserved.",
  ],
  preview: ["Ver pré-visualização", "View preview"],
  current: ["Ver matriz guardada", "View saved matrix"],
  confirm: ["Confirmar aplicação do rascunho", "Confirm applying draft"],
  confirmed: [
    "Revi os dados e confirmo a aplicação como PROPOSTA.",
    "I reviewed the data and confirm applying it as a PROPOSAL.",
  ],
  overwrite: [
    "Confirmo substituir apenas o workshop guardado neste projeto; a matriz anterior fica intacta.",
    "I confirm replacing only the saved workshop in this project; the previous matrix stays intact.",
  ],
  discard: ["Descartar rascunho", "Discard draft"],
  replaceDraft: [
    "Já existe um rascunho. Confirma substituí-lo? A matriz guardada não será alterada.",
    "A draft already exists. Replace it? The saved matrix will not change.",
  ],
  added: ["Novos", "Added"],
  removed: ["Removidos", "Removed"],
  changed: ["Alterados", "Changed"],
  identical: ["Sem diferenças de conteúdo.", "No content differences."],
  revision: ["Revisão", "Revision"],
  source: ["Origem", "Source"],
  dirty: [
    "Existem alterações não guardadas. Descartar?",
    "There are unsaved changes. Discard?",
  ],
  historyEmpty: [
    "Sem alterações auditadas neste workshop.",
    "No audited changes in this workshop.",
  ],
  historyLimit: [
    "Últimas 200 entradas auditadas.",
    "Latest 200 audited entries.",
  ],
  oldValue: ["Valor anterior", "Previous value"],
  newValue: ["Novo valor", "New value"],
  fileLimit: [
    "Máximo 2 MB. Excel: folha Matrix, cabeçalho linha 4, dados linha 5.",
    "Maximum 2 MB. Excel: Matrix sheet, header row 4, data from row 5.",
  ],
  tooLarge: ["Ficheiro excede 2 MB.", "File exceeds 2 MB."],
} as const;
export function workshopText(lang: "pt" | "en", key: keyof typeof text) {
  return text[key][lang === "en" ? 1 : 0];
}
const columns: Record<WorkshopColumn, readonly [string, string]> = {
  id: ["ID", "ID"],
  theme: ["Tema", "Theme"],
  attribute: ["Atributo a definir", "Attribute to define"],
  industryStandard: ["Norma / benchmark", "Industry standard / benchmark"],
  leedRequirements: ["Requisitos LEED", "LEED requirements"],
  regulatory: ["Regulamentar / DCAPE", "Regulatory / DCAPE"],
  clientRequisites: [
    "Cliente · texto fonte SIN04",
    "Client · SIN04 source text",
  ],
  sin04Basis: ["Base de projeto SIN04", "SIN04 design basis"],
  gapStatus: ["Estado de alinhamento", "Gap status"],
  stageFixed: ["Fase de fecho", "Stage fixed"],
  lead: ["Responsável", "Lead"],
  support: ["Apoio", "Support"],
  cluster: ["Cluster", "Cluster"],
  sin04: ["SIN04 (fonte)", "SIN04 (source)"],
  sin05: ["SIN05 (fonte)", "SIN05 (source)"],
  sin06: ["SIN06 (fonte)", "SIN06 (source)"],
  sin07: ["SIN07 (fonte)", "SIN07 (source)"],
  decisionNextStep: ["Decisão / próximo passo", "Decision / next step"],
};
export function workshopColumnText(lang: "pt" | "en", key: WorkshopColumn) {
  return columns[key][lang === "en" ? 1 : 0];
}
const statusPt: Record<string, string> = {
  Aligned: "Alinhado",
  Gap: "Gap",
  Conflict: "Conflito",
  "Not defined": "Por definir",
  "To check": "A verificar",
};
export function workshopStatusText(lang: "pt" | "en", value: string) {
  return lang === "pt" ? statusPt[value] || value : value;
}
const themePt: Record<string, string> = {
  Governance: "Governação",
  "Energy & efficiency": "Energia e eficiência",
  "Power & data": "Potência e dados",
  "Heat reuse": "Reutilização de calor",
  "Cooling & refrigerants": "Arrefecimento e refrigerantes",
  Water: "Água",
  "Materials & carbon": "Materiais e carbono",
  "Noise & air": "Ruído e ar",
  "Biodiversity & landscape": "Biodiversidade e paisagem",
  "Construction env. mgmt": "Gestão ambiental da construção",
  Reporting: "Reporte",
  "Certification & finance": "Certificação e financiamento",
  Client: "Cliente",
};
export function workshopThemeText(lang: "pt" | "en", value: string) {
  return lang === "pt" ? themePt[value] || value : value;
}

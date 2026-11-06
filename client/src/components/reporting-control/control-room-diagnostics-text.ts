const text = {
  title: ["Diagnóstico semanal", "Weekly diagnostics"],
  subtitle: [
    "Onde intervir e o que mudou nos valores entregues.",
    "Where to act and what changed in submitted values.",
  ],
  expand: ["Mostrar diagnóstico", "Show diagnostics"],
  collapse: ["Recolher diagnóstico", "Collapse diagnostics"],
  weekly: ["Entregas por semana", "Deliveries by week"],
  weeklyHint: [
    "Clique numa barra para abrir essa fila. Entregue inclui as fichas aprovadas e por rever; barras independentes, não somáveis.",
    "Select a bar to open its queue. Delivered includes approved and pending-review forms; separate bars, not additive.",
  ],
  delivered: ["Entregue", "Delivered"],
  approved: ["GC aprovada", "GC approved"],
  review: ["Por rever", "Pending review"],
  overdue: ["Por entregar · atraso", "Undelivered · overdue"],
  pending: ["Por entregar · no prazo", "Undelivered · within deadline"],
  future: ["Futuro", "Future"],
  expected: ["Esperado", "Expected"],
  actions: ["ações", "actions"],
  queue: ["Próximas ações", "Next actions"],
  noActions: [
    "Sem ações pendentes no recorte selecionado.",
    "No pending actions in the selected scope.",
  ],
  matrix: ["Empresas × semanas", "Companies × weeks"],
  matrixHint: [
    "Entregue / esperado · ações pendentes. Selecione a célula para ver todas as tarefas dessa empresa e semana.",
    "Delivered / expected · pending actions. Select a cell to see all tasks for that company and week.",
  ],
  unknown: ["Sem obrigação avaliável", "No assessable obligation"],
  noTasks: ["Sem tarefa nesta semana", "No task for this week"],
  values: ["KPI · valores reais", "KPI · actual values"],
  metric: ["Métrica e unidade", "Metric and unit"],
  noMetric: [
    "Sem métricas disponíveis para este recorte.",
    "No metrics available in this scope.",
  ],
  noValue: ["Sem valor entregue", "No submitted value"],
  missingUnit: ["Unidade não definida", "Unit not defined"],
  sum: ["Soma das empresas nesta semana", "Company sum within this week"],
  average: [
    "Média das empresas nesta semana",
    "Company average within this week",
  ],
  none: [
    "Sem agregado seguro · consulte os valores na origem",
    "No safe aggregate · inspect source values",
  ],
  samples: ["empresas com valor", "companies with a value"],
  coverageUnknown: ["Cobertura desconhecida", "Unknown coverage"],
  partial: ["Amostra parcial", "Partial sample"],
  latestOnly: [
    "Contribuições entregues por semana no período: o último contributo entregue de cada empresa/projeto em cada semana. Semanas sem amostra não são zero.",
    "Delivered contributions by week within the period: each company/project's latest delivered contribution in each week. Unsampled weeks are not zero.",
  ],
  comparison: ["Variação entre semanas", "Week-to-week change"],
  noComparison: [
    "Sem duas semanas consecutivas com empresas comuns e valores comparáveis.",
    "No two consecutive weeks with common companies and comparable values.",
  ],
  comparisonHint: [
    "Só empresas comuns às duas semanas. Variação observada, não causa nem previsão de incidentes.",
    "Only companies common to both weeks. Observed change, not a cause or incident prediction.",
  ],
  zeroBase: [
    "Base zero · percentagem não calculável",
    "Zero baseline · percentage not calculable",
  ],
  source: ["Abrir origem", "Open source"],
  details: ["Detalhes e prazo", "Details and deadline"],
  sources: ["Valores e fontes", "Values and sources"],
  owner: ["Responsável", "Owner"],
  noOwner: ["Sem responsável", "Unassigned"],
  deadline: ["Prazo", "Deadline"],
  noDeadline: ["Prazo não definido", "Deadline not defined"],
  company: ["Empresa", "Company"],
  projectWide: ["Âmbito do projeto", "Project-wide scope"],
  week: ["Semana", "Week"],
  value: ["Valor", "Value"],
  recorded: ["Registado em", "Recorded at"],
  snapshot: ["Snapshot auditado", "Audited snapshot"],
  currentRecord: ["Registo disponível à data", "Record available as of date"],
  catalogUnavailable: [
    "Catálogo indisponível: valores preservados, sem somas inferidas.",
    "Catalogue unavailable: values retained, no inferred totals.",
  ],
  selected: ["Semana selecionada", "Selected week"],
  allWeeks: ["Todas as semanas", "All weeks"],
  reset: ["Limpar seleção semanal", "Clear weekly selection"],
  sourceLimits: [
    "Projetos desta página; sujeito aos limites da fonte. Snapshot auditado até à data de corte; sem snapshot, só valores de registos atualizados até essa data. Não reconstrói estados históricos.",
    "Projects on this page; subject to source limits. Audited snapshot up to the cutoff date; without a snapshot, only values from records updated by that date. Historical statuses are not reconstructed.",
  ],
  scale: ["Escala de entregas", "Delivery scale"],
  magnitude: [
    "Magnitude das barras · rótulos com valor assinado",
    "Bar magnitude · signed value labels",
  ],
  invalid: ["valores em falta ou inválidos", "missing or invalid values"],
} as const;
export type DiagnosticsTextKey = keyof typeof text;
export function diagnosticsText(
  language: "pt" | "en",
  key: DiagnosticsTextKey
): string {
  return text[key][language === "en" ? 1 : 0];
}

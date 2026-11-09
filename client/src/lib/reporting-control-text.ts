import type { ControlMetric, ControlTask, ControlWeek, ReportingKind, ReportingStatus } from "@shared/reporting-control";
const text = {
  title: ["Painel de controlo", "Reporting control room"],
  eyebrow: ["North Start · Administração", "North Start · Administration"],
  subtitle: [
    "Entregas, revisão e prazos internos — numa só leitura, por projeto e empresa.",
    "Deliveries, review and internal deadlines — one view, by project and company.",
  ],
  restricted: ["Acesso exclusivo de Admin.", "Admin access only."],
  allProjects: ["Todos os projetos", "All projects"],
  project: ["Projeto", "Project"],
  month: ["Mês de referência", "Reporting month"],
  asOf: ["Até à data (UTC)", "As of date (UTC)"],
  kind: ["Tipo", "Kind"],
  status: ["Estado", "Status"],
  company: ["Empresa", "Company"],
  all: ["Todos", "All"],
  export: ["Exportar CSV", "Export CSV"],
  configure: ["Configurar prazos", "Configure deadlines"],
  newEvent: ["Novo evento", "New event"],
  expected: ["Entregas esperadas", "Expected deliveries"],
  delivered: ["Entregues", "Delivered"],
  late: ["Por entregar em atraso", "Overdue undelivered"],
  review: ["Aguarda revisão GC", "GC pending review"],
  waste: ["e-GAR registadas", "Recorded e-GARs"],
  approved: ["GC aprovadas", "Approved GC forms"],
  planned: [
    "Entregas planeadas · períodos futuros",
    "Planned deliveries · future periods",
  ],
  includeFuture: ["Incluir períodos futuros", "Include future periods"],
  coverage: ["entregas / esperadas", "delivered / expected"],
  lateDelivered: ["Entrega tardia", "Late delivery"],
  weekly: ["Matriz semanal · GC e KPI", "Weekly matrix · GC and KPI"],
  week: ["Semana ISO", "ISO week"],
  weeklyHint: [
    "A semana pertence ao mês da segunda-feira ISO. Sem trabalho e períodos inativos não geram obrigações; buffers de acesso não contam.",
    "Weeks belong to the month of their ISO Monday. No-work and inactive periods do not generate obligations; access buffers do not count.",
  ],
  tasks: ["Entregáveis e próximos passos", "Deliverables and next steps"],
  source: ["Abrir origem", "Open source"],
  period: ["Período", "Period"],
  deadline: ["Prazo", "Deadline"],
  submitted: ["Registo / entrega", "Recorded / delivered"],
  collection: ["Recolha", "Collection"],
  owner: ["Responsável", "Owner"],
  missingDeadline: ["Prazo não definido", "Deadline not defined"],
  noOwner: ["Sem responsável", "Unassigned"],
  noCompany: ["Âmbito do projeto", "Project-wide scope"],
  empty: [
    "Sem registos para os filtros selecionados.",
    "No records match the selected filters.",
  ],
  noMetrics: [
    "Nenhum KPI entregue neste mês até à data. Não há valores a comparar.",
    "No KPI contribution delivered this month as of the selected date. No values to compare.",
  ],
  loading: ["A carregar o painel…", "Loading the control room…"],
  retry: ["Tentar novamente", "Retry"],
  metrics: [
    "KPI · último contributo entregue",
    "KPI · latest delivered contribution",
  ],
  value: ["Valor", "Value"],
  metric: ["Métrica", "Metric"],
  metricsHint: [
    "Valores reais do último contributo por empresa e projeto no mês; unidades separadas, sem somar rácios. A data de registo é mostrada. Sem comparação artificial com meses sem histórico.",
    "Actual values from the latest contribution per company and project in the month; separate units, no ratio totals. Recorded date is shown. No artificial comparison with months without history.",
  ],
  rules: ["Prazos configurados", "Configured deadlines"],
  newRule: ["Novo prazo", "New deadline"],
  edit: ["Editar", "Edit"],
  archive: ["Desativar", "Deactivate"],
  cancel: ["Cancelar", "Cancel"],
  save: ["Guardar", "Save"],
  saved: ["Configuração guardada.", "Configuration saved."],
  eventSaved: [
    "Evento guardado no calendário.",
    "Event saved to the calendar.",
  ],
  label: ["Título", "Title"],
  start: ["Vigente desde / data pontual", "Effective from / one-off date"],
  end: ["Até (opcional)", "Until (optional)"],
  cadence: ["Periodicidade", "Cadence"],
  dueDay: ["Dia de entrega", "Due day"],
  grace: ["Tolerância (dias)", "Grace days"],
  count: ["Quantidade esperada", "Expected count"],
  active: ["Ativo", "Active"],
  defaultTitle: [
    "Padrões internos da aplicação",
    "Application internal defaults",
  ],
  defaultsHint: [
    "GC e KPI: dia ISO da semana seguinte (1 = segunda-feira; 7 = domingo). Mensal: dia do mês seguinte, limitado ao último dia desse mês. Datas UTC inclusivas; tolerância acrescenta dias corridos. Padrões operacionais configuráveis, não prazos legais da APA.",
    "GC and KPI: ISO day of the following week (1 = Monday; 7 = Sunday). Monthly: day of the following month, clamped to its last day. Inclusive UTC dates; grace adds calendar days. Configurable operational defaults, not APA statutory deadlines.",
  ],
  ruleHint: [
    "Empresa vazia aplica a regra a todas as empresas elegíveis do projeto, sem criar atribuições. Uma ficha GC / contribuição KPI por semana; uma fiscalização por mês. Resíduos só têm quantidade esperada com regra explícita. Evento pontual cria um registo separado no calendário.",
    "Empty company applies the rule to all eligible companies in the project, without creating assignments. One GC form / KPI contribution per week; one inspection per month. Waste has expected counts only with an explicit rule. One-off events create a separate calendar record.",
  ],
  historical: [
    "As entregas usam a data real de submissão/registo; e-GAR usa createdAt, nunca a data de recolha. Estados GC atuais podem refletir revisão posterior à data selecionada; aprovação só conta após reviewedAt. Mensais preservam finalizações das revisões. Configurações são atuais, não reconstrução histórica de regras.",
    "Deliveries use actual submission/recording dates; e-GAR uses createdAt, never collection date. Current GC status may reflect a later review; approval counts only after reviewedAt. Monthly finalizations are preserved across revisions. Configuration is current, not historical rule reconstruction.",
  ],
  activation: [
    "Fiscalização mensal: uma ficha por projeto com módulo Ficha ativo a partir de novembro de 2026; meses anteriores só com regra explícita ou ficha existente. Não se inferem obrigações legais históricas.",
    "Monthly inspection: one form per project with the Form module enabled from November 2026; earlier months only with an explicit rule or existing form. No historic legal obligations are inferred.",
  ],
  noRules: [
    "Sem prazos manuais configurados. Pode criar uma regra ou ajustar os padrões internos.",
    "No manual deadlines configured. Create a rule or adjust internal defaults.",
  ],
  nextPage: ["Próximos projetos", "Next projects"],
  firstPage: ["Primeiros projetos", "First projects"],
  pageHint: [
    "Resumo apenas dos projetos nesta página (máximo 12). O CSV inclui apenas os registos filtrados desta página.",
    "Summary covers projects on this page only (maximum 12). CSV contains only filtered records on this page.",
  ],
  pendingEvent: ["Pendente", "Pending"],
  reportedEvent: ["Reportado", "Reported"],
  confirmedEvent: ["Confirmado", "Confirmed"],
  deliveredDate: ["Data real de entrega", "Actual delivery date"],
  eventDescription: ["Descrição (opcional)", "Description (optional)"],
  eventHint: [
    "Evento pontual real do calendário. Pode editar a data, o responsável e a entrega; não altera uma ficha GC, KPI, fiscalização ou e-GAR.",
    "Actual one-off calendar event. Edit its date, owner and delivery; this does not modify a GC form, KPI, inspection or e-GAR.",
  ],
  chooseProject: ["Selecione um projeto", "Select a project"],
  detail: ["Entregue / esperado", "Delivered / expected"],
  tonnes: ["t registadas", "t recorded"],
  invalidQuantity: [
    "quantidades inválidas excluídas",
    "invalid quantities excluded",
  ],
  weekly_gc: ["Ficha semanal GC · EE", "Weekly GC form · EE"],
  weekly_kpi: ["KPI semanal · EE / EEP", "Weekly KPI · EE / EEP"],
  monthly_inspection: ["Fiscalização mensal · RAA", "Monthly inspection · RAA"],
  custom: ["Evento / prazo manual", "Manual event / deadline"],
  missing: ["Em falta · ainda no prazo", "Missing · still within deadline"],
  pending_review: ["Entregue · aguarda revisão", "Delivered · pending review"],
  draft: ["Rascunho / devolvida", "Draft / returned"],
  not_expected: ["Não esperado", "Not expected"],
  upcoming: ["Período futuro", "Future period"],
  no_work: ["Semana sem trabalho", "No-work week"],
  outside_period: ["Fora do período ativo", "Outside active period"],
  internal_default: [
    "Prazo interno configurável",
    "Configurable internal deadline",
  ],
  configured: ["Prazo manual", "Manual deadline"],
  unconfigured: ["Sem obrigação configurada", "No configured obligation"],
  recorded: ["Registo efetivo", "Actual record"],
  weeklyCadence: ["Semanal", "Weekly"],
  monthlyCadence: ["Mensal", "Monthly"],
  oneOffCadence: ["Pontual", "One-off"],
  needsAction: ["Precisa de ação", "Needs action"],
  actionHint: [
    "Em falta, em atraso, rascunhos e entregas por rever. Períodos futuros ficam fora desta vista.",
    "Missing, overdue, drafts and deliveries awaiting review. Future periods are excluded from this view.",
  ],
  clearFilters: ["Limpar filtros", "Clear filters"],
  refresh: ["Atualizar", "Refresh"],
  shortcuts: ["Filtrar por módulo", "Filter by module"],
  shortcutGc: ["GC semanal", "Weekly GC"],
  shortcutKpi: ["KPI semanal", "Weekly KPI"],
  shortcutInspection: ["Fiscalização", "Inspection"],
  shortcutWaste: ["e-GAR", "e-GAR"],
  actionCount: ["por tratar", "need attention"],
  details: ["Ver detalhes", "View details"],
  configureTask: [
    "Configurar responsável / prazo",
    "Configure owner / deadline",
  ],
  taskConfigHint: [
    "A configuração aplica-se à regra do período, não altera a entrega. Confirme a vigência antes de guardar um novo prazo.",
    "Configuration applies to the period's rule and does not modify the delivery. Confirm the effective dates before saving a new deadline.",
  ],
  listView: ["Pendências e entregas", "Actions and deliveries"],
  matrixView: ["Matriz semanal", "Weekly matrix"],
  metricsView: ["Valores KPI", "KPI values"],
  legend: ["Legenda de estados", "Status legend"],
  previous: ["Página anterior", "Previous page"],
  next: ["Página seguinte", "Next page"],
  methodology: [
    "Critérios e calendário interno",
    "Methodology and internal calendar",
  ],
  decisionTitle: ["O que exige uma decisão hoje", "What needs a decision today"],
  decisionHint: ["Indicadores do mês, área e empresa selecionados. O filtro de estado afeta a fila, não esconde o contexto.", "Indicators for the selected month, area and company. Status filters affect the queue, not its context."],
  operationalCoverage: ["Cobertura de entregas", "Delivery coverage"],
  onTime: ["Entregas a tempo", "On-time deliveries"],
  onTimeHint: ["Só entregas unitárias com data real e prazo, incluindo tolerância. Sem amostra = sem percentagem.", "Only single deliveries with actual dates and deadlines, including grace. No sample = no percentage."],
  closed: ["Concluídas no módulo", "Completed in source module"],
  unresolved: ["Por concluir", "Still to complete"],
  remaining: ["entregas por completar", "deliveries to complete"],
  ownerCoverage: ["Com responsável identificado", "With an identified owner"],
  noSample: ["Sem amostra avaliável", "No evaluable sample"],
  coverageHint: ["Entregues / esperadas nos períodos iniciados. Não é um indicador de cumprimento legal ou certificação.", "Delivered / expected in started periods. This is not legal compliance or certification."],
  companyCoverage: ["Onde concentrar o acompanhamento", "Where to focus follow-up"],
  companyCoverageHint: ["Cobertura por empresa e projeto. Concluídas: GC aprovadas, fiscalização finalizada, KPI entregue e eventos com entrega registada. Recebidas em revisão não estão concluídas; não se infere revisão técnica dos KPI.", "Coverage by company and project. Completed: approved GC, finalized inspection, delivered KPI and events with a recorded delivery. Received under review is not completed; KPI technical review is not inferred."],
  trend: ["Ritmo semanal de entrega", "Weekly delivery pace"],
  trendHint: ["GC e KPI por semana ISO do mês. Barras na mesma escala; semanas futuras são planeamento, não falhas.", "GC and KPI by ISO week in the month. Bars share one scale; future weeks are planning, not failures."],
  quality: ["Qualidade e rastreabilidade", "Quality and traceability"],
  qualityHint: ["Lacunas dos registos disponíveis; não mede conformidade técnica.", "Gaps in available records; this does not measure technical conformity."],
  kpiValuesValid: ["Valores KPI numéricos", "Numeric KPI values"],
  kpiHistorical: ["Valores KPI com snapshot auditado", "KPI values with audited snapshot"],
  notAssigned: ["Entregáveis sem responsável", "Deliverables without owner"],
  noObligation: ["Áreas sem expectativa configurada", "Areas without configured expectations"],
  nextStep: ["Próximo passo", "Next step"],
  nextReview: ["Rever a ficha entregue e registar a decisão na origem.", "Review the delivered form and record the decision at source."],
  nextDraft: ["Completar o rascunho e submeter na origem.", "Complete the draft and submit at source."],
  nextLate: ["Contactar o responsável e regularizar a entrega em falta.", "Contact the owner and resolve the overdue delivery."],
  nextMissing: ["Preparar a entrega antes do prazo indicado.", "Prepare the delivery before the stated deadline."],
  nextClosed: ["Consultar o registo e a evidência na origem.", "View the record and evidence at source."],
  nextConfigure: ["Definir âmbito, responsável e prazo se necessário; não inferir atraso.", "Set scope, owner and deadline if needed; do not infer delay."],
  priorityQueue: ["Fila prioritária", "Priority queue"],
  priorityHint: ["Atrasos primeiro, depois rascunhos e revisões; cada ação mantém ligação ao módulo de origem.", "Overdue first, then drafts and reviews; every action links to its source module."],
  viewAll: ["Ver lista completa", "View full list"],
  periodCut: ["Recorte de período", "Period slice"],
  allPeriods: ["Todos os períodos do mês", "All periods in month"],
  futureSeparate: ["Planeamento futuro separado", "Future planning kept separate"],
  deliveryLegend: ["Recebidas", "Received"],
  pendingLegend: ["Por receber", "Not yet received"],
  leedReports: ["Relatórios de obra · ESQ / IAQ", "Site reports · ESQ / IAQ"],
  leedHint: ["Períodos sobrepostos ao mês selecionado, apenas no projeto ativo. Finalização não significa certificação LEED.", "Periods overlapping the selected month, in the active project only. Finalization does not mean LEED certification."],
  leedSelectProject: ["Selecione um projeto de construção para consultar ESQ / IAQ. Não se agregam empresas fora do âmbito autorizado.", "Select a construction project to view ESQ / IAQ. Companies outside the authorized scope are not aggregated."],
  leedScheduleHint: ["Os prazos abaixo são configurações manuais, sem vínculo a uma entrega específica. Não são classificados como atraso de relatório.", "Deadlines below are manual settings, not linked to a specific delivery. They are not classified as overdue reports."],
  leedSnapshotHint: ["Completude e ações são a situação atual guardada. Para datas históricas, esses indicadores não são reconstruídos nem apresentados.", "Completeness and actions reflect the current saved state. For historical dates, those indicators are not reconstructed or displayed."],
  finalized: ["Finalizados", "Finalized"],
  assessedItems: ["Itens avaliados", "Assessed items"],
  activeActions: ["Ações abertas nos relatórios", "Open actions in reports"],
  photosIncomplete: ["Seleções fotográficas com metadados em falta", "Photo selections with missing metadata"],
  openReports: ["Abrir relatórios ESQ / IAQ", "Open ESQ / IAQ reports"],
  snapshotUnavailable: ["Completude histórica indisponível", "Historical completeness unavailable"],
  actualFinalized: ["Finalização real", "Actual finalization"],
  noLeedReports: ["Sem relatórios no período e empresa selecionados. Não se inferem entregas obrigatórias.", "No reports for the selected period and company. Required deliveries are not inferred."],
} as const;
export type ControlTextKey = keyof typeof text;
export function controlText(language: "pt" | "en", key: ControlTextKey) {
  return text[key][language === "en" ? 1 : 0];
}
export function controlKindText(language: "pt" | "en", kind: ReportingKind) {
  return controlText(language, kind);
}
export function controlStatusText(
  language: "pt" | "en",
  status: ReportingStatus
) {
  return controlText(language, status);
}
export function controlDate(value: number | null, language: "pt" | "en") {
  return value === null
    ? "—"
    : new Intl.DateTimeFormat(language === "en" ? "en-GB" : "pt-PT", {
        timeZone: "UTC",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(value));
}

/** Operational delivery coverage, never conformity. Future and unconfigured slots
 * cannot inflate the denominator. Multi-delivery tasks are excluded from timing
 * because their latest date cannot establish the punctuality of every delivery. */
export function controlDecisionData(tasks: ControlTask[], weeks: ControlWeek[], metrics: ControlMetric[]) {
  const expectedTasks = tasks.filter(task => task.expectedCount > 0 && task.status !== "upcoming" && task.status !== "not_expected" && task.reason !== "recorded");
  const totals = (rows: ControlTask[]) => ({
    expected: rows.reduce((sum, task) => sum + task.expectedCount, 0),
    delivered: rows.reduce((sum, task) => sum + Math.min(task.deliveredCount, task.expectedCount), 0),
    closed: rows.filter(task => task.status === "delivered").reduce((sum, task) => sum + Math.min(task.deliveredCount, task.expectedCount), 0),
    actions: rows.filter(task => ["late", "missing", "draft", "pending_review"].includes(task.status)).length,
  });
  const timed = expectedTasks.filter(task => task.expectedCount === 1 && task.deliveredCount >= 1 && task.submittedAt !== null && task.graceUntil !== null);
  const groups = new Map<string, { key: string; projectId: number; projectCode: string; companyId: number | null; companyName: string | null; tasks: ControlTask[] }>();
  for (const task of expectedTasks) {
    const key = `${task.projectId}:${task.companyId ?? "project"}`;
    const group = groups.get(key) ?? { key, projectId: task.projectId, projectCode: task.projectCode, companyId: task.companyId, companyName: task.companyName, tasks: [] };
    group.tasks.push(task);
    groups.set(key, group);
  }
  const companies = Array.from(groups.values()).map(({ tasks: rows, ...group }) => ({ ...group, ...totals(rows) })).sort((a, b) => b.actions - a.actions || a.projectCode.localeCompare(b.projectCode));
  return {
    ...totals(expectedTasks),
    expectedTasks: expectedTasks.length,
    ownerAssigned: expectedTasks.filter(task => task.ownerId !== null && !!task.ownerName).length,
    onTime: timed.filter(task => task.submittedAt! <= task.graceUntil!).length,
    timed: timed.length,
    future: tasks.filter(task => task.status === "upcoming").reduce((sum, task) => sum + task.expectedCount, 0),
    unconfigured: tasks.filter(task => task.reason === "unconfigured").length,
    numericMetrics: metrics.filter(metric => metric.value !== null && /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(metric.value.trim()) && Number.isFinite(Number(metric.value.trim().replace(",", ".")))).length,
    auditedMetrics: metrics.filter(metric => metric.historicalSnapshot).length,
    metricCount: metrics.length,
    companies,
    weeks: weeks.map(week => {
      const rows = expectedTasks.filter(task => task.weekKey === week.key && ["weekly_gc", "weekly_kpi"].includes(task.kind));
      return { ...week, ...totals(rows), future: tasks.filter(task => task.weekKey === week.key && task.status === "upcoming").reduce((sum, task) => sum + task.expectedCount, 0) };
    }),
  };
}

export function controlNextStep(task: ControlTask): ControlTextKey {
  if (task.reason === "unconfigured" || task.status === "not_expected") return "nextConfigure";
  if (task.status === "pending_review") return "nextReview";
  if (task.status === "draft") return "nextDraft";
  if (task.status === "late") return "nextLate";
  if (task.status === "missing" || task.status === "upcoming") return "nextMissing";
  return "nextClosed";
}

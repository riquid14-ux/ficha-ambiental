import type { ReportingKind, ReportingStatus } from "@shared/reporting-control";
const text = {
  title: ["Painel de controlo", "Reporting control room"],
  eyebrow: ["STAND · Administração", "STAND · Administration"],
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

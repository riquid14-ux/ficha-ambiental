const TEXT = {
  decisionTitle: ["Leitura para decidir", "Decision overview"],
  portfolioTitle: ["Projetos lado a lado", "Projects side by side"],
  operation: ["Operação · SIN01", "Operations · SIN01"],
  construction: ["Construção", "Construction"],
  project: ["Projeto", "Project"],
  annual: ["Ano de dados", "Data year"],
  monthlyPeriod: ["Mês de reporting", "Reporting month"],
  moduleMap: ["Estado dos módulos", "Module status"],
  moduleNote: [
    "Abra cada fonte para consultar registos e evidências.",
    "Open each source to inspect records and evidence.",
  ],
  sourceDetails: ["Âmbito e fontes", "Scope and sources"],
  scopeNote: [
    "Só fontes permitidas. Ausência de dados não é zero; progresso documental não é certificação.",
    "Permitted sources only. Missing data is not zero; documentary progress is not certification.",
  ],
  portfolioNote: [
    "Comparação da página atual. Unidades e períodos mantidos por projeto; operação não se soma à construção.",
    "Current-page comparison. Units and periods remain project-specific; operations are not added to construction.",
  ],
  limitedNote: [
    "A fonte mostra apenas o âmbito acessível nesta conta.",
    "The source shows only the scope accessible to this account.",
  ],
  trends: ["Tendências recentes", "Recent trends"],
  trendNote: [
    "Últimas seis semanas da série; cada ponto mantém o valor da fonte.",
    "Last six weeks of each series; each point retains its source value.",
  ],
  noTrend: [
    "Sem observações para uma tendência. Consulte o módulo para completar os registos.",
    "No observations for a trend. Open the module to complete the records.",
  ],
  lastReading: ["Última leitura", "Latest reading"],
  lastObserved: ["Último valor observado", "Latest observed value"],
  week: ["Semana", "Week"],
  observations: ["observações", "observations"],
  noSum: [
    "Valores semanais, não total acumulado.",
    "Weekly values, not a cumulative total.",
  ],
  reporting: ["Reporting e aprovações", "Reporting and approvals"],
  reportingNote: [
    "Entregas e aprovações são estados distintos.",
    "Delivery and approval are distinct states.",
  ],
  delivered: ["Entregue", "Delivered"],
  approved: ["Aprovado", "Approved"],
  expected: ["Previsto", "Expected"],
  pendingReview: ["Em revisão", "In review"],
  late: ["Prazos ultrapassados", "Overdue deadlines"],
  weekly: ["Ficha semanal", "Weekly sheet"],
  monthly: ["Relatório mensal", "Monthly report"],
  kpi: ["Indicadores semanais", "Weekly indicators"],
  waste: ["Resíduos", "Waste"],
  phases: ["Fases e medidas", "Phases and measures"],
  calendar: ["Calendário", "Calendar"],
  cert: ["Certificações", "Certifications"],
  siteReports: ["Reports ESQ / IAQ", "ESQ / IAQ reports"],
  otherDeliverable: ["Outros entregáveis", "Other deliverables"],
  records: ["registos", "records"],
  submittedWeeks: ["semanas com submissão", "weeks with submissions"],
  contributions: ["contribuições", "contributions"],
  assessed: ["avaliados", "assessed"],
  finalized: ["finalizados", "finalized"],
  nc: ["NC registadas", "Recorded NCs"],
  ncTitle: ["Fiscalização e LEED", "Inspections and LEED"],
  ncNote: [
    "NC por relatório, sem deduplicação entre fontes.",
    "NCs per report, without deduplication across sources.",
  ],
  period: ["Período", "Period"],
  updated: ["Atualizado", "Updated"],
  noDate: ["Sem data", "No date"],
  noReport: [
    "Sem relatório no mês selecionado",
    "No report for the selected month",
  ],
  phaseCurrent: ["Fase atual", "Current phase"],
  phaseUnknown: ["Fase por confirmar", "Phase to confirm"],
  globalProgress: ["Progresso global de medidas", "Overall measure progress"],
  phaseDocumentary: [
    "Progresso documental DCAPE",
    "DCAPE documentary progress",
  ],
  firstPendingPhase: [
    "Primeira fase com pendências",
    "First phase with pending measures",
  ],
  phaseCaveat: [
    "A fase indicada é a primeira com pendências documentais; não declara o estado real da obra.",
    "The indicated phase is the first with documentary items pending; it does not declare the actual construction stage.",
  ],
  constructionScope: ["Âmbito de construção", "Construction scope"],
  revision: ["Revisão", "Revision"],
  unknownUnits: [
    "Unidades por identificar / litros não quantificados",
    "Unidentified units / unquantified litres",
  ],
  rejected: ["Rejeitado", "Rejected"],
  draft: ["Rascunho", "Draft"],
  complete: ["medidas concluídas", "completed measures"],
  blockers: ["bloqueios", "blockers"],
  phaseAttention: ["Medidas a acompanhar", "Measures to follow up"],
  phaseEmpty: [
    "Sem medidas pendentes listadas nesta fonte.",
    "No pending measures listed in this source.",
  ],
  owner: ["Responsável", "Owner"],
  noOwner: ["Sem responsável", "No owner"],
  drill: ["Abrir detalhe", "Open detail"],
  actNow: ["Agir agora", "Act now"],
  actNote: [
    "Atrasos, revisão e bloqueios; prazos futuros ficam na agenda.",
    "Overdue items, review and blockers; future deadlines appear in the agenda.",
  ],
  actEmpty: [
    "Sem ações imediatas identificadas nas fontes legíveis.",
    "No immediate actions identified in readable sources.",
  ],
  guide: [
    "Referência do guia · não etiqueta oficial",
    "Guide reference · not an official label",
  ],
  eed: ["EED · eficiência reportada", "EED · reported efficiency"],
  noClass: ["Sem dados para classificar", "No data to classify"],
  coverage: ["meses de cobertura", "months of coverage"],
  threshold: ["Próximo limiar do guia", "Next guide threshold"],
  gap: ["Distância ao limiar", "Gap to threshold"],
  class: ["Classe de referência", "Reference class"],
  certNote: [
    "Valores anuais calculados a partir dos registos de Certificações, independentes da telemetria.",
    "Annual values calculated from Certification records, independent of telemetry.",
  ],
  renewable: ["Energia renovável", "Renewable energy"],
  heat: ["Calor reutilizado", "Reused heat"],
  checks: ["Verificações validadas", "Validated checks"],
  evidence: ["evidências", "evidence items"],
  leedPoints: ["Pontos LEED", "LEED points"],
  target: ["Objetivo", "Target"],
  points: ["pontos", "points"],
  level: ["Patamar calculado", "Calculated level"],
  noDeliveries: [
    "Sem entregas previstas nesta janela",
    "No deliveries expected in this window",
  ],
  confirmedPlanned: ["confirmados / planeados", "confirmed / planned"],
  demo: [
    "Dados de demonstração · não usados na classificação EED",
    "Demo data · not used for EED classification",
  ],
  telemetry: ["Telemetria operacional", "Operational telemetry"],
  telemetryNote: [
    "Observações datadas, não médias semanais nem totais anuais.",
    "Dated observations, not weekly averages or annual totals.",
  ],
  noTelemetry: [
    "Sem observações operacionais datadas.",
    "No dated operational observations.",
  ],
  comparison: ["Projeto / fase", "Project / phase"],
  latestIndicators: [
    "Indicadores e microtendências",
    "Indicators and microtrends",
  ],
  inspectionCert: [
    "Fiscalização / certificações",
    "Inspections / certifications",
  ],
  noSources: [
    "Sem fontes aplicáveis nesta vista",
    "No applicable sources in this view",
  ],
  source: ["Fonte", "Source"],
} as const;
export type DecisionTextKey = keyof typeof TEXT;
export function decisionText(language: string, key: DecisionTextKey): string {
  return TEXT[key][language === "en" ? 1 : 0];
}
export function humanDeliverable(
  label: string,
  kind: string,
  language: string
): string {
  const aliases: Record<string, DecisionTextKey> = {
    weekly_gc: "weekly",
    weekly_kpi: "kpi",
    monthly_inspection: "monthly",
    waste: "waste",
    custom: "otherDeliverable",
  };
  // Only replace machine identifiers, never overwrite a real authored title.
  const key =
    aliases[label.trim()] ?? (label.trim() ? undefined : aliases[kind]);
  return key
    ? decisionText(language, key)
    : label || decisionText(language, "otherDeliverable");
}
export function decisionDate(
  value: number | null | undefined,
  language: string
): string {
  return value == null || !Number.isFinite(value)
    ? decisionText(language, "noDate")
    : new Date(value).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT");
}
export function decisionNumber(
  value: number | null | undefined,
  language: string,
  digits = 2
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
        maximumFractionDigits: digits,
      }).format(value);
}
export function decisionMonth(
  year: number,
  month: number,
  language: string
): string {
  return new Date(year, month - 1, 1).toLocaleDateString(
    language === "en" ? "en-GB" : "pt-PT",
    { month: "short", year: "numeric" }
  );
}

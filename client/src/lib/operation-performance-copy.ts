export const performanceCopy = {
  timeline: [
    "Evolução de água, energia e carbono",
    "Water, energy and carbon over time",
  ],
  timelineNote: [
    "O período e a granularidade seguem os filtros do cockpit. Unidades distintas mantêm eixos separados.",
    "The period and grouping follow the cockpit filters. Different units keep separate axes.",
  ],
  energy: ["Energia do site e TI", "Site and IT energy"],
  power: ["Potência do site e carga TI", "Site power and IT load"],
  water: ["Consumo de água", "Water consumption"],
  carbon: ["Carbono elétrico calculado", "Calculated electricity carbon"],
  measuredWater: ["Água medida", "Measured water"],
  potableWater: ["Água potável", "Potable water"],
  industrialWater: ["Água industrial", "Industrial water"],
  measured: ["Medições", "Measurements"],
  demo: ["Demonstração", "Demonstration"],
  demoNote: [
    "Dados demonstrativos separados das medições. Não constituem desempenho real.",
    "Demonstration data is separate from measurements. It does not represent actual performance.",
  ],
  empty: [
    "Sem leituras válidas desta métrica no período selecionado.",
    "No valid readings for this metric in the selected period.",
  ],
  gaps: [
    "Lacunas não são zeros. Totais somam apenas as leituras disponíveis; dias em falta não são estimados.",
    "Gaps are not zeros. Totals sum available readings only; missing days are not estimated.",
  ],
  waterNote: [
    "m³ por período; séries de água medida, potável e industrial não são somadas entre si nem confundidas com caudal de água do mar.",
    "m³ per period; measured, potable and industrial water series are not added together or confused with seawater flow.",
  ],
  carbonNote: [
    "Energia diária do site × fator de eletricidade configurado. Não representa uma medição de emissões nem o inventário total de carbono.",
    "Daily site energy × configured electricity factor. It is not measured emissions or the total carbon inventory.",
  ],
  factorMissing: [
    "Configure um fator de eletricidade e disponha de energia diária válida para calcular carbono. Sem fonte não se apresenta zero.",
    "Configure an electricity factor and provide valid daily energy to calculate carbon. Without a source, zero is not shown.",
  ],
  hourlyDaily: [
    "Água e carbono têm base diária; selecione Dia, Semana, Mês ou Ano para os consultar. Não são interpolados para horas.",
    "Water and carbon have a daily basis; select Day, Week, Month or Year to view them. They are not interpolated into hours.",
  ],
  factor: ["Fator aplicado", "Applied factor"],
  illustrative: [
    "Fator ilustrativo · estimativa",
    "Illustrative factor · estimate",
  ],
  configured: [
    "Fator configurado · cálculo",
    "Configured factor · calculation",
  ],
  settings: ["Metas e fator de carbono", "Targets and carbon factor"],
  sources: ["Fontes e cálculos", "Sources and calculations"],
  loading: [
    "A carregar leituras operacionais…",
    "Loading operational readings…",
  ],
  error: [
    "Não foi possível atualizar os gráficos. As leituras já visíveis podem estar desatualizadas.",
    "Charts could not be refreshed. Visible readings may be out of date.",
  ],
  retry: ["Tentar novamente", "Try again"],
  pueTitle: ["WUE versus PUE", "WUE versus PUE"],
  pueEyebrow: [
    "Relação central de sustentabilidade",
    "Core sustainability relationship",
  ],
  pueNote: [
    "PUE no eixo horizontal; WUE em L/kWh TI no eixo vertical. Um ponto isolado é visível, mas não demonstra uma correlação.",
    "PUE on the horizontal axis; WUE in L/kWh IT on the vertical axis. A single point is visible but does not demonstrate correlation.",
  ],
  pueEmpty: [
    "Sem pares PUE/WUE válidos no mesmo período. Registe água e energia TI na mesma data; metas e cenários não substituem medições.",
    "No valid PUE/WUE pairs in the same period. Record water and IT energy on the same date; targets and scenarios do not replace measurements.",
  ],
  daily: ["Diário", "Daily"],
  detailed: ["15 minutos", "15 minutes"],
  detailWindow: [
    "Os pares de 15 minutos usam a janela detalhada dos últimos 3 dias do período selecionado. O histórico diário mantém o período completo.",
    "15-minute pairs use the detailed window from the last 3 days of the selected period. Daily history retains the full period.",
  ],
  dailyPairs: ["pares diários", "daily pairs"],
  detailedPairs: ["pares de 15 minutos", "15-minute pairs"],
  calculated: ["WUE calculado", "Calculated WUE"],
  reported: ["WUE reportado", "Reported WUE"],
  goals: ["Metas tracejadas", "Dashed targets"],
  noGoals: ["Sem metas configuradas", "No targets configured"],
  illustrativeGoals: [
    "Metas ilustrativas · sem conformidade",
    "Illustrative targets · no compliance claim",
  ],
  recorded: ["Registar água medida", "Record measured water"],
  dataTable: ["Ver valores e lacunas", "View values and gaps"],
  period: ["Período", "Period"],
  count: ["Períodos com dados", "Periods with data"],
  valueTable: [
    "Valores operacionais por período",
    "Operational values per period",
  ],
  limited: [
    "Janela demasiado longa para esta resolução. Reduza o período para consultar o histórico completo.",
    "Window too long for this resolution. Shorten the period to view the complete history.",
  ],
} as const;
export type PerformanceCopyKey = keyof typeof performanceCopy;
export function operationPerformanceText(
  key: PerformanceCopyKey,
  language: string
) {
  return performanceCopy[key][language === "en" ? 1 : 0];
}

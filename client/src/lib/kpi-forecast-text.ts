export const kpiForecastText = {
  pt: {
    title: "Previsões de KPI",
    eyebrow: "North Start · Planeamento estatístico",
    intro:
      "Histórico real da obra, uma estimativa prudente e o contexto que a acompanha.",
    selectProject:
      "Selecione uma obra para analisar. A vista global nunca agrega consumos de obras diferentes.",
    denied:
      "Esta área está disponível para Admin, Dono de Obra e PM com acesso KPI ao projeto.",
    loading: "A analisar submissões reais…",
    retry: "Tentar novamente",
    metric: "Métrica",
    horizon: "Horizonte (semanas)",
    history: "Real · cobertura completa",
    partial: "Contributo observado · incompleto",
    forecast: "Estimativa",
    band: "Intervalo indicativo, não calibrado",
    events: "Datas-chave",
    noEvents: "Sem datas-chave registadas. Não são inferidas automaticamente.",
    noData:
      "Ainda não há métricas e submissões reais para analisar. Não foram criados dados de demonstração.",
    noForecast:
      "Sem previsão ajustada: faltam observações semanais válidas ou a unidade não permite este modelo.",
    accuracy: "Erro MAE · holdout",
    noAccuracy: "Disponível com 10 semanas válidas",
    samples: "Semanas válidas",
    trainingEnd: "Fim do período de ajuste",
    lastObservation: "Última observação",
    method: "Método",
    details: "Como ler este modelo",
    export: "Exportar histórico e previsão CSV",
    compare: "Comparar contexto de outras obras",
    compareHelp:
      "Selecione até 6 projetos autorizados. O admin tem de confirmar unidade e fase compatíveis. As séries são divididas pela mediana de cada projeto e alinhadas por semana relativa, não por calendário. Não alteram a previsão desta obra.",
    relativeWeek: "Semana relativa",
    scale: "Escala (mediana)",
    weight: "Peso de contexto",
    settings: "Configuração do admin",
    save: "Guardar",
    saved: "Guardado",
    cancel: "Cancelar",
    addEvent: "Nova data-chave",
    edit: "Editar",
    remove: "Eliminar",
    deleteConfirm: "Eliminar esta data-chave?",
    name: "Nome",
    kind: "Tipo",
    start: "Data inicial (UTC)",
    end: "Data final (UTC)",
    notes: "Notas e pressupostos",
    confirmed: "Ocorrência confirmada (apenas passado aprende associações)",
    owner: "ID de responsável atribuído (opcional)",
    metricOnly: "Aplicar apenas à métrica selecionada",
    manual: "Cenário do admin · não aprendido",
    baseline: "Base semanal manual (opcional, só sem histórico suficiente)",
    adjustment: "Ajustamento intencional (%)",
    domain: "Domínio humano da métrica",
    defaultDomain: "Deteção conservadora por nome/unidade",
    incidentDomain: "Contagem de incidentes",
    consumptionDomain: "Consumo",
    otherDomain: "Outro",
    scenarioHelp:
      "A base manual não é uma previsão treinada. Ajustamentos só se aplicam a semanas com eventos do tipo indicado; substituem a associação histórica desse tipo. Não são efeitos causais.",
    phases: "Confirmo mesma unidade, natureza da métrica e fase de construção",
    comparatorMetric: "Métrica comparável",
    association: "Associação histórica por tipo",
    taggedWeeks: "Semanas marcadas",
    occurrences: "Ocorrências distintas",
    reference: "Semanas de referência",
    multiplier: "Multiplicador",
    insufficient: "Evidência insuficiente",
    probability: "Probabilidade semanal ≥1",
    expectedFrequency: "Frequência esperada",
    chartHelp:
      "Linha contínua: semanas completas. Pontos isolados: contributos incompletos (não ajustam o modelo). Tracejado: estimativa. Banda alarga com o horizonte; não tem cobertura probabilística calibrada. Datas em segunda-feira UTC.",
    methodHelp:
      "Até 104 semanas completas anteriores à semana atual. Mínimo 6 observações válidas; mediana das últimas 6, ou tendência mediana limitada a 10%/semana e ±25% da base. A partir de 10 semanas, avaliação rolling-origin de uma semana, até 26 holdouts, com MAE e comparação à mediana. Escolhe tendência só se melhorar MAE pelo menos 5%. MAE avalia a base sem ajustamentos de eventos/cenários, não valida estes fatores nem o horizonte de 12 semanas. Banda: percentil empírico 80 dos erros absolutos rolling; sem resíduos suficientes usa 1,4826×desvio absoluto mediano, com piso de 10% da base, alargado pela raiz do horizonte e lacuna recente. Não é intervalo de confiança. Lacunas não são zero; rascunhos são excluídos. Quantidades conhecidas somam; rácios e efetivo médio usam média não ponderada; fórmulas e unidades ambíguas ficam excluídas.",
    eventHelp:
      "Um tipo exige ≥3 semanas históricas marcadas, ≥2 ocorrências confirmadas distintas e ≥3 semanas sem eventos. Compara medianas e limita a razão a 0,5–1,5. É associação descritiva: não demonstra causa nem prevê um incidente com certeza. Eventos futuros nunca são usados como evidência histórica. Vários tipos multiplicam fatores (limite combinado 0,1–3).",
    poissonHelp:
      "Só métricas identificadas pelo nome/unidade ou configuração humana como contagem inteira de incidentes e ≥8 semanas completas: λ é a média semanal; P(≥1)=1−exp(−λ), hipótese Poisson simples, frequência constante e semanas independentes. Com ≥10 semanas, MAE usa a média apenas do prefixo histórico de pelo menos 8 semanas e compara à mediana nos mesmos holdouts. Não valida a calibração da probabilidade. Eventos raros e o modelo de probabilidade não estão validados. A contagem observada é inteira; a frequência esperada pode ser fracionária.",
    noJobs:
      "Cálculo limitado a cada consulta. Datas registadas manualmente; sem monitorização, alerta ou tarefa recorrente automática.",
    baselineMae: "MAE da mediana",
    trendMae: "MAE da tendência",
    holdouts: "Holdouts",
    contributions: "Contributos",
    coverage: "Cobertura",
    warnings: {
      ambiguous_or_formula:
        "Unidade ambígua ou fórmula: excluída da estimação.",
      missing_not_zero: "Semanas ausentes são lacunas, não zeros.",
      invalid_values_skipped:
        "Valores vazios, inválidos ou negativos foram excluídos.",
      incomplete_coverage:
        "Semanas com empresas em falta são mostradas mas excluídas do ajuste. Sem empresas previstas, a cobertura é desconhecida.",
      stale_history:
        "O histórico recente está desatualizado; a banda é mais larga.",
      insufficient_history:
        "O ajuste exige pelo menos 6 semanas completas válidas.",
      backtest_needs_10:
        "MAE comparável exige pelo menos 10 semanas completas.",
      poisson_needs_8:
        "A probabilidade de incidentes exige pelo menos 8 semanas completas.",
      rare_events_unvalidated:
        "Eventos raros: estimativa e probabilidade não validadas.",
      poisson_assumption:
        "Probabilidade apenas sob a hipótese Poisson simples; não é certeza de ocorrência.",
      event_evidence_insufficient:
        "Um único incidente ou poucas ocorrências não permitem aprender um efeito.",
      comparator_insufficient: "Comparador com menos de 6 semanas completas.",
      comparator_zero_scale: "Mediana nula: normalização indisponível.",
      disjoint_ee_eep:
        "Consumo próprio da EE + contributos disjuntos EEP entregues (partial); a cobertura usa empresas do projeto e os seus períodos de atividade, sem extrapolar faltas.",
      comparators_context_only:
        "Comparadores são contexto normalizado, não dados de treino do consumo absoluto.",
      no_real_metrics: "Não há métricas reais configuradas.",
      comparison_requires_phase_units:
        "Comparação omitida: confirmar mesma unidade, natureza e fase de construção. SIN01 operacional não é misturado.",
    },
    kinds: {
      christmas: "Natal",
      holiday: "Férias / feriado",
      shutdown: "Paragem",
      incident: "Incidente",
      major_works: "Grandes trabalhos",
      other: "Outro",
    },
    methods: {
      insufficient: "Sem ajuste",
      admin_scenario: "Cenário do admin",
      recent_median: "Mediana recente",
      bounded_trend: "Tendência limitada",
      simple_poisson: "Poisson simples",
    },
  },
  en: {
    title: "KPI forecasts",
    eyebrow: "North Start · Statistical planning",
    intro: "Real construction history, a cautious estimate and its context.",
    selectProject:
      "Select a construction project. The global view never pools consumption from different projects.",
    denied: "Available to Admin, Project Owner and PM with project KPI access.",
    loading: "Analysing real submissions…",
    retry: "Try again",
    metric: "Metric",
    horizon: "Horizon (weeks)",
    history: "Actual · full coverage",
    partial: "Observed contribution · incomplete",
    forecast: "Estimate",
    band: "Indicative interval, not calibrated",
    events: "Key dates",
    noEvents: "No key dates recorded. They are never automatically inferred.",
    noData:
      "There are no real metrics and submissions to analyse yet. No demonstration data was created.",
    noForecast:
      "No fitted forecast: insufficient valid weekly observations or unsupported units.",
    accuracy: "MAE error · holdout",
    noAccuracy: "Available with 10 valid weeks",
    samples: "Valid weeks",
    trainingEnd: "Fitting period end",
    lastObservation: "Last observation",
    method: "Method",
    details: "How to read this model",
    export: "Export history and forecast CSV",
    compare: "Compare other projects’ context",
    compareHelp:
      "Select up to 6 authorised projects. Admin must confirm compatible units and phase. Each series is divided by its own median and aligned by relative project week, not calendar date. Comparators do not change this project's forecast.",
    relativeWeek: "Relative week",
    scale: "Scale (median)",
    weight: "Context weight",
    settings: "Admin configuration",
    save: "Save",
    saved: "Saved",
    cancel: "Cancel",
    addEvent: "New key date",
    edit: "Edit",
    remove: "Delete",
    deleteConfirm: "Delete this key date?",
    name: "Name",
    kind: "Kind",
    start: "Start date (UTC)",
    end: "End date (UTC)",
    notes: "Notes and assumptions",
    confirmed: "Confirmed occurrence (only the past informs associations)",
    owner: "Assigned owner ID (optional)",
    metricOnly: "Apply only to selected metric",
    manual: "Admin scenario · not learned",
    baseline:
      "Manual weekly baseline (optional, only without sufficient history)",
    adjustment: "Intentional adjustment (%)",
    domain: "Human metric domain",
    defaultDomain: "Conservative name/unit detection",
    incidentDomain: "Incident counts",
    consumptionDomain: "Consumption",
    otherDomain: "Other",
    scenarioHelp:
      "Manual baseline is not a trained forecast. Adjustments only apply to weeks containing the chosen event kind, replacing its historical association. They are not causal effects.",
    phases: "I confirm the same unit, metric meaning and construction phase",
    comparatorMetric: "Comparable metric",
    association: "Historical association by kind",
    taggedWeeks: "Tagged weeks",
    occurrences: "Distinct occurrences",
    reference: "Reference weeks",
    multiplier: "Multiplier",
    insufficient: "Insufficient evidence",
    probability: "Weekly probability ≥1",
    expectedFrequency: "Expected frequency",
    chartHelp:
      "Solid line: complete weeks. Isolated points: incomplete contributions (not used to fit). Dashed line: estimate. Band widens with horizon; probability coverage is not calibrated. Dates are UTC Mondays.",
    methodHelp:
      "Up to 104 completed calendar weeks before the current week. At least 6 valid observations; median of the last 6, or median trend capped at 10%/week and ±25% of baseline. With 10 weeks: one-step rolling-origin evaluation, up to 26 holdouts, MAE against the median baseline. Trend is selected only if MAE improves at least 5%. MAE evaluates the base without event/scenario adjustments; it does not validate those factors or the 12-week horizon. Band: empirical 80th percentile of rolling absolute errors; without sufficient residuals uses 1.4826×median absolute deviation, floored at 10% of baseline, widened by the square root of horizon and recent gap. Not a confidence interval. Gaps are not zero; drafts are excluded. Known quantities sum; ratios and average workforce use unweighted means; formulas and ambiguous units are excluded.",
    eventHelp:
      "Each kind requires ≥3 tagged historical weeks, ≥2 distinct confirmed occurrences and ≥3 untagged reference weeks. Compares medians, capping the ratio at 0.5–1.5. This is descriptive association: not causation or a certain incident prediction. Future events are never historical evidence. Multiple kinds multiply factors (combined cap 0.1–3).",
    poissonHelp:
      "Only integer incident-count metrics identified by name/unit or human configuration, with ≥8 complete weeks: λ is the weekly mean; P(≥1)=1−exp(−λ), assuming a simple Poisson, constant frequency and independent weeks. With ≥10 weeks, MAE uses only the historical prefix mean of at least 8 weeks and compares the median on identical holdouts. It does not validate probability calibration. Rare events and the probability model are unvalidated. Observed counts are integers; expected frequency may be fractional.",
    noJobs:
      "Bounded calculation on each query. Dates recorded manually; no automatic monitoring, alerts or recurring tasks.",
    baselineMae: "Median MAE",
    trendMae: "Trend MAE",
    holdouts: "Holdouts",
    contributions: "Contributions",
    coverage: "Coverage",
    warnings: {
      ambiguous_or_formula:
        "Ambiguous unit or formula: excluded from estimation.",
      missing_not_zero: "Missing weeks are gaps, not zeros.",
      invalid_values_skipped:
        "Blank, invalid or negative values were excluded.",
      incomplete_coverage:
        "Weeks with missing companies are displayed but excluded from fitting. With no expected companies, coverage is unknown.",
      stale_history: "Recent history is stale; the band is wider.",
      insufficient_history: "Fitting needs at least 6 complete valid weeks.",
      backtest_needs_10: "Comparable MAE requires at least 10 complete weeks.",
      poisson_needs_8:
        "Incident probability requires at least 8 complete weeks.",
      rare_events_unvalidated:
        "Rare events: estimates and probabilities are unvalidated.",
      poisson_assumption:
        "Probability assumes a simple Poisson; not certainty of occurrence.",
      event_evidence_insufficient:
        "One incident or too few occurrences cannot support a learned effect.",
      comparator_insufficient: "Comparator has fewer than 6 complete weeks.",
      comparator_zero_scale: "Zero median: normalisation unavailable.",
      disjoint_ee_eep:
        "EE's own consumption + disjoint submitted EEP contributions (partial); coverage uses project companies and activity periods, without extrapolating missing data.",
      comparators_context_only:
        "Comparators are normalised context, not training data for absolute consumption.",
      no_real_metrics: "No real metrics configured.",
      comparison_requires_phase_units:
        "Comparison omitted: confirm matching unit, metric meaning and construction phase. Operational SIN01 is not mixed in.",
    },
    kinds: {
      christmas: "Christmas",
      holiday: "Holiday / leave",
      shutdown: "Shutdown",
      incident: "Incident",
      major_works: "Major works",
      other: "Other",
    },
    methods: {
      insufficient: "No fit",
      admin_scenario: "Admin scenario",
      recent_median: "Recent median",
      bounded_trend: "Bounded trend",
      simple_poisson: "Simple Poisson",
    },
  },
} as const;

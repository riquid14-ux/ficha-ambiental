import type { Sin01MonthlyField } from "@shared/sin01-certifications";
export type Sin01Language = "pt" | "en";
export const sin01Text = {
  title: ["Certificações — SIN01 NEST", "Certifications — SIN01 NEST"],
  eyebrow: ["NEST · CONFORMIDADE E REPORTE", "NEST · COMPLIANCE & REPORTING"],
  subtitle: [
    "Desempenho medido, evidências e preparação do reporte anual.",
    "Measured performance, evidence and annual reporting readiness.",
  ],
  overview: ["Visão geral", "Overview"],
  year: ["Ano dos dados", "Data year"],
  save: ["Guardar alterações", "Save changes"],
  saving: ["A guardar…", "Saving…"],
  saved: ["Guardado no servidor", "Saved on the server"],
  unsaved: ["Alterações por guardar", "Unsaved changes"],
  readonly: ["Apenas consulta", "Read only"],
  retry: ["Tentar novamente", "Retry"],
  loading: ["A carregar o espaço SIN01…", "Loading the SIN01 workspace…"],
  loadError: [
    "Não foi possível carregar os dados.",
    "Could not load the data.",
  ],
  saveError: [
    "Não foi possível guardar. O rascunho foi mantido. Verifique os dados e tente novamente.",
    "Could not save. Your draft has been retained. Check the data and retry.",
  ],
  conflict: [
    "Outra pessoa alterou este ano. O seu rascunho foi preservado; recarregue a versão do servidor antes de reaplicar as alterações.",
    "Someone else changed this year. Your draft was retained; reload the server version before reapplying your changes.",
  ],
  reload: ["Descartar rascunho e recarregar", "Discard draft and reload"],
  discard: [
    "Existem alterações por guardar. Pretende descartá-las?",
    "There are unsaved changes. Discard them?",
  ],
  scope: [
    "Selecione o projeto SIN01 no menu lateral. Este espaço não agrega nem mostra dados de outros projetos.",
    "Select the SIN01 project in the sidebar. This workspace does not aggregate or display other projects' data.",
  ],
  noData: ["Sem dados", "No data"],
  pending: ["Por confirmar", "Pending confirmation"],
  partial: ["Dados parciais", "Partial data"],
  fullYear: ["12 meses completos", "12 complete months"],
  annualNote: [
    "Indicadores anuais só ficam disponíveis com 12 meses emparelhados. Não se calcula a média dos rácios mensais.",
    "Annual metrics require 12 paired months. Monthly ratios are not averaged.",
  ],
  guideSimulation: [
    "Simulação do guia — não é rótulo oficial",
    "Guide simulation — not an official label",
  ],
  guidePending: [
    "Escala preparatória do guia; validar unidades e ato final antes do reporte.",
    "Preparatory guide scale; validate units and the final act before reporting.",
  ],
  freshwaterWue: ["WUE água doce", "Freshwater WUE"],
  totalWaterWue: ["WUE água total", "Total water WUE"],
  energy: ["Energia", "Energy"],
  water: ["Água", "Water"],
  human: ["Experiência humana", "Human experience"],
  transport: ["Transportes", "Transportation"],
  waste: ["Resíduos", "Waste"],
  practices: ["Boas práticas", "Best-practice credits"],
  itCapacity: ["TI e capacidade", "IT & capacity"],
  cooling: ["Arrefecimento e ambiente", "Cooling & environment"],
  measured: ["Dados medidos", "Measured data"],
  coverage: ["Cobertura mensal", "Monthly coverage"],
  coverageHelp: [
    "Preenchido: energia total e TI emparelhadas. Parcial: pelo menos uma leitura. Vazio: sem leituras.",
    "Filled: paired total and IT energy. Partial: at least one reading. Empty: no readings.",
  ],
  complete: ["Completo", "Complete"],
  monthEditor: ["Registo mensal", "Monthly record"],
  monthlyTrend: ["Histórico mensal do ano", "Monthly history for the year"],
  monthNote: ["Notas e origem das leituras", "Notes & reading sources"],
  chartEmpty: [
    "Introduza energia total e TI para iniciar o histórico. Meses em falta não são interpolados.",
    "Enter total and IT energy to start the history. Missing months are not interpolated.",
  ],
  metrics: ["Indicadores anuais", "Annual indicators"],
  renewable: ["Fração renovável", "Renewable fraction"],
  reusedHeat: ["Reutilização de calor", "Heat reuse"],
  energyCoverage: ["meses de energia emparelhados", "paired energy months"],
  waterCoverage: ["meses de água doce e TI", "freshwater & IT months"],
  classDistance: ["Distância à classe seguinte", "Distance to the next class"],
  gap: ["Diferença", "Gap"],
  installation: [
    "Identificação e definições da instalação",
    "Installation identity & settings",
  ],
  name: ["Nome", "Name"],
  operator: ["Operador", "Operator"],
  location: ["Localização", "Location"],
  contact: ["Contacto responsável", "Responsible contact"],
  installedItKw: ["Potência TI instalada (kW)", "Installed IT power (kW)"],
  floorAreaM2: ["Área construída (m²)", "Built floor area (m²)"],
  operationStart: ["Início de operação", "Operation start"],
  dcType: ["Tipo de centro de dados", "Data centre type"],
  tier: ["Tier", "Tier"],
  redundancy: ["Redundância", "Redundancy"],
  notes: ["Notas", "Notes"],
  moreFields: ["Outros dados a preparar", "Additional data to prepare"],
  moreFieldsHelp: [
    "Documentar também proprietário, área da sala TI, GO/PPA, dados processados, SERT, capacidade SSD/HDD, cargas de refrigerante, graus-dia de arrefecimento, flexibilidade da rede e potencial de calor. Use as notas e evidências para conservar estes dados até existir um campo estruturado.",
    "Also document the owner, IT room area, GO/PPA, processed data, SERT, SSD/HDD capacity, refrigerant charges, cooling degree days, grid flexibility and heat potential. Use notes and evidence to retain these data until a structured field is available.",
  ],
  exportCsv: ["Exportar CSV de trabalho", "Export working CSV"],
  exportHelp: [
    "CSV interno com os 26 campos mensais, unidades e lacunas. Não é um ficheiro oficial DGEG nem uma submissão.",
    "Internal CSV with all 26 monthly fields, units and gaps. Not an official DGEG file or a submission.",
  ],
  calendar: ["Calendário do ciclo anual", "Annual cycle calendar"],
  nextDeadline: ["Próximo prazo", "Next deadline"],
  days: ["dias", "days"],
  overdue: ["dias em atraso", "days overdue"],
  deadlinesHelp: [
    "Datas do ciclo de reporte do ano selecionado. LEED: acompanhamento contínuo e revisão anual dos dados.",
    "Reporting cycle dates for the selected data year. LEED: continuous monitoring and annual data review.",
  ],
  rea: [
    "REA verificado · SILiAmb e Registo",
    "Verified REA · SILiAmb & Registry",
  ],
  eedReport: ["Reporte anual EED · DGEG", "Annual EED report · DGEG"],
  surrender: ["Devolução de licenças de emissão", "Allowance surrender"],
  leedTitle: [
    "LEED O+M · desempenho e preparação",
    "LEED O+M · performance & readiness",
  ],
  leedHelp: [
    "v4.1: 90 pontos de desempenho + 10 de boas práticas. Os pontos são introduzidos manualmente; este painel não calcula scores Arc nem atribui certificação.",
    "v4.1: 90 performance points + 10 best-practice points. Points are entered manually; this panel neither calculates Arc scores nor awards certification.",
  ],
  version: ["Versão do sistema", "System version"],
  target: ["Nível-alvo", "Target level"],
  scoreSource: ["Origem dos pontos", "Points source"],
  estimate: ["Estimativa manual", "Manual estimate"],
  arc: ["Transcrição manual do Arc", "Manual transcription from Arc"],
  scoreDate: ["Data do score", "Score date"],
  arcProjectId: ["Identificador do projeto Arc", "Arc project identifier"],
  certificate: [
    "Certificado oficial (evidência)",
    "Official certificate (evidence)",
  ],
  score: ["Score registado", "Recorded score"],
  scorePartial: [
    "Soma parcial — não é score final",
    "Partial sum — not a final score",
  ],
  points: ["pontos", "points"],
  notCertified: ["Não certificado", "Not certified"],
  unsupported: [
    "LEED v5 selecionado: esta grelha v4.1 não é aplicável. Os pontos v4.1 ficam preservados, mas não são reutilizados nem apresentados como score v5.",
    "LEED v5 selected: this v4.1 grid is not applicable. v4.1 points are retained, but are not reused or shown as a v5 score.",
  ],
  max: ["Máximo", "Maximum"],
  remaining: ["Margem disponível", "Available headroom"],
  simulator: ["Simulador «e se»", "What-if simulator"],
  simulatorHelp: [
    "Cenário local, não guardado. Ajuste os pontos por categoria sem alterar o registo nem os dados do Arc.",
    "Local scenario, not saved. Adjust category points without changing the record or Arc data.",
  ],
  simulated: ["Score simulado", "Simulated score"],
  reset: ["Repor cenário", "Reset scenario"],
  missingCategory: [
    "Categorias sem score continuam desconhecidas.",
    "Categories without a score remain unknown.",
  ],
  prereqs: [
    "Pré-requisitos e preparação documental",
    "Prerequisites & documentary readiness",
  ],
  celeTitle: [
    "CELE · combustão, combustível e emissões",
    "CELE · combustion, fuel & emissions",
  ],
  thermal: ["Potência térmica agregada", "Aggregate thermal power"],
  threshold: ["Teste indicativo vs. 20 MWt", "Indicative test vs. 20 MWt"],
  thermalHelp: [
    "Usar potência térmica nominal da ficha técnica. Elétrica ÷ rendimento é apenas uma estimativa; unidades < 3 MWt são excluídas na simulação do guia; a declaração de biomassa não exclui automaticamente uma unidade. Enquadramento final requer validação competente.",
    "Use rated thermal input from the datasheet. Electric power ÷ efficiency is only an estimate; units < 3 MWt are excluded in the guide simulation; a biomass declaration does not automatically exclude a unit. Final scope requires competent validation.",
  ],
  confirmedThermal: [
    "Térmica nominal confirmada",
    "Confirmed rated thermal input",
  ],
  estimatedThermal: [
    "Térmica derivada (estimativa)",
    "Derived thermal input (estimate)",
  ],
  unknownThermal: [
    "Unidades com potência desconhecida",
    "Units with unknown thermal input",
  ],
  scopeDecision: [
    "Enquadramento validado pela equipa",
    "Scope validated by the team",
  ],
  inScope: ["Abrangido", "In scope"],
  outScope: ["Não abrangido", "Out of scope"],
  generators: ["Inventário de geradores", "Generator inventory"],
  addGenerator: ["Adicionar gerador", "Add generator"],
  remove: ["Eliminar", "Delete"],
  model: ["Modelo / referência", "Model / reference"],
  electricKw: ["Potência elétrica (kWe)", "Electrical power (kWe)"],
  thermalKw: ["Potência térmica nominal (kWt)", "Rated thermal input (kWt)"],
  efficiency: ["Rendimento (0–1)", "Efficiency (0–1)"],
  biomass: [
    "Combustível exclusivamente biomassa — declaração a validar",
    "Exclusively biomass fuel — declaration to validate",
  ],
  lastReadingDate: ["Última leitura", "Last reading"],
  testHours: ["Horas de testes registadas", "Recorded test hours"],
  emergencyHours: [
    "Horas de emergência registadas",
    "Recorded emergency hours",
  ],
  remainingTests: ["Testes restantes", "Remaining tests"],
  testDurationHours: ["Duração por teste (h)", "Duration per test (h)"],
  litresPerHour: ["Consumo horário (L/h)", "Hourly consumption (L/h)"],
  pessimisticEmergencyHours: [
    "Emergência adicional — cenário (h)",
    "Additional emergency — scenario (h)",
  ],
  noGenerators: [
    "Sem geradores registados. A potência e o enquadramento continuam desconhecidos.",
    "No generators recorded. Power and scope remain unknown.",
  ],
  deleteGenerator: [
    "Eliminar este gerador e os seus lotes de combustível?",
    "Delete this generator and its fuel batches?",
  ],
  fuelBatches: [
    "Consumos e lotes de combustível",
    "Fuel consumption & batches",
  ],
  addBatch: ["Registar lote", "Add batch"],
  date: ["Data", "Date"],
  fuel: ["Combustível", "Fuel"],
  diesel: ["Gasóleo", "Diesel"],
  hvo: ["HVO", "HVO"],
  other: ["Outro", "Other"],
  litres: ["Litros registados", "Recorded litres"],
  batchLitres: ["Quantidade (L)", "Quantity (L)"],
  factor: ["Fator aprovado (kgCO₂/L)", "Approved factor (kgCO₂/L)"],
  defaultFactor: [
    "Fator do plano aprovado (kgCO₂/L)",
    "Approved monitoring-plan factor (kgCO₂/L)",
  ],
  zeroRated: [
    "Tratamento a zero confirmado para este lote",
    "Zero-rating confirmed for this batch",
  ],
  hvoHelp: [
    "HVO não é automaticamente zero. Anexar prova por lote e confirmar sustentabilidade e tratamento no plano aprovado. Sem fator ou prova confirmada, emissões ficam desconhecidas.",
    "HVO is not automatically zero. Attach batch evidence and confirm sustainability and treatment in the approved plan. Without a factor or confirmed evidence, emissions remain unknown.",
  ],
  hvoProven: [
    "HVO com prova e confirmação",
    "HVO with evidence & confirmation",
  ],
  hvoUnproven: ["HVO sem prova confirmada", "HVO without confirmed evidence"],
  emissions: ["Emissões calculáveis", "Quantifiable emissions"],
  unquantified: ["Litros sem quantificação", "Unquantified litres"],
  remainingTestsLitres: [
    "Combustível dos testes restantes",
    "Fuel for remaining tests",
  ],
  base: ["Cenário base", "Base scenario"],
  pessimistic: ["Cenário pessimista", "Pessimistic scenario"],
  projectionHelp: [
    "Cenários dependem dos testes e horas declarados e do fator aprovado. Não assumem futuros lotes HVO a zero. Não são emissões verificadas nem licenças oficialmente apuradas.",
    "Scenarios depend on declared tests and hours and the approved factor. They do not assume future HVO batches are zero-rated. These are not verified emissions or officially assessed allowances.",
  ],
  euaPrice: [
    "Preço EUA introduzido (€ / tCO₂)",
    "Entered EUA price (€ / tCO₂)",
  ],
  cost: ["Custo indicativo do cenário base", "Indicative base-scenario cost"],
  tegeeNumber: ["Número TEGEE", "TEGEE number"],
  tegeeExpiry: ["Validade TEGEE", "TEGEE expiry"],
  celeCycle: ["Preparação REA e ciclo CELE", "REA readiness & CELE cycle"],
  celeCycleHelp: [
    "Monitorizar → preparar REA → verificar → submeter via SILiAmb até 31 março → registar emissões → devolver licenças até 30 setembro, no ano seguinte aos dados.",
    "Monitor → prepare REA → verify → submit via SILiAmb by 31 March → register emissions → surrender allowances by 30 September, in the year following the data.",
  ],
  noBatches: [
    "Sem lotes. Ausência de registos não prova consumo ou emissões nulos.",
    "No batches. Missing records do not prove zero consumption or emissions.",
  ],
  evidence: ["Biblioteca de evidências", "Evidence library"],
  evidenceHelp: [
    "Carregue documentos privados e associe-os aos controlos ou lotes. O carregamento guarda o ficheiro e a referência; não valida o conteúdo.",
    "Upload private documents and link them to checks or batches. Upload saves the file and reference; it does not validate the content.",
  ],
  evidenceTitle: ["Título do documento", "Document title"],
  upload: ["Carregar evidência", "Upload evidence"],
  uploading: ["A carregar ficheiro…", "Uploading file…"],
  chooseFile: ["Selecionar ficheiro", "Choose file"],
  uploadHelp: [
    "PDF, PNG, JPEG ou WebP · máximo 5 MB. As alterações pendentes são guardadas antes do carregamento.",
    "PDF, PNG, JPEG or WebP · maximum 5 MB. Pending changes are saved before upload.",
  ],
  uploadError: [
    "O carregamento falhou. O ficheiro selecionado foi mantido; tente novamente.",
    "Upload failed. The selected file was retained; retry.",
  ],
  fileInvalid: [
    "Selecione um PDF, PNG, JPEG ou WebP com até 5 MB e indique um título.",
    "Select a PDF, PNG, JPEG or WebP up to 5 MB and enter a title.",
  ],
  openFile: ["Abrir / descarregar original", "Open / download original"],
  noEvidence: [
    "Ainda não existem evidências carregadas.",
    "No uploaded evidence yet.",
  ],
  none: ["Sem evidência selecionada", "No evidence selected"],
  proof: ["Evidência documental", "Documentary evidence"],
  status: ["Estado", "Status"],
  todo: ["Por fazer", "To do"],
  review: ["Em revisão", "Under review"],
  validated: ["Validado pela equipa", "Validated by the team"],
  owner: ["Responsável", "Owner"],
  dueDate: ["Prazo interno", "Internal due date"],
  validationHelp: [
    "Validação é um registo manual da equipa, exige evidência carregada e não equivale a aprovação da entidade certificadora ou regulador.",
    "Validation is a manual team record, requires uploaded evidence and does not equal certifier or regulator approval.",
  ],
  integrations: ["Integrações e limites", "Integrations & limitations"],
  integrationsHelp: [
    "Não estão ligados Arc, DGEG, SILiAmb, Registo da União, preços EUA ou alertas por email. Não há submissão nem publicação pública automática. Este painel prepara dados e conserva evidências; a equipa faz as ações externas.",
    "Arc, DGEG, SILiAmb, Union Registry, EUA prices and email alerts are not connected. There is no automatic submission or public publishing. This panel prepares data and retains evidence; the team performs external actions.",
  ],
  revision: ["Revisão", "Revision"],
  updated: ["Última gravação", "Last saved"],
  readiness: ["Estado de preparação calculado", "Calculated readiness status"],
  readinessHelp: [
    "Calculado a partir das leituras, ações e documentos deste ano. Não confirma certificação, validade oficial, submissão nem aprovação externa.",
    "Calculated from this year's readings, actions and documents. It does not confirm certification, official validity, submission or external approval.",
  ],
  readyForReview: [
    "Preparação completa — rever externamente",
    "Preparation complete — external review needed",
  ],
  unsupportedVersion: [
    "Versão sem grelha de cálculo",
    "Version without a scoring grid",
  ],
  scopePending: ["Enquadramento por confirmar", "Scope pending confirmation"],
  expiredPermit: [
    "Validade TEGEE registada ultrapassada",
    "Recorded TEGEE expiry has passed",
  ],
  detailsAction: ["Ver detalhe", "View details"],
  actions: ["Ações", "Actions"],
  documents: ["Documentos associados", "Linked documents"],
  nextAction: ["Próxima ação pendente", "Next pending action"],
  reviewActions: ["Rever / editar ações", "Review / edit actions"],
  noPendingActions: [
    "Ações registadas validadas pela equipa",
    "Recorded actions validated by the team",
  ],
  noLinkedDocuments: [
    "Sem documentos associados a este regime.",
    "No documents linked to this regime.",
  ],
  linkedDocumentsHelp: [
    "Documentos já associados a ações, certificado LEED ou lotes CELE. A presença de um ficheiro não valida o conteúdo nem a validade.",
    "Documents already linked to checks, the LEED certificate or CELE batches. A file's presence does not validate its content or validity.",
  ],
  dataGaps: ["Dados em falta / por confirmar", "Missing / unconfirmed data"],
  noDataGaps: [
    "Sem lacunas nos campos avaliados. Rever documentos e ações antes de qualquer envio.",
    "No gaps in the assessed fields. Review documents and actions before any submission.",
  ],
  energyMonthsMissing: [
    "Meses sem energia total e TI válidas e emparelhadas",
    "Months without valid paired total and IT energy",
  ],
  freshwaterMonthsMissing: [
    "Meses sem água doce e TI válidas e emparelhadas",
    "Months without valid paired freshwater and IT energy",
  ],
  scoreCategoriesMissing: [
    "Categorias sem pontos registados",
    "Categories without recorded points",
  ],
  scopeNotRecorded: [
    "Decisão de enquadramento não registada",
    "Scope decision not recorded",
  ],
  thermalDataMissing: [
    "Inventário / potência térmica incompletos",
    "Incomplete inventory / thermal input",
  ],
  fuelDataMissing: [
    "Sem lotes de combustível registados",
    "No recorded fuel batches",
  ],
  fuelFactorMissing: [
    "Combustível sem fator aprovado para quantificação",
    "Fuel without an approved quantification factor",
  ],
  hvoProofMissing: [
    "HVO sem prova e tratamento a zero confirmados",
    "HVO without evidence and confirmed zero-rating",
  ],
  permitMissing: ["Número TEGEE não registado", "TEGEE number not recorded"],
  permitValidityMissing: [
    "Validade TEGEE ausente ou data inválida",
    "TEGEE expiry missing or invalid date",
  ],
  permitExpired: [
    "Data de validade TEGEE ultrapassada",
    "TEGEE expiry date has passed",
  ],
  versionNotSupported: [
    "Grelha v4.1 não aplicável à versão selecionada",
    "v4.1 grid does not apply to the selected version",
  ],
  documentLinksMissing: [
    "Referências documentais sem ficheiro na biblioteca",
    "Document references without a file in the library",
  ],
  overdueActions: ["Ações em atraso", "Overdue actions"],
  annualDueDate: ["Prazo do ciclo anual", "Annual cycle deadline"],
  deadlineNotRecorded: [
    "Sem prazo interno registado",
    "No internal deadline recorded",
  ],
  ownerNotRecorded: ["Sem responsável registado", "No owner recorded"],
  evidenceMissing: [
    "Sem evidência associada — validação por rever",
    "No linked evidence — validation needs review",
  ],
  certificateLinked: [
    "Certificado associado — conteúdo e validade por verificar",
    "Certificate linked — content and validity require verification",
  ],
  certificateNotLinked: [
    "Sem certificado oficial associado",
    "No official certificate linked",
  ],
  leedValidityUnknown: [
    "Validade oficial não registada neste modelo; confirmar no documento e na entidade certificadora.",
    "Official validity is not recorded in this model; confirm with the document and certifier.",
  ],
  permitDateRecorded: [
    "Data registada — não confirma validade oficial",
    "Recorded date — does not confirm official validity",
  ],
  guideBar: ["Etiquetas da escala do guia", "Guide-scale labels"],
  guideClass: ["Classe indicativa", "Indicative class"],
  guideThresholds: ["Limiares existentes no guia", "Existing guide thresholds"],
  guideMissing: [
    "Sem etiqueta anual: faltam 12 meses válidos e emparelhados.",
    "No annual label: 12 valid paired months are required.",
  ],
  guideMonthGaps: [
    "Meses a completar / corrigir",
    "Months to complete / correct",
  ],
  guideFormulaPue: [
    "PUE = Σ energia total / Σ energia TI (kWh/kWh).",
    "PUE = Σ total energy / Σ IT energy (kWh/kWh).",
  ],
  guideFormulaWue: [
    "WUE água doce = Σ água doce (m³) × 1000 / Σ energia TI (kWh). Água do mar não implica água doce nula.",
    "Freshwater WUE = Σ freshwater (m³) × 1000 / Σ IT energy (kWh). Seawater does not imply zero freshwater.",
  ],
  guideBarHelp: [
    "A–G são intervalos discretos do helper existente, não uma escala linear nem um rótulo europeu oficial.",
    "A–G are discrete bands from the existing helper, not a linear scale or an official European label.",
  ],
  guideSelected: ["Etiqueta indicativa atual", "Current indicative label"],
} as const;
export type Sin01TextKey = keyof typeof sin01Text;
export function sin01T(language: Sin01Language) {
  return (key: Sin01TextKey): string =>
    sin01Text[key][language === "en" ? 1 : 0];
}
export function sin01Number(
  value: number | null | undefined,
  language: Sin01Language,
  digits = 2
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
        maximumFractionDigits: digits,
      }).format(value);
}
export function sin01Months(language: Sin01Language): string[] {
  return Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(language === "en" ? "en-GB" : "pt-PT", {
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(2026, i, 1)))
  );
}
export const sin01FieldLabels: Record<
  Sin01MonthlyField,
  readonly [string, string, string]
> = {
  totalKwh: ["Energia total do site", "Total site energy", "kWh"],
  itKwh: ["Energia TI medida", "Measured IT energy", "kWh"],
  gridKwh: ["Energia da rede", "Grid energy", "kWh"],
  onSiteRenewableKwh: ["Renovável no local", "On-site renewables", "kWh"],
  generatorKwh: ["Energia dos geradores", "Generator energy", "kWh"],
  renewableKwh: [
    "Renovável total (GO/PPA/local)",
    "Total renewable (GO/PPA/on-site)",
    "kWh",
  ],
  reusedHeatKwh: ["Calor reutilizado", "Reused heat", "kWh"],
  waterM3: ["Água total captada", "Total water withdrawal", "m³"],
  freshWaterM3: ["Água doce", "Freshwater", "m³"],
  potableWaterM3: ["Água potável", "Potable water", "m³"],
  seawaterM3: ["Água do mar", "Seawater", "m³"],
  reusedWaterM3: ["Água reutilizada", "Reused water", "m³"],
  networkTb: ["Tráfego de dados", "Data traffic", "TB"],
  storagePb: ["Dados armazenados", "Stored data", "PB"],
  installedServers: ["Servidores instalados", "Installed servers", ""],
  installedRacks: ["Racks instalados", "Installed racks", ""],
  floorAreaM2: ["Área utilizada", "Used floor area", "m²"],
  itPowerKw: ["Potência TI", "IT power", "kW"],
  temperatureC: ["Temperatura de referência", "Reference temperature", "°C"],
  humidityPercent: ["Humidade relativa", "Relative humidity", "%"],
  coolingInC: [
    "Temperatura entrada arrefecimento",
    "Cooling inlet temperature",
    "°C",
  ],
  coolingOutC: [
    "Temperatura saída arrefecimento",
    "Cooling outlet temperature",
    "°C",
  ],
  wasteKg: ["Resíduos gerados", "Waste generated", "kg"],
  divertedWasteKg: [
    "Resíduos desviados de aterro",
    "Waste diverted from landfill",
    "kg",
  ],
  co2Ppm: ["CO₂ interior", "Indoor CO₂", "ppm"],
  tvocUgM3: ["TVOC interior", "Indoor TVOC", "µg/m³"],
};
export const sin01CheckLabels: Record<string, readonly [string, string]> = {
  "eed-measurements": [
    "Contadores e 12 meses de leituras",
    "Meters & 12 months of readings",
  ],
  "eed-report": [
    "Preparar e submeter reporte DGEG",
    "Prepare & submit DGEG report",
  ],
  "eed-publication": [
    "Publicação de indicadores no site",
    "Publish indicators on the website",
  ],
  "leed-energy": [
    "Boas práticas de eficiência energética",
    "Energy efficiency best practices",
  ],
  "leed-refrigerants": [
    "Gestão fundamental de refrigerantes",
    "Fundamental refrigerant management",
  ],
  "leed-purchasing": ["Política de compras", "Purchasing policy"],
  "leed-maintenance": [
    "Política de manutenção e obras",
    "Maintenance & renovation policy",
  ],
  "leed-air": ["Qualidade mínima do ar interior", "Minimum indoor air quality"],
  "leed-tobacco": ["Controlo de fumo de tabaco", "Tobacco smoke control"],
  "leed-cleaning": ["Política de limpeza verde", "Green cleaning policy"],
  "leed-transport-survey": [
    "Inquérito de transportes",
    "Transportation survey",
  ],
  "leed-comfort-survey": [
    "Inquérito de conforto, CO₂ e TVOC",
    "Comfort survey, CO₂ & TVOC",
  ],
  "leed-arc": [
    "Preparar e carregar dados no Arc",
    "Prepare & upload data in Arc",
  ],
  "cele-scope": [
    "Validar enquadramento e potência térmica",
    "Validate scope & thermal input",
  ],
  "cele-tegee": ["TEGEE e plano de monitorização", "TEGEE & monitoring plan"],
  "cele-monitoring": [
    "Consumos, lotes HVO e Fb_AnnexXa",
    "Consumption, HVO batches & Fb_AnnexXa",
  ],
  "cele-verification": [
    "Verificação por entidade acreditada",
    "Accredited third-party verification",
  ],
  "cele-rea": [
    "REA verificado submetido via SILiAmb",
    "Verified REA submitted via SILiAmb",
  ],
  "cele-register": [
    "Emissões verificadas no Registo",
    "Verified emissions in the Registry",
  ],
  "cele-surrender": [
    "Licenças devolvidas até 30 setembro",
    "Allowances surrendered by 30 September",
  ],
};

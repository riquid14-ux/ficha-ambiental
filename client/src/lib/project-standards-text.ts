const texts = {
  consolidatedNeeds: ["Necessidades consolidadas", "Consolidated needs"],
  finalGoal: ["OBJETIVO FINAL", "FINAL OBJECTIVE"],
  finalChecklist: ["Checklist final", "Final checklist"],
  expandElement: ["Expandir elemento", "Expand element"],
  collapseElement: ["Recolher elemento", "Collapse element"],
  expandIntersection: [
    "Ver requisitos e documentos",
    "View requirements and documents",
  ],
  elementCaption: ["Material / capítulo", "Material / chapter"],
  checksCaption: ["verificações", "checks"],
  sourcesCount: ["fontes registadas", "recorded sources"],
  pendingCount: ["pendências", "pending items"],
  conflictsCount: ["conflitos", "conflicts"],
  overviewScope: [
    "Indicadores de preparação dos elementos visíveis; não são aprovações.",
    "Preparation indicators for visible elements; not approvals.",
  ],
  numericLimits: ["Limites comparáveis", "Comparable limits"],
  numericLimitsHelp: [
    "Registe apenas valores presentes numa fonte aplicável ao projeto. Só limites com a mesma métrica, unidade, âmbito e base de cálculo podem ser comparados. As alterações ficam no rascunho até Guardar.",
    "Record only values found in a source applicable to this project. Only limits with the same metric, unit, scope and calculation basis can be compared. Changes remain in the draft until Save.",
  ],
  noNumericLimits: [
    "Ainda sem limites numéricos registados. Não é inferido um valor.",
    "No numerical limits recorded yet. No value is inferred.",
  ],
  numericPending: ["Limites por confirmar", "Limits to confirm"],
  numericConflict: [
    "Conflito: revisão necessária",
    "Conflict: review required",
  ],
  numericObjective: ["Limites do objetivo", "Objective limits"],
  numericTrace: ["Fontes e limites originais", "Sources and original limits"],
  numericBinding: [
    "Contribui para o limite final",
    "Contributes to the final limit",
  ],
  numericSuperseded: [
    "Suplantado no grupo comparável",
    "Superseded within the comparable group",
  ],
  numericConflicting: ["Fonte em conflito", "Conflicting source"],
  numericApplicabilityPending: [
    "Aplicabilidade da fonte por confirmar",
    "Source applicability unconfirmed",
  ],
  numericSourceInvalid: ["Fonte HTTPS inválida", "Invalid HTTPS source"],
  numericRequirementInvalid: [
    "Dados do limite incompletos ou inválidos",
    "Incomplete or invalid limit data",
  ],
  numericConversionOverflow: [
    "Conversão fora do intervalo numérico",
    "Conversion exceeds the numerical range",
  ],
  addNumericLimit: ["Adicionar limite", "Add limit"],
  removeNumericLimit: ["Remover limite", "Remove limit"],
  numericMetric: ["Métrica (identificador)", "Metric (identifier)"],
  numericLabel: ["Nome do indicador", "Indicator name"],
  numericOperator: ["Operador", "Operator"],
  numericValue: ["Valor", "Value"],
  numericUnit: ["Unidade", "Unit"],
  numericScope: ["Âmbito comparável", "Comparable scope"],
  numericBasis: ["Base / método de cálculo", "Calculation basis / method"],
  numericMinimum: ["Mínimo", "Minimum"],
  numericMaximum: ["Máximo", "Maximum"],
  numericExact: ["Exatamente", "Exactly"],
  numericConfirmed: [
    "Fonte e aplicabilidade confirmadas",
    "Source and applicability confirmed",
  ],
  numericConfirmationHelp: [
    "Confirma a origem, revisão e aplicabilidade deste limite; não aprova o material, a certificação ou o cliente. Alterar o limite remove esta confirmação e invalida a revisão humana da célula.",
    "Confirms this limit's source, revision and applicability; it does not approve the material, certification or customer. Changing the limit removes this confirmation and invalidates the cell's human review.",
  ],
  numericMissingFields: [
    "Preencha métrica, nome, valor finito, unidade, âmbito, base, referência e fonte HTTPS antes de confirmar.",
    "Fill in metric, name, finite value, unit, scope, basis, reference and HTTPS source before confirming.",
  ],
  numericDistinctScopes: [
    "Grupos distintos: confirmar a compatibilidade de unidades, âmbito e base. Não são fundidos automaticamente.",
    "Separate groups: confirm compatibility of units, scope and basis. They are not merged automatically.",
  ],
  verifiedFieldsMissing: [
    "Para Verificado, complete requisito, referência, fonte HTTPS e evidência, resolva a pendência e confirme a revisão humana.",
    "For Verified, complete the requirement, reference, HTTPS source and evidence, resolve the gap and confirm human review.",
  ],
  defaultStandardsColumn: ["Standards técnicos", "Technical standards"],
  defaultDirectivesColumn: [
    "Diretivas e obrigações",
    "Directives and obligations",
  ],
  projectClientHelp: ["Cliente deste projeto", "This project's customer"],
  projectClientHelpScope: [
    "Use apenas documentos deste cliente aplicáveis a este projeto. Fontes de outros projetos não são transferidas.",
    "Use only this customer's documents applicable to this project. Sources from other projects are not transferred.",
  ],
  deliverables: ["O que entregar", "What to deliver"],
  requirementsCount: ["requisitos", "requirements"],
  documentsCount: ["documentos distintos", "distinct documents"],
  reviewsPending: ["revisões pendentes", "reviews pending"],
  referencesPending: ["referenciais por confirmar", "references to confirm"],
  viewCompilation: ["Ver compilado completo", "View full compilation"],
  summaryScope: [
    "Só os referenciais selecionados deste elemento. Documentos iguais reunidos uma vez; opções e ressalvas preservadas. É uma lista de preparação, não aprovação.",
    "Only this element's selected references. Identical documents grouped once; options and caveats preserved. This is a preparation list, not approval.",
  ],
  summaryGoals: ["O que cumprir / demonstrar", "What to meet / demonstrate"],
  summaryGaps: ["Pendências registadas", "Recorded gaps"],
  summaryEvidence: [
    "Referências de evidência registadas",
    "Recorded evidence references",
  ],
  excludedNeeds: [
    "Exclusões com justificação",
    "Exclusions with justification",
  ],
  closingGoal: ["Para fechar este elemento", "To close this element"],
  closingGoalHelp: [
    "Confirmar âmbito, edição e requisitos; reunir os documentos e dados do material; resolver as pendências e obter revisão humana das evidências. A coluna não atribui certificação, pontos LEED ou aprovação do cliente.",
    "Confirm scope, edition and requirements; collect the material's documents and data; resolve gaps and obtain human evidence review. This column does not award certification, LEED points or customer approval.",
  ],
  needsUndefined: [
    "Definir os requisitos e os documentos aplicáveis.",
    "Define applicable requirements and documents.",
  ],
  defineReference: ["Definir requisito", "Define requirement"],
  scopeToConfirm: ["Âmbito / fonte por confirmar", "Scope / source to confirm"],
  moreRequirements: ["requisitos", "requirements"],
  materialContext: [
    "Dados deste material / capítulo",
    "This material's / chapter's data",
  ],
  showNeeds: ["Ver objetivo final", "View final objective"],
  useConcreteDraft: [
    "Usar estes requisitos no rascunho",
    "Use these requirements in the draft",
  ],
  recordedRequirement: [
    "Requisito guardado neste projeto",
    "Requirement saved for this project",
  ],
  openRecordedSource: ["Abrir documento / fonte", "Open document / source"],
  concreteRequirements: [
    "O que este elemento tem de demonstrar",
    "What this element needs to demonstrate",
  ],
  documentsForRequirement: [
    "Evidências para este requisito",
    "Evidence for this requirement",
  ],
  noConcreteSource: [
    "Falta uma referência concreta validada para este cruzamento. Não é inferido um requisito nem um limite.",
    "A validated specific reference is missing for this intersection. No requirement or threshold is inferred.",
  ],
  documentsToCollect: [
    "Lista de documentos a recolher",
    "Documents to collect",
  ],
  projectDocuments: [
    "Documentos já carregados para este elemento",
    "Documents already uploaded for this element",
  ],
  documentsBoundary: [
    "São documentos do mesmo projeto e da certificação LEED em utilização. A presença de um ficheiro não significa conformidade.",
    "These documents belong to the same project and the current LEED certification. A file's presence does not mean compliance.",
  ],
  loadingDocuments: [
    "A procurar documentos deste elemento…",
    "Finding this element's documents…",
  ],
  documentsError: [
    "Não foi possível consultar os documentos. Isto não significa que não existam.",
    "Documents could not be retrieved. This does not mean none exist.",
  ],
  privateDocumentsRole: [
    "O teu perfil pode consultar os requisitos. Os documentos privados LEED mantêm os acessos de Admin, DO e PM.",
    "Your role can read the requirements. Private LEED documents retain Admin, Owner and PM access.",
  ],
  materialStatus: ["Registo do material", "Material record"],
  installed: ["Instalado", "Installed"],
  proposed: ["Proposto", "Proposed"],
  toVerify: ["Por verificar", "To verify"],
  materialRequirements: [
    "Requisitos associados a este material",
    "Requirements linked to this material",
  ],
  materialNoFiles: [
    "Material registado, ainda sem ficheiros carregados.",
    "Material recorded, no files uploaded yet.",
  ],
  noProjectDocuments: [
    "Ainda não foram encontrados materiais/documentos correspondentes a este elemento na certificação em utilização. A lista acima indica o que é necessário recolher.",
    "No matching materials/documents were found for this element in the current certification. The list above shows what needs collecting.",
  ],
  linkedProjectCredits: [
    "Créditos ligados aos materiais deste projeto",
    "Credits linked to this project's materials",
  ],
  creditRequirementsMissing: [
    "O crédito está ligado, mas os seus requisitos ainda não foram preenchidos.",
    "The credit is linked, but its requirements have not been recorded yet.",
  ],
  documentsTruncated: [
    "Consulta limitada para manter a página leve. Existem mais registos; consulte o dossier LEED.",
    "The query is bounded to keep this page lightweight. More records exist; consult the LEED dossier.",
  ],
  projectReferences: [
    "Referências já registadas no projeto",
    "References already recorded in the project",
  ],
  referenceSources: [
    "Fontes e documentos de referência",
    "Reference sources and documents",
  ],
  projectAssessment: [
    "Avaliação deste cruzamento no projeto",
    "Assessment of this project intersection",
  ],
  match: ["Correspondência · abrir requisitos", "Match · open requirements"],
  undefinedMatch: ["Correspondência por definir", "Match not yet defined"],
  crossLegend: [
    "× indica requisitos associados: clique para expandir verificações e documentos. Abra uma verificação para o seu detalhe. — significa requisito por definir. Cor e texto mostram o estado do registo, nunca aprovação automática.",
    "× indicates linked requirements: click to expand checks and documents. Open a check for its specific detail. — means a requirement needs defining. Colour and text show the record status, never automatic approval.",
  ],
  leedWasteHelp: [
    "Plano e relatório de resíduos de construção, guias e pesagens, destinos e metodologia de cálculo conforme o crédito e a versão LEED do projeto.",
    "Construction waste plan and report, records and weights, destinations and calculation method according to the project’s LEED credit and version.",
  ],
  leedHandoverHelp: [
    "Reunir manuais, registos de commissioning, formação e evidências de entrega a Operações conforme os créditos e a versão do projeto.",
    "Collect manuals, commissioning records, training and operational handover evidence according to the project’s credits and version.",
  ],
  title: ["Matriz de Standards por área", "Standards matrix by area"],
  entryTitle: [
    "Matrizes de Standards por projeto",
    "Project standards matrices",
  ],
  entryHelp: [
    "LED, BMS, betão e outros elementos × ISO, LEED, standards e requisitos de cliente. Escolha o projeto para abrir a sua matriz. As ISO corporativas mantêm-se abaixo.",
    "LED, BMS, concrete and other elements × ISO, LEED, standards and customer requirements. Choose a project to open its matrix. Corporate ISO standards remain below.",
  ],
  openMatrix: ["Abrir matriz", "Open matrix"],
  subtitle: [
    "Uma matriz do projeto: elementos nas linhas, referenciais nas colunas.",
    "One project matrix: elements in rows, references in columns.",
  ],
  configure: ["Escolher colunas e áreas", "Choose columns and areas"],
  refresh: ["Atualizar", "Refresh"],
  loading: ["A carregar matriz…", "Loading matrix…"],
  retry: ["Tentar novamente", "Try again"],
  error: [
    "Não foi possível carregar a matriz.",
    "The matrix could not be loaded.",
  ],
  boundary: [
    "Aplicação técnica ao projeto. A certificação ISO continua corporativa, em Todos os Projetos. Esta matriz não altera aprovação ISO nem pontos LEED.",
    "Technical project application. ISO certification remains corporate, in All Projects. This matrix does not change ISO approvals or LEED points.",
  ],
  area: ["Área / elemento", "Area / element"],
  allAreas: ["Todas as áreas", "All areas"],
  search: ["Procurar LED, BMS, betão…", "Search LED, BMS, concrete…"],
  noRows: ["Nenhuma linha corresponde ao filtro.", "No rows match the filter."],
  isoPrompt: [
    "Admin: escolha as ISO a acompanhar neste projeto nas definições da matriz.",
    "Admin: choose the ISO standards to track for this project in matrix settings.",
  ],
  configureNote: [
    "A escolha é guardada apenas neste projeto. Ocultar uma linha ou coluna não apaga as avaliações já guardadas.",
    "Selections are saved only for this project. Hiding a row or column does not delete saved assessments.",
  ],
  iso: ["ISO a acompanhar", "ISO standards to track"],
  isoNote: [
    "Selecione apenas as que quer aplicar às áreas deste projeto; não cria uma certificação ISO do edifício.",
    "Select only those you want to apply to this project's areas; this does not create a building ISO certification.",
  ],
  leed: ["Mostrar LEED do projeto", "Show project LEED"],
  leedMissing: ["LEED · versão por definir", "LEED · version not set"],
  leedMissingHelp: [
    "Defina a certificação na área LEED do projeto. Não é assumida uma versão por defeito.",
    "Set the certification in the project's LEED workspace. No default version is assumed.",
  ],
  version: ["Versão efetiva", "Current version"],
  columns: [
    "Standards, diretivas e clientes",
    "Standards, directives and customers",
  ],
  addColumn: ["Adicionar coluna", "Add column"],
  columnName: ["Nome / versão da coluna", "Column name / version"],
  standard: ["Standard técnico", "Technical standard"],
  directive: ["Diretiva / obrigação", "Directive / obligation"],
  client: ["Requisito de cliente", "Customer requirement"],
  rows: ["Elementos por área", "Elements by area"],
  addRow: ["Adicionar elemento", "Add element"],
  rowName: ["Nome do elemento", "Element name"],
  library: ["Biblioteca de materiais", "Material library"],
  custom: ["Elemento personalizado", "Custom element"],
  remove: ["Ocultar", "Hide"],
  save: ["Guardar", "Save"],
  saving: ["A guardar…", "Saving…"],
  saved: ["Matriz guardada neste projeto.", "Matrix saved for this project."],
  cancel: ["Cancelar", "Cancel"],
  detail: ["Requisito e evidências", "Requirement and evidence"],
  status: ["Estado", "Status"],
  to_define: ["Por definir", "To define"],
  in_progress: ["Em preparação", "In progress"],
  under_review: ["Em revisão", "Under review"],
  verified: ["Verificado", "Verified"],
  not_applicable: ["Não aplicável", "Not applicable"],
  requirement: [
    "Requisito aplicável a este elemento",
    "Requirement applicable to this element",
  ],
  reference: [
    "Cláusula / crédito / ID e revisão",
    "Clause / credit / ID and revision",
  ],
  source: ["Fonte ou documento (HTTPS)", "Source or document (HTTPS)"],
  evidence: [
    "Evidência do projeto / referência do documento",
    "Project evidence / document reference",
  ],
  gap: [
    "O que falta / justificação de não aplicabilidade",
    "What's missing / reason for non-applicability",
  ],
  owner: ["Responsável", "Owner"],
  review: [
    "Revi o requisito, a fonte e a evidência deste projeto.",
    "I reviewed the requirement, source and evidence for this project.",
  ],
  reviewNote: [
    "Verificado exige revisão humana, requisito, fonte e evidência. Não é aprovação da certificação nem do cliente.",
    "Verified requires human review, requirement, source and evidence. It is not certification or customer approval.",
  ],
  help: [
    "Ponto de partida · confirmar aplicabilidade",
    "Starting point · confirm applicability",
  ],
  documents: ["Documentos a recolher", "Documents to collect"],
  sourcePending: [
    "Referência interna · documento cliente por confirmar",
    "Internal reference · customer document unconfirmed",
  ],
  orangeNone: [
    "Não foi identificado um requisito Orange específico para este elemento no resumo enviado. Não assumir obrigatoriedade; indique a fonte cliente aplicável.",
    "No specific Orange requirement for this element was identified in the supplied summary. Do not assume an obligation; provide the applicable customer source.",
  ],
  otherHelp: [
    "Registe a norma/diretiva, a edição e o requisito concreto. Confirme âmbito territorial, produto e fase do projeto antes de declarar aplicabilidade.",
    "Record the standard/directive, edition and specific requirement. Confirm jurisdiction, product and project phase before declaring applicability.",
  ],
  isoHelp: [
    "Relacionar este elemento com os controlos, compras, monitorização e evidências relevantes da ISO. A certificação é do sistema de gestão, não do produto.",
    "Relate this element to the ISO's relevant controls, procurement, monitoring and evidence. Certification concerns the management system, not the product.",
  ],
  noAutomatic: [
    "Uma ficha técnica não prova, por si só, o cumprimento de uma ISO, um crédito LEED ou uma exigência do cliente.",
    "A datasheet alone does not prove compliance with an ISO standard, a LEED credit or a customer requirement.",
  ],
  useHint: ["Utilizar como ponto de partida", "Use as a starting point"],
  readOnly: [
    "Consulta · apenas Admin, DO e PM editam as células; Admin configura a matriz.",
    "Read only · Admin, Owner and PM edit cells; Admin configures the matrix.",
  ],
  selectProject: ["Selecione um projeto.", "Select a project."],
  dirtyConfirm: [
    "Descartar as alterações por guardar?",
    "Discard unsaved changes?",
  ],
  lastUpdate: ["Última atualização", "Last update"],
  export: ["Exportar matriz", "Export matrix"],
  scroll: [
    "Percorra horizontalmente para ver todas as colunas.",
    "Scroll horizontally to see all columns.",
  ],
} as const;
export type ProjectStandardsTextKey = keyof typeof texts;
export const projectStandardsText = (
  language: "pt" | "en",
  key: ProjectStandardsTextKey
) => texts[key][language === "en" ? 1 : 0];

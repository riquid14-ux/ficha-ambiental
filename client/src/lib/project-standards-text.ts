const texts = {
  consolidatedNeeds: ["Necessidades consolidadas", "Consolidated needs"],
  finalGoal: ["Objetivo final", "End goal"],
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
  showNeeds: ["Ver necessidades consolidadas", "View consolidated needs"],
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
    "Cada × abre o requisito identificado para este material ou capítulo. — Definir requisito quando não há referência concreta. Nenhum X significa aprovação.",
    "Each × opens the named requirement for this material or chapter. — Define a requirement when no specific reference exists. No X means approval.",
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

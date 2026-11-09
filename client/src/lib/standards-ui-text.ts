import type {
  LocalText,
  StandardFamily,
  StandardStatus,
} from "@shared/standards-types";

const pair = (pt: string, en: string): LocalText => ({ pt, en });

/** Feature-local vocabulary: intentionally independent of global translation keys. */
export const standardsUIText = {
  eyebrow: pair(
    "North Start · GOVERNANÇA E CONFORMIDADE",
    "North Start · GOVERNANCE & COMPLIANCE"
  ),
  title: pair("Standards", "Standards"),
  description: pair(
    "Normas ISO corporativas, preenchidas uma única vez em Todos os Projetos: requisitos práticos, documentos comuns e plano de fecho. Licenças e obrigações mantêm-se por projeto.",
    "Corporate ISO standards, completed once in All Projects: practical checkpoints, shared documents and closure planning. Permits and obligations remain project-specific."
  ),
  standards: pair("Normas", "Standards"),
  documents: pair("Documentos comuns", "Shared documents"),
  closure: pair("Plano de fecho", "Closure plan"),
  portfolio: pair("Todos os projetos", "All projects"),
  corporateScope: pair(
    "Corporativo · Todos os Projetos",
    "Corporate · All Projects"
  ),
  corporateAccessTitle: pair(
    "Acesso ISO corporativo restrito",
    "Restricted corporate ISO access"
  ),
  corporateAccessNotice: pair(
    "As avaliações e os documentos ISO corporativos são reservados à Administração e ao Dono de Obra. O seu perfil pode consultar o registo regulamentar autorizado; os dados ISO confidenciais não são apresentados.",
    "Corporate ISO assessments and documents are restricted to Administrators and Project Owners. Your role can use the authorised regulatory register; confidential ISO records are not displayed."
  ),
  projectDescription: pair(
    "Planeamento, licenças, obrigações, rede elétrica e radar regulatório deste projeto. As normas ISO são preenchidas uma única vez no âmbito corporativo, em Todos os Projetos.",
    "Planning, permits, obligations, grid and regulatory radar for this project. ISO standards are completed once at corporate scope, in All Projects."
  ),
  corporateRegisterIntro: pair(
    "Preparação ISO corporativa preenchida uma única vez; registos de licenças e obrigações dos projetos agregados apenas para consulta.",
    "Corporate ISO preparation completed once; project permits and obligations aggregated for read-only consultation."
  ),
  projectRegisterIntro: pair(
    "Acompanhamento regulamentar deste projeto, com as suas decisões, fontes e prazos. A preparação ISO pertence ao âmbito corporativo.",
    "Regulatory tracking for this project, with its own decisions, sources and deadlines. ISO preparation belongs to corporate scope."
  ),
  corporateIso: pair("Normas ISO corporativas", "Corporate ISO standards"),
  corporateIsoSummary: pair(
    "Checkpoints corporativos verificados · contados uma única vez",
    "Verified corporate checkpoints · counted once"
  ),
  continue: pair("Continuar", "Continue"),
  selectProject: pair(
    "Selecione um projeto para começar.",
    "Select a project to get started."
  ),
  snapshot: pair("Exportar snapshot CSV", "Export CSV snapshot"),
  print: pair("Imprimir relatório", "Print report"),
  reportTitle: pair(
    "Relatório de prontidão documental",
    "Document readiness report"
  ),
  generatedAt: pair("Snapshot gerado em", "Snapshot generated at"),
  snapshotSaved: pair(
    "Snapshot exportado com os dados atuais.",
    "Snapshot exported with current data."
  ),
  boundary: pair(
    "100% significa que os checkpoints práticos aplicáveis foram verificados por uma pessoa, com evidência válida. Não é uma certificação nem uma auditoria integral de todas as cláusulas da norma licenciada.",
    "100% means the applicable practical checkpoints were verified by a person, with valid evidence. It is not certification or a complete audit of every clause in the licensed standard."
  ),
  shortBoundary: pair(
    "Prontidão documental ≠ certificação",
    "Document readiness ≠ certification"
  ),
  catalogCount: pair("Normas no catálogo", "Standards in catalogue"),
  verified: pair("Checkpoints verificados", "Verified checkpoints"),
  missing: pair("Sem evidência válida", "Without valid evidence"),
  overdue: pair("Prazos ultrapassados", "Overdue checkpoints"),
  readiness: pair("Prontidão verificada", "Verified readiness"),
  applicable: pair("aplicáveis", "applicable"),
  checkpoints: pair("checkpoints", "checkpoints"),
  open: pair("em aberto", "open"),
  excluded: pair("excluídos com justificação", "excluded with justification"),
  noApplicable: pair("Sem checkpoints aplicáveis", "No applicable checkpoints"),
  catalogHeading: pair(
    "O seu referencial corporativo",
    "Your corporate working reference"
  ),
  catalogIntro: pair(
    "Selecione uma norma para explorar requisitos e construir um dossier rastreável. As avaliações de cada norma são independentes e corporativas, sem duplicação por edifício.",
    "Select a standard to explore checkpoints and build a traceable evidence pack. Each standard is assessed independently at corporate scope, without duplication by building."
  ),
  viewStandard: pair("Explorar requisitos", "Explore checkpoints"),
  backCatalog: pair("Todas as normas", "All standards"),
  requirements: pair("Requisitos práticos", "Practical checkpoints"),
  overview: pair("Visão geral", "Overview"),
  officialSources: pair("Fontes oficiais", "Official sources"),
  edition: pair("Edição / série de referência", "Reference edition / series"),
  scope: pair("Âmbito e limites", "Scope and limitations"),
  clause: pair("Referência", "Reference"),
  status: pair("Estado", "Status"),
  allStatuses: pair("Todos os estados", "All statuses"),
  allPriorities: pair("Todas as prioridades", "All priorities"),
  priority: pair("Prioridade", "Priority"),
  high: pair("Alta", "High"),
  medium: pair("Média", "Medium"),
  low: pair("Baixa", "Low"),
  search: pair(
    "Pesquisar requisitos, normas ou responsáveis…",
    "Search checkpoints, standards or owners…"
  ),
  searchStandards: pair(
    "Pesquisar norma ou domínio…",
    "Search standard or domain…"
  ),
  noResults: pair(
    "Nenhum requisito corresponde aos filtros.",
    "No checkpoints match these filters."
  ),
  noStandards: pair(
    "Nenhuma norma corresponde à pesquisa.",
    "No standards match your search."
  ),
  clearFilters: pair("Limpar filtros", "Clear filters"),
  reviewCheckpoint: pair("Abrir revisão", "Open review"),
  latestReview: pair("Última revisão", "Latest review"),
  notReviewed: pair("Ainda sem revisão", "Not reviewed yet"),
  needsRenewal: pair(
    "Verificação precisa de revisão",
    "Verification needs review"
  ),
  project: pair("Projeto", "Project"),
  owner: pair("Responsável", "Owner"),
  unassigned: pair("Por atribuir", "Unassigned"),
  due: pair("Prazo", "Due date"),
  noDue: pair("Sem prazo definido", "No due date"),
  gap: pair("Lacuna / ação de fecho", "Gap / closure action"),
  noGap: pair(
    "Definir a próxima ação na revisão do requisito.",
    "Define the next action in the checkpoint review."
  ),
  closureIntro: pair(
    "Apenas checkpoints aplicáveis ainda não verificados. Ordenados por atraso, prioridade e prazo; abra uma linha para atribuir ações e rever evidência.",
    "Only applicable checkpoints not yet verified. Ordered by overdue status, priority and due date; open a row to assign actions and review evidence."
  ),
  closureEmpty: pair(
    "Todos os checkpoints aplicáveis estão verificados. Reveja regularmente a validade documental.",
    "All applicable checkpoints are verified. Review document validity regularly."
  ),
  noCatalog: pair(
    "O catálogo ainda não está disponível.",
    "The catalogue is not available yet."
  ),
  expectedEvidence: pair("Evidência esperada", "Expected evidence"),
  checklistNote: pair(
    "Confirme cada item apenas depois de rever a documentação associada. A seleção de um documento não confirma a checklist.",
    "Confirm each item only after reviewing the linked documentation. Selecting a document does not confirm the checklist."
  ),
  writingGuideline: pair(
    "Como preparar o documento",
    "How to prepare the document"
  ),
  reusableEvidence: pair("Referências reutilizáveis", "Reusable references"),
  reuseNote: pair(
    "Referências corporativas desta família de controlo, partilhadas entre normas. A reutilização não transfere aprovação entre normas.",
    "Corporate references from this control family, shared across standards. Reuse does not transfer approval between standards."
  ),
  noEvidence: pair(
    "Ainda não existem referências nesta família. Registe uma em Documentos comuns.",
    "There are no references in this family yet. Register one in Shared documents."
  ),
  selectedReferences: pair("Referências associadas", "Linked references"),
  wrongFamily: pair(
    "Referência de outra família: reveja a adequação ou substitua-a.",
    "Reference from another family: review suitability or replace it."
  ),
  unavailableReference: pair(
    "Referência indisponível",
    "Unavailable reference"
  ),
  openOriginal: pair("Abrir original", "Open original"),
  expired: pair("Expirado", "Expired"),
  current: pair("Em validade", "Current"),
  noExpiry: pair("Sem validade definida", "No expiry defined"),
  review: pair("Avaliação humana", "Human assessment"),
  reviewNotes: pair(
    "Notas e conclusão da revisão",
    "Review notes and conclusion"
  ),
  reviewNotesPlaceholder: pair(
    "Descreva o que foi revisto, a adequação da evidência e a conclusão…",
    "Describe what was reviewed, evidence suitability and your conclusion…"
  ),
  gapPlaceholder: pair(
    "Indique o que falta, a ação necessária e o critério de fecho…",
    "Describe what is missing, the next action and closure criteria…"
  ),
  justification: pair(
    "Justificação da não aplicabilidade",
    "Non-applicability justification"
  ),
  justificationPlaceholder: pair(
    "Explique o âmbito e a razão de exclusão (mínimo 15 caracteres).",
    "Explain the scope and reason for exclusion (minimum 15 characters)."
  ),
  humanConfirm: pair(
    "Revi pessoalmente todos os itens da checklist e a adequação das fontes. Confirmo esta verificação humana.",
    "I personally reviewed all checklist items and the suitability of the sources. I confirm this human verification."
  ),
  verificationRules: pair(
    "Para verificar: checklist completa, pelo menos uma referência HTTPS válida, nenhuma referência expirada, conclusão de revisão com pelo menos 15 caracteres e confirmação humana. O servidor regista autor e data.",
    "To verify: complete checklist, at least one valid HTTPS reference, no expired references, a review conclusion of at least 15 characters and human confirmation. The server records reviewer and date."
  ),
  invalidReview: pair(
    "Complete a checklist, associe evidência válida, escreva a conclusão e confirme a revisão humana.",
    "Complete the checklist, link valid evidence, write the conclusion and confirm human review."
  ),
  invalidJustification: pair(
    "A justificação deve ter pelo menos 15 caracteres.",
    "The justification must contain at least 15 characters."
  ),
  save: pair("Guardar avaliação", "Save assessment"),
  saved: pair(
    "Avaliação guardada. A prontidão foi recalculada.",
    "Assessment saved. Readiness has been recalculated."
  ),
  saving: pair("A guardar…", "Saving…"),
  close: pair("Fechar", "Close"),
  cancel: pair("Cancelar", "Cancel"),
  readOnly: pair("Acesso de leitura", "Read-only access"),
  readOnlyNote: pair(
    "Pode consultar e exportar, mas não alterar avaliações, registar documentos ou analisar ficheiros.",
    "You can view and export, but cannot change assessments, register documents or analyse files."
  ),
  loading: pair(
    "A carregar o referencial e as avaliações…",
    "Loading standards and assessments…"
  ),
  error: pair(
    "Não foi possível carregar este espaço de trabalho.",
    "This workspace could not be loaded."
  ),
  retry: pair("Tentar novamente", "Try again"),
  saveError: pair(
    "Não foi possível guardar. Os dados não foram confirmados pelo servidor.",
    "Could not save. The data was not confirmed by the server."
  ),
  documentsIntro: pair(
    "Registe o original uma vez e associe-o a requisitos relacionados. Documentos corporativos comuns a todas as ISO, avaliações independentes e sem duplicação por projeto.",
    "Register the original once and link it to related checkpoints. Corporate documents shared across all ISO standards, independent assessments and no duplication by project."
  ),
  registerDocument: pair("Registar referência", "Register reference"),
  editDocument: pair("Editar referência", "Edit reference"),
  documentEmpty: pair(
    "Ainda não há documentos corporativos registados.",
    "No corporate documents have been registered yet."
  ),
  documentEmptyHint: pair(
    "Comece por uma política, um registo de riscos ou uma auditoria existente. O original permanece no seu repositório.",
    "Start with an existing policy, risk register or audit. The original stays in your repository."
  ),
  documentTitle: pair("Título do documento", "Document title"),
  family: pair("Família de controlo", "Control family"),
  sourceUrl: pair(
    "Ligação ao original (HTTPS)",
    "Original document link (HTTPS)"
  ),
  sourceUrlPlaceholder: pair("https://…", "https://…"),
  sourceSystem: pair("Sistema de origem", "Source system"),
  sourceSystemPlaceholder: pair(
    "ACC, SharePoint ou outro repositório",
    "ACC, SharePoint or another repository"
  ),
  version: pair("Versão", "Version"),
  expiry: pair("Válido até", "Valid until"),
  documentSave: pair("Guardar referência", "Save reference"),
  documentSaved: pair(
    "Referência guardada. Associe-a e reveja cada requisito separadamente.",
    "Reference saved. Link it and review each checkpoint separately."
  ),
  invalidDocument: pair(
    "Preencha título, sistema de origem e uma ligação HTTPS válida sem credenciais.",
    "Enter a title, source system and valid HTTPS link without credentials."
  ),
  potentialReuse: pair(
    "Reutilização potencial em {count} requisitos",
    "Potential reuse across {count} checkpoints"
  ),
  relatedRequirements: pair(
    "Requisitos relacionados — sugestão, não aprovação",
    "Related checkpoints — suggestion, not approval"
  ),
  analysis: pair("Analisar conteúdo", "Analyse content"),
  analysisTitle: pair(
    "Análise assistida de evidência",
    "Assisted evidence analysis"
  ),
  analysisNotice: pair(
    "O texto é processado transitoriamente pela IA configurada. O original permanece no ACC / SharePoint. As ligações não são acedidas automaticamente; forneça um PDF ou cole o texto. Confirme que tem autorização para o processar.",
    "Text is processed transiently by the configured AI. The original stays in ACC / SharePoint. Links are not accessed automatically; provide a PDF or paste text. Confirm you are authorised to process it."
  ),
  analysisLimit: pair(
    "A análise identifica suporte, lacunas e ambiguidades. Não verifica requisitos, não altera a avaliação e não certifica conformidade.",
    "Analysis identifies support, gaps and ambiguities. It does not verify checkpoints, change assessments or certify compliance."
  ),
  uploadPdf: pair("Extrair texto de PDF", "Extract PDF text"),
  pdfLimit: pair(
    "PDF até 6 MB / 150 páginas. PDFs digitalizados podem não conter texto extraível.",
    "PDF up to 6 MB / 150 pages. Scanned PDFs may not contain extractable text."
  ),
  invalidPdf: pair(
    "Selecione um ficheiro PDF com, no máximo, 6 MB.",
    "Select a PDF file no larger than 6 MB."
  ),
  extractionError: pair(
    "Não foi possível extrair texto do PDF. Cole o texto manualmente ou tente outro ficheiro.",
    "Could not extract text from the PDF. Paste text manually or try another file."
  ),
  extracting: pair("A extrair texto…", "Extracting text…"),
  extracted: pair(
    "Texto extraído de {pages} páginas. Reveja antes de analisar.",
    "Text extracted from {pages} pages. Review before analysing."
  ),
  pasteText: pair("Texto do documento", "Document text"),
  pastePlaceholder: pair(
    "Cole apenas o conteúdo relevante, sem dados desnecessários ou sensíveis…",
    "Paste only relevant content, without unnecessary or sensitive data…"
  ),
  textLength: pair("caracteres", "characters"),
  aiConsent: pair(
    "Tenho autorização para processar este conteúdo com a IA configurada.",
    "I am authorised to process this content with the configured AI."
  ),
  runAnalysis: pair("Analisar suporte e lacunas", "Analyse support and gaps"),
  analysing: pair("A analisar evidência…", "Analysing evidence…"),
  analysisError: pair(
    "A análise não foi concluída. Tente novamente; nenhuma avaliação foi alterada.",
    "Analysis did not complete. Try again; no assessment was changed."
  ),
  analysisEmpty: pair(
    "Forneça conteúdo para obter citações, lacunas e próximas ações para este requisito.",
    "Provide content to obtain quotes, gaps and next actions for this checkpoint."
  ),
  summary: pair("Síntese", "Summary"),
  quote: pair("Citação do documento", "Document quote"),
  noQuote: pair(
    "Sem citação de suporte identificada.",
    "No supporting quote identified."
  ),
  nextAction: pair("Próxima ação", "Next action"),
  supported: pair("Com suporte", "Supported"),
  unclear: pair("A esclarecer", "Unclear"),
  missingOutcome: pair("Em falta", "Missing"),
  clearAnalysis: pair(
    "Limpar conteúdo e análise",
    "Clear content and analysis"
  ),
  registeredDocs: pair("referências registadas", "registered references"),
  reviewBy: pair("Revisor", "Reviewer"),
  exportStandard: pair("Norma", "Standard"),
  exportRequirement: pair("Requisito", "Checkpoint"),
  exportChecked: pair("Itens confirmados", "Confirmed items"),
  exportReferences: pair("IDs de evidência", "Evidence IDs"),
  exportNotes: pair("Notas", "Notes"),
  exportValid: pair("Verificação válida", "Valid verification"),
  exportTotal: pair("Total de checkpoints", "Total checkpoints"),
  exportApplicable: pair("Checkpoints aplicáveis", "Applicable checkpoints"),
  exportVerified: pair("Checkpoints verificados", "Verified checkpoints"),
  exportExcluded: pair("Checkpoints excluídos", "Excluded checkpoints"),
  exportOpen: pair("Checkpoints em aberto", "Open checkpoints"),
  yes: pair("Sim", "Yes"),
  no: pair("Não", "No"),
} as const;

export type StandardsUIKey = keyof typeof standardsUIText;
export type StandardsLanguage = "pt" | "en";
export const standardStatusText: Record<StandardStatus, LocalText> = {
  not_started: pair("Por iniciar", "Not started"),
  in_progress: pair("Em preparação", "In progress"),
  under_review: pair("Em revisão", "Under review"),
  verified: pair("Verificado", "Verified"),
  not_applicable: pair("Não aplicável", "Not applicable"),
};
export const standardKindText = {
  certifiable: pair("Certificável", "Certifiable"),
  guidance: pair("Orientação", "Guidance"),
  verification: pair("Verificação", "Verification"),
  technical: pair("Referencial técnico", "Technical reference"),
};
export const standardPhaseText = {
  strategy: pair("Estratégia", "Strategy"),
  design: pair("Projeto", "Design"),
  construction: pair("Construção", "Construction"),
  operation: pair("Operação", "Operation"),
  audit: pair("Auditoria", "Audit"),
};
export const standardFamilyText: Record<StandardFamily, LocalText> = {
  context: pair("Contexto e âmbito", "Context and scope"),
  leadership: pair("Liderança e políticas", "Leadership and policies"),
  risk: pair("Riscos e oportunidades", "Risks and opportunities"),
  objectives: pair("Objetivos e planos", "Objectives and plans"),
  competence: pair("Competência e formação", "Competence and training"),
  communication: pair("Comunicação", "Communication"),
  "document-control": pair("Controlo documental", "Document control"),
  "operational-control": pair("Controlo operacional", "Operational control"),
  procurement: pair("Compras e fornecedores", "Procurement and suppliers"),
  monitoring: pair("Monitorização e medição", "Monitoring and measurement"),
  audit: pair("Auditoria interna", "Internal audit"),
  "management-review": pair("Revisão pela gestão", "Management review"),
  improvement: pair(
    "Melhoria e ações corretivas",
    "Improvement and corrective actions"
  ),
  compliance: pair("Obrigações de conformidade", "Compliance obligations"),
  emergency: pair("Preparação para emergências", "Emergency preparedness"),
  "technical-design": pair("Projeto técnico", "Technical design"),
  inventory: pair("Inventários e fluxos", "Inventories and flows"),
};

export function standardsText(language: StandardsLanguage) {
  return (
    key: StandardsUIKey,
    values?: Record<string, string | number>
  ): string => {
    let text: string = standardsUIText[key][language === "en" ? "en" : "pt"];
    for (const [name, value] of Object.entries(values || {}))
      text = text.replaceAll(`{${name}}`, String(value));
    return text;
  };
}

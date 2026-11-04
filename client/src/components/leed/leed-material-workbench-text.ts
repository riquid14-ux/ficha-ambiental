import type { LeedMaterialTemplate } from "@shared/leed-material-library";
export type WorkbenchLanguage = "pt" | "en";
export type LocalPair = { pt: string; en: string };
const pair = (pt: string, en: string): LocalPair => ({ pt, en });
export const workbenchText = {
  title: pair("Dossiê de materiais", "Material workbench"),
  intro: pair("Escolha o material, identifique o produto real e guarde os PDFs no respetivo dossiê.", "Choose a material, identify the actual product and save its PDFs in the matching record."),
  guide: pair("Ajuda e guias de referência", "Reference guides and help"), inventory: pair("Inventário real", "Real inventory"),
  all: pair("Todos", "All"), allAreas: pair("Todas as áreas", "All areas"), area: pair("Área do edifício", "Building area"),
  search: pair("Pesquisar elemento, produto, fabricante ou fornecedor", "Search element, product, manufacturer or supplier"),
  guideSearch: pair("Pesquisar a biblioteca de referência", "Search the reference library"),
  new: pair("Novo material", "New material"), edit: pair("Editar este registo", "Edit this record"),
  library: pair("Biblioteca de referência — não é inventário", "Reference library — not inventory"),
  libraryHint: pair("Escolha um exemplo para compreender as verificações. Só um registo guardado entra no inventário; nenhum exemplo é assumido instalado.", "Choose an example to understand the checks. Only a saved record enters the inventory; no example is assumed installed."),
  createFromGuide: pair("Criar registo a verificar", "Create a record to verify"),
  guardrail: pair("Guia indicativo. Confirme o sistema, a versão, adendas, âmbito e requisitos do scorecard com o LEED AP. Uma EPD ou uma leitura de IA não torna um material conforme nem atribui pontos.", "Indicative guidance. Confirm the system, version, addenda, scope and scorecard requirements with the LEED AP. An EPD or AI reading does not make a material compliant or award points."),
  empty: pair("Ainda não há materiais registados. Crie um dossiê e identifique o produto real antes de anexar o PDF.", "No materials have been recorded. Create a record and identify the actual product before attaching a PDF."),
  noMatches: pair("Nenhum registo corresponde aos filtros.", "No records match the filters."),
  installed: pair("Instalado", "Installed"), proposed: pair("Proposto", "Proposed"), to_verify: pair("A verificar", "To verify"),
  recordStatus: pair("Estado do inventário", "Inventory status"), technicalStatus: pair("Estado técnico", "Technical status"),
  statusHelp: pair("Proposto: intenção de projeto. Instalado: confirme entrega, localização e lote. A verificar: identidade ou instalação ainda não confirmadas. O estado técnico é independente.", "Proposed: design intent. Installed: confirm delivery, location and batch. To verify: identity or installation is not confirmed. Technical status is independent."),
  not_assessed: pair("Não avaliado", "Not assessed"), evidence_pending: pair("Evidência pendente", "Evidence pending"),
  under_review: pair("Em revisão", "Under review"), conform: pair("Conforme — decisão humana", "Conformant — human decision"),
  non_conform: pair("Não conforme — decisão humana", "Non-conformant — human decision"), not_applicable: pair("Não aplicável", "Not applicable"),
  documents: pair("Documentos e correspondência", "Documents and matching"), noDocuments: pair("Sem PDF anexado. O guia indica o que pedir ao fornecedor.", "No PDF attached. The guide explains what to request from the supplier."),
  docsCount: pair("documentos", "documents"), details: pair("Abrir dossiê", "Open record"), close: pair("Fechar", "Close"),
  elementName: pair("Elemento / aplicação", "Element / application"), materialFamily: pair("Família de material", "Material family"),
  productName: pair("Produto / modelo exato", "Exact product / model"), manufacturer: pair("Fabricante", "Manufacturer"), supplier: pair("Fornecedor", "Supplier"),
  quantity: pair("Quantidade registada", "Recorded quantity"), quantityUnit: pair("Unidade da quantidade", "Quantity unit"),
  sourceSystem: pair("Sistema de origem", "Source system"), sourceReferenceUrl: pair("Referência HTTPS da obra / submittal", "Site / submittal HTTPS reference"),
  creditLinks: pair("Créditos do scorecard relacionados (até 20)", "Related scorecard credits (up to 20)"),
  noCredits: pair("Sem créditos importados. Pode guardar o material sem ligação ao scorecard.", "No credits imported. You can save the material without a scorecard link."),
  save: pair("Guardar registo", "Save record"), saving: pair("A guardar…", "Saving…"), saved: pair("Registo guardado", "Record saved"), cancel: pair("Cancelar", "Cancel"),
  newHelp: pair("Identifique o elemento, o produto/modelo exato e o fabricante. Depois de guardar poderá anexar o PDF ao ID atribuído.", "Identify the element, exact product/model and manufacturer. After saving, you can attach the PDF to the assigned ID."),
  editHelp: pair("Altera o registo existente; não cria uma cópia. A alteração fica no histórico e pode exigir nova revisão da evidência.", "Changes the existing record; does not create a copy. The change is recorded in history and may require evidence to be reviewed again."),
  installationDate: pair("Data de instalação", "Installation date"), location: pair("Localização na obra", "Site location"), batchReference: pair("Lote / guia de entrega", "Batch / delivery reference"),
  epdNumber: pair("Número da EPD", "EPD number"), epdValidUntil: pair("Validade da EPD", "EPD valid until"), declaredUnit: pair("Unidade declarada na EPD", "EPD declared unit"),
  gwpA1A3: pair("GWP A1–A3 (kg CO₂e / unidade declarada)", "GWP A1–A3 (kg CO₂e / declared unit)"),
  epdSourceUrl: pair("Fonte HTTPS da EPD", "EPD HTTPS source"), serviceLifeYears: pair("Vida útil de referência (anos)", "Reference service life (years)"),
  verificationNote: pair("Nota humana de verificação / página da fonte", "Human verification note / source page"),
  carbon: pair("Preparação para um futuro modelo de carbono", "Preparation for a future carbon model"),
  carbonHelp: pair("Copie o fator numérico apenas após verificar a EPD, o produto, a unidade declarada, o indicador GWP e os módulos. Preserve zero ou valores negativos válidos, incluindo carbono biogénico declarado, sem os tratar como neutralidade do edifício. Não há conversão de unidades, multiplicação de quantidades ou cálculo de pegada completa nesta vista.", "Copy the numerical factor only after verifying the EPD, product, declared unit, GWP indicator and modules. Preserve valid zero or negative values, including declared biogenic carbon, without treating them as building carbon neutrality. This view does not convert units, multiply quantities or calculate a complete footprint."),
  traceability: pair("Rastreabilidade da instalação", "Installation traceability"), productGrade: pair("Classe / grau / composição do produto", "Product class / grade / composition"),
  gwpIndicator: pair("Indicador GWP declarado (total / fóssil / biogénico)", "Declared GWP indicator (total / fossil / biogenic)"),
  voc: pair("VOC: conteúdo e emissões são verificações distintas", "VOC: content and emissions are separate checks"),
  vocContentGL: pair("Conteúdo VOC declarado (g/L)", "Declared VOC content (g/L)"),
  vocCategory: pair("Categoria / aplicação do produto VOC", "VOC product category / application"),
  vocStandard: pair("Norma, edição e método do conteúdo VOC", "VOC content standard, edition and method"),
  emissionsTestReference: pair("Referência do ensaio / certificado de emissões", "Emissions test / certificate reference"),
  vocHelp: pair("Registe conteúdo VOC em g/L a partir da fonte e, separadamente, o ensaio de emissões. Uma SDS, uma indicação 'low VOC' ou um valor baixo não substituem o certificado nem confirmam a categoria aplicável. Não há limiar universal nem aprovação automática; confirme âmbito, versão LEED, norma e aplicação.", "Record source-declared VOC content in g/L and separately the emissions test. An SDS, a 'low VOC' label or a low value does not replace a certificate or establish the applicable category. There is no universal threshold or automatic approval; verify scope, LEED version, standard and application."),
  profiles: pair("Perfis VOC de referência — validar âmbito", "VOC reference profiles — verify scope"),
  profilesHelp: pair("Valores de referência verificados para categorias específicas; não são limites automáticos do produto. Consulte a fonte, a edição e o âmbito antes de comparar.", "Verified reference values for specific categories; they are not automatic product limits. Consult the source, edition and scope before comparing."),
  invalidMetadata: pair("Verifique os campos, as datas e os valores numéricos antes de guardar.", "Check the fields, dates and numerical values before saving."),
  invalidCarbon: pair("Verifique o valor numérico e indique unidade declarada, fonte HTTPS e nota humana antes de guardar o fator.", "Check the numerical value and provide the declared unit, HTTPS source and human note before saving the factor."),
  invalidUrl: pair("Use uma ligação HTTPS válida.", "Use a valid HTTPS link."),
  sources: pair("Fontes do guia", "Guide sources"), checkedAt: pair("Referências verificadas em", "References checked on"),
  why: pair("Porquê verificar", "Why check"), pitfalls: pair("Erros frequentes", "Common pitfalls"), typicalCredits: pair("Áreas de crédito a confirmar", "Credit areas to confirm"),
  requirements: pair("Requisitos específicos ligados ao registo", "Record-linked specific requirements"),
  requirementsMissing: pair("Sem requisitos ligados. O guia não substitui o texto aplicável à versão do projeto.", "No linked requirements. Guidance does not replace the text applicable to the project version."),
  snapshot: pair("Texto de requisitos guardado com o registo", "Requirement text saved with the record"),
  docType: pair("Tipo de documento", "Document type"), upload: pair("Anexar PDF", "Attach PDF"),
  datasheet: pair("Ficha técnica", "Technical datasheet"), epd: pair("EPD — declaração ambiental", "EPD — environmental declaration"),
  hpd: pair("HPD — ingredientes", "HPD — ingredients"), sds: pair("Ficha de segurança (SDS)", "Safety data sheet (SDS)"),
  declaration: pair("Declaração do fabricante", "Manufacturer declaration"), test_report: pair("Relatório de ensaio", "Test report"), other: pair("Outro", "Other"),
  pdfHelp: pair("PDF até 12 MB. O original permanece no armazenamento privado autorizado; não é guardado no armazenamento local do navegador.", "PDF up to 12 MB. The original remains in authorized private storage; it is not saved in browser local storage."),
  pdfInvalid: pair("Selecione um PDF válido até 12 MB.", "Select a valid PDF up to 12 MB."), pdfReadError: pair("Não foi possível ler o PDF.", "Could not read the PDF."),
  uploaded: pair("PDF anexado ao dossiê", "PDF attached to the record"),
  analyse: pair("Comparar evidência com requisitos", "Compare evidence with requirements"), analysing: pair("A analisar…", "Analyzing…"),
  analysisDone: pair("Leitura concluída — exige decisão humana", "Reading completed — human decision required"),
  aiWarning: pair("Leitura assistida por IA: verifique cada citação no PDF. Não é uma decisão de conformidade.", "AI-assisted reading: verify each citation in the PDF. This is not a compliance decision."),
  noAnalysis: pair("Ainda sem leitura técnica deste documento.", "This document has not yet been technically read."),
  failed: pair("A leitura falhou. O PDF permanece guardado; pode tentar novamente.", "Reading failed. The PDF remains saved; you can retry."),
  invalidAnalysis: pair("Resultado de análise indisponível ou inválido. Tente uma nova leitura.", "Analysis result unavailable or invalid. Try reading again."),
  matrix: pair("Matriz requisito → evidência → lacuna", "Requirement → evidence → gap matrix"),
  requirement: pair("Requisito / verificação", "Requirement / check"), evidence: pair("Evidência e citação", "Evidence and citation"), missing: pair("Falta / limitação", "Missing / limitation"),
  supports: pair("IA: evidência de apoio — confirmar", "AI: supporting evidence — verify"),
  does_not_support: pair("IA: evidência não suporta — confirmar", "AI: evidence does not support — verify"),
  insufficient: pair("IA: evidência insuficiente", "AI: insufficient evidence"),
  aiNotApplicable: pair("IA: sugere não aplicável — confirmar", "AI: suggests not applicable — verify"),
  analysisVersion: pair("Versão usada na análise", "Version used in analysis"),
  missingData: pair("Dados em falta", "Missing data"),
  created: pair("Registo criado", "Record created"), updated: pair("Registo alterado", "Record updated"),
  document_uploaded: pair("Documento anexado", "Document attached"),
  analysis_started: pair("Leitura iniciada", "Reading started"), analysis_completed: pair("Leitura concluída", "Reading completed"),
  analysis_failed: pair("Leitura falhou", "Reading failed"), human_reviewed: pair("Decisão humana registada", "Human decision recorded"),
  missingCitation: pair("Sem citação verificável", "No verifiable citation"), noRequirementMatch: pair("Sem correspondência estruturada; confirme manualmente com o guia e o scorecard.", "No structured match; verify manually against the guide and scorecard."),
  noMissingClaim: pair("Nenhuma lacuna descrita pela IA — confirme manualmente.", "No gap described by AI — verify manually."), gaps: pair("Lacunas declaradas no documento", "Reported document gaps"),
  human: pair("Decisão humana", "Human decision"), humanHelp: pair("Escolha explicitamente o estado, escreva uma conclusão e cite o PDF/página ou referência externa. A IA nunca escolhe esta decisão.", "Explicitly choose the status, write a conclusion and cite the PDF/page or external reference. AI never chooses this decision."),
  chooseDecision: pair("Escolher decisão…", "Choose decision…"), conclusion: pair("Conclusão humana (mínimo 15 caracteres)", "Human conclusion (at least 15 characters)"),
  evidenceRef: pair("Documento / página / referência da decisão", "Decision document / page / reference"),
  evidenceConfirm: pair("Verifiquei a fonte e a correspondência com o produto, versão e requisito aplicáveis.", "I verified the source and its match to the applicable product, version and requirement."),
  recordDecision: pair("Registar decisão humana", "Record human decision"), reviewed: pair("Decisão humana registada", "Human decision recorded"),
  history: pair("Histórico do registo", "Record history"), historyHelp: pair("As versões e decisões preservam a origem dos dados para futura reutilização no modelo de carbono. Não equivalem a uma avaliação de ciclo de vida.", "Versions and decisions preserve data provenance for future reuse in a carbon model. They are not a lifecycle assessment."),
  loading: pair("A carregar…", "Loading…"), noHistory: pair("Sem eventos históricos disponíveis.", "No historical events available."), retry: pair("Tentar novamente", "Retry"),
  historySnapshot: pair("Consultar versão guardada", "View saved version"),
  exportInstalled: pair("Exportar instalados (CSV)", "Export installed (CSV)"), exportHistory: pair("Exportar histórico deste registo", "Export this record's history"),
  exportHelp: pair("Exporta todos os instalados desta certificação, independentemente dos filtros. Dados declarados, sem calcular carbono.", "Exports all installed records in this certification, regardless of filters. Declared data, without calculating carbon."),
  humanNote: pair("Conclusão registada / resumo — consultar histórico para origem", "Recorded conclusion / summary — see history for provenance"),
  unset: pair("Não indicado", "Not provided"),
} satisfies Record<string, LocalPair>;
export const workbenchAreas: Record<string, LocalPair> = {
  estrutura: pair("Estrutura", "Structure"), fachada: pair("Fachada e envolvente", "Facade and envelope"), cobertura: pair("Cobertura", "Roof"),
  salas_servidores: pair("Salas de servidores", "Server rooms"), eletrico: pair("Sistema elétrico", "Electrical system"), arrefecimento: pair("Arrefecimento", "Cooling"),
  geradores: pair("Geradores", "Generators"), agua: pair("Água", "Water"), conectividade: pair("Conectividade", "Connectivity"), exterior: pair("Exterior", "Exterior"),
};
// The library is a reference, not fabricated inventory. Translate its labels locally.
export const templateNames: Record<string, LocalPair> = {
  concrete: pair("Betão estrutural", "Structural concrete"), rebar: pair("Aço de armadura", "Reinforcing steel"), "structural-steel": pair("Estrutura metálica", "Structural steel"),
  "facade-panels": pair("Painéis de fachada", "Facade panels"), glazing: pair("Envidraçados e caixilharia", "Glazing and frames"), insulation: pair("Isolamento da envolvente", "Envelope insulation"),
  "roof-membrane": pair("Membrana de cobertura", "Roof membrane"), "roof-insulation": pair("Isolamento de cobertura", "Roof insulation"), pv: pair("Sistema fotovoltaico", "Photovoltaic system"),
  rack: pair("Racks de IT", "IT racks"), containment: pair("Contenção de corredores", "Aisle containment"), "raised-floor": pair("Pavimento técnico", "Raised floor"),
  transformer: pair("Transformadores", "Transformers"), ups: pair("UPS e baterias", "UPS and batteries"), busway: pair("Busway e distribuição", "Busway and distribution"),
  "dry-cooler": pair("Dry coolers", "Dry coolers"), crac: pair("CRAH / unidades de sala", "CRAH / room units"), pipes: pair("Tubagens e válvulas", "Pipes and valves"),
  generator: pair("Grupos geradores", "Generators"), "fuel-tank": pair("Depósitos de combustível", "Fuel tanks"), exhaust: pair("Exaustão de geradores", "Generator exhaust"),
  rainwater: pair("Sistema de águas pluviais", "Rainwater system"), "water-treatment": pair("Tratamento de água", "Water treatment"), plumbing: pair("Aparelhos e rede sanitária", "Plumbing and fixtures"),
  fiber: pair("Cablagem de fibra", "Fiber cabling"), "cable-trays": pair("Bandejas e condutas", "Cable trays and conduits"), network: pair("Equipamento de rede", "Network equipment"),
  paving: pair("Pavimentos exteriores", "Exterior paving"), landscape: pair("Paisagismo e vegetação", "Landscaping and vegetation"), lighting: pair("Iluminação exterior", "Exterior lighting"),
};
export function templateLabel(template: LeedMaterialTemplate, language: WorkbenchLanguage): string {
  return language === "en" ? template.elementNameEn ?? templateNames[template.id]?.en ?? template.elementName : template.elementName;
}
export function parseRecordJson(value: unknown): Record<string, any> | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
}
export function materialCreditIds(material: any): number[] {
  try {
    const ids = material.creditIds ?? JSON.parse(material.creditIdsJson || "[]");
    return Array.isArray(ids) ? ids.filter((id): id is number => typeof id === "number" && Number.isInteger(id) && id > 0) : [];
  } catch { return []; }
}
export function safeHttps(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try { const url = new URL(value.trim()); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; } catch { return undefined; }
}
export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function csvRows(rows: unknown[][]): string { return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n"; }
export function filterMaterialInventory(materials: any[], area: string, status: string, query: string): any[] {
  const search = query.trim().toLocaleLowerCase();
  return materials.filter(material => (area === "all" || material.buildingArea === area) && (status === "all" || material.recordStatus === status)
    && (!search || [material.elementName, material.materialFamily, material.productName, material.manufacturer, material.supplier, material.sourceSystem]
      .some(value => String(value ?? "").toLocaleLowerCase().includes(search))));
}

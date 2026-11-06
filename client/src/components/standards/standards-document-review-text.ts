export const documentReviewCopy = {
  pt: {
    title: "Avaliar documento com IA",
    scope: "Standards corporativo · Todos os Projetos",
    intro:
      "Compare um documento com um requisito de uma ISO, ou dois requisitos de ISO semelhantes em preparação conjunta. Não altera a matriz nem aprova documentos.",
    limits:
      "Apenas checkpoints do catálogo interno; textos ISO licenciados completos indisponíveis. A nota é adequação documental indicativa, não probabilidade, certificação ou conformidade. Revisão humana obrigatória.",
    rubric:
      "Rubrica v1: suportado com excerto literal = 1; incerto com evidência textual parcial = 0,5; em falta ou sem prova textual = 0. Nota = 20 × créditos / itens esperados, arredondada a 1 decimal. Todos os itens têm peso igual. A citação não autentica o documento.",
    jointRule:
      "Nota conjunta = mínimo das notas dos requisitos e da nota comum, quando existe. Nota comum = 20 × média do crédito mais fraco de cada par. Sem pares comuns, não se presume equivalência. A mesma família permite comparar, não garante requisitos iguais.",
    first: "1. ISO e requisito principal",
    second: "2. Segunda ISO (opcional)",
    standard: "ISO",
    requirement: "Requisito",
    none: "Sem segunda ISO",
    choose: "Selecione",
    differentFamily:
      "Os requisitos têm famílias diferentes; serão avaliados separadamente, sem assumir necessidades comuns.",
    evidence: "Referência do documento (opcional)",
    noEvidence: "Sem referência existente",
    metadataOnly:
      "Esta escolha identifica apenas a referência original. Não descarrega nem lê SharePoint/ACC. Carregue ou cole o conteúdo autorizado abaixo.",
    version: "Versão",
    source: "Origem",
    owner: "Responsável",
    expired:
      "Referência expirada: confirme a versão e validade no sistema de origem.",
    consent:
      "Autorizo o envio do texto autorizado ao fornecedor de IA configurado pela organização para esta análise. O PDF é extraído temporariamente no servidor; só o texto é enviado à IA. Não são guardados aqui o documento ou os resultados. A retenção pelo fornecedor depende da política IT/contrato; não envie dados privados sem autorização.",
    upload: "Carregar PDF com texto",
    pdfLimit:
      "Até 6 MB, 150 páginas e 45 000 caracteres. PDF digitalizado exige OCR no sistema de origem; não fazemos OCR.",
    paste: "Texto do documento ou excerto",
    placeholder: "Cole o conteúdo autorizado que pretende avaliar…",
    run: "Avaliar adequação",
    busy: "A avaliar…",
    extracting: "A extrair texto…",
    clear: "Limpar sessão",
    download: "Descarregar JSON local",
    downloadWarning:
      "O JSON contém excertos potencialmente sensíveis. Ao descarregar, cria uma cópia local sob a sua responsabilidade.",
    invalidPdf: "Use um PDF válido até 6 MB.",
    extractError:
      "Não foi possível extrair texto. Verifique proteção/digitalização, execute OCR na origem e cole o texto.",
    aiInactive: "A análise por IA não está ativa. Pode continuar a revisão manual; qualquer decisão de conformidade exige evidência atual elegível.",
    analysisError:
      "Não foi possível obter uma análise validada. Confirme limites, acesso e política de IA, ou tente novamente.",
    rateLimit:
      "Limite atingido: até 6 análises por utilizador em 10 minutos (incluindo avaliações individuais). Aguarde antes de repetir.",
    forbidden:
      "Apenas Admin e Dono de Obra podem processar documentos ISO corporativos.",
    noReadable:
      "Introduza pelo menos 30 letras/números de texto legível. Não se atribui nota a texto vazio ou digitalização sem OCR.",
    extracted: "Texto extraído; páginas:",
    jointScore: "Adequação conjunta",
    singleScore: "Adequação documental",
    commonScore: "Adequação das necessidades comuns",
    summary: "Resumo",
    dimensions: "Evidências esperadas e respetivas notas",
    dimension: "Dimensão / evidência",
    outcome: "Achado",
    credit: "Crédito",
    quote: "Excerto literal do documento",
    noQuote: "Sem prova textual no excerto fornecido.",
    action: "Ação para revisão humana",
    supported: "Suportado",
    unclear: "Incerto",
    missing: "Em falta",
    common: "Necessidades comuns propostas",
    noCommon:
      "Não foi identificada sobreposição substancial. Isto não prova incompatibilidade nem equivalência entre normas.",
    pairingNotice:
      "Pares sugeridos pela IA, sujeitos a confirmação humana. Só indicam possível reutilização desta evidência; não equivalência dos requisitos completos.",
    extras: "Critérios específicos não emparelhados",
    noExtras:
      "Sem itens adicionais neste requisito; confirmar manualmente a proposta de correspondência.",
    empty:
      "Selecione os requisitos e forneça texto para iniciar. Nenhum documento é recuperado automaticamente.",
    checklistCount: "Itens avaliados:",
    readOnly: "Processamento disponível apenas para Admin e Dono de Obra.",
  },
  en: {
    title: "Review a document with AI",
    scope: "Corporate Standards · All Projects",
    intro:
      "Compare one document with a requirement from one ISO standard, or two requirements from similar ISO standards under joint preparation. This does not update the matrix or approve documents.",
    limits:
      "Internal catalog checkpoints only; full licensed ISO texts are unavailable. The score is indicative documentary adequacy, not probability, certification or compliance. Human review is required.",
    rubric:
      "Rubric v1: supported with literal excerpt = 1; unclear with partial textual evidence = 0.5; missing or without textual proof = 0. Score = 20 × credits / expected items, rounded to 1 decimal. All items have equal weight. A quotation does not authenticate the document.",
    jointRule:
      "Joint score = minimum of requirement scores and the common score, where present. Common score = 20 × mean of the weaker credit in each pair. No common pairs means no assumed equivalence. Shared family permits comparison, not an assumption of equal requirements.",
    first: "1. Primary ISO and requirement",
    second: "2. Second ISO (optional)",
    standard: "ISO",
    requirement: "Requirement",
    none: "No second ISO",
    choose: "Select",
    differentFamily:
      "The requirements have different families; they will be evaluated separately without assumed common needs.",
    evidence: "Document reference (optional)",
    noEvidence: "No existing reference",
    metadataOnly:
      "This selection identifies the original reference only. It does not download or read SharePoint/ACC. Upload or paste the authorized content below.",
    version: "Version",
    source: "Source",
    owner: "Owner",
    expired:
      "Expired reference: confirm version and validity in the source system.",
    consent:
      "I authorize sending the authorized text to the organization's configured AI provider for this review. The PDF is extracted temporarily on the server; only text is sent to AI. Documents and results are not stored here. Provider retention depends on IT policy/contract; do not submit private data without authorization.",
    upload: "Upload a text PDF",
    pdfLimit:
      "Up to 6 MB, 150 pages and 45,000 characters. Scanned PDFs require OCR in the source system; OCR is not provided here.",
    paste: "Document text or excerpt",
    placeholder: "Paste the authorized content you want to evaluate…",
    run: "Evaluate adequacy",
    busy: "Evaluating…",
    extracting: "Extracting text…",
    clear: "Clear session",
    download: "Download local JSON",
    downloadWarning:
      "The JSON contains potentially sensitive excerpts. Downloading creates a local copy under your responsibility.",
    invalidPdf: "Use a valid PDF up to 6 MB.",
    extractError:
      "Text extraction failed. Check protection/scanning, run OCR in the source system and paste the text.",
    aiInactive: "AI analysis is not enabled. You can continue manual review; any conformity decision requires eligible current evidence.",
    analysisError:
      "A validated analysis was unavailable. Check limits, access and AI policy, or retry.",
    rateLimit:
      "Limit reached: up to 6 analyses per user in 10 minutes (including single reviews). Wait before retrying.",
    forbidden:
      "Only Admin and Owner roles may process corporate ISO documents.",
    noReadable:
      "Enter at least 30 letters/digits of readable text. Empty text or scans without OCR cannot be scored.",
    extracted: "Text extracted; pages:",
    jointScore: "Joint adequacy",
    singleScore: "Documentary adequacy",
    commonScore: "Common needs adequacy",
    summary: "Summary",
    dimensions: "Expected evidence and individual credits",
    dimension: "Dimension / evidence",
    outcome: "Finding",
    credit: "Credit",
    quote: "Literal document excerpt",
    noQuote: "No textual proof in the supplied excerpt.",
    action: "Human-review action",
    supported: "Supported",
    unclear: "Unclear",
    missing: "Missing",
    common: "Proposed common needs",
    noCommon:
      "No substantive overlap identified. This does not establish incompatibility or equivalence between standards.",
    pairingNotice:
      "AI-proposed pairs require human confirmation. They indicate possible reuse of this evidence only, not equivalence of entire requirements.",
    extras: "Unpaired specific criteria",
    noExtras:
      "No additional items in this requirement; manually confirm the proposed mapping.",
    empty:
      "Select requirements and provide text to begin. No document is retrieved automatically.",
    checklistCount: "Items evaluated:",
    readOnly: "Processing is restricted to Admin and Owner roles.",
  },
} as const;
export function getDocumentReviewCopy(language: string) {
  return documentReviewCopy[language === "en" ? "en" : "pt"];
}
export function documentReviewError(
  error: unknown,
  language: string,
  fallback: "extractError" | "analysisError" = "analysisError"
) {
  const copy = getDocumentReviewCopy(language);
  const code = (error as { data?: { code?: string } })?.data?.code;
  return code === "PRECONDITION_FAILED"
    ? copy.aiInactive
    : code === "TOO_MANY_REQUESTS"
    ? copy.rateLimit
    : code === "FORBIDDEN" || code === "UNAUTHORIZED"
      ? copy.forbidden
      : copy[fallback];
}

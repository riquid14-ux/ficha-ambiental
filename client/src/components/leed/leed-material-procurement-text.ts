export const procurementText = {
  title: { pt: "Procurement · categoria + ficha técnica", en: "Procurement · category + technical sheet" },
  intro: { pt: "Selecione a categoria e carregue o PDF privado. A biblioteca surge automaticamente; a extração assistida é confirmada por uma pessoa, sem criar regras as-built nem atribuir pontos.", en: "Select a category and upload the private PDF. The library appears automatically; a person confirms assisted extraction, without inventing as-built rules or awarding points." },
  category: { pt: "Categoria do material", en: "Material category" },
  choose: { pt: "Selecione uma categoria", en: "Select a category" },
  requirements: { pt: "Requisitos da certificação selecionada", en: "Selected certification requirements" },
  suggested: { pt: "Créditos sugeridos a partir da categoria — âmbito a confirmar pelo revisor. Usa-se apenas o texto registado na certificação atual.", en: "Category-based credit suggestions — scope to be confirmed by the reviewer. Only requirements registered in the current certification are used." },
  missing: { pt: "Falta texto de requisitos no scorecard. A equipa LEED deve confirmar versão, opção e adendas; procurement não precisa de inventar regras.", en: "Scorecard requirement text is missing. The LEED team must confirm version, option and addenda; procurement does not need to invent rules." },
  unsupported: { pt: "Esta biblioteca está preparada para LEED v4/v4.1 BD+C. A versão/sistema selecionado não tem cobertura verificada: não são importados critérios de outras versões.", en: "This library supports LEED v4/v4.1 BD+C. The selected version/system has no verified coverage: criteria from other versions are not imported." },
  library: { pt: "Biblioteca interna · verificações preparatórias, não material instalado nem prova", en: "Internal library · preparatory checks, not installed material or evidence" },
  file: { pt: "Ficha técnica privada (PDF)", en: "Private technical sheet (PDF)" },
  privacy: { pt: "PDF pesquisável até 12 MB / 150 páginas. Não existe OCR para digitalizações. O original fica no storage autorizado; a análise usa o gateway AI corporativo, sem fallback.", en: "Searchable PDF up to 12 MB / 150 pages. Scanned documents have no OCR. The original remains in authorised storage; analysis uses the corporate AI gateway, with no fallback." },
  consent: { pt: "Confirmo o destino e autorizo guardar este PDF privado e pedir uma extração assistida no gateway corporativo. Não declara utilização, aprovação ou pontos.", en: "I confirm the destination and authorise saving this private PDF and requesting assisted extraction through the corporate gateway. This does not declare usage, approval or points." },
  start: { pt: "Guardar ficha e extrair para confirmação", en: "Save sheet and extract for confirmation" },
  busy: { pt: "A guardar e extrair…", en: "Saving and extracting…" },
  open: { pt: "Abrir dossiê guardado / continuar manualmente", en: "Open saved dossier / continue manually" },
  saved: { pt: "Dossiê guardado. Se a extração estiver indisponível, o PDF e o registo são preservados; continue manualmente ou tente a análise no dossiê.", en: "Dossier saved. If extraction is unavailable, the PDF and record are preserved; continue manually or retry analysis in the dossier." },
  confirmTitle: { pt: "Confirmar dados literais extraídos", en: "Confirm extracted literal data" },
  confirmHelp: { pt: "A extração não altera o material automaticamente. Compare cada dado com o PDF, corrija se necessário e confirme a identidade. Ao guardar, a análise anterior fica desatualizada para esta nova identidade; volte a comparar antes da decisão técnica.", en: "Extraction does not update the material automatically. Compare every field with the PDF, correct where needed and confirm identity. Saving makes the previous analysis stale for this new identity; compare again before a technical decision." },
  extractedConfirm: { pt: "Verifiquei no PDF o produto/modelo, fabricante e restantes dados literais apresentados para guardar neste dossiê.", en: "I checked this dossier's product/model, manufacturer and the other displayed literal data against the PDF before saving." },
  confirmSave: { pt: "Guardar identidade confirmada", en: "Save confirmed identity" },
  saveUsed: { pt: "Guardar como material utilizado", en: "Save as used material" },
  usedHelp: { pt: "Registo declarativo as-built separado da decisão LEED. Indique peso e/ou área efetivamente utilizados, destino, data, responsável e referência. Não converte unidades, não calcula carbono nem aprova créditos.", en: "Declarative as-built record separate from the LEED decision. Enter actual weight and/or area used, destination, date, responsible person and reference. No unit conversions, carbon calculations or credit approval." },
  weight: { pt: "Peso utilizado", en: "Weight used" },
  weightUnit: { pt: "Unidade de peso", en: "Weight unit" },
  area: { pt: "Área utilizada (m²)", en: "Area used (m²)" },
  usedConfirm: { pt: "Confirmo estas quantidades e a utilização real no destino indicado. A biblioteca e a ficha técnica, por si só, não provam instalação.", en: "I confirm these quantities and actual use at the stated destination. The library and technical sheet alone do not prove installation." },
  usedInvalid: { pt: "Para material utilizado confirme identidade e utilização, indique pelo menos peso (kg/t) ou área (m²) positivos, localização, data, referência e responsável.", en: "For used material confirm identity and use, enter positive weight (kg/t) or area (m²), location, date, reference and responsible person." },
  optionalRules: { pt: "Exigências específicas da obra (opcional · equipa técnica)", en: "Project-specific specifications (optional · technical team)" },
  optionalHelp: { pt: "Os requisitos da biblioteca/certificação são carregados automaticamente. Só registe aqui uma exigência real da obra, com fonte e revisão; não copie o guia como regra inventada.", en: "Library/certification requirements are loaded automatically. Only record a real project specification here, with source and revision; do not copy guidance as an invented rule." },
  extractionEmpty: { pt: "Ainda não existem dados literais extraídos nesta análise. Confirme manualmente o produto e o fabricante; uma categoria da biblioteca não identifica um produto real.", en: "No literal data has been extracted in this analysis yet. Manually confirm product and manufacturer; a library category does not identify a real product." },
} as const;

/** Source guides use PT / EN labels; units such as kg/m³ have no spaced delimiter. */
export function procurementDocumentLabel(label: string, language: "pt" | "en"): string {
  const parts = label.split(" / ");
  if (parts.length > 1) return language === "en" ? parts[parts.length - 1] : parts.slice(0, -1).join(" / ");
  if (language === "en") return label;
  return label.replace(/\bDatasheet\b/gi, "Ficha técnica").replace(/\bMix design\b/gi, "Formulação da mistura").replace(/\bMill certificates?\b/gi, "Certificados de fabrico").replace(/\bTest report\b/gi, "Relatório de ensaio");
}

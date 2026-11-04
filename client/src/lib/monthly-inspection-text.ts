export type MonthlyLanguage = "pt" | "en";
const dictionary = {
  title: ["Fiscalização mensal", "Monthly inspection"],
  subtitle: [
    "PAAO · avaliação da fiscalização RAA",
    "PAAO · RAA inspection assessment",
  ],
  selectProject: ["Selecione um projeto", "Select a project"],
  project: ["Projeto", "Project"],
  month: ["Mês / ano", "Month / year"],
  unavailable: [
    "Sem acesso à fiscalização mensal neste projeto.",
    "Monthly inspection is not available for this project.",
  ],
  restricted: [
    "Acesso reservado a RAA, Admin, DO e PM.",
    "Access restricted to RAA, Admin, Owner and PM.",
  ],
  create: ["Criar ficha mensal", "Create monthly report"],
  emptyMonth: [
    "Ainda não existe uma ficha para este mês.",
    "There is no report for this month yet.",
  ],
  finalizedOnly: [
    "DO e PM consultam apenas fichas finalizadas.",
    "Owner and PM may view finalized reports only.",
  ],
  loading: ["A carregar…", "Loading…"],
  save: ["Guardar rascunho", "Save draft"],
  savingDraft: ["A guardar rascunho…", "Saving draft…"],
  saved: ["Rascunho guardado. Pode continuar mais tarde.", "Draft saved. You can continue later."],
  draftHelp: ["Pode guardar mesmo com medidas por preencher e continuar mais tarde. Guardar rascunho não finaliza o relatório nem o inclui na compilação RDCD.", "You can save with unfinished measures and continue later. Saving a draft does not finalize the report or include it in the RDCD compilation."],
  finalized: ["Finalizado", "Finalized"],
  draft: ["Rascunho", "Draft"],
  finalize: ["Finalizar", "Finalize"],
  reopen: ["Reabrir", "Reopen"],
  revision: ["Revisão", "Revision"],
  history: ["Histórico imutável", "Immutable history"],
  current: ["Revisão atual", "Current revision"],
  finalizedConfirm: [
    "Finalizar esta revisão? Todos os itens devem estar avaliados e ter comentário. NC não impede a finalização.",
    "Finalize this revision? Every item needs an assessment and comment. NC does not prevent finalization.",
  ],
  reopenConfirm: [
    "Reabrir numa nova revisão editável? A versão finalizada ficará preservada.",
    "Reopen a new editable revision? The finalized version will remain preserved.",
  ],
  discard: [
    "Existem alterações por guardar. Descartar?",
    "There are unsaved changes. Discard them?",
  ],
  changed: ["Alterações por guardar", "Unsaved changes"],
  progress: ["medidas avaliadas", "measures assessed"],
  all: ["Todas", "All"],
  pendente: ["Pendente", "Pending"],
  C: ["C · Conforme", "C · Compliant"],
  NC: ["NC · Não conforme", "NC · Non-compliant"],
  NA: ["NA · Não aplicável", "NA · Not applicable"],
  assessment: ["Avaliação", "Assessment"],
  comment: ["Comentário da fiscalização", "Inspection comment"],
  commentHelp: [
    "Descreva o observado (mínimo 2 caracteres para finalizar). A decisão é da fiscalização, não é inferida da ficha GC.",
    "Describe your observation (at least 2 characters to finalize). The decision belongs to inspection and is not inferred from the GC report.",
  ],
  conclusion: ["Conclusão mensal", "Monthly conclusion"],
  photos: ["Evidência fotográfica", "Photo evidence"],
  upload: ["Carregar fotografia própria", "Upload own photo"],
  photoLimit: [
    "JPEG / PNG · máximo 5 MB por fotografia",
    "JPEG / PNG · maximum 5 MB per photo",
  ],
  caption: ["Legenda", "Caption"],
  saveCaption: ["Guardar legenda", "Save caption"],
  remove: ["Remover", "Remove"],
  removeConfirm: [
    "Remover esta fotografia desta revisão?",
    "Remove this photo from this revision?",
  ],
  ownPhoto: ["Fotografia da fiscalização", "Inspection photo"],
  sourceState: ["Estado GC na seleção", "GC status at selection"],
  candidates: ["Fotografias GC deste mês", "This month's GC photos"],
  combinePhotos: ["Escolha as fotografias dos GC para esta medida, acrescente fotografias da fiscalização ou combine ambas. As fotos dos GC mantêm-se intactas na ficha semanal.", "Choose GC photos for this measure, add inspection photos, or combine both. GC photos remain unchanged in the weekly report."],
  thisMeasurePhotos: ["Fotos desta medida", "This measure's photos"],
  allMonthPhotos: ["Todas as fotos do mês", "All photos this month"],
  availablePhotos: ["fotos disponíveis", "available photos"],
  gcCompany: ["GC / empresa", "GC / company"],
  gcWeek: ["Semana GC", "GC week"],
  allCompanies: ["Todas as empresas", "All companies"],
  allWeeks: ["Todas as semanas", "All weeks"],
  selectedPhotos: ["Fotografias escolhidas para o relatório", "Photos selected for the report"],
  noSelectedPhotos: ["Ainda não escolheu fotos para esta medida. Selecione fotografias dos GC acima ou carregue fotografias da fiscalização abaixo.", "No photos selected for this measure yet. Select GC photos above or upload inspection photos below."],
  noGcMonthPhotos: ["Não há fotografias GC elegíveis para este mês neste projeto. Só aparecem imagens de fichas submetidas, em revisão ou aprovadas; os rascunhos permanecem privados. Pode acrescentar fotografias da fiscalização.", "There are no eligible GC photos for this month in this project. Only images from submitted, under-review or approved reports are shown; drafts remain private. You can add inspection photos."],
  noGcMeasurePhotos: ["Não há fotografias GC para esta medida neste mês. Existem fotografias noutras medidas; pode consultá-las em Todas as fotos do mês.", "There are no GC photos for this measure this month. Other measures have photos; view them in All photos this month."],
  noGcFilterPhotos: ["Nenhuma fotografia corresponde aos filtros de empresa e semana selecionados.", "No photos match the selected company and week filters."],
  photoUnavailable: ["Não foi possível carregar esta fotografia. Atualize o relatório para tentar novamente.", "This photo could not be loaded. Refresh the report to try again."],
  convention: [
    "Semanas ISO: a segunda-feira (UTC) determina o mês. Só fontes submetidas, em revisão ou aprovadas. O estado GC não define a avaliação RAA.",
    "ISO weeks: Monday (UTC) determines the month. Submitted, under-review and approved sources only. GC status does not define the RAA assessment.",
  ],
  mappedOnly: ["Só a medida semanal ligada", "Linked weekly measure only"],
  selectPhoto: ["Selecionar para esta medida", "Select for this measure"],
  noPhotos: ["Sem fotografias disponíveis.", "No photos available."],
  noMeasures: [
    "Não há medidas neste filtro.",
    "No measures match this filter.",
  ],
  number: ["Número", "Number"],
  description: ["Descrição", "Description"],
  section: ["Secção", "Section"],
  catalogue: ["Gestão do catálogo", "Catalogue management"],
  weeklyCatalogue: [
    "medidas · catálogo da ficha semanal",
    "measures · weekly report catalogue",
  ],
  independent: [
    "Cópia independente das mesmas medidas das fichas GC; editar este catálogo não altera a ficha semanal nem a DCAPE.",
    "Independent copy of the same GC report measures; editing this catalogue does not change weekly reports or DCAPE.",
  ],
  cataloguePending: [
    "As mesmas medidas GC serão copiadas automaticamente ao criar a primeira ficha.",
    "The same GC measures will be copied automatically when the first report is created.",
  ],
  importWeekly: [
    "Importar catálogo da ficha semanal",
    "Import weekly report catalogue",
  ],
  importConfirm: [
    "Copiar novas medidas semanais para o catálogo mensal independente deste projeto? As medidas existentes não serão substituídas.",
    "Copy new weekly measures to this project's independent monthly catalogue? Existing measures will not be overwritten.",
  ],
  addMeasure: ["Adicionar medida", "Add measure"],
  editMeasure: ["Editar medida", "Edit measure"],
  active: ["Ativa", "Active"],
  order: ["Ordem", "Order"],
  cancel: ["Cancelar", "Cancel"],
  syncCatalogue: [
    "Adicionar novas medidas à revisão",
    "Add new measures to this revision",
  ],
  syncConfirm: [
    "Adicionar ao rascunho as novas medidas ativas do catálogo? As avaliações e textos existentes serão preservados.",
    "Add new active catalogue measures to the draft? Existing assessments and texts will be preserved.",
  ],
  word: ["Exportar Word", "Export Word"],
  compile: ["Compilação de meses", "Monthly compilation"],
  start: ["Mês inicial", "Start month"],
  end: ["Mês final", "End month"],
  preview: ["Ver compilação", "Preview compilation"],
  compileWord: ["Exportar compilação Word", "Export compilation to Word"],
  missing: ["Meses em falta", "Missing months"],
  complete: ["Sem meses em falta.", "No missing months."],
  compilationInfo: [
    "Apenas versões finalizadas reais. Textos separados por mês e fotos agrupadas sem repetição; até 120 originais embebidos, restantes em inventário.",
    "Real finalized versions only. Text separated by month and grouped photos without duplication; up to 120 embedded originals, others in the inventory.",
  ],
  owner: ["Responsável (ID RAA/Admin)", "Owner (RAA/Admin ID)"],
  due: ["Prazo interno (UTC)", "Internal due date (UTC)"],
  dueHelp: [
    "Prazo configurável, não é uma obrigação legal APA.",
    "Configurable deadline, not an APA legal obligation.",
  ],
  viewPhoto: ["Ver fotografia", "View photo"],
  close: ["Fechar", "Close"],
  photoTooLarge: ["Escolha JPEG/PNG até 5 MB.", "Choose JPEG/PNG up to 5 MB."],
  sourceSubmitted: ["Submetida", "Submitted"],
  sourceReview: ["Em revisão", "Under review"],
  sourceApproved: ["Aprovada", "Approved"],
  catalogueReady: [
    "Catálogo semanal copiado para fiscalização mensal.",
    "Weekly catalogue copied for monthly inspection.",
  ],
  finalizationReady: [
    "Todos os itens avaliados e comentados. NC é um resultado factual e não bloqueia a finalização.",
    "All items assessed and commented. NC is a factual result and does not block finalization.",
  ],
  finalizationPending: [
    "Para finalizar, avalie todos os itens e escreva um comentário curto em cada um.",
    "To finalize, assess all items and write a short comment for each.",
  ],
  error: [
    "Não foi possível concluir a operação.",
    "The operation could not be completed.",
  ],
  photoAdded: ["Fotografia adicionada.", "Photo added."],
  monthsIncluded: ["meses finalizados", "finalized months"],
  selected: ["Selecionada", "Selected"],
  catalogueSaved: [
    "Medida guardada. As fichas existentes preservam os textos originais.",
    "Measure saved. Existing reports preserve their original text.",
  ],
  inspectMonth: ["Abrir mês", "Open month"],
  expand: ["Ampliar fotografia", "Enlarge photo"],
  measure: ["Medida", "Measure"],
  updated: ["Última atualização", "Last update"],
  created: [
    "Ficha mensal aberta com as medidas do projeto.",
    "Monthly report opened with the project measures.",
  ],
  creating: ["A preparar as medidas…", "Preparing the measures…"],
  retryLoad: ["Atualizar relatório", "Refresh report"],
  retryCreate: ["Tentar criar novamente", "Try creating again"],
  createFailed: [
    "Não foi possível abrir a ficha mensal.",
    "The monthly report could not be opened.",
  ],
  createRecovery: [
    "Confirme o projeto e o mês e tente novamente. Se já existir uma ficha para este período, será aberta sem criar um duplicado.",
    "Check the project and month and try again. An existing report for this period will be opened without creating a duplicate.",
  ],
} as const;
export type MonthlyTextKey = keyof typeof dictionary;
export function monthlyText(language: MonthlyLanguage, key: MonthlyTextKey) {
  return dictionary[key][language === "en" ? 1 : 0];
}
export function monthlySourceText(language: MonthlyLanguage, status: string) {
  return status === "submitted"
    ? monthlyText(language, "sourceSubmitted")
    : status === "under_review"
      ? monthlyText(language, "sourceReview")
      : status === "approved"
        ? monthlyText(language, "sourceApproved")
        : status;
}

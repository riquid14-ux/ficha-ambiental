const text = {
  title: {
    pt: "Formação e passagem de informação",
    en: "Training and information handover",
  },
  subtitle: {
    pt: "Leia cada tópico e registe a sua confirmação pessoal, na versão publicada.",
    en: "Read every topic and record your personal acknowledgement of the published version.",
  },
  boundary: {
    pt: "A conclusão regista receção de informação. Não prova compreensão, não certifica pessoas ou normas e não altera o estado ISO.",
    en: "Completion records receipt of information. It does not prove understanding, certify people or standards, or change ISO status.",
  },
  learn: { pt: "Aprender", en: "Learn" },
  manage: { pt: "Gerir formações", en: "Manage training" },
  history: { pt: "As minhas confirmações", en: "My acknowledgements" },
  report: { pt: "Registo de conclusões", en: "Completion register" },
  empty: {
    pt: "Nenhuma formação publicada disponível.",
    en: "No published training is available.",
  },
  emptyAdmin: {
    pt: "Ainda não existem formações. Crie um rascunho com uma apresentação.",
    en: "There is no training yet. Create a draft with a presentation.",
  },
  emptyHistory: {
    pt: "Nenhuma confirmação registada.",
    en: "No acknowledgement recorded.",
  },
  loading: { pt: "A carregar…", en: "Loading…" },
  retry: { pt: "Tentar novamente", en: "Retry" },
  back: { pt: "Voltar à lista", en: "Back to list" },
  open: { pt: "Iniciar / continuar", en: "Start / continue" },
  download: {
    pt: "Descarregar apresentação original",
    en: "Download original presentation",
  },
  next: { pt: "Li este tópico — seguinte", en: "I read this topic — next" },
  complete: {
    pt: "Confirmar receção de toda a informação",
    en: "Acknowledge receipt of all information",
  },
  completed: {
    pt: "Confirmação registada nesta versão",
    en: "Acknowledgement recorded for this version",
  },
  required: { pt: "Tópicos obrigatórios", en: "Required topics" },
  page: { pt: "Página", en: "Page" },
  slide: { pt: "Slide", en: "Slide" },
  topic: { pt: "Tópico", en: "Topic" },
  version: { pt: "Versão", en: "Version" },
  published: { pt: "Publicada", en: "Published" },
  draft: { pt: "Rascunho", en: "Draft" },
  new: { pt: "Nova formação", en: "New training" },
  edit: { pt: "Editar", en: "Edit" },
  publish: { pt: "Publicar", en: "Publish" },
  unpublish: { pt: "Retirar publicação", en: "Unpublish" },
  courseTitle: { pt: "Título", en: "Title" },
  description: { pt: "Descrição", en: "Description" },
  file: {
    pt: "Apresentação PDF ou PPTX (máximo 12 MB)",
    en: "PDF or PPTX presentation (maximum 12 MB)",
  },
  fileHint: {
    pt: "Sem macros, objetos embebidos ou relações externas. Extração textual determinística, sem IA nem OCR. Os slides/páginas sem texto não geram tópicos; consulte o original para elementos visuais. Até 100 tópicos no total.",
    en: "No macros, embedded objects or external relationships. Deterministic text extraction, without AI or OCR. Slides/pages without text do not generate topics; consult the original for visuals. Up to 100 topics in total.",
  },
  standards: { pt: "Normas associadas", en: "Linked standards" },
  requirements: { pt: "Requisitos associados", en: "Linked requirements" },
  mappingHint: {
    pt: "Selecione apenas referências existentes do catálogo. Esta associação não valida requisitos ISO.",
    en: "Select only existing catalog references. Linking does not verify ISO requirements.",
  },
  bulletsHint: {
    pt: "Um tópico por linha, até 1000 caracteres cada. Pelo menos um tópico obrigatório.",
    en: "One topic per line, up to 1,000 characters each. At least one required topic.",
  },
  extracted: {
    pt: "Conteúdo extraído por página/slide",
    en: "Extracted content by page/slide",
  },
  extract: { pt: "Extrair e rever", en: "Extract and review" },
  extractHint: {
    pt: "Ao guardar um novo ficheiro, o servidor volta a extrair a fonte. Guarde como rascunho e edite os tópicos extraídos antes de publicar.",
    en: "When saving a new file, the server extracts the source again. Save as draft and edit extracted topics before publishing.",
  },
  immutable: {
    pt: "Alterar conteúdo cria uma nova versão em rascunho. O histórico anterior é preservado e a nova versão exige nova leitura.",
    en: "Changing content creates a new draft version. Earlier history is preserved and the new version requires a new reading.",
  },
  save: { pt: "Guardar rascunho", en: "Save draft" },
  cancel: { pt: "Cancelar", en: "Cancel" },
  saved: { pt: "Formação guardada", en: "Training saved" },
  error: {
    pt: "Não foi possível concluir o pedido.",
    en: "The request could not be completed.",
  },
  fileError: {
    pt: "Escolha um PDF/PPTX válido até 12 MB.",
    en: "Choose a valid PDF/PPTX up to 12 MB.",
  },
  validation: {
    pt: "Preencha título, normas, requisitos e pelo menos um tópico obrigatório; máximo 100 tópicos no total.",
    en: "Fill in title, standards, requirements and at least one required topic; maximum 100 topics in total.",
  },
  name: { pt: "Nome", en: "Name" },
  email: { pt: "Email", en: "Email" },
  date: { pt: "Data da confirmação", en: "Acknowledged at" },
  course: { pt: "Formação", en: "Training" },
  export: { pt: "Exportar registo CSV", en: "Export register CSV" },
  more: { pt: "Carregar mais", en: "Load more" },
  exportLimit: {
    pt: "Exportação limitada a 10 000 linhas; use páginas/filtre por formação para restantes registos.",
    en: "Export limited to 10,000 rows; use pages/filter by training for remaining records.",
  },
  currentFile: { pt: "Ficheiro atual", en: "Current file" },
  noAccess: {
    pt: "Entre com uma conta ativa aprovada para aceder à formação.",
    en: "Sign in with an approved active account to access training.",
  },
  remove: { pt: "Remover tópico", en: "Remove topic" },
  progress: { pt: "Tópicos lidos", en: "Topics read" },
  selectCourse: { pt: "Todas as formações", en: "All training" },
} as const;
export type TrainingTextKey = keyof typeof text;
export function standardsTrainingText(language: "pt" | "en") {
  return (key: TrainingTextKey) => text[key][language];
}

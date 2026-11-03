import type { LocalText } from "@shared/standards-types";
import type {
  RegisterKind,
  RegisterStatus,
  RegulatoryDossier,
  StandardsRegisterRecord,
} from "@shared/standards-register-types";
import { safeCsvCell } from "@shared/standards-progress";

export const registerUIText = {
  overview: { pt: "Visão geral", en: "Overview" },
  iso: { pt: "Normas ISO", en: "ISO standards" },
  planning: { pt: "Planeamento", en: "Planning" },
  permit: { pt: "Licenças", en: "Permits" },
  obligation: { pt: "Obrigações", en: "Obligations" },
  grid: { pt: "Rede elétrica", en: "Grid" },
  radar: { pt: "Radar regulatório", en: "Regulatory Radar" },
  intro: {
    pt: "Preparação ISO e acompanhamento regulatório, com decisões e evidência do próprio projeto.",
    en: "ISO readiness and regulatory tracking, with decisions and evidence from this project.",
  },
  manual: {
    pt: "Curadoria manual · fontes oficiais verificadas em 03/11/2026",
    en: "Manual curation · official sources verified on 03/11/2026",
  },
  boundary: {
    pt: "Sem monitorização automática ou consulta automática de URLs. A aplicabilidade exige avaliação própria; propostas e políticas do Reino Unido não são obrigações automáticas em Portugal. Este registo não aprova checkpoints ISO.",
    en: "No automatic monitoring or URL retrieval. Applicability requires your own assessment; UK proposals and policies are not automatically mandatory in Portugal. This register does not approve ISO checkpoints.",
  },
  openIso: { pt: "Abrir Normas ISO", en: "Open ISO standards" },
  isoSummary: {
    pt: "Checkpoints ISO verificados",
    en: "Verified ISO checkpoints",
  },
  pending: { pt: "Registos pendentes", en: "Pending records" },
  overdue: { pt: "Prazos vencidos", en: "Overdue deadlines" },
  reviews: { pt: "Revisões em atraso", en: "Overdue reviews" },
  dates: { pt: "Próximas datas e alertas", en: "Upcoming dates and alerts" },
  noDates: {
    pt: "Sem datas registadas. Defina um prazo ou uma próxima revisão num registo do projeto.",
    en: "No dates recorded. Set a deadline or next review in a project record.",
  },
  new: { pt: "Criar registo", en: "Create record" },
  assess: { pt: "Criar avaliação", en: "Create assessment" },
  edit: { pt: "Editar registo", en: "Edit record" },
  empty: {
    pt: "Ainda não existem registos nesta secção.",
    en: "No records in this section yet.",
  },
  emptyNote: {
    pt: "Registe um item real, a autoridade, fonte, responsável e datas. O acompanhamento existente não foi migrado nem convertido em licenças.",
    en: "Record a real item, its authority, source, owner and dates. Existing tracking has not been migrated or converted into permits.",
  },
  readOnly: { pt: "Consulta apenas", en: "Read only" },
  selectProject: {
    pt: "Selecione um projeto no seletor da aplicação para criar ou editar registos.",
    en: "Select a project in the app project selector to create or edit records.",
  },
  permission: {
    pt: "O seu perfil permite consulta; a escrita requer autorização no projeto.",
    en: "Your role permits reading; writing requires project authorization.",
  },
  existing: {
    pt: "Abrir acompanhamento existente",
    en: "Open existing tracking",
  },
  calendar: { pt: "Calendário existente", en: "Existing calendar" },
  documents: { pt: "Documentação existente", en: "Existing documentation" },
  snapshot: { pt: "Exportar registo CSV", en: "Export register CSV" },
  loading: { pt: "A carregar registos…", en: "Loading records…" },
  error: {
    pt: "Não foi possível carregar o registo.",
    en: "The register could not be loaded.",
  },
  retry: { pt: "Tentar novamente", en: "Try again" },
  title: { pt: "Título", en: "Title" },
  project: { pt: "Projeto", en: "Project" },
  status: { pt: "Estado", en: "Status" },
  authority: { pt: "Autoridade / entidade", en: "Authority / entity" },
  legalReference: {
    pt: "Referência legal / contratual",
    en: "Legal / contractual reference",
  },
  sourceUrl: { pt: "Fonte / evidência HTTPS", en: "HTTPS source / evidence" },
  responsible: { pt: "Responsável", en: "Owner" },
  dueAt: { pt: "Prazo", en: "Deadline" },
  nextReviewAt: { pt: "Próxima revisão", en: "Next review" },
  decision: {
    pt: "Decisão / avaliação de aplicabilidade",
    en: "Decision / applicability assessment",
  },
  notes: { pt: "Notas / versão da evidência", en: "Notes / evidence version" },
  linkedIso: {
    pt: "Normas ISO relacionadas (sem aprovação automática)",
    en: "Related ISO standards (no automatic approval)",
  },
  jurisdiction: { pt: "Jurisdição", en: "Jurisdiction" },
  all: { pt: "Todas", en: "All" },
  topic: { pt: "Tema", en: "Topic" },
  requested: {
    pt: "Capacidade solicitada (MW)",
    en: "Requested capacity (MW)",
  },
  confirmedCapacity: {
    pt: "Capacidade confirmada (MW)",
    en: "Confirmed capacity (MW)",
  },
  capacityKind: {
    pt: "Tipo de capacidade documentada",
    en: "Documented capacity type",
  },
  none: { pt: "Sem capacidade documentada", en: "No documented capacity" },
  noCapacity: {
    pt: "Sem dados — não implica capacidade atribuída",
    en: "No data — does not imply allocated capacity",
  },
  verify: {
    pt: "Confirmei manualmente a fonte, a evidência e a aplicabilidade desta decisão.",
    en: "I manually verified the source, evidence and applicability of this decision.",
  },
  validation: {
    pt: "Título obrigatório. Confirmação exige fonte HTTPS, decisão com pelo menos 15 caracteres e verificação manual. Não aplicável exige justificação com pelo menos 15 caracteres.",
    en: "Title is required. Confirmation requires an HTTPS source, a decision of at least 15 characters and manual verification. Not applicable requires a justification of at least 15 characters.",
  },
  save: { pt: "Guardar registo", en: "Save record" },
  saved: { pt: "Registo guardado", en: "Record saved" },
  cancel: { pt: "Cancelar", en: "Cancel" },
  reviewed: { pt: "Revisão humana registada", en: "Human review recorded" },
  updated: { pt: "Atualizado", en: "Updated" },
  action: { pt: "Próxima ação sugerida", en: "Suggested next action" },
  applicability: {
    pt: "Aplicabilidade a avaliar",
    en: "Applicability to assess",
  },
  official: { pt: "Consultar fonte oficial", en: "Read official source" },
  assessments: { pt: "Avaliações registadas", en: "Recorded assessments" },
  planningNote: {
    pt: "Decisões de planeamento, condicionantes e marcos — apenas informação registada pela equipa.",
    en: "Planning decisions, constraints and milestones — only information recorded by the team.",
  },
  permitNote: {
    pt: "Títulos, decisões e revisões de licenças. A conclusão de medidas DCAPE não prova a emissão de uma licença.",
    en: "Permit instruments, decisions and reviews. Completion of DCAPE measures does not prove a permit was issued.",
  },
  obligationNote: {
    pt: "Obrigações legais ou contratuais com responsável, fonte e calendário de revisão.",
    en: "Legal or contractual obligations with an owner, source and review schedule.",
  },
  gridNote: {
    pt: "Pedidos e confirmações documentados de ligação. Potência solicitada não é potência confirmada ou atribuída.",
    en: "Documented connection requests and confirmations. Requested power is not confirmed or allocated power.",
  },
} satisfies Record<string, LocalText>;
export type RegisterTextKey = keyof typeof registerUIText;
export const registerText = (language: string) => (key: RegisterTextKey) =>
  registerUIText[key][language === "en" ? "en" : "pt"];
export const registerStatusText: Record<RegisterStatus, LocalText> = {
  planned: { pt: "Planeado", en: "Planned" },
  in_progress: { pt: "Em curso", en: "In progress" },
  under_review: { pt: "Em revisão", en: "Under review" },
  confirmed: { pt: "Confirmado", en: "Confirmed" },
  not_applicable: { pt: "Não aplicável", en: "Not applicable" },
};
export const regulatoryStatusText: Record<
  RegulatoryDossier["legalStatus"],
  LocalText
> = {
  in_force: { pt: "Em vigor", en: "In force" },
  published: { pt: "Publicado", en: "Published" },
  proposal: { pt: "Proposta — não em vigor", en: "Proposal — not in force" },
  guidance: { pt: "Orientação", en: "Guidance" },
  reference: { pt: "Referência", en: "Reference" },
};
export const regulatoryTopicText: Record<
  RegulatoryDossier["topic"],
  LocalText
> = {
  planning: registerUIText.planning,
  permit: registerUIText.permit,
  grid: registerUIText.grid,
  energy: { pt: "Energia", en: "Energy" },
  cyber: { pt: "Cibersegurança", en: "Cybersecurity" },
  ai: { pt: "Inteligência artificial", en: "Artificial intelligence" },
  environment: { pt: "Ambiente", en: "Environment" },
};
export function registerSnapshotCsv(
  records: StandardsRegisterRecord[],
  projects: { id: number; code: string; name: string }[],
  projectId: number | undefined,
  language: string
) {
  const text = registerText(language);
  const lang = language === "en" ? "en" : "pt";
  const rows: unknown[][] = [
    [
      text("title"),
      text("project"),
      text("topic"),
      text("status"),
      text("jurisdiction"),
      text("authority"),
      text("legalReference"),
      text("sourceUrl"),
      text("responsible"),
      text("dueAt"),
      text("nextReviewAt"),
      text("decision"),
      text("notes"),
      text("linkedIso"),
      text("requested"),
      text("confirmedCapacity"),
    ],
  ];
  for (const r of records.filter(
    r => projectId === undefined || r.projectId === projectId
  )) {
    const project = projects.find(p => p.id === r.projectId);
    rows.push([
      r.title,
      project ? `${project.code} — ${project.name}` : r.projectId,
      text(r.kind as RegisterKind),
      registerStatusText[r.status][lang],
      r.jurisdiction,
      r.authority,
      r.legalReference,
      r.sourceUrl,
      r.responsible,
      r.dueAt ? new Date(r.dueAt).toISOString() : "",
      r.nextReviewAt ? new Date(r.nextReviewAt).toISOString() : "",
      r.decision,
      r.notes,
      r.linkedIsoIdsJson,
      r.capacityKind === "requested" ? r.capacityMw : "",
      r.capacityKind === "confirmed" ? r.capacityMw : "",
    ]);
  }
  return (
    "\uFEFF" +
    rows.map(row => row.map(safeCsvCell).join(",")).join("\r\n") +
    "\r\n"
  );
}

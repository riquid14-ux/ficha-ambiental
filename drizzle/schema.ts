import { int, mysqlEnum, mysqlTable, text, longtext, mediumtext, timestamp, varchar, bigint, boolean, index, uniqueIndex, json, primaryKey } from "drizzle-orm/mysql-core";
import type { WasteTreatmentStored } from "../shared/waste-treatment";
/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]).default("user").notNull(),
  companyId: int("companyId"),
  fullName: varchar("fullName", { length: 255 }),
  jobTitle: varchar("jobTitle", { length: 255 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  // Só palavras-passe emitidas num reset administrativo são temporárias.
  // Uma conta aprovada com as suas próprias credenciais entra normalmente.
  mustChangePassword: int("mustChangePassword").default(0),
  totpSecret: varchar("totpSecret", { length: 255 }),
  totpEnabled: int("totpEnabled").default(0),
  twoFactorGraceUntil: timestamp("twoFactorGraceUntil"),
  accountStatus: varchar("accountStatus", { length: 20 }).default("active"),
  sessionVersion: int("sessionVersion").default(0).notNull(),
  passwordResetToken: varchar("passwordResetToken", { length: 255 }),
  passwordResetExpiry: bigint("passwordResetExpiry", { mode: "number" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Companies (Empresas Executantes - EE / RAP)
 */
export const companies = mysqlTable("companies", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  shortName: varchar("shortName", { length: 50 }).notNull(),
  companyType: mysqlEnum("companyType", ["ee", "ee_partner", "rap", "dono_obra", "raa", "pm", "observador"]).default("ee").notNull(),
  logoUrl: text("logoUrl"),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
});

export type Company = typeof companies.$inferSelect;
export type InsertCompany = typeof companies.$inferInsert;

/**
 * EE partner access is configured per user. The parent EE defines the hard
 * project boundary; project_users may only grant a subset of that boundary.
 */
export const partnerAccessProfiles = mysqlTable("partner_access_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  parentCompanyId: int("parentCompanyId").notNull(),
  allowKpi: boolean("allowKpi").default(false).notNull(),
  allowWaste: boolean("allowWaste").default(false).notNull(),
  active: boolean("active").default(true).notNull(),
  configuredBy: int("configuredBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userUnique: uniqueIndex("partner_access_profiles_user_unique").on(table.userId),
  parentCompanyIdx: index("partner_access_profiles_parent_company_idx").on(table.parentCompanyId),
}));

export type PartnerAccessProfile = typeof partnerAccessProfiles.$inferSelect;
export type InsertPartnerAccessProfile = typeof partnerAccessProfiles.$inferInsert;

export const partnerCompanyProfiles = mysqlTable("partner_company_profiles", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("companyId").notNull(),
  parentCompanyId: int("parentCompanyId").notNull(),
  allowKpi: boolean("allowKpi").default(false).notNull(),
  allowWaste: boolean("allowWaste").default(false).notNull(),
  active: boolean("active").default(true).notNull(),
  configuredBy: int("configuredBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  companyUnique: uniqueIndex("partner_company_profiles_company_unique").on(table.companyId),
  parentCompanyIdx: index("partner_company_profiles_parent_idx").on(table.parentCompanyId),
}));

export type PartnerCompanyProfile = typeof partnerCompanyProfiles.$inferSelect;
export type InsertPartnerCompanyProfile = typeof partnerCompanyProfiles.$inferInsert;

/**
 * Pedidos submetidos por uma EE para criação de uma EEP. A empresa, os
 * projectos e os módulos só são materializados depois de aprovação Admin.
 */
export const eepRequests = mysqlTable("eep_requests", {
  id: int("id").autoincrement().primaryKey(),
  requestedByUserId: int("requestedByUserId").notNull(),
  parentCompanyId: int("parentCompanyId").notNull(),
  companyName: varchar("companyName", { length: 255 }).notNull(),
  shortName: varchar("shortName", { length: 50 }).notNull(),
  allowKpi: boolean("allowKpi").default(false).notNull(),
  allowWaste: boolean("allowWaste").default(false).notNull(),
  projectIdsJson: text("projectIdsJson").notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "cancelled"]).default("pending").notNull(),
  reviewNotes: text("reviewNotes"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  createdCompanyId: int("createdCompanyId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  parentCompanyIdx: index("eep_requests_parent_company_idx").on(table.parentCompanyId),
  requesterIdx: index("eep_requests_requester_idx").on(table.requestedByUserId),
  statusIdx: index("eep_requests_status_idx").on(table.status),
}));

export const eepRequestUsers = mysqlTable("eep_request_users", {
  id: int("id").autoincrement().primaryKey(),
  requestId: int("requestId").notNull(),
  fullName: varchar("fullName", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  requestIdx: index("eep_request_users_request_idx").on(table.requestId),
  requestEmailUnique: uniqueIndex("eep_request_users_request_email_unique").on(table.requestId, table.email),
}));

export type EepRequest = typeof eepRequests.$inferSelect;
export type InsertEepRequest = typeof eepRequests.$inferInsert;
export type EepRequestUser = typeof eepRequestUsers.$inferSelect;
export type InsertEepRequestUser = typeof eepRequestUsers.$inferInsert;

/**
 * Sections — catálogos distintos para a Ficha Semanal e o acompanhamento DCAPE.
 * As secções semanais são a estrutura operacional das 156 linhas do Word; as
 * secções DCAPE sustentam a Timeline/Fases e nunca recebem respostas semanais.
 */
export const sections = mysqlTable("sections", {
  id: int("id").autoincrement().primaryKey(),
  // O catálogo pertence a um projeto; SIN01 mantém o seu catálogo de operação isolado.
  projectId: int("projectId"),
  catalogueScope: mysqlEnum("catalogueScope", ["weekly", "dcape"]).default("weekly").notNull(),
  name: varchar("name", { length: 500 }).notNull(),
  orderIndex: int("orderIndex").notNull(),
  phase: varchar("phase", { length: 100 }).notNull(),
}, (table) => ({
  projectScopeOrderIdx: index("sections_project_scope_order_idx").on(table.projectId, table.catalogueScope, table.orderIndex),
}));

export type Section = typeof sections.$inferSelect;
export type InsertSection = typeof sections.$inferInsert;

/**
 * Measures — o Word semanal e a DCAPE usam registos independentes, mesmo
 * quando o texto de origem é coincidente. Isto impede que uma aprovação de
 * ficha altere o estado regulatório da Timeline.
 */
export const measures = mysqlTable("measures", {
  id: int("id").autoincrement().primaryKey(),
  // Redundância controlada para consultas e validações de pertença sem depender apenas da secção.
  projectId: int("projectId"),
  catalogueScope: mysqlEnum("catalogueScope", ["weekly", "dcape"]).default("weekly").notNull(),
  number: varchar("number", { length: 20 }).notNull(),
  description: text("description").notNull(),
  responsible: varchar("responsible", { length: 50 }).notNull(),
  sectionId: int("sectionId").notNull(),
  orderIndex: int("orderIndex").notNull(),
}, (table) => ({
  projectScopeSectionOrderIdx: index("measures_project_scope_section_order_idx").on(table.projectId, table.catalogueScope, table.sectionId, table.orderIndex),
}));

export type Measure = typeof measures.$inferSelect;
export type InsertMeasure = typeof measures.$inferInsert;

/**
 * Weekly Submissions (ficha semanal por empresa)
 */
export const weeklySubmissions = mysqlTable("weekly_submissions", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("companyId").notNull(),
  projectId: int("projectId"),
  weekNumber: int("weekNumber").notNull(),
  weekYear: int("weekYear").notNull(),
  weekStartDate: varchar("weekStartDate", { length: 10 }).notNull(),
  weekEndDate: varchar("weekEndDate", { length: 10 }).notNull(),
  status: mysqlEnum("status", ["draft", "submitted", "under_review", "approved", "rejected", "deleted"]).default("draft").notNull(),
  submittedBy: int("submittedBy"),
  createdBy: int("createdBy"),
  submittedAt: bigint("submittedAt", { mode: "number" }),
  reviewedBy: int("reviewedBy"),
  reviewedAt: bigint("reviewedAt", { mode: "number" }),
  reviewNotes: text("reviewNotes"),
  deletedAt: bigint("deletedAt", { mode: "number" }),
  deletedBy: int("deletedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type WeeklySubmission = typeof weeklySubmissions.$inferSelect;
export type InsertWeeklySubmission = typeof weeklySubmissions.$inferInsert;

/**
 * Measure Responses (resposta por medida dentro de uma submissão)
 */
export const measureResponses = mysqlTable("measure_responses", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  measureId: int("measureId").notNull(),
  status: mysqlEnum("status", ["I", "C", "NC", "NA"]),
  observations: text("observations"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type MeasureResponse = typeof measureResponses.$inferSelect;
export type InsertMeasureResponse = typeof measureResponses.$inferInsert;

/**
 * Evidence Images (imagens/evidências por resposta de medida)
 */
export const evidenceImages = mysqlTable("evidence_images", {
  id: int("id").autoincrement().primaryKey(),
  responseId: int("responseId").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }),
  mimeType: varchar("mimeType", { length: 100 }),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
}, (table) => ({
  fileKeyIdx: index("evidence_images_file_key_idx").on(table.fileKey),
}));

export type EvidenceImage = typeof evidenceImages.$inferSelect;
export type InsertEvidenceImage = typeof evidenceImages.$inferInsert;

/**
 * Review Comments (comentários do RAA na revisão)
 */
export const reviewComments = mysqlTable("review_comments", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  measureId: int("measureId"),
  userId: int("userId").notNull(),
  comment: text("comment").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ReviewComment = typeof reviewComments.$inferSelect;
export type InsertReviewComment = typeof reviewComments.$inferInsert;

/**
 * Measure Reviews (veredicto por medida durante revisão RAA)
 * verdict: "ok" = conforme, "nok" = não conforme/rejeitar
 */
export const measureReviews = mysqlTable("measure_reviews", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  measureId: int("measureId").notNull(),
  reviewerId: int("reviewerId").notNull(),
  verdict: mysqlEnum("verdict", ["ok", "nok"]).notNull(),
  comment: text("comment"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type MeasureReview = typeof measureReviews.$inferSelect;
export type InsertMeasureReview = typeof measureReviews.$inferInsert;

/**
 * Historical PDF uploads (fichas passadas em PDF para arquivo)
 */
export const historicalPdfs = mysqlTable("historical_pdfs", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("companyId").notNull(),
  projectId: int("projectId"),
  weekNumber: int("weekNumber").notNull(),
  weekYear: int("weekYear").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }),
  uploadedBy: int("uploadedBy"),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
}, (table) => ({
  fileKeyIdx: index("historical_pdfs_file_key_idx").on(table.fileKey),
}));

export type HistoricalPdf = typeof historicalPdfs.$inferSelect;
export type InsertHistoricalPdf = typeof historicalPdfs.$inferInsert;

/**
 * Invitations (convites para utilizadores pré-atribuídos a empresas)
 * Quando um admin convida alguém por email, cria-se um registo aqui.
 * No primeiro login, se o email corresponder a um convite pendente,
 * o utilizador é automaticamente atribuído à empresa e role indicados.
 */
export const invitations = mysqlTable("invitations", {
  id: int("id").autoincrement().primaryKey(),
  inviteeName: varchar("inviteeName", { length: 255 }),
  email: varchar("email", { length: 320 }).notNull(),
  companyId: int("companyId").notNull(),
  role: mysqlEnum("role", ["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]).default("ee").notNull(),
  invitedBy: int("invitedBy").notNull(),
  projectIdsJson: text("projectIdsJson"),
  accessRequestId: int("accessRequestId"),
  tokenHash: varchar("tokenHash", { length: 64 }),
  tokenExpiresAt: bigint("tokenExpiresAt", { mode: "number" }),
  status: mysqlEnum("status", ["pending", "accepted", "expired"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  acceptedAt: timestamp("acceptedAt"),
}, (table) => ({ accessRequestUnique: uniqueIndex("invitations_access_request_unique").on(table.accessRequestId) }));

export type Invitation = typeof invitations.$inferSelect;
export type InsertInvitation = typeof invitations.$inferInsert;

/** Pedido de acesso iniciado por uma equipa; nunca altera permissões sem decisão Admin. */
export const accessRequests = mysqlTable("access_requests", {
  id: int("id").autoincrement().primaryKey(),
  requestedByUserId: int("requestedByUserId").notNull(),
  requesterCompanyId: int("requesterCompanyId"),
  requestType: mysqlEnum("requestType", ["colleague", "company"]).notNull(),
  requestedName: varchar("requestedName", { length: 255 }).notNull(),
  requestedEmail: varchar("requestedEmail", { length: 320 }),
  requestedCompanyName: varchar("requestedCompanyName", { length: 255 }),
  requestedCompanyShortName: varchar("requestedCompanyShortName", { length: 50 }),
  requestedRole: mysqlEnum("requestedRole", ["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]),
  projectIdsJson: text("projectIdsJson").notNull(),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "cancelled"]).default("pending").notNull(),
  reviewNotes: text("reviewNotes"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: timestamp("reviewedAt"),
  approvedCompanyId: int("approvedCompanyId"),
  approvedRole: varchar("approvedRole", { length: 30 }),
  approvedProjectIdsJson: text("approvedProjectIdsJson"),
  invitationId: int("invitationId"),
  emailStatus: mysqlEnum("emailStatus", ["not_sent", "sending", "sent", "failed", "disabled"]).default("not_sent").notNull(),
  emailAttemptAt: bigint("emailAttemptAt", { mode: "number" }),
  notificationReadAt: bigint("notificationReadAt", { mode: "number" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  requesterIdx: index("access_requests_requester_idx").on(table.requestedByUserId),
  statusIdx: index("access_requests_status_idx").on(table.status),
}));
export type AccessRequest = typeof accessRequests.$inferSelect;
export type InsertAccessRequest = typeof accessRequests.$inferInsert;

/**
 * Projects (obras/projetos: SIN02, SIN03, etc.)
 */
export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  workflowDescription: text("workflowDescription"),
  enabledModules: varchar("enabledModules", { length: 1000 }).notNull().default('["dashboard","calendar","timeline","ficha","residuos","kpi"]'),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
});

export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;

/**
 * Project-Company association (quais empresas trabalham em cada projeto)
 */
export const projectCompanies = mysqlTable("project_companies", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  companyId: int("companyId").notNull(),
  startWeek: int("startWeek"),
  startYear: int("startYear"),
  endWeek: int("endWeek"),
  endYear: int("endYear"),
  bufferWeeks: int("bufferWeeks").default(4),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ProjectCompany = typeof projectCompanies.$inferSelect;
export type InsertProjectCompany = typeof projectCompanies.$inferInsert;

/**
 * Weeks without work (semanas sem trabalhos — Natal, paragens, etc.)
 * Admin marks specific weeks where no submissions are expected
 */
export const weeksWithoutWork = mysqlTable("weeks_without_work", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  weekNumber: int("weekNumber").notNull(),
  weekYear: int("weekYear").notNull(),
  reason: varchar("reason", { length: 255 }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type WeekWithoutWork = typeof weeksWithoutWork.$inferSelect;
export type InsertWeekWithoutWork = typeof weeksWithoutWork.$inferInsert;

/**
 * Project-User association (quais utilizadores têm acesso a cada projeto)
 */
export const projectUsers = mysqlTable("project_users", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  userId: int("userId").notNull(),
  accessModules: varchar("accessModules", { length: 1000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ProjectUser = typeof projectUsers.$inferSelect;
export type InsertProjectUser = typeof projectUsers.$inferInsert;

// ─── Deletion Log ─────────────────────────────────────────────────────────────
export const deletionLogs = mysqlTable("deletion_logs", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  projectId: int("projectId"),
  weekNumber: int("weekNumber").notNull(),
  weekYear: int("weekYear").notNull(),
  companyId: int("companyId"),
  companyName: varchar("companyName", { length: 255 }),
  createdBy: int("createdBy"),
  deletedBy: int("deletedBy").notNull(),
  deletedByName: varchar("deletedByName", { length: 255 }),
  deletedByEmail: varchar("deletedByEmail", { length: 255 }),
  reason: text("reason"),
  deletedAt: timestamp("deletedAt").defaultNow().notNull(),
  recoveredAt: bigint("recoveredAt", { mode: "number" }),
});

export type DeletionLog = typeof deletionLogs.$inferSelect;
export type InsertDeletionLog = typeof deletionLogs.$inferInsert;

// ─── Evidence Files (ficheiros anexados por medida) ───────────────────────────
export const evidenceFiles = mysqlTable("evidence_files", {
  id: int("id").autoincrement().primaryKey(),
  responseId: int("responseId").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }),
  fileSize: int("fileSize"),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
}, (table) => ({
  fileKeyIdx: index("evidence_files_file_key_idx").on(table.fileKey),
}));
export type EvidenceFile = typeof evidenceFiles.$inferSelect;
export type InsertEvidenceFile = typeof evidenceFiles.$inferInsert;

// ─── Monitoring Plans (Planos de Monitorização do DCAPE) ──────────────────────
export const monitoringPlans = mysqlTable("monitoring_plans", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId"),
  planNumber: varchar("planNumber", { length: 50 }),
  name: varchar("name", { length: 500 }).notNull(),
  category: mysqlEnum("category", ["programa_monitorizacao", "plano_projeto"]).default("programa_monitorizacao").notNull(),
  periodicity: varchar("periodicity", { length: 100 }),
  phase: varchar("phase", { length: 100 }).default("construcao").notNull(),
  ownerId: int("ownerId"),
  ownerName: varchar("ownerName", { length: 255 }),
  supportName: varchar("supportName", { length: 255 }),
  supportCompany: varchar("supportCompany", { length: 255 }),
  supportEmail: varchar("supportEmail", { length: 320 }),
  supportPhone: varchar("supportPhone", { length: 80 }),
  trackingStatus: mysqlEnum("trackingStatus", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).default("nao_iniciado").notNull(),
  lastReportingDate: bigint("lastReportingDate", { mode: "number" }),
  nextReportingDate: bigint("nextReportingDate", { mode: "number" }),
  // Ciclo de reporte à APA: o limite é calculado como três meses civis após
  // a receção do plano; a data efetiva é sempre auditável e nunca inferida.
  apaReceivedAt: bigint("apaReceivedAt", { mode: "number" }),
  apaSubmissionDueAt: bigint("apaSubmissionDueAt", { mode: "number" }),
  apaSubmittedAt: bigint("apaSubmittedAt", { mode: "number" }),
  apaReportType: mysqlEnum("apaReportType", ["rdcd", "relatorio_anual_dcape", "outro"]).default("rdcd").notNull(),
  notes: text("notes"),
  submissionStatus: mysqlEnum("submissionStatus", ["pending", "submitted", "delivered"]).default("pending").notNull(),
  submittedFileUrl: varchar("submittedFileUrl", { length: 1000 }),
  submittedFileKey: varchar("submittedFileKey", { length: 500 }),
  submittedAt: bigint("submittedAt", { mode: "number" }),
  confirmedDeliveryAt: bigint("confirmedDeliveryAt", { mode: "number" }),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  planNumberUnique: uniqueIndex("monitoring_plans_plan_number_uq").on(table.planNumber),
  apaDueDateIdx: index("monitoring_plans_apa_due_idx").on(table.apaSubmissionDueAt),
}));
export type MonitoringPlan = typeof monitoringPlans.$inferSelect;
export type InsertMonitoringPlan = typeof monitoringPlans.$inferInsert;

// ─── APA Reporting Cycles (ciclos RDCD / relatório anual) ───────────────────
// Um evento RDCD do calendário pode ser recorrente. Cada ocorrência anual ou
// semestral cria um ciclo próprio, com uma única receção, prazo máximo APA e
// entrega efetiva. Os planos entram no ciclo através da tabela de ligação, para
// que uma emissão possa consolidar vários planos sem os duplicar no calendário.
export const apaReportingCycles = mysqlTable("apa_reporting_cycles", {
  id: int("id").autoincrement().primaryKey(),
  calendarEventId: int("calendarEventId").notNull(),
  occurrenceAt: bigint("occurrenceAt", { mode: "number" }).notNull(),
  projectId: int("projectId"),
  reportType: mysqlEnum("reportType", ["rdcd", "relatorio_anual_dcape", "outro"]).default("rdcd").notNull(),
  receivedAt: bigint("receivedAt", { mode: "number" }),
  submissionDueAt: bigint("submissionDueAt", { mode: "number" }),
  submittedAt: bigint("submittedAt", { mode: "number" }),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  occurrenceUnique: uniqueIndex("apa_reporting_cycle_occurrence_uq").on(table.calendarEventId, table.occurrenceAt),
  dueDateIdx: index("apa_reporting_cycle_due_idx").on(table.submissionDueAt),
}));
export type ApaReportingCycle = typeof apaReportingCycles.$inferSelect;
export type InsertApaReportingCycle = typeof apaReportingCycles.$inferInsert;

export const apaReportingCyclePlans = mysqlTable("apa_reporting_cycle_plans", {
  id: int("id").autoincrement().primaryKey(),
  cycleId: int("cycleId").notNull(),
  planId: int("planId").notNull(),
  addedBy: int("addedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  cyclePlanUnique: uniqueIndex("apa_reporting_cycle_plan_uq").on(table.cycleId, table.planId),
  planIdx: index("apa_reporting_cycle_plan_idx").on(table.planId),
}));
export type ApaReportingCyclePlan = typeof apaReportingCyclePlans.$inferSelect;
export type InsertApaReportingCyclePlan = typeof apaReportingCyclePlans.$inferInsert;

// ─── Monitoring Plan Assignments (estado de cada plano em cada projecto) ───────
export const monitoringPlanAssignments = mysqlTable("monitoring_plan_assignments", {
  id: int("id").autoincrement().primaryKey(),
  planId: int("planId").notNull(),
  projectId: int("projectId").notNull(),
  ownerId: int("ownerId"),
  ownerName: varchar("ownerName", { length: 255 }),
  status: mysqlEnum("status", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).default("nao_iniciado").notNull(),
  lastReportingDate: bigint("lastReportingDate", { mode: "number" }),
  nextReportingDate: bigint("nextReportingDate", { mode: "number" }),
  submissionStatus: mysqlEnum("submissionStatus", ["pending", "submitted", "delivered"]).default("pending").notNull(),
  confirmedDeliveryAt: bigint("confirmedDeliveryAt", { mode: "number" }),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  planProjectUnique: uniqueIndex("monitoring_plan_assignments_plan_project_uq").on(table.planId, table.projectId),
  projectIdx: index("monitoring_plan_assignments_project_idx").on(table.projectId),
  ownerIdx: index("monitoring_plan_assignments_owner_idx").on(table.ownerId),
  dueDateIdx: index("monitoring_plan_assignments_due_idx").on(table.nextReportingDate),
}));
export type MonitoringPlanAssignment = typeof monitoringPlanAssignments.$inferSelect;
export type InsertMonitoringPlanAssignment = typeof monitoringPlanAssignments.$inferInsert;

// ─── Monitoring Plan Status Updates (histórico imutável por projecto) ──────────
export const monitoringPlanUpdates = mysqlTable("monitoring_plan_updates", {
  id: int("id").autoincrement().primaryKey(),
  assignmentId: int("assignmentId"),
  planId: int("planId"),
  status: mysqlEnum("status", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).notNull(),
  updateText: text("updateText").notNull(),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  assignmentCreatedIdx: index("monitoring_plan_updates_assignment_created_idx").on(table.assignmentId, table.createdAt),
  planCreatedIdx: index("monitoring_plan_updates_plan_created_idx").on(table.planId, table.createdAt),
}));
export type MonitoringPlanUpdate = typeof monitoringPlanUpdates.$inferSelect;
export type InsertMonitoringPlanUpdate = typeof monitoringPlanUpdates.$inferInsert;

// ─── Monitoring Plan Attachments (ficheiros no storage externo) ────────────────
export const monitoringPlanAttachments = mysqlTable("monitoring_plan_attachments", {
  id: int("id").autoincrement().primaryKey(),
  assignmentId: int("assignmentId"),
  planId: int("planId"),
  updateId: int("updateId"),
  type: mysqlEnum("type", ["photo", "file"]).default("file").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  fileSize: int("fileSize").notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  uploadedByName: varchar("uploadedByName", { length: 255 }).notNull(),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
}, (table) => ({
  assignmentIdx: index("monitoring_plan_attachments_assignment_idx").on(table.assignmentId),
  planIdx: index("monitoring_plan_attachments_plan_idx").on(table.planId),
  updateIdx: index("monitoring_plan_attachments_update_idx").on(table.updateId),
  fileKeyIdx: index("monitoring_plan_attachments_file_key_idx").on(table.fileKey),
}));
export type MonitoringPlanAttachment = typeof monitoringPlanAttachments.$inferSelect;
export type InsertMonitoringPlanAttachment = typeof monitoringPlanAttachments.$inferInsert;

// ─── Biblioteca Documental (PDF privado em storage externo) ───────────────────
export const documentLibrary = mysqlTable("document_library", {
  id: int("id").autoincrement().primaryKey(),
  topic: mysqlEnum("topic", ["obrigacoes_ambientais", "certificacoes", "recomendacoes"]).notNull(),
  subtopic: varchar("subtopic", { length: 100 }),
  title: varchar("title", { length: 255 }).notNull(),
  language: varchar("language", { length: 50 }).notNull(),
  description: text("description"),
  appliesToAllProjects: int("appliesToAllProjects").default(0).notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  fileSize: int("fileSize").notNull(),
  status: mysqlEnum("status", ["draft", "published", "archived"]).default("draft").notNull(),
  isProjectCentral: int("isProjectCentral").default(0).notNull(),
  isMandatoryRead: int("isMandatoryRead").default(0).notNull(),
  centralOrder: int("centralOrder").default(0).notNull(),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  statusTopicIdx: index("document_library_status_topic_idx").on(table.status, table.topic),
  centralIdx: index("document_library_central_idx").on(table.status, table.isProjectCentral, table.centralOrder),
  topicSubtopicIdx: index("document_library_topic_subtopic_idx").on(table.topic, table.subtopic),
  createdAtIdx: index("document_library_created_idx").on(table.createdAt),
}));

export type DocumentLibraryItem = typeof documentLibrary.$inferSelect;
export type InsertDocumentLibraryItem = typeof documentLibrary.$inferInsert;

/**
 * Âmbito de projeto de cada documento da biblioteca. Quando appliesToAllProjects
 * está ativo no documento, esta tabela não é necessária; caso contrário, pelo
 * menos um projeto deve ser associado aqui.
 */
export const documentLibraryProjects = mysqlTable("document_library_projects", {
  id: int("id").autoincrement().primaryKey(),
  documentId: int("documentId").notNull(),
  projectId: int("projectId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  documentProjectUnique: uniqueIndex("document_library_project_unique").on(table.documentId, table.projectId),
  projectIdx: index("document_library_project_idx").on(table.projectId, table.documentId),
}));

export type DocumentLibraryProject = typeof documentLibraryProjects.$inferSelect;
export type InsertDocumentLibraryProject = typeof documentLibraryProjects.$inferInsert;

// ─── Project Phases (Fases do Projeto - controlo por fase) ────────────────────
export const projectPhases = mysqlTable("project_phases", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  phaseKey: varchar("phaseKey", { length: 100 }).notNull(),
  phaseName: varchar("phaseName", { length: 255 }).notNull(),
  active: int("active").default(1).notNull(),
  orderIndex: int("orderIndex").default(0).notNull(),
  startDate: varchar("startDate", { length: 10 }),
  endDate: varchar("endDate", { length: 10 }),
  hidden: int("hidden").default(0).notNull(),
  progress: int("progress").default(0).notNull(),
  ownerId: int("ownerId"),
  ownerName: varchar("ownerName", { length: 255 }),
  supportName: varchar("supportName", { length: 255 }),
  supportCompany: varchar("supportCompany", { length: 255 }),
  supportEmail: varchar("supportEmail", { length: 320 }),
  supportPhone: varchar("supportPhone", { length: 80 }),
  trackingStatus: mysqlEnum("trackingStatus", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).default("nao_iniciado").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  projectPhaseUnique: uniqueIndex("project_phases_project_key_uq").on(table.projectId, table.phaseKey),
  ownerIdx: index("project_phases_owner_idx").on(table.ownerId),
}));
export type ProjectPhase = typeof projectPhases.$inferSelect;
export type InsertProjectPhase = typeof projectPhases.$inferInsert;

export const projectPhaseUpdates = mysqlTable("project_phase_updates", {
  id: int("id").autoincrement().primaryKey(),
  phaseId: int("phaseId").notNull(),
  status: mysqlEnum("status", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).notNull(),
  updateText: text("updateText").notNull(),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  phaseIdx: index("project_phase_updates_phase_idx").on(table.phaseId),
  createdAtIdx: index("project_phase_updates_created_idx").on(table.createdAt),
}));
export type ProjectPhaseUpdate = typeof projectPhaseUpdates.$inferSelect;
export type InsertProjectPhaseUpdate = typeof projectPhaseUpdates.$inferInsert;

/**
 * Phase Measure Statuses (estado de cada medida nas novas fases, gerido pelo DO)
 */
export const phaseMeasureStatuses = mysqlTable("phase_measure_statuses", {
  id: int("id").autoincrement().primaryKey(),
  measureId: int("measureId").notNull(),
  projectId: int("projectId").notNull(),
  status: mysqlEnum("status", ["pendente", "em_curso", "concluido"]).default("pendente").notNull(),
  notes: text("notes"),
  ownerId: int("ownerId"),
  ownerName: varchar("ownerName", { length: 255 }),
  supportName: varchar("supportName", { length: 255 }),
  supportCompany: varchar("supportCompany", { length: 255 }),
  supportEmail: varchar("supportEmail", { length: 320 }),
  supportPhone: varchar("supportPhone", { length: 80 }),
  trackingStatus: mysqlEnum("trackingStatus", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).default("nao_iniciado").notNull(),
  firstDeliveryDate: bigint("firstDeliveryDate", { mode: "number" }),
  lastDeliveryDate: bigint("lastDeliveryDate", { mode: "number" }),
  nextDeliveryDate: bigint("nextDeliveryDate", { mode: "number" }),
  updatedBy: int("updatedBy"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectMeasureUnique: uniqueIndex("phase_measure_statuses_project_measure_uq").on(table.projectId, table.measureId),
  ownerIdx: index("phase_measure_statuses_owner_idx").on(table.ownerId),
}));

export type PhaseMeasureStatus = typeof phaseMeasureStatuses.$inferSelect;
export type InsertPhaseMeasureStatus = typeof phaseMeasureStatuses.$inferInsert;

// ─── Phase Measure Updates (histórico imutável por medida e projecto) ─────────
export const phaseMeasureUpdates = mysqlTable("phase_measure_updates", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  measureId: int("measureId").notNull(),
  status: mysqlEnum("status", ["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]).notNull(),
  updateText: text("updateText").notNull(),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  projectMeasureCreatedIdx: index("phase_measure_updates_project_measure_created_idx").on(table.projectId, table.measureId, table.createdAt),
  createdAtIdx: index("phase_measure_updates_created_idx").on(table.createdAt),
}));

export type PhaseMeasureUpdate = typeof phaseMeasureUpdates.$inferSelect;
export type InsertPhaseMeasureUpdate = typeof phaseMeasureUpdates.$inferInsert;

// ─── Phase Evidence (comentários, fotos e ficheiros por medida de fase) ────────
export const phaseEvidence = mysqlTable("phase_evidence", {
  id: int("id").autoincrement().primaryKey(),
  measureId: int("measureId").notNull(),
  projectId: int("projectId").notNull(),
  type: mysqlEnum("type", ["comment", "photo", "file"]).notNull(),
  content: text("content"), // text for comments, URL for photos/files
  fileKey: varchar("fileKey", { length: 500 }),
  filename: varchar("filename", { length: 255 }),
  mimeType: varchar("mimeType", { length: 100 }),
  // Área fotográfica opcional, por exemplo "Estaleiro" ou "Acesso Norte".
  // Mantém-se nula para todas as evidências históricas.
  category: varchar("category", { length: 120 }),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  referenceYear: int("referenceYear"),
}, (table) => ({
  fileKeyIdx: index("phase_evidence_file_key_idx").on(table.fileKey),
}));

export type PhaseEvidence = typeof phaseEvidence.$inferSelect;
export type InsertPhaseEvidence = typeof phaseEvidence.$inferInsert;

// ─── Calendar Events (eventos de reporting no calendário) ────────────────────
export const calendarEvents = mysqlTable("calendar_events", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId"),
  name: varchar("name", { length: 500 }).notNull(),
  description: text("description"),
  periodicity: varchar("periodicity", { length: 100 }),
  firstDate: bigint("firstDate", { mode: "number" }).notNull(),
  nextDate: bigint("nextDate", { mode: "number" }),
  lastDeliveredDate: bigint("lastDeliveredDate", { mode: "number" }),
  category: varchar("category", { length: 100 }),
  status: mysqlEnum("status", ["pending", "reported", "confirmed"]).default("pending").notNull(),
  ownerId: int("ownerId"),
  ownerName: varchar("ownerName", { length: 255 }),
  sourceType: varchar("sourceType", { length: 50 }),
  sourceId: int("sourceId"),
  sourceKey: varchar("sourceKey", { length: 255 }),
  entityToDeliver: varchar("entityToDeliver", { length: 500 }),
  entityLink: varchar("entityLink", { length: 1000 }),
  active: int("active").default(1).notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  sourceProjectUnique: uniqueIndex("calendar_events_source_project_uq").on(table.sourceType, table.sourceId, table.projectId),
  sourceKeyUnique: uniqueIndex("calendar_events_source_key_uq").on(table.sourceKey),
  ownerIdx: index("calendar_events_owner_idx").on(table.ownerId),
  nextDateIdx: index("calendar_events_next_date_idx").on(table.nextDate),
}));
export type CalendarEvent = typeof calendarEvents.$inferSelect;
export type InsertCalendarEvent = typeof calendarEvents.$inferInsert;

// ─── Calendar Reminder Log (garante alertas 30/15/7 idempotentes) ───────────────
export const calendarReminderLogs = mysqlTable("calendar_reminder_logs", {
  id: int("id").autoincrement().primaryKey(),
  eventId: int("eventId").notNull(),
  deadlineDate: bigint("deadlineDate", { mode: "number" }).notNull(),
  reminderDays: int("reminderDays").notNull(),
  recipientUserId: int("recipientUserId"),
  recipientEmail: varchar("recipientEmail", { length: 320 }).notNull(),
  sentAt: timestamp("sentAt").defaultNow().notNull(),
}, (table) => ({
  reminderUnique: uniqueIndex("calendar_reminder_logs_unique").on(table.eventId, table.deadlineDate, table.reminderDays, table.recipientEmail),
  eventIdx: index("calendar_reminder_logs_event_idx").on(table.eventId),
}));
export type CalendarReminderLog = typeof calendarReminderLogs.$inferSelect;
export type InsertCalendarReminderLog = typeof calendarReminderLogs.$inferInsert;

// ─── App Settings (key-value for configurable items like brand images) ────────
export const appSettings = mysqlTable("app_settings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 255 }).notNull().unique(),
  value: text("value"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
});
export type InsertAppSetting = typeof appSettings.$inferInsert;

// ─── Waste e-GARs (MIRR - Mapa Integrado de Registo de Resíduos) ────────────
export const wasteSubprojects = mysqlTable("waste_subprojects", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  code: varchar("code", { length: 80 }),
  active: boolean("active").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectNameUnique: uniqueIndex("waste_subprojects_project_name_unique").on(table.projectId, table.name),
  projectIdx: index("waste_subprojects_project_idx").on(table.projectId),
}));
export type WasteSubproject = typeof wasteSubprojects.$inferSelect;
export type InsertWasteSubproject = typeof wasteSubprojects.$inferInsert;

export const wasteEgars = mysqlTable("waste_egars", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  subProjectId: int("subProjectId"),
  companyId: int("companyId"),
  parentCompanyId: int("parentCompanyId"),
  date: bigint("date", { mode: "number" }).notNull(),
  egarId: varchar("egarId", { length: 100 }),
  egarLink: varchar("egarLink", { length: 500 }),
  operator: varchar("operator", { length: 255 }),
  lerCode: varchar("lerCode", { length: 20 }).notNull(),
  designation: varchar("designation", { length: 500 }).notNull(),
  quantity: varchar("quantity", { length: 50 }).notNull(), // tonnes as string for precision
  destination: mysqlEnum("destination", ["recycled", "incinerated", "landfill"]).default("recycled"),
  correctedQuantity: varchar("correctedQuantity", { length: 50 }), // dados corrigidos prevalece sobre quantity
  treatmentBreakdown: json("treatmentBreakdown").$type<WasteTreatmentStored>(),
  month: int("month").notNull(), // 1-12
  year: int("year").notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  projectYearIdx: index("waste_egars_project_year_idx").on(table.projectId, table.year),
  subProjectIdx: index("waste_egars_subproject_idx").on(table.subProjectId),
  companyIdx: index("waste_egars_company_idx").on(table.companyId),
}));
export type WasteEgar = typeof wasteEgars.$inferSelect;
export type InsertWasteEgar = typeof wasteEgars.$inferInsert;

// User feedback / melhorias
export const userFeedback = mysqlTable("user_feedback", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  userName: varchar("userName", { length: 255 }),
  userEmail: varchar("userEmail", { length: 255 }),
  content: text("content").notNull(),
  category: varchar("category", { length: 50 }).default("melhoria"),
  status: varchar("status", { length: 50 }).default("pendente"),
  adminNotes: text("adminNotes"),
  createdAt: timestamp("createdAt").defaultNow(),
});
export type UserFeedback = typeof userFeedback.$inferSelect;

// ─── KPI's de Sustentabilidade ──────────────────────────────────────────────

// Definições de métricas KPI (configuráveis pelo admin)
export const kpiMetrics = mysqlTable("kpi_metrics", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 500 }).notNull(),
  nameEn: varchar("nameEn", { length: 500 }),
  unit: varchar("unit", { length: 50 }).notNull(),
  target: varchar("target", { length: 255 }),
  category: varchar("category", { length: 100 }).notNull(),
  inputType: varchar("inputType", { length: 20 }).notNull().default("manual"),
  formulaType: varchar("formulaType", { length: 50 }),
  formulaSourceMetricId: int("formulaSourceMetricId"),
  pci: varchar("pci", { length: 50 }),
  emissionFactor: varchar("emissionFactor", { length: 50 }),
  density: varchar("density", { length: 50 }),
  sortOrder: int("sortOrder").default(0),
  active: int("active").default(1),
  createdAt: timestamp("createdAt").defaultNow(),
});
export type KpiMetric = typeof kpiMetrics.$inferSelect;
export type InsertKpiMetric = typeof kpiMetrics.$inferInsert;

// Submissões semanais de KPIs por empresa/projeto
export const kpiSubmissions = mysqlTable("kpi_submissions", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  companyId: int("companyId").notNull(),
  parentCompanyId: int("parentCompanyId"),
  sourceType: mysqlEnum("sourceType", ["ee", "ee_partner"]).default("ee").notNull(),
  userId: int("userId"),
  weekNumber: int("weekNumber").notNull(),
  weekYear: int("weekYear").notNull(),
  status: varchar("status", { length: 20 }).default("submitted"),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  contributionUnique: uniqueIndex("kpi_submissions_contribution_unique").on(table.projectId, table.companyId, table.weekNumber, table.weekYear),
  parentCompanyIdx: index("kpi_submissions_parent_company_idx").on(table.parentCompanyId),
}));
export type KpiSubmission = typeof kpiSubmissions.$inferSelect;
export type InsertKpiSubmission = typeof kpiSubmissions.$inferInsert;

// Valores individuais por métrica por submissão
export const kpiValues = mysqlTable("kpi_values", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  metricId: int("metricId").notNull(),
  value: varchar("value", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow(),
});
export type KpiValue = typeof kpiValues.$inferSelect;
export type InsertKpiValue = typeof kpiValues.$inferInsert;

// Histórico explícito de rascunhos, submissões e correções KPI.
// Os valores ficam em JSON de auditoria; os valores operacionais continuam em kpi_values.
export const kpiSubmissionChanges = mysqlTable("kpi_submission_changes", {
  id: int("id").autoincrement().primaryKey(),
  submissionId: int("submissionId").notNull(),
  action: varchar("action", { length: 40 }).notNull(),
  actorId: int("actorId").notNull(),
  actorName: varchar("actorName", { length: 255 }).notNull(),
  summary: varchar("summary", { length: 500 }).notNull(),
  changedValues: text("changedValues"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  submissionIdx: index("kpi_submission_changes_submission_idx").on(table.submissionId, table.createdAt),
}));
export type KpiSubmissionChange = typeof kpiSubmissionChanges.$inferSelect;
export type InsertKpiSubmissionChange = typeof kpiSubmissionChanges.$inferInsert;

// KPI Targets (Metas)
export const kpiTargets = mysqlTable("kpi_targets", {
  id: int("id").autoincrement().primaryKey(),
  metricId: int("metricId").notNull(),
  projectId: int("projectId").notNull(),
  targetType: varchar("targetType", { length: 20 }).notNull().default("monthly"),
  targetValue: varchar("targetValue", { length: 255 }).notNull(),
  targetDirection: varchar("targetDirection", { length: 10 }).notNull().default("max"),
  year: int("year").notNull(),
  month: int("month"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
});
export type KpiTarget = typeof kpiTargets.$inferSelect;
export type InsertKpiTarget = typeof kpiTargets.$inferInsert;

// KPI Incidents Log
export const kpiIncidents = mysqlTable("kpi_incidents", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  name: varchar("name", { length: 500 }).notNull(),
  date: varchar("date", { length: 10 }).notNull(),
  status: varchar("status", { length: 50 }).notNull().default("aberto"),
  severity: varchar("severity", { length: 50 }).notNull().default("baixo"),
  link: varchar("link", { length: 1000 }),
  createdBy: varchar("createdBy", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type KpiIncident = typeof kpiIncidents.$inferSelect;

// ─── Operação do edifício (NEST / SIN01) ─────────────────────────────────────
// Dados operacionais medidos, faturas e cenários são deliberadamente separados.
// Assim, previsões não podem ser agregadas a valores efetivamente importados.
export const operationImportBatches = mysqlTable("operation_import_batches", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  sourceFilename: varchar("sourceFilename", { length: 255 }).notNull(),
  sourceFileKey: varchar("sourceFileKey", { length: 500 }).notNull(),
  sourceFileUrl: text("sourceFileUrl").notNull(),
  sourceType: mysqlEnum("sourceType", ["daily_report", "bms_extract", "manual_import"]).default("daily_report").notNull(),
  measuredDate: varchar("measuredDate", { length: 10 }),
  rowsImported: int("rowsImported").default(0).notNull(),
  qualityStatus: mysqlEnum("qualityStatus", ["valid", "warning", "invalid"]).default("valid").notNull(),
  qualityNotes: text("qualityNotes"),
  isDemo: boolean("isDemo").default(false).notNull(),
  importedBy: int("importedBy").notNull(),
  importedAt: timestamp("importedAt").defaultNow().notNull(),
}, (table) => ({
  projectDateIdx: index("operation_import_batches_project_date_idx").on(table.projectId, table.measuredDate),
  sourceFileKeyIdx: index("operation_import_batches_source_file_key_idx").on(table.sourceFileKey),
}));
export type OperationImportBatch = typeof operationImportBatches.$inferSelect;
export type InsertOperationImportBatch = typeof operationImportBatches.$inferInsert;

// Eventos assinados recebidos do gateway BMS. A tabela contém apenas a
// identidade e hash do evento — não guarda a carga bruta nem segredos.
export const operationBmsEvents = mysqlTable("operation_bms_events", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  eventId: varchar("eventId", { length: 120 }).notNull(),
  payloadHash: varchar("payloadHash", { length: 64 }).notNull(),
  batchId: int("batchId"),
  receivedAt: bigint("receivedAt", { mode: "number" }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  projectEventUnique: uniqueIndex("operation_bms_events_project_event_unique").on(table.projectId, table.eventId),
  batchIdx: index("operation_bms_events_batch_idx").on(table.batchId),
}));
export type OperationBmsEvent = typeof operationBmsEvents.$inferSelect;
export type InsertOperationBmsEvent = typeof operationBmsEvents.$inferInsert;

export const operationReadings = mysqlTable("operation_readings", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  batchId: int("batchId"),
  metricCode: varchar("metricCode", { length: 100 }).notNull(),
  metricLabel: varchar("metricLabel", { length: 255 }).notNull(),
  category: mysqlEnum("category", ["energia", "agua", "arrefecimento", "carbono", "conformidade", "custo"]).notNull(),
  unit: varchar("unit", { length: 50 }).notNull(),
  value: varchar("value", { length: 80 }).notNull(),
  measuredAt: bigint("measuredAt", { mode: "number" }).notNull(),
  granularity: mysqlEnum("granularity", ["quinze_minutos", "diario", "mensal", "anual"]).default("diario").notNull(),
  source: mysqlEnum("source", ["bms_report", "invoice", "manual", "calculated"]).default("bms_report").notNull(),
  dataQuality: mysqlEnum("dataQuality", ["valid", "warning", "invalid"]).default("valid").notNull(),
  qualityNote: varchar("qualityNote", { length: 500 }),
  isDemo: boolean("isDemo").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  projectMetricDateIdx: index("operation_readings_project_metric_date_idx").on(table.projectId, table.metricCode, table.measuredAt),
  batchIdx: index("operation_readings_batch_idx").on(table.batchId),
  uniqueReading: uniqueIndex("operation_readings_unique").on(table.projectId, table.metricCode, table.measuredAt, table.granularity, table.source),
}));
export type OperationReading = typeof operationReadings.$inferSelect;
export type InsertOperationReading = typeof operationReadings.$inferInsert;

export const operationInvoices = mysqlTable("operation_invoices", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  invoiceType: mysqlEnum("invoiceType", ["electricidade", "agua_potavel", "agua_industrial", "hvo", "gasoleo", "outro"]).notNull(),
  supplier: varchar("supplier", { length: 255 }),
  invoiceNumber: varchar("invoiceNumber", { length: 120 }),
  periodStart: varchar("periodStart", { length: 10 }).notNull(),
  periodEnd: varchar("periodEnd", { length: 10 }).notNull(),
  quantity: varchar("quantity", { length: 80 }).notNull(),
  unit: varchar("unit", { length: 50 }).notNull(),
  totalCost: varchar("totalCost", { length: 80 }),
  currency: varchar("currency", { length: 8 }).default("EUR").notNull(),
  fileKey: varchar("fileKey", { length: 500 }),
  fileUrl: text("fileUrl"),
  filename: varchar("filename", { length: 255 }),
  mimeType: varchar("mimeType", { length: 100 }),
  reconciliationStatus: mysqlEnum("reconciliationStatus", ["por_reconciliar", "conforme", "desvio", "incompleta"]).default("por_reconciliar").notNull(),
  notes: text("notes"),
  isDemo: boolean("isDemo").default(false).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  projectPeriodIdx: index("operation_invoices_project_period_idx").on(table.projectId, table.periodStart, table.periodEnd),
  projectTypeIdx: index("operation_invoices_project_type_idx").on(table.projectId, table.invoiceType),
  fileKeyIdx: index("operation_invoices_file_key_idx").on(table.fileKey),
}));
export type OperationInvoice = typeof operationInvoices.$inferSelect;
export type InsertOperationInvoice = typeof operationInvoices.$inferInsert;

export const operationScenarios = mysqlTable("operation_scenarios", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  coolingStrategy: mysqlEnum("coolingStrategy", ["agua_mar", "chiller", "hibrido_adiabatico", "torres_evaporativas", "outro"]).notNull(),
  assumptionsJson: text("assumptionsJson").notNull(),
  resultJson: text("resultJson").notNull(),
  baselineStart: varchar("baselineStart", { length: 10 }),
  baselineEnd: varchar("baselineEnd", { length: 10 }),
  isDemo: boolean("isDemo").default(false).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  projectCreatedIdx: index("operation_scenarios_project_created_idx").on(table.projectId, table.createdAt),
}));
export type OperationScenario = typeof operationScenarios.$inferSelect;
export type InsertOperationScenario = typeof operationScenarios.$inferInsert;

// Inventário operacional sustentável do NEST. É deliberadamente separado de
// leituras BMS, faturas e cenários: representa stocks físicos e declarações
// operacionais verificadas, sem alterar métricas calculadas existentes.
export const operationSustainabilitySnapshots = mysqlTable("operation_sustainability_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  recordedAt: varchar("recordedAt", { length: 10 }).notNull(),
  hvoLiters: varchar("hvoLiters", { length: 80 }),
  dieselLiters: varchar("dieselLiters", { length: 80 }),
  absoluteCo2Tonnes: varchar("absoluteCo2Tonnes", { length: 80 }),
  notes: text("notes"),
  isDemo: boolean("isDemo").default(false).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  projectRecordedIdx: index("operation_sustainability_snapshot_project_recorded_idx").on(table.projectId, table.recordedAt),
}));
export type OperationSustainabilitySnapshot = typeof operationSustainabilitySnapshots.$inferSelect;
export type InsertOperationSustainabilitySnapshot = typeof operationSustainabilitySnapshots.$inferInsert;

export const operationChemicalInventory = mysqlTable("operation_chemical_inventory", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  chemicalName: varchar("chemicalName", { length: 255 }).notNull(),
  quantity: varchar("quantity", { length: 80 }).notNull(),
  unit: varchar("unit", { length: 40 }).notNull(),
  safetyThreshold: varchar("safetyThreshold", { length: 80 }),
  location: varchar("location", { length: 255 }),
  notes: text("notes"),
  isDemo: boolean("isDemo").default(false).notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
}, (table) => ({
  projectNameIdx: index("operation_chemical_inventory_project_name_idx").on(table.projectId, table.chemicalName),
}));
export type OperationChemicalInventory = typeof operationChemicalInventory.$inferSelect;
export type InsertOperationChemicalInventory = typeof operationChemicalInventory.$inferInsert;

// Configuração aprovada pela Administração para converter leituras medidas em
// indicadores ambientais e avaliar limites de licença. Todos os campos são
// opcionais para impedir cálculos por suposição quando ainda não existe valor
// formalmente validado para o projeto.
export const operationSettings = mysqlTable("operation_settings", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  configurationMode: varchar("configurationMode", { length: 20 }).notNull().default("approved"),
  electricityCarbonFactorKgKwh: varchar("electricityCarbonFactorKgKwh", { length: 80 }),
  waterPotableCarbonFactorKgM3: varchar("waterPotableCarbonFactorKgM3", { length: 80 }),
  waterIndustrialCarbonFactorKgM3: varchar("waterIndustrialCarbonFactorKgM3", { length: 80 }),
  maxPue: varchar("maxPue", { length: 80 }),
  maxSeawaterReturnTempC: varchar("maxSeawaterReturnTempC", { length: 80 }),
  minSeawaterFlowLps: varchar("minSeawaterFlowLps", { length: 80 }),
  maxSeawaterFlowLps: varchar("maxSeawaterFlowLps", { length: 80 }),
  maxSeawaterDeltaTK: varchar("maxSeawaterDeltaTK", { length: 80 }),
  electricityPriceEurKwh: varchar("electricityPriceEurKwh", { length: 80 }),
  waterPriceEurM3: varchar("waterPriceEurM3", { length: 80 }),
  annualMaintenanceBudgetEur: varchar("annualMaintenanceBudgetEur", { length: 80 }),
  targetPue: varchar("targetPue", { length: 80 }),
  targetWueLkwh: varchar("targetWueLkwh", { length: 80 }),
  forecastHorizonDays: int("forecastHorizonDays"),
  coolingStrategyBaseline: varchar("coolingStrategyBaseline", { length: 40 }),
  infrastructureFutureAreaJson: text("infrastructureFutureAreaJson"),
  infrastructureMapLabelsJson: text("infrastructureMapLabelsJson"),
  operationImportMappingJson: text("operationImportMappingJson"),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectUnique: uniqueIndex("operation_settings_project_unique").on(table.projectId),
}));
export type OperationSettings = typeof operationSettings.$inferSelect;
export type InsertOperationSettings = typeof operationSettings.$inferInsert;

// Pontos estáticos sobre a fotografia de infraestrutura do SIN01/NEST. Não são
// dados geográficos nem um módulo de mapas; as coordenadas são percentagens da
// imagem e cada ponto pode associar métricas, gráfico, documento e nota técnica.
export const operationInfrastructurePoints = mysqlTable("operation_infrastructure_points", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  subtitle: varchar("subtitle", { length: 255 }),
  systemType: varchar("systemType", { length: 80 }).notNull().default("infraestrutura"),
  status: varchar("status", { length: 40 }).notNull().default("operacional"),
  xPercent: int("xPercent").notNull(),
  yPercent: int("yPercent").notNull(),
  description: text("description"),
  metricCodesJson: text("metricCodesJson").notNull(),
  chartMetricCode: varchar("chartMetricCode", { length: 100 }),
  documentTitle: varchar("documentTitle", { length: 255 }),
  documentUrl: varchar("documentUrl", { length: 1000 }),
  technicalNote: text("technicalNote"),
  technicalDataJson: text("technicalDataJson"),
  invoiceTypesJson: text("invoiceTypesJson"),
  chartDataJson: text("chartDataJson"),
  chartFileKey: varchar("chartFileKey", { length: 500 }),
  chartFileUrl: varchar("chartFileUrl", { length: 1000 }),
  chartFileName: varchar("chartFileName", { length: 255 }),
  cardLayout: varchar("cardLayout", { length: 32 }).notNull().default("standard"),
  cardAccent: varchar("cardAccent", { length: 32 }).notNull().default("teal"),
  cardImageKey: varchar("cardImageKey", { length: 500 }),
  cardImageUrl: varchar("cardImageUrl", { length: 1000 }),
  isFuture: boolean("isFuture").default(false).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectOrderIdx: index("operation_infrastructure_points_project_order_idx").on(table.projectId, table.sortOrder),
  cardImageKeyIdx: index("operation_infrastructure_card_image_key_idx").on(table.cardImageKey),
  chartFileKeyIdx: index("operation_infrastructure_chart_file_key_idx").on(table.chartFileKey),
}));
export type OperationInfrastructurePoint = typeof operationInfrastructurePoints.$inferSelect;
export type InsertOperationInfrastructurePoint = typeof operationInfrastructurePoints.$inferInsert;

// ─── RDCD (Relatório de Demonstração do Cumprimento da Decisão) ───────────────
// O relatório é um rascunho editorial auditável: mantém apenas parâmetros,
// textos de enquadramento e referências às fontes corporativas. As fichas,
// evidências e anexos continuam nas respetivas fontes autorizadas.
export const rdcdReports = mysqlTable("rdcd_reports", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  reportNumber: varchar("reportNumber", { length: 160 }),
  reportYear: int("reportYear").notNull(),
  startWeek: int("startWeek").notNull(),
  endWeek: int("endWeek").notNull(),
  // Os rascunhos anteriores mantêm explicitamente a origem semanal.
  sourceType: mysqlEnum("sourceType", ["legacy_weekly", "monthly_inspection"]).default("legacy_weekly").notNull(),
  startMonth: varchar("startMonth", { length: 7 }),
  endMonth: varchar("endMonth", { length: 7 }),
  monthlyReportIdsJson: text("monthlyReportIdsJson"),
  reportPhase: varchar("reportPhase", { length: 160 }).notNull(),
  revision: varchar("revision", { length: 40 }).notNull().default("draft"),
  brandProfile: varchar("brandProfile", { length: 80 }).notNull().default("startcampus_gleeds_quadrante"),
  preparedBy: varchar("preparedBy", { length: 500 }),
  reviewedBy: varchar("reviewedBy", { length: 500 }),
  contentJson: text("contentJson").notNull(),
  selectionJson: text("selectionJson").notNull(),
  planIdsJson: text("planIdsJson").notNull(),
  includePlans: boolean("includePlans").notNull().default(true),
  includeWaste: boolean("includeWaste").notNull().default(true),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectPeriodIdx: index("rdcd_reports_project_period_idx").on(table.projectId, table.reportYear, table.startWeek, table.endWeek),
  updatedIdx: index("rdcd_reports_updated_idx").on(table.updatedAt),
}));
export type RdcdReport = typeof rdcdReports.$inferSelect;
export type InsertRdcdReport = typeof rdcdReports.$inferInsert;

// Audit log for admin actions
export const auditLog = mysqlTable("audit_log", {
  id: int("id").primaryKey().autoincrement(),
  userId: int("userId").notNull(),
  userName: varchar("userName", { length: 255 }),
  action: varchar("action", { length: 255 }).notNull(),
  entity: varchar("entity", { length: 255 }),
  entityId: int("entityId"),
  oldValue: text("oldValue"),
  newValue: text("newValue"),
  createdAt: timestamp("createdAt").defaultNow(),
});

/**
 * Registo administrativo de incidentes e retoma. Não contém segredos, dados de
 * sessão nem cópias de ficheiros; concentra apenas contexto operacional para
 * coordenação da recuperação e aprendizagem pós-incidente.
 */
export const operationalIncidents = mysqlTable("operational_incidents", {
  id: int("id").primaryKey().autoincrement(),
  title: varchar("title", { length: 255 }).notNull(),
  severity: mysqlEnum("severity", ["low", "medium", "high", "critical"]).notNull().default("medium"),
  status: mysqlEnum("status", ["open", "investigating", "monitoring", "resolved"]).notNull().default("open"),
  affectedServices: varchar("affectedServices", { length: 500 }).notNull().default("Aplicação"),
  impactSummary: text("impactSummary"),
  recoverySteps: text("recoverySteps"),
  followUpActions: text("followUpActions"),
  occurredAt: timestamp("occurredAt").notNull().defaultNow(),
  resolvedAt: timestamp("resolvedAt"),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  statusOccurredIdx: index("operational_incidents_status_occurred_idx").on(table.status, table.occurredAt),
}));

export type OperationalIncident = typeof operationalIncidents.$inferSelect;
export type InsertOperationalIncident = typeof operationalIncidents.$inferInsert;

// Notification recipients per project — who gets email when fichas are submitted
export const notificationRecipients = mysqlTable("notification_recipients", {
  id: int("id").primaryKey().autoincrement(),
  projectId: int("projectId").notNull(),
  userId: int("userId").notNull(),
  notificationType: varchar("notificationType", { length: 50 }).notNull().default("submission"), // submission, approval, rejection, all
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow(),
});

// ─── LEED BD+C — certificação, scorecards e evidência de materiais ──────────
// Um scorecard pertence sempre a um projeto e a uma versão LEED. O registo de
// origem preserva a importação original, enquanto créditos e materiais são
// normalizados para permitirem seleção, revisão e auditoria dentro da STAND.
export const leedCertifications = mysqlTable("leed_certifications", {
  id: int("id").primaryKey().autoincrement(),
  projectId: int("projectId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  leedSystem: varchar("leedSystem", { length: 120 }).notNull(),
  targetLevel: mysqlEnum("targetLevel", ["certified", "silver", "gold", "platinum"]).notNull().default("platinum"),
  status: mysqlEnum("status", ["planning", "active", "submitted", "certified", "archived"]).notNull().default("planning"),
  sourceFilename: varchar("sourceFilename", { length: 255 }),
  sourceFileKey: varchar("sourceFileKey", { length: 500 }),
  sourceHash: varchar("sourceHash", { length: 64 }),
  sourceSummaryJson: text("sourceSummaryJson"),
  elementRequirementsJson: mediumtext("elementRequirementsJson"),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectStatusIdx: index("leed_certifications_project_status_idx").on(table.projectId, table.status),
  projectLeedSystemIdx: index("leed_certifications_project_system_idx").on(table.projectId, table.leedSystem),
}));
export type LeedCertification = typeof leedCertifications.$inferSelect;
export type InsertLeedCertification = typeof leedCertifications.$inferInsert;

export const leedCredits = mysqlTable("leed_credits", {
  id: int("id").primaryKey().autoincrement(),
  certificationId: int("certificationId").notNull(),
  sourceRow: int("sourceRow"),
  category: varchar("category", { length: 120 }).notNull(),
  creditType: mysqlEnum("creditType", ["project_information", "prerequisite", "credit"]).notNull().default("credit"),
  title: varchar("title", { length: 500 }).notNull(),
  stage: varchar("stage", { length: 100 }),
  creditManager: varchar("creditManager", { length: 255 }),
  responsibleParty: varchar("responsibleParty", { length: 255 }),
  aim: text("aim"),
  availablePoints: int("availablePoints").notNull().default(0),
  availablePointsLabel: varchar("availablePointsLabel", { length: 80 }),
  baseScenarioPoints: varchar("baseScenarioPoints", { length: 30 }),
  goldScenarioPoints: varchar("goldScenarioPoints", { length: 30 }),
  platinumScenarioPoints: varchar("platinumScenarioPoints", { length: 30 }),
  requirements: text("requirements"),
  deliveryStatus: varchar("deliveryStatus", { length: 80 }),
  strategy: text("strategy"),
  itemCode: varchar("itemCode", { length: 100 }),
  deliverables: text("deliverables"),
  sourceEvidenceUrl: text("sourceEvidenceUrl"),
  evidenceStatus: varchar("evidenceStatus", { length: 120 }),
  deliveryDate: varchar("deliveryDate", { length: 120 }),
  deliveryResponsible: varchar("deliveryResponsible", { length: 255 }),
  projectComments: text("projectComments"),
  // Um crédito pode ser transversal ou suportado por vários sistemas. O mapa
  // é uma decisão de equipa, distinta da evidência documental de materiais.
  buildingAreasJson: text("buildingAreasJson"),
  selectedForTarget: boolean("selectedForTarget").notNull().default(false),
  technicalStatus: mysqlEnum("technicalStatus", ["not_assessed", "evidence_pending", "under_review", "conform", "non_conform", "not_applicable"]).notNull().default("not_assessed"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  certificationCategoryIdx: index("leed_credits_certification_category_idx").on(table.certificationId, table.category),
  certificationItemIdx: index("leed_credits_certification_item_idx").on(table.certificationId, table.itemCode),
}));
export type LeedCredit = typeof leedCredits.$inferSelect;
export type InsertLeedCredit = typeof leedCredits.$inferInsert;

// Um material pode suportar vários créditos através de creditIdsJson. O estado
// técnico é deliberadamente independente do estado de entrega do scorecard.
export const leedMaterials = mysqlTable("leed_materials", {
  id: int("id").primaryKey().autoincrement(),
  certificationId: int("certificationId").notNull(),
  buildingArea: varchar("buildingArea", { length: 120 }).notNull(),
  elementName: varchar("elementName", { length: 255 }).notNull(),
  materialFamily: varchar("materialFamily", { length: 255 }),
  productName: varchar("productName", { length: 500 }),
  manufacturer: varchar("manufacturer", { length: 255 }),
  supplier: varchar("supplier", { length: 255 }),
  // Um item de inventário nunca é assumido como instalado por defeito. Esta
  // distinção impede que uma hipótese de projeto seja confundida com a obra.
  recordStatus: mysqlEnum("recordStatus", ["installed", "proposed", "to_verify"]).notNull().default("to_verify"),
  quantity: varchar("quantity", { length: 100 }),
  quantityUnit: varchar("quantityUnit", { length: 40 }),
  sourceSystem: varchar("sourceSystem", { length: 80 }),
  sourceReferenceUrl: text("sourceReferenceUrl"),
  // Bounded metadata only; GWP is kgCO2e per declaredUnit, never a project total.
  metadataJson: text("metadataJson"),
  creditIdsJson: text("creditIdsJson").notNull(),
  requirementsSnapshot: text("requirementsSnapshot"),
  technicalStatus: mysqlEnum("technicalStatus", ["not_assessed", "evidence_pending", "under_review", "conform", "non_conform", "not_applicable"]).notNull().default("not_assessed"),
  assessorConclusion: text("assessorConclusion"),
  assessorConfidence: int("assessorConfidence"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  certificationAreaIdx: index("leed_materials_certification_area_idx").on(table.certificationId, table.buildingArea),
  certificationStatusIdx: index("leed_materials_certification_status_idx").on(table.certificationId, table.technicalStatus),
}));
export type LeedMaterial = typeof leedMaterials.$inferSelect;
export type InsertLeedMaterial = typeof leedMaterials.$inferInsert;

// Append-only by application contract; snapshots retain prior evidence and
// human conclusions. No update/delete helper or API is exposed for events.
export const leedMaterialEvents = mysqlTable("leed_material_events", {
  id: int("id").primaryKey().autoincrement(),
  materialId: int("materialId").notNull(),
  certificationId: int("certificationId").notNull(),
  actorId: int("actorId").notNull(),
  actorName: varchar("actorName", { length: 255 }),
  occurredAt: bigint("occurredAt", { mode: "number" }).notNull(),
  eventType: mysqlEnum("eventType", ["created", "updated", "document_uploaded", "analysis_started", "analysis_completed", "analysis_failed", "human_reviewed"]).notNull(),
  snapshotJson: mediumtext("snapshotJson").notNull(),
}, table => ({
  materialTimeIdx: index("leed_material_events_material_time_idx").on(table.materialId, table.occurredAt, table.id),
  certificationIdx: index("leed_material_events_certification_idx").on(table.certificationId),
}));
export type LeedMaterialEvent = typeof leedMaterialEvents.$inferSelect;

export const leedMaterialDocuments = mysqlTable("leed_material_documents", {
  id: int("id").primaryKey().autoincrement(),
  materialId: int("materialId").notNull(),
  documentType: mysqlEnum("documentType", ["datasheet", "epd", "hpd", "sds", "declaration", "test_report", "other"]).notNull().default("other"),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  fileSize: int("fileSize").notNull(),
  analysisStatus: mysqlEnum("analysisStatus", ["not_requested", "queued", "completed", "failed"]).notNull().default("not_requested"),
  analysisJson: text("analysisJson"),
  analysedAt: timestamp("analysedAt"),
  uploadedBy: int("uploadedBy").notNull(),
  uploadedByName: varchar("uploadedByName", { length: 255 }),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
}, (table) => ({
  materialIdx: index("leed_material_documents_material_idx").on(table.materialId),
  fileKeyIdx: index("leed_material_documents_file_key_idx").on(table.fileKey),
}));
export type LeedMaterialDocument = typeof leedMaterialDocuments.$inferSelect;
export type InsertLeedMaterialDocument = typeof leedMaterialDocuments.$inferInsert;

// Tarefas de ciclo LEED. Guardam somente o plano de trabalho e a referência
// à fonte corporativa: ACC, SharePoint e sistemas de commissioning permanecem
// a fonte definitiva de ficheiros e registos técnicos.
export const leedTasks = mysqlTable("leed_tasks", {
  id: int("id").primaryKey().autoincrement(),
  certificationId: int("certificationId").notNull(),
  creditId: int("creditId"),
  lifecycleStage: mysqlEnum("lifecycleStage", ["strategy", "design", "procurement", "construction", "commissioning", "submission"]).notNull(),
  title: varchar("title", { length: 500 }).notNull(),
  description: text("description"),
  status: mysqlEnum("status", ["not_started", "in_progress", "blocked", "done", "not_applicable"]).notNull().default("not_started"),
  cadence: mysqlEnum("cadence", ["one_off", "biweekly", "monthly", "quarterly", "on_change"]).notNull().default("one_off"),
  dueAt: bigint("dueAt", { mode: "number" }),
  responsibleName: varchar("responsibleName", { length: 255 }),
  externalSystem: mysqlEnum("externalSystem", ["manual", "acc", "sharepoint", "bms", "other"]).notNull().default("manual"),
  externalReferenceUrl: text("externalReferenceUrl"),
  externalReferenceLabel: varchar("externalReferenceLabel", { length: 255 }),
  createdBy: int("createdBy").notNull(),
  createdByName: varchar("createdByName", { length: 255 }),
  completedAt: bigint("completedAt", { mode: "number" }),
  completedBy: int("completedBy"),
  completionNote: text("completionNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  certificationStageIdx: index("leed_tasks_certification_stage_idx").on(table.certificationId, table.lifecycleStage),
  certificationStatusIdx: index("leed_tasks_certification_status_idx").on(table.certificationId, table.status),
  creditIdx: index("leed_tasks_credit_idx").on(table.creditId),
  dueAtIdx: index("leed_tasks_due_idx").on(table.dueAt),
}));
export type LeedTask = typeof leedTasks.$inferSelect;
export type InsertLeedTask = typeof leedTasks.$inferInsert;

// ─── Standards preparation workspace (original guides, not certification) ──────
// Only checklist/review metadata and external references live here. Documents
// remain in their source systems; analysis text and PDF bytes are never stored.
export const standardsScopes = mysqlTable("standards_scopes", {
  scopeKey: varchar("scopeKey", { length: 80 }).primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
// Corporate rows use projectId=NULL and scopeKey='corporate'. Existing project
// records retain their original projectId and a project-N legacy scope.
export const standardsAssessments = mysqlTable("standards_assessments", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId"),
  scopeKey: varchar("scopeKey", { length: 80 }).default("corporate").notNull(),
  standardId: varchar("standardId", { length: 80 }).notNull(),
  requirementId: varchar("requirementId", { length: 120 }).notNull(),
  status: mysqlEnum("status", ["not_started", "in_progress", "under_review", "verified", "not_applicable"]).default("not_started").notNull(),
  checkedEvidenceJson: text("checkedEvidenceJson"),
  evidenceIdsJson: text("evidenceIdsJson"),
  notes: text("notes"),
  gap: text("gap"),
  responsible: varchar("responsible", { length: 255 }),
  dueAt: bigint("dueAt", { mode: "number" }),
  justification: text("justification"),
  reviewedBy: int("reviewedBy"),
  reviewedAt: bigint("reviewedAt", { mode: "number" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  scopeRequirementUnique: uniqueIndex("standards_assessments_scope_requirement_uq").on(table.scopeKey, table.standardId, table.requirementId),
  projectRequirementUnique: uniqueIndex("standards_assessments_project_requirement_uq").on(table.projectId, table.standardId, table.requirementId),
  projectStatusIdx: index("standards_assessments_project_status_idx").on(table.projectId, table.status),
}));
export type StandardsAssessmentRow = typeof standardsAssessments.$inferSelect;
export type InsertStandardsAssessment = typeof standardsAssessments.$inferInsert;

export const standardsEvidence = mysqlTable("standards_evidence", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId"),
  scopeKey: varchar("scopeKey", { length: 80 }).default("corporate").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  familyKey: mysqlEnum("familyKey", ["context", "leadership", "risk", "objectives", "competence", "communication", "document-control", "operational-control", "procurement", "monitoring", "audit", "management-review", "improvement", "compliance", "emergency", "technical-design", "inventory"]).notNull(),
  sourceUrl: text("sourceUrl").notNull(),
  sourceSystem: varchar("sourceSystem", { length: 120 }).notNull(),
  version: varchar("version", { length: 120 }),
  owner: varchar("owner", { length: 255 }),
  validUntil: bigint("validUntil", { mode: "number" }),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  scopeFamilyIdx: index("standards_evidence_scope_family_idx").on(table.scopeKey, table.familyKey),
  projectFamilyIdx: index("standards_evidence_project_family_idx").on(table.projectId, table.familyKey),
}));
export type StandardsEvidenceRow = typeof standardsEvidence.$inferSelect;
export type InsertStandardsEvidence = typeof standardsEvidence.$inferInsert;

// One internal preparation goal per ISO; no project, candidate filing or certificate.
export const standardsPlans = mysqlTable("standards_plans", {
  id: int("id").autoincrement().primaryKey(),
  scopeKey: varchar("scopeKey", { length: 80 }).default("corporate").notNull(),
  standardId: varchar("standardId", { length: 80 }).notNull(),
  mode: mysqlEnum("mode", ["now", "year", "date", "unscheduled"]).notNull(),
  targetYear: int("targetYear"),
  targetAt: bigint("targetAt", { mode: "number" }),
  responsible: varchar("responsible", { length: 255 }),
  notes: text("notes"),
  startedAt: bigint("startedAt", { mode: "number" }),
  selected: boolean("selected").default(false).notNull(),
  mandatory: boolean("mandatory").default(false).notNull(),
  plannedStartAt: bigint("plannedStartAt", { mode: "number" }),
  preparationAt: bigint("preparationAt", { mode: "number" }),
  internalAuditAt: bigint("internalAuditAt", { mode: "number" }),
  externalAuditAt: bigint("externalAuditAt", { mode: "number" }),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  scopeStandardUnique: uniqueIndex("standards_plans_scope_standard_uq").on(table.scopeKey, table.standardId),
}));
export type StandardsPlanRow = typeof standardsPlans.$inferSelect;
export type InsertStandardsPlan = typeof standardsPlans.$inferInsert;

// ─── Manual planning, permits, obligations, grid and regulatory register ───────
// Dossiers are curated dated references, not continuous monitoring. Linked ISO
// IDs are metadata only and never change ISO assessment status or progress.
import { double } from "drizzle-orm/mysql-core";
export const standardsRegister = mysqlTable("standards_register", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  kind: mysqlEnum("kind", ["planning", "permit", "obligation", "grid", "radar"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["planned", "in_progress", "under_review", "confirmed", "not_applicable"]).default("planned").notNull(),
  jurisdiction: mysqlEnum("jurisdiction", ["PT", "EU", "UK"]).notNull(),
  authority: varchar("authority", { length: 255 }),
  legalReference: varchar("legalReference", { length: 1000 }),
  sourceUrl: text("sourceUrl"),
  dossierId: varchar("dossierId", { length: 120 }),
  linkedIsoIdsJson: text("linkedIsoIdsJson"),
  responsible: varchar("responsible", { length: 255 }),
  dueAt: bigint("dueAt", { mode: "number" }),
  nextReviewAt: bigint("nextReviewAt", { mode: "number" }),
  decision: text("decision"),
  notes: text("notes"),
  capacityMw: double("capacityMw"),
  capacityKind: mysqlEnum("capacityKind", ["none", "requested", "confirmed"]).default("none").notNull(),
  createdBy: int("createdBy").notNull(),
  reviewedBy: int("reviewedBy"),
  reviewedAt: bigint("reviewedAt", { mode: "number" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectKindIdx: index("standards_register_project_kind_idx").on(table.projectId, table.kind),
}));
export type StandardsRegisterRow = typeof standardsRegister.$inferSelect;
export type InsertStandardsRegister = typeof standardsRegister.$inferInsert;

// ─── Standalone Standards training (private object references only) ───────────
export const standardsTrainingCourses = mysqlTable("standards_training_courses", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  standardIdsJson: text("standardIdsJson").notNull(),
  requirementRefsJson: text("requirementRefsJson").notNull(),
  requiredTopicsJson: text("requiredTopicsJson").notNull(),
  extractedTopicsJson: mediumtext("extractedTopicsJson").notNull(),
  presentationFileKey: varchar("presentationFileKey", { length: 500 }).notNull(),
  fileName: varchar("fileName", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 120 }).notNull(),
  version: int("version").default(1).notNull(),
  digest: varchar("digest", { length: 64 }).notNull(),
  published: boolean("published").default(false).notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  publishedIdx: index("standards_training_courses_published_idx").on(table.published),
  fileKeyUnique: uniqueIndex("standards_training_courses_file_key_uq").on(table.presentationFileKey),
}));
export const standardsTrainingProgress = mysqlTable("standards_training_progress", {
  courseId: int("courseId").notNull(),
  userId: int("userId").notNull(),
  version: int("version").notNull(),
  topicsReadJson: text("topicsReadJson").notNull(),
  acknowledgedAt: bigint("acknowledgedAt", { mode: "number" }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  actorVersionPrimary: primaryKey({ columns: [table.userId, table.courseId, table.version], name: "standards_training_progress_actor_version_pk" }),
  actorVersionUnique: uniqueIndex("standards_training_progress_actor_version_uq").on(table.userId, table.courseId, table.version),
}));
export const standardsTrainingCompletions = mysqlTable("standards_training_completions", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  userId: int("userId").notNull(),
  courseVersion: int("courseVersion").notNull(),
  titleSnapshot: varchar("titleSnapshot", { length: 255 }).notNull(),
  nameSnapshot: text("nameSnapshot"),
  emailSnapshot: varchar("emailSnapshot", { length: 320 }),
  ackStatement: text("ackStatement").notNull(),
  completedAt: bigint("completedAt", { mode: "number" }).notNull(),
}, table => ({
  actorVersionUnique: uniqueIndex("standards_training_completions_actor_version_uq").on(table.userId, table.courseId, table.courseVersion),
  completedIdx: index("standards_training_completions_completed_idx").on(table.completedAt, table.id),
}));
export type StandardsTrainingCourseRow = typeof standardsTrainingCourses.$inferSelect;
export type StandardsTrainingProgressRow = typeof standardsTrainingProgress.$inferSelect;
export type StandardsTrainingCompletionRow = typeof standardsTrainingCompletions.$inferSelect;

// ─── Reporting Control Room — prazos internos configuráveis ─────────────────
// Nenhuma data de configuração é apresentada como obrigação legal da APA.
export const reportingRequirements = mysqlTable("reporting_requirements", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  kind: mysqlEnum("kind", ["weekly_gc", "weekly_kpi", "monthly_inspection", "waste", "custom"]).notNull(),
  companyId: int("companyId"),
  ownerId: int("ownerId"),
  label: varchar("label", { length: 255 }).notNull(),
  active: boolean("active").default(true).notNull(),
  dueDay: int("dueDay").default(10).notNull(),
  graceDays: int("graceDays").default(0).notNull(),
  cadence: mysqlEnum("cadence", ["weekly", "monthly", "one_off"]).default("monthly").notNull(),
  startAt: bigint("startAt", { mode: "number" }).notNull(),
  endAt: bigint("endAt", { mode: "number" }),
  expectedCount: int("expectedCount").default(1).notNull(),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  projectKindIdx: index("reporting_requirements_project_kind_idx").on(table.projectId, table.kind, table.active),
  ownerIdx: index("reporting_requirements_owner_idx").on(table.ownerId),
}));
export type ReportingRequirement = typeof reportingRequirements.$inferSelect;
export type InsertReportingRequirement = typeof reportingRequirements.$inferInsert;

// ─── Monthly inspection — independent PAAO catalogue, never DCAPE state ───────
// All timestamps in this module are UTC epoch milliseconds. Revisions are
// append-only finalized JSON snapshots; no update/delete API is exposed.
export const monthlyInspectionCatalog = mysqlTable("monthly_inspection_catalog", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  number: varchar("number", { length: 50 }).notNull(),
  description: text("description").notNull(),
  sectionName: varchar("sectionName", { length: 500 }).notNull(),
  linkedWeeklyMeasureId: int("linkedWeeklyMeasureId"),
  active: boolean("active").default(true).notNull(),
  orderIndex: int("orderIndex").default(0).notNull(),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => ({
  projectOrderIdx: index("monthly_catalog_project_order_idx").on(table.projectId, table.active, table.orderIndex),
  weeklyMappingUnique: uniqueIndex("monthly_catalog_weekly_mapping_uq").on(table.projectId, table.linkedWeeklyMeasureId),
}));
export const monthlyInspectionReports = mysqlTable("monthly_inspection_reports", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  year: int("year").notNull(),
  month: int("month").notNull(),
  status: mysqlEnum("status", ["draft", "finalized"]).default("draft").notNull(),
  revision: int("revision").default(1).notNull(),
  conclusion: text("conclusion"),
  ownerId: int("ownerId"),
  dueAt: bigint("dueAt", { mode: "number" }),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  finalizedBy: int("finalizedBy"),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
  finalizedAt: bigint("finalizedAt", { mode: "number" }),
}, table => ({
  projectMonthUnique: uniqueIndex("monthly_report_project_month_uq").on(table.projectId, table.year, table.month),
  ownerDueIdx: index("monthly_report_owner_due_idx").on(table.ownerId, table.dueAt),
}));
export const monthlyInspectionItems = mysqlTable("monthly_inspection_items", {
  id: int("id").autoincrement().primaryKey(),
  reportId: int("reportId").notNull(),
  catalogId: int("catalogId").notNull(),
  numberSnapshot: varchar("numberSnapshot", { length: 50 }).notNull(),
  descriptionSnapshot: text("descriptionSnapshot").notNull(),
  sectionNameSnapshot: varchar("sectionNameSnapshot", { length: 500 }).notNull(),
  orderIndexSnapshot: int("orderIndexSnapshot").default(0).notNull(),
  status: mysqlEnum("status", ["C", "NC", "NA", "pendente"]).default("pendente").notNull(),
  comment: text("comment"),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => ({
  reportCatalogUnique: uniqueIndex("monthly_item_report_catalog_uq").on(table.reportId, table.catalogId),
}));
export const monthlyInspectionEvidence = mysqlTable("monthly_inspection_evidence", {
  id: int("id").autoincrement().primaryKey(),
  itemId: int("itemId").notNull(),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  fileSize: int("fileSize"),
  caption: text("caption"),
  sourceEvidenceId: int("sourceEvidenceId"),
  sourceFileId: int("sourceFileId"),
  sourceSubmissionId: int("sourceSubmissionId"),
  sourceResponseId: int("sourceResponseId"),
  sourceMeasureId: int("sourceMeasureId"),
  sourceStatus: varchar("sourceStatus", { length: 30 }),
  sourceWeekYear: int("sourceWeekYear"),
  sourceWeekNumber: int("sourceWeekNumber"),
  createdBy: int("createdBy").notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
}, table => ({
  itemSourceUnique: uniqueIndex("monthly_evidence_item_source_uq").on(table.itemId, table.sourceEvidenceId),
  itemFileSourceUnique: uniqueIndex("monthly_evidence_item_file_source_uq").on(table.itemId, table.sourceFileId),
  fileKeyIdx: index("monthly_evidence_file_key_idx").on(table.fileKey),
}));
export const monthlyInspectionRevisions = mysqlTable("monthly_inspection_revisions", {
  id: int("id").autoincrement().primaryKey(),
  reportId: int("reportId").notNull(),
  revision: int("revision").notNull(),
  snapshotJson: mediumtext("snapshotJson").notNull(),
  finalizedBy: int("finalizedBy").notNull(),
  finalizedAt: bigint("finalizedAt", { mode: "number" }).notNull(),
}, table => ({
  reportRevisionUnique: uniqueIndex("monthly_revision_report_revision_uq").on(table.reportId, table.revision),
}));
export type MonthlyInspectionCatalog = typeof monthlyInspectionCatalog.$inferSelect;
export type MonthlyInspectionReport = typeof monthlyInspectionReports.$inferSelect;
export type MonthlyInspectionItem = typeof monthlyInspectionItems.$inferSelect;
export type MonthlyInspectionEvidence = typeof monthlyInspectionEvidence.$inferSelect;
export type MonthlyInspectionRevision = typeof monthlyInspectionRevisions.$inferSelect;

/** Technical applicability matrix, never the corporate ISO assessment system. */
export const projectStandardsMatrices = mysqlTable("project_standards_matrices", {
  projectId: int("projectId").primaryKey(),
  configJson: mediumtext("configJson").notNull(),
  cellsJson: mediumtext("cellsJson").notNull(),
  revision: int("revision").notNull().default(1),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
});

/** EE-authored ESC/ESQ and IAQ site reports; independent of the LEED scorecard. */
export const leedSiteReports = mysqlTable("leed_site_reports", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  companyId: int("companyId").notNull(),
  type: mysqlEnum("type", ["esq", "iaq"]).notNull(),
  cadence: mysqlEnum("cadence", ["fortnightly", "monthly"]).notNull(),
  periodStart: bigint("periodStart", { mode: "number" }).notNull(),
  periodEnd: bigint("periodEnd", { mode: "number" }).notNull(),
  reportNumber: int("reportNumber").notNull(),
  status: mysqlEnum("status", ["draft", "finalized"]).default("draft").notNull(),
  revision: int("revision").default(1).notNull(),
  contentJson: longtext("contentJson").notNull(),
  copiedFromId: int("copiedFromId"),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy").notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
  finalizedAt: bigint("finalizedAt", { mode: "number" }),
}, table => ({
  projectCompanyPeriodIdx: index("leed_site_reports_scope_period_idx").on(table.projectId, table.companyId, table.periodStart),
  scopeNumberUnique: uniqueIndex("leed_site_reports_scope_number_uq").on(table.projectId, table.companyId, table.type, table.reportNumber),
}));
export const leedSiteReportPhotos = mysqlTable("leed_site_report_photos", {
  id: int("id").autoincrement().primaryKey(),
  reportId: int("reportId").notNull(),
  itemNumber: int("itemNumber").notNull(),
  sourceKind: mysqlEnum("sourceKind", ["image", "file", "own"]).notNull(),
  sourceId: int("sourceId"),
  fileKey: varchar("fileKey", { length: 500 }).notNull(),
  url: text("url").notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mimeType: varchar("mimeType", { length: 100 }).notNull(),
  caption: text("caption"),
  location: varchar("location", { length: 1000 }),
  takenAt: bigint("takenAt", { mode: "number" }),
  weekYear: int("weekYear"),
  weekNumber: int("weekNumber"),
  measureNumber: varchar("measureNumber", { length: 50 }),
  submissionId: int("submissionId"),
  createdBy: int("createdBy").notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
}, table => ({
  reportItemIdx: index("leed_site_photos_report_item_idx").on(table.reportId, table.itemNumber),
  reportItemSourceUnique: uniqueIndex("leed_site_photos_item_source_uq").on(table.reportId, table.itemNumber, table.sourceKind, table.sourceId),
  fileKeyIdx: index("leed_site_photos_key_idx").on(table.fileKey),
}));
export const leedSiteReportSettings = mysqlTable("leed_site_report_settings", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  companyId: int("companyId").notNull(),
  type: mysqlEnum("type", ["esq", "iaq"]).notNull(),
  cadence: mysqlEnum("cadence", ["fortnightly", "monthly"]).notNull(),
  startAt: bigint("startAt", { mode: "number" }),
  dueAt: bigint("dueAt", { mode: "number" }),
  responsibleId: int("responsibleId"),
  mappingJson: text("mappingJson"),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => ({
  scopeUnique: uniqueIndex("leed_site_settings_scope_uq").on(table.projectId, table.companyId, table.type),
  responsibleDueIdx: index("leed_site_settings_responsible_due_idx").on(table.responsibleId, table.dueAt),
}));
export type LeedSiteReport = typeof leedSiteReports.$inferSelect;
export type LeedSiteReportPhoto = typeof leedSiteReportPhotos.$inferSelect;
export type LeedSiteReportSetting = typeof leedSiteReportSettings.$inferSelect;


/** Corporate GAMMA snapshots. UTC times are Unix milliseconds, not client-local dates. */
export const gammaEditions = mysqlTable("gamma_workbook_editions", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  documentJson: mediumtext("documentJson").notNull(),
  revision: int("revision").notNull().default(0),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
  updatedBy: int("updatedBy").notNull(),
  // Original WIP parameters are not an approved/applied programme decision.
  appliedAt: bigint("appliedAt", { mode: "number" }),
});
export type GammaEdition = typeof gammaEditions.$inferSelect;
export type InsertGammaEdition = typeof gammaEditions.$inferInsert;

/** Private, single-year SIN01 certification state. Evidence bytes live in storage. */
export const sin01CertificationWorkspaces = mysqlTable("sin01_certification_workspaces", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  year: int("year").notNull(),
  stateJson: mediumtext("stateJson").notNull(),
  revision: int("revision").notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  createdBy: int("createdBy").notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
  updatedBy: int("updatedBy").notNull(),
  updatedByName: varchar("updatedByName", { length: 255 }).notNull(),
}, table => ({
  scopeUnique: uniqueIndex("sin01_certification_workspace_project_year_uq").on(table.projectId, table.year),
}));
export type Sin01CertificationWorkspaceRow = typeof sin01CertificationWorkspaces.$inferSelect;

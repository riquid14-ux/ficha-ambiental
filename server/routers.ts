import { PROJECT_MODULE_IDS, DEFAULT_PROJECT_MODULES, OPERATION_PROJECT_MODULES, getEnabledProjectModules, isOperationProject, pmModuleForProjectModule, canReadProjectModule, type ProjectModule } from "../shared/project-modules";
import { createAccessRequestRouter } from "./access-request-router";
import { validAccessInvitationToken } from "./access-invitation-token";
import { applyApprovedAccessInvitation } from "./access-request-service";
import { accessDecisionLabel } from "../shared/access-request";
import { readLeedMaterialMetadata } from "../shared/leed-material-record";
import type { LeedBuildingArea } from "../shared/leed-material-library";
import { attachConfirmedElementRequirements } from "../shared/leed-element-requirements";
import { createLeedElementRequirementsProcedures } from "./leed-element-requirements-router";
import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { createMfaPendingToken, getMfaPendingCookieOptions, MFA_PENDING_COOKIE, verifyMfaPendingRequest } from "./_core/mfa";
import { assertAuthenticationAttemptAllowed, clearAuthenticationFailures, recordAuthenticationFailure } from "./auth-rate-limit";
import { createLocalSessionToken } from "./auth/session";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, partnerAllowedProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { toSafeUser } from "./user-projection";
import { parseWasteEgarPdf } from "./waste-egar-parser";
import { wasteEgarPrefill } from "../shared/waste-egar";
import { wasteTreatmentInputSchema, buildWasteTreatmentStored } from "../shared/waste-treatment";
import { createWasteTreatmentProcedures } from "./waste-treatment-router";
import { assertCurrentProcurementLinks } from "./leed-procurement-policy";
import { assertGenericSettingAllowed, isDedicatedStandardsSetting } from "./standards-settings-policy";
import { canReadAppSetting, isAdministrativeAppSetting, isSecretAppSetting } from "./app-settings-policy";
import { getApprovedAiConfig } from "./ai-gateway";
import { assertWeeklyEvidenceEditable, assertWeeklyEvidenceRemovalAvailable } from "./evidence-policy";
import { insertWeeklyEvidenceFileSafely } from "./weekly-evidence-data";
import { and, sql, eq } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import { storageGet, storageGetSignedUrl, storagePut } from "./storage";
import bcrypt from "bcryptjs";
import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";
import { sendFichaSubmittedNotification, sendFichaReviewedNotification, sendInvitationEmail } from "./email";
import { sanitizeFile } from "./file-sanitizer";
import { canReadDocumentLibrary } from "./document-library";
import { checkReadiness } from "./health";
import ExcelJS from "exceljs";
import { DCAPE_PHASES, baseDcapeNumber, getDcapePhaseForItem, isDcapeElement, isDcapeMeasure, isLegacySupportingItem } from "@shared/phases";
import { addCivilMonths, reportingOccurrencesForYear } from "@shared/reporting-calendar";
import { getLeedTaskTemplates } from "@shared/leed-planning";
import { createLeedMaterialInputSchema, updateLeedMaterialInputSchema } from "@shared/leed-material-record";
import { materialAnalysisContext } from "@shared/leed-as-built";
import { buildLeedProcurementCreate, assertLeedMaterialUploadContext, analyseLeedMaterialPdf, assertLeedMaterialConformEvidence, assertLeedMaterialReviewSnapshot, buildLeedMaterialUpdate, currentLeedRequirements, extractLeedPdf, LEED_PDF_LIMITS, readLeedStoredPdf, withLeedAnalysisGuard } from "./leed-material-analysis";
import { createStandardsRouter } from "./standards-router";
import { createStandardsRegisterRouter } from "./standards-register-router";
import { createProjectStandardsRouter } from "./project-standards-router";
import { createLeedSiteReportsRouter } from "./leed-site-reports-router";
import { standardsTrainingRouter } from "./standards-training-router";
import { rdcdMonthInput, rdcdSourceInput, rdcdMonthlyPresentationInput, validateRdcdMonthPeriod, validateRdcdMonthlySources, readRdcdMonthlySources } from "./rdcd-monthly-source";
import { createMonthlyInspectionRouter } from "./monthly-inspection-router";
import { createReportingControlRouter } from "./reporting-control-router";
import { createKpiForecastRouter } from "./kpi-forecast-router";
import { createDashboardIntelligenceRouter } from "./dashboard-intelligence-router";
import { createGammaRouter } from "./gamma-router";
import { createSin01CertificationsRouter } from "./sin01-certifications-router";
import { createPageStudioRouter } from "./page-studio-router";
import { getVisibleNavigationPaths } from "../shared/project-navigation";
import { createGhgRouter } from "./ghg-router";
// Security: Allowed MIME types for file uploads
const ALLOWED_FILE_TYPES = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml",
  "application/pdf",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain", "text/csv",
]);
const MAX_FILE_SIZE_B64 = 15 * 1024 * 1024; // ~10MB file = ~13.3MB base64

// Security: Log file upload for audit trail
async function logFileUpload(userId: number, filename: string, mimeType: string, safe: boolean, threats: string[], context: string) {
  try {
    const database = await db.getDb();
    if (!database) return;
    await database.insert(schema.auditLog).values({
      userId,
      action: safe ? "file_upload" : "file_upload_blocked",
      entity: "file",
      newValue: JSON.stringify({
        filename,
        mimeType,
        context,
        safe,
        threats: threats.length > 0 ? threats : undefined,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (e) {
    console.error("[Audit] Failed to log file upload:", e);
  }
}

// Helper: check if user has elevated permissions (admin or dono_obra)
function isAdminOrDono(role: string) {
  return role === "admin" || role === "dono_obra";
}
export function isProjectWithinUserScope(input: { role: string; projectId: number; projectCode?: string | null; userProjectIds: Iterable<number>; companyProjectIds?: Iterable<number> }) {
  if (isAdminOrDono(input.role)) return true;
  if (input.role === "op" && input.projectCode !== "SIN01") return false;
  const direct = new Set(input.userProjectIds);
  if (direct.has(input.projectId)) return true;
  if (input.role === "pm") return false;
  return new Set(input.companyProjectIds ?? []).has(input.projectId);
}
export function isModuleManagedCalendarEvent(sourceType?: string | null) {
  return sourceType === "monitoring_plan" || sourceType === "monitoring_plan_apa" || sourceType === "apa_reporting_cycle" || sourceType === "kpi_forecast_event";
}
function parseJsonSafely<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const leedExternalUrl = z.string().trim().url().refine((value) => new URL(value).protocol === "https:", "A referência deve usar HTTPS.");

const rdcdChapterActionInput = z.object({
  action: z.string().trim().max(1_000),
  owner: z.string().trim().max(300),
  dueDate: z.string().trim().max(80),
  status: z.string().trim().max(120),
});

const rdcdChapterFigureInput = z.object({
  id: z.string().trim().min(6).max(100),
  url: z
    .string()
    .trim()
    .regex(
      /^\/manus-storage\/rdcd-assets\/\d+\/[A-Za-z0-9._-]+$/,
      "Referência de figura inválida."
    ),
  type: z.enum(["png", "jpg"]),
  kind: z.enum(["image", "chart"]),
  caption: z.string().trim().max(1_000),
});

const rdcdChapterTableInput = z.object({
  id: z.string().trim().min(6).max(100),
  title: z.string().trim().max(300),
  columns: z.array(z.string().trim().max(160)).min(1).max(6),
  rows: z.array(z.array(z.string().trim().max(1_000)).min(1).max(6)).max(20),
});

const rdcdChapterBlockInput = z.object({
  summary: z.string().trim().max(12_000).optional(),
  keyPoints: z.array(z.string().trim().max(1_500)).max(20).optional(),
  sourceReferences: z.array(z.string().trim().max(500)).max(30).optional(),
  actions: z.array(rdcdChapterActionInput).max(20).optional(),
  figures: z.array(rdcdChapterFigureInput).max(12).optional(),
  tables: z.array(rdcdChapterTableInput).max(8).optional(),
});

const rdcdContentInput = z.object({
  introduction: z.string().trim().max(12_000).optional(),
  projectStatus: z.string().trim().max(12_000).optional(),
  correctiveActions: z.string().trim().max(12_000).optional(),
  openIssues: z.string().trim().max(12_000).optional(),
  worksProgramme: z.string().trim().max(12_000).optional(),
  publicContacts: z.string().trim().max(12_000).optional(),
  conclusions: z.string().trim().max(12_000).optional(),
  monthlyPresentation: rdcdMonthlyPresentationInput.optional(),
  chapterBlocks: z.object({
    introduction: rdcdChapterBlockInput.optional(),
    projectStatus: rdcdChapterBlockInput.optional(),
    correctiveActions: rdcdChapterBlockInput.optional(),
    openIssues: rdcdChapterBlockInput.optional(),
    worksProgramme: rdcdChapterBlockInput.optional(),
    publicContacts: rdcdChapterBlockInput.optional(),
    conclusions: rdcdChapterBlockInput.optional(),
  }).optional(),
  reportLogos: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    url: z.string().trim().min(1).max(1_000),
    type: z.enum(["png", "jpg"]),
    width: z.number().int().min(40).max(240),
    height: z.number().int().min(24).max(120),
  })).max(4).optional(),
});

export function shouldArchiveWasteEgar(egarId?: string | null) {
  return !egarId?.startsWith("QA-TEMP-");
}

export async function archiveWasteEgarIfRequired(egarId: string | null | undefined, archive: () => Promise<void>) {
  if (!shouldArchiveWasteEgar(egarId)) return false;
  await archive();
  return true;
}

type ImportedLeedCredit = Omit<typeof schema.leedCredits.$inferInsert, "certificationId">;

/** CSV parser pequeno, sem dependências, que respeita aspas e quebras de linha dentro das células. */
function parseCsvRows(value: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (quoted) {
      if (character === '"' && value[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === ",") { row.push(cell.trim()); cell = ""; }
    else if (character === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (character !== "\r") cell += character;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell.trim()); rows.push(row); }
  if (quoted) throw new TRPCError({ code: "BAD_REQUEST", message: "O CSV tem aspas não fechadas." });
  return rows;
}

function normaliseLeedCategory(value: string): string | null {
  const clean = value.toUpperCase().replace(/\s+/g, " ").trim();
  const categories: Record<string, string> = {
    "INTEGRATIVE PROCESS": "Integrative Process",
    "LOCATIION AND TRANSPORTATION": "Location and Transportation",
    "LOCATION AND TRANSPORTATION": "Location and Transportation",
    "SUSTAINABLE SITES": "Sustainable Sites",
    "WATER EFFICIENCY": "Water Efficiency",
    "ENERGY AND ATMOSPHERE": "Energy and Atmosphere",
    "MATERIALS AND RESOURCES": "Materials and Resources",
    "INDOOR ENVIRONMENTAL QUALITY": "Indoor Environmental Quality",
    "INNOVATION": "Innovation",
    "REGIONAL PRIORITY": "Regional Priority",
  };
  return categories[clean] || null;
}

function numericLeedPoints(value?: string | null) {
  const match = String(value || "").replace(",", ".").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

export function parseLeedScorecardCsv(csvText: string): { leedSystem: string; credits: ImportedLeedCredit[]; summary: Record<string, unknown> } {
  const rows = parseCsvRows(csvText);
  const headerIndex = rows.findIndex(row => row.some(cell => /CREDIT AND\/OR PREREQUISITE/i.test(cell)));
  if (headerIndex === -1) throw new TRPCError({ code: "BAD_REQUEST", message: "Não foi encontrado o cabeçalho 'CREDIT AND/OR PREREQUISITE' no CSV." });
  let category = "Project Information";
  const credits: ImportedLeedCredit[] = [];
  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    const detectedCategory = normaliseLeedCategory(row[0] || "");
    if (detectedCategory) { category = detectedCategory; continue; }
    const sourceKind = (row[0] || "").trim();
    if (!row[1]?.trim() || !["Credit", "Pre-Req", "Prerequisite", "PI"].includes(sourceKind)) continue;
    const creditType = sourceKind === "PI" ? "project_information" : /^Pre/i.test(sourceKind) ? "prerequisite" : "credit";
    const availableLabel = (row[6] || "").trim();
    const platinumScenario = (row[9] || "").trim();
    credits.push({
      sourceRow: index + 1,
      category,
      creditType,
      title: row[1].trim().slice(0, 500),
      stage: row[2]?.trim().slice(0, 100) || null,
      creditManager: row[3]?.trim().slice(0, 255) || null,
      responsibleParty: row[4]?.trim().slice(0, 255) || null,
      aim: row[5]?.trim() || null,
      availablePoints: /^mandatory$/i.test(availableLabel) ? 0 : numericLeedPoints(availableLabel),
      availablePointsLabel: availableLabel.slice(0, 80) || null,
      baseScenarioPoints: row[7]?.trim().slice(0, 30) || null,
      goldScenarioPoints: row[8]?.trim().slice(0, 30) || null,
      platinumScenarioPoints: platinumScenario.slice(0, 30) || null,
      requirements: row[10]?.trim() || null,
      deliveryStatus: row[11]?.trim().slice(0, 80) || null,
      strategy: row[12]?.trim() || null,
      itemCode: row[13]?.trim().slice(0, 100) || null,
      deliverables: row[14]?.trim() || null,
      sourceEvidenceUrl: row[15]?.trim() && row[15].trim() !== "_" ? row[15].trim() : null,
      evidenceStatus: row[16]?.trim().slice(0, 120) || null,
      deliveryDate: row[17]?.trim().slice(0, 120) || null,
      deliveryResponsible: row[18]?.trim().slice(0, 255) || null,
      projectComments: row.slice(19).filter(Boolean).join(" ").trim() || null,
      selectedForTarget: numericLeedPoints(platinumScenario) > 0,
      technicalStatus: row[15]?.trim() && row[15].trim() !== "_" ? "evidence_pending" : "not_assessed",
    });
  }
  const deliveryStatuses = credits.reduce<Record<string, number>>((summary, credit) => {
    const key = String(credit.deliveryStatus || "UNSET").toUpperCase();
    summary[key] = (summary[key] || 0) + 1;
    return summary;
  }, {});
  const categories = credits.reduce<Record<string, { items: number; availablePoints: number; platinumPoints: number }>>((summary, credit) => {
    const record = summary[credit.category] || { items: 0, availablePoints: 0, platinumPoints: 0 };
    record.items += 1;
    record.availablePoints += credit.availablePoints || 0;
    record.platinumPoints += numericLeedPoints(credit.platinumScenarioPoints);
    summary[credit.category] = record;
    return summary;
  }, {});
  return {
    leedSystem: "LEED v4 BD+C: Data Centers",
    credits,
    summary: {
      importedAt: new Date().toISOString(),
      totalItems: credits.length,
      projectInformation: credits.filter(credit => credit.creditType === "project_information").length,
      prerequisites: credits.filter(credit => credit.creditType === "prerequisite").length,
      credits: credits.filter(credit => credit.creditType === "credit").length,
      availablePoints: credits.reduce((total, credit) => total + (credit.availablePoints || 0), 0),
      platinumScenarioPoints: credits.reduce((total, credit) => total + numericLeedPoints(credit.platinumScenarioPoints), 0),
      deliveryStatuses,
      categories,
    },
  };
}

export function isWithinWasteEgarDeletionWindow(createdAt: string | Date | number, now = Date.now()) {
  const createdAtMs = new Date(createdAt).getTime();
  return Number.isFinite(createdAtMs) && now - createdAtMs <= 48 * 60 * 60 * 1000;
}

function assertAdminOnly(user: { role: string }) {
  if (user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem gerir empresas, utilizadores, funções e convites." });
}

function canPrepareLeed(role: string) {
  return isAdminOrDono(role) || role === "pm" || role === "lap";
}

export const operationalIncidentInput = z.object({
  title: z.string().trim().min(3, "Indique um título com pelo menos 3 caracteres.").max(255),
  severity: z.enum(["low", "medium", "high", "critical"]),
  status: z.enum(["open", "investigating", "monitoring", "resolved"]),
  affectedServices: z.string().trim().min(2, "Indique pelo menos um serviço afetado.").max(500),
  impactSummary: z.string().trim().max(5_000).optional(),
  recoverySteps: z.string().trim().max(8_000).optional(),
  followUpActions: z.string().trim().max(5_000).optional(),
  occurredAt: z.number().int().positive().max(Date.UTC(2100, 0, 1)),
});

async function assertProjectAccess(user: any, projectId: number) {
  const project = await db.getProjectById(projectId);
  if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projecto não encontrado." });
  if (project.active === 0 && !isAdminOrDono(user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Projeto desativado." });
  if (isAdminOrDono(user.role)) return withEffectiveProjectModules(project);

  const userProjects = await db.getUserProjects(user.id);
  if (user.role === "pm" && !userProjects.some((item: any) => item.projectId === projectId)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Este projecto não está atribuído ao PM." });
  }
  const companyProjects = user.companyId ? await db.getProjectsForCompany(user.companyId) : [];
  if (!isProjectWithinUserScope({ role: user.role, projectId, projectCode: project.code, userProjectIds: userProjects.map((item: any) => item.projectId), companyProjectIds: companyProjects.map((item: any) => item.projectId) })) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
  }
  return withEffectiveProjectModules(project);
}

const projectAdminProcedure = adminProcedure.use(({ ctx, next }) => { assertAdminOnly(ctx.user); return next({ ctx }); });
type PmAccessModule = ProjectModule | "planos";
const DEFAULT_PM_ACCESS_MODULES: PmAccessModule[] = ["dashboard", "planos", "calendar", "timeline", "ficha", "residuos", "kpi", "operacao", "documentacao"];

function withEffectiveProjectModules(project: any) {
  const modules = getEnabledProjectModules(project);
  return { ...project, enabledModules: JSON.stringify(modules) };
}

async function assertProjectModuleAccess(user: any, projectId: number, module: ProjectModule) {
  const project = await assertProjectAccess(user, projectId);
  if (!canReadProjectModule(user.role, module)) throw new TRPCError({ code: "FORBIDDEN", message: "O seu papel não tem acesso a este módulo." });
  if (!getEnabledProjectModules(project).includes(module)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
  }
  await assertPmModuleAccess(user, projectId, pmModuleForProjectModule(module));
  return project;
}

function parsePmAccessModules(value: unknown): PmAccessModule[] {
  if (value === null || value === undefined || value === "") return DEFAULT_PM_ACCESS_MODULES;
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.every(module => typeof module === "string" && DEFAULT_PM_ACCESS_MODULES.includes(module as PmAccessModule))) return parsed as PmAccessModule[];
  } catch { /* A malformed saved ACL never grants full access. */ }
  return [];
}

async function assertPmModuleAccess(user: any, projectId: number, module: PmAccessModule) {
  if (user.role !== "pm") return;
  const assignment = (await db.getUserProjects(user.id)).find((item: any) => item.projectId === projectId);
  if (!assignment || !parsePmAccessModules(assignment.accessModules).includes(module)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Este módulo não está autorizado para o PM no projecto seleccionado." });
  }
}

async function assertProjectFeatureAccess(user: any, projectId: number, module: PmAccessModule) {
  if (module === "planos") throw new TRPCError({ code: "FORBIDDEN", message: "Planos disponíveis apenas no âmbito global." });
  return assertProjectModuleAccess(user, projectId, module);
}

async function assertSubmissionReadAccess(user: any, submission: { projectId: number | null; companyId: number }) {
  if (!submission.projectId) {
    if (!isAdminOrDono(user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "A ficha não tem projecto associado." });
    return;
  }
  await assertProjectModuleAccess(user, submission.projectId, "ficha");
  if (isAdminOrDono(user.role) || ["raa", "observador", "pm"].includes(user.role)) return;
  if (submission.companyId !== user.companyId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso à ficha desta entidade." });
  }
}

async function getScopedMatrixData(user: any, projectId: number, year?: number) {
  await assertProjectModuleAccess(user, projectId, "ficha");
  const data = await db.getMatrixData(projectId, year);
  if (isAdminOrDono(user.role) || ["raa", "observador", "pm"].includes(user.role)) return data;
  const submissions = data.submissions.filter(row => !!user.companyId && row.companyId === user.companyId);
  return { ...data, submissions, companies: data.companies.filter(row => !!user.companyId && row.id === user.companyId), weeks: Array.from(new Set(submissions.map(row => row.weekKey))).sort() };
}

async function assertSubmissionReviewAccess(user: any, submission: { projectId: number | null; companyId: number }) {
  await assertSubmissionReadAccess(user, submission);
  if (!canReview(user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para rever esta ficha." });
}

async function assertMeasureBelongsToSubmission(
  submission: { projectId: number | null },
  measureId: number,
) {
  if (!submission.projectId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "A ficha não tem projecto associado." });
  }
  const measure = await db.getMeasureById(measureId, submission.projectId, "weekly");
  if (!measure) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "A medida não pertence ao projecto desta ficha.",
    });
  }
  return measure;
}

/**
 * A entidade executante vê e preenche apenas as linhas que lhe pertencem no
 * Word semanal. Este controlo é repetido no servidor: esconder linhas na UI
 * nunca é uma autorização. Admin e DO podem completar uma ficha em nome de
 * uma entidade; RAA mantém-se exclusivamente no circuito de revisão.
 */
function canWriteWeeklyMeasure(user: any, measure: { responsible: string }) {
  if (isAdminOrDono(user.role)) return true;
  const responsible = String(measure.responsible || "").toUpperCase();
  if (user.role === "rap") return responsible.includes("RAP");
  if (user.role === "ee") return responsible.includes("EE");
  return false;
}

async function assertWeeklyMeasureWriteAccess(
  user: any,
  submission: { projectId: number | null },
  measureId: number,
) {
  const measure = await assertMeasureBelongsToSubmission(submission, measureId);
  if (!canWriteWeeklyMeasure(user, measure)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Esta medida não está atribuída ao papel da sua entidade na ficha semanal.",
    });
  }
  return measure;
}

async function getAccessibleProjectIds(user: any) {
  if (isAdminOrDono(user.role)) {
    return (await db.getAllProjects()).map(project => project.id);
  }
  const userProjects = await db.getUserProjects(user.id);
  if (user.role === "pm") return userProjects.map((item: any) => item.projectId);
  const companyProjects = user.companyId ? await db.getProjectsForCompany(user.companyId) : [];
  const userProjectIds = new Set(userProjects.map((item: any) => item.projectId));
  const companyProjectIds = new Set(companyProjects.map((item: any) => item.projectId));
  const projects = await db.getAllProjects();
  return projects.filter(project => isProjectWithinUserScope({ role: user.role, projectId: project.id, projectCode: project.code, userProjectIds, companyProjectIds })).map(project => project.id);
}

async function getAccessibleModuleProjectIds(user: any, module: ProjectModule) {
  if (!canReadProjectModule(user.role, module)) return [];
  const ids = await getAccessibleProjectIds(user);
  const permitted: number[] = [];
  for (const projectId of ids) {
    try { await assertProjectModuleAccess(user, projectId, module); permitted.push(projectId); }
    catch (error) { if (!(error instanceof TRPCError) || !["FORBIDDEN", "NOT_FOUND"].includes(error.code)) throw error; }
  }
  return permitted;
}

type PartnerModule = "kpi" | "waste";

async function getActivePartnerProfile(user: any, module?: PartnerModule) {
  if (user.role !== "ee_partner") return null;
  const profile = await db.getPartnerAccessProfile(user.id);
  if (!profile?.active) {
    throw new TRPCError({ code: "FORBIDDEN", message: "O acesso deste parceiro não está activo." });
  }
  if (module === "kpi" && !profile.allowKpi) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso ao módulo KPI." });
  }
  if (module === "waste" && !profile.allowWaste) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso ao módulo Resíduos." });
  }
  return profile;
}

async function assertPartnerProjectModuleAccess(user: any, projectId: number, module: PartnerModule) {
  if (user.role !== "ee_partner") {
    await assertProjectModuleAccess(user, projectId, module === "waste" ? "residuos" : "kpi");
    return null;
  }
  const profile = await getActivePartnerProfile(user, module);
  const allowedProjectIds = await db.getPartnerAllowedProjectIds(user.id, profile!.parentCompanyId);
  if (!allowedProjectIds.includes(projectId)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Este projecto não pertence ao âmbito autorizado da EE principal." });
  }
  const project = await db.getProjectById(projectId);
  if (!project || project.active === 0 || !getEnabledProjectModules(project).includes(module === "waste" ? "residuos" : "kpi")) throw new TRPCError({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
  return profile;
}

function canUpdatePlanProgress(user: any, assignment: any) {
  return isAdminOrDono(user.role) || user.role === "raa" || assignment.ownerId === user.id;
}

function getUserDisplayName(user: any) {
  return user.fullName || user.name || user.email || `Utilizador ${user.id}`;
}

const INFRASTRUCTURE_POINT_STATUSES = ["operacional", "planeamento", "manutencao", "a_validar"] as const;
const INFRASTRUCTURE_SYSTEM_TYPES = ["energia", "hall_ti", "arrefecimento", "agua_mar", "pessoa", "infraestrutura", "futuro"] as const;
export const DEFAULT_INFRASTRUCTURE_FUTURE_AREA = [{ xPercent: 0, yPercent: 76 }, { xPercent: 64, yPercent: 51 }, { xPercent: 70, yPercent: 62 }, { xPercent: 82, yPercent: 76 }, { xPercent: 70, yPercent: 100 }, { xPercent: 0, yPercent: 100 }] as const;

export const INFRASTRUCTURE_REFERENCE_POINTS = [
  { title: "Ponto de infraestrutura 01", subtitle: "A identificar", systemType: "agua_mar", status: "a_validar", xPercent: 41, yPercent: 37, description: "Marcador amarelo de referência. Configure o título, dados, gráfico, documentos e nota técnica na Administração.", metricCodes: [], chartMetricCode: null, technicalNote: "Posição inicial baseada na marcação aprovada; confirme a infraestrutura em campo.", isFuture: false, sortOrder: 10 },
  { title: "Ponto de infraestrutura 02", subtitle: "A identificar", systemType: "agua_mar", status: "a_validar", xPercent: 46, yPercent: 30, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Posição inicial baseada na marcação aprovada; pode ser reposicionada.", isFuture: false, sortOrder: 20 },
  { title: "Ponto de infraestrutura 03", subtitle: "A identificar", systemType: "agua_mar", status: "a_validar", xPercent: 50, yPercent: 41, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Posição inicial baseada na marcação aprovada; pode ser reposicionada.", isFuture: false, sortOrder: 30 },
  { title: "Ponto de infraestrutura 04", subtitle: "A identificar", systemType: "energia", status: "a_validar", xPercent: 69, yPercent: 55, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 40 },
  { title: "Ponto de infraestrutura 05", subtitle: "A identificar", systemType: "arrefecimento", status: "a_validar", xPercent: 72, yPercent: 51, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 50 },
  { title: "Ponto de infraestrutura 06", subtitle: "A identificar", systemType: "pessoa", status: "a_validar", xPercent: 72, yPercent: 55, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 60 },
  { title: "Ponto de infraestrutura 07", subtitle: "A identificar", systemType: "arrefecimento", status: "a_validar", xPercent: 75, yPercent: 54, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 70 },
  { title: "Ponto de infraestrutura 08", subtitle: "A identificar", systemType: "agua_mar", status: "a_validar", xPercent: 78, yPercent: 55, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 80 },
  { title: "Ponto de infraestrutura 09", subtitle: "A identificar", systemType: "pessoa", status: "a_validar", xPercent: 80, yPercent: 55, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 90 },
  { title: "Ponto de infraestrutura 10", subtitle: "A identificar", systemType: "hall_ti", status: "a_validar", xPercent: 80, yPercent: 60, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 100 },
  { title: "Ponto de infraestrutura 11", subtitle: "A identificar", systemType: "arrefecimento", status: "a_validar", xPercent: 82, yPercent: 55, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 110 },
  { title: "Ponto de infraestrutura 12", subtitle: "A identificar", systemType: "hall_ti", status: "a_validar", xPercent: 87, yPercent: 56, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 120 },
  { title: "Ponto de infraestrutura 13", subtitle: "A identificar", systemType: "hall_ti", status: "a_validar", xPercent: 88, yPercent: 60, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Confirme a infraestrutura e associe métricas só depois de validação técnica.", isFuture: false, sortOrder: 130 },
  { title: "Ponto de infraestrutura 14", subtitle: "A identificar", systemType: "agua_mar", status: "a_validar", xPercent: 97, yPercent: 34, description: "Marcador amarelo de referência. Configure o conteúdo técnico aprovado para este local.", metricCodes: [], chartMetricCode: null, technicalNote: "Posição inicial baseada na marcação aprovada; pode ser reposicionada.", isFuture: false, sortOrder: 140 },
  { title: "Edifícios futuros", subtitle: "Planeamento", systemType: "futuro", status: "planeamento", xPercent: 15, yPercent: 75, description: "Área reservada para edifícios futuros. Não representa um alerta, risco ou não conformidade.", metricCodes: [], chartMetricCode: null, technicalNote: "Defina o âmbito, dados e documentação apenas quando existir informação aprovada.", isFuture: true, sortOrder: 150 },
] as const;

export function parseInfrastructurePoint(row: any) {
  let metricCodes: string[] = [];
  let technicalData: Array<{ label: string; value: string; unit: string }> = [];
  let invoiceTypes: string[] = [];
  let chartData: { label: string; series: Array<{ key: string; label: string }>; rows: Array<Record<string, string | number>> } | null = null;
  try {
    const parsed = JSON.parse(row.metricCodesJson || "[]");
    if (Array.isArray(parsed)) metricCodes = parsed.filter((item): item is string => typeof item === "string" && /^[a-z0-9_]{1,100}$/i.test(item)).slice(0, 10);
  } catch {
    // Um registo antigo ou corrompido não pode quebrar a visualização pública.
  }
  try {
    const parsed = JSON.parse(row.technicalDataJson || "[]");
    if (Array.isArray(parsed)) technicalData = parsed.filter((item): item is { label: string; value: string; unit: string } => typeof item?.label === "string" && typeof item?.value === "string" && typeof item?.unit === "string").map(item => ({ label: item.label.slice(0, 80), value: item.value.slice(0, 160), unit: item.unit.slice(0, 40) })).slice(0, 16);
  } catch { /* Mantém o cartão funcional se metadados antigos forem inválidos. */ }
  try {
    const parsed = JSON.parse(row.invoiceTypesJson || "[]");
    if (Array.isArray(parsed)) invoiceTypes = parsed.filter((item): item is string => ["electricidade", "agua_potavel", "agua_industrial", "hvo", "gasoleo", "outro"].includes(item)).slice(0, 6);
  } catch { /* Mantém o cartão funcional se a ligação financeira for inválida. */ }
  try {
    const parsed = JSON.parse(row.chartDataJson || "null");
    if (parsed && typeof parsed.label === "string" && Array.isArray(parsed.series) && Array.isArray(parsed.rows)) chartData = { label: parsed.label.slice(0, 100), series: parsed.series.filter((item: any) => typeof item?.key === "string" && typeof item?.label === "string").slice(0, 3).map((item: any) => ({ key: item.key.slice(0, 60), label: item.label.slice(0, 80) })), rows: parsed.rows.filter((item: any) => item && typeof item === "object").slice(0, 48) };
  } catch { /* Um gráfico inválido não pode impedir a leitura dos restantes dados. */ }
  const cardLayout = ["compact", "standard", "wide"].includes(row.cardLayout) ? row.cardLayout : "standard";
  const cardAccent = ["teal", "blue", "violet", "amber", "slate"].includes(row.cardAccent) ? row.cardAccent : "teal";
  const cardImageUrl = typeof row.cardImageUrl === "string" && /^https?:\/\//i.test(row.cardImageUrl) ? row.cardImageUrl.slice(0, 1000) : null;
  return { ...row, xPercent: Number(row.xPercent), yPercent: Number(row.yPercent), isFuture: Boolean(row.isFuture), metricCodes, technicalData, invoiceTypes, chartData, cardLayout, cardAccent, cardImageUrl };
}

export function parseInfrastructureFutureArea(value: unknown) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(parsed) || parsed.length < 3 || parsed.length > 8) return DEFAULT_INFRASTRUCTURE_FUTURE_AREA;
    const points = parsed.filter((item): item is { xPercent: number; yPercent: number } => Number.isInteger(item?.xPercent) && Number.isInteger(item?.yPercent) && item.xPercent >= 0 && item.xPercent <= 100 && item.yPercent >= 0 && item.yPercent <= 100);
    return points.length === parsed.length ? points : DEFAULT_INFRASTRUCTURE_FUTURE_AREA;
  } catch { return DEFAULT_INFRASTRUCTURE_FUTURE_AREA; }
}

const DEFAULT_INFRASTRUCTURE_MAP_LABELS = {
  futureArea: { xPercent: 12, yPercent: 86 },
  guidance: { xPercent: 50, yPercent: 12 },
};

export function parseInfrastructureMapLabels(value: unknown) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    const isCoordinate = (item: any) => Number.isInteger(item?.xPercent) && Number.isInteger(item?.yPercent) && item.xPercent >= 0 && item.xPercent <= 100 && item.yPercent >= 0 && item.yPercent <= 100;
    if (isCoordinate(parsed?.futureArea) && isCoordinate(parsed?.guidance)) return { futureArea: parsed.futureArea, guidance: parsed.guidance };
  } catch { /* Usa a posição de referência quando a configuração histórica é inválida. */ }
  return DEFAULT_INFRASTRUCTURE_MAP_LABELS;
}

const infrastructureTechnicalDatum = z.object({ label: z.string().trim().min(1).max(80), value: z.string().trim().min(1).max(160), unit: z.string().trim().max(40) });
const infrastructureInvoiceTypes = ["electricidade", "agua_potavel", "agua_industrial", "hvo", "gasoleo", "outro"] as const;
const infrastructureMapCoordinate = z.object({ xPercent: z.number().int().min(0).max(100), yPercent: z.number().int().min(0).max(100) });
const infrastructureCardLayouts = ["compact", "standard", "wide"] as const;
const infrastructureCardAccents = ["teal", "blue", "violet", "amber", "slate"] as const;

export function extractInfrastructureChart(workbook: ExcelJS.Workbook) {
  const sheet = workbook.worksheets.find(item => item.actualRowCount >= 2 && item.actualColumnCount >= 2);
  if (!sheet) throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel deve ter uma folha com cabeçalho e pelo menos uma linha de dados." });
  const asText = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
  const asNumber = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const raw = asText(value).replace(/[^0-9,.-]/g, "");
    const text = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const headers = sheet.getRow(1).values as unknown[];
  const labelColumn = headers.findIndex((value, index) => index > 0 && asText(value).length > 0);
  if (labelColumn < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel deve começar com uma coluna de rótulos." });
  const numericColumns = headers.map((value, index) => ({ index, label: asText(value) })).filter(item => item.index > labelColumn && item.label).slice(0, 3);
  if (!numericColumns.length) throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel deve incluir pelo menos uma coluna numérica depois do rótulo." });
  const rows: Array<Record<string, string | number>> = [];
  for (let rowIndex = 2; rowIndex <= Math.min(sheet.actualRowCount, 49); rowIndex += 1) {
    const row = sheet.getRow(rowIndex);
    const label = asText(row.getCell(labelColumn).value);
    if (!label) continue;
    const item: Record<string, string | number> = { label: label.slice(0, 80) };
    let hasValue = false;
    for (const column of numericColumns) {
      const value = asNumber(row.getCell(column.index).value);
      if (value !== null) { item[`series_${column.index}`] = value; hasValue = true; }
    }
    if (hasValue) rows.push(item);
  }
  if (!rows.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Não foram encontrados valores numéricos válidos no Excel." });
  return { label: asText(headers[labelColumn]).slice(0, 100), series: numericColumns.map(column => ({ key: `series_${column.index}`, label: column.label.slice(0, 80) })), rows };
}

const infrastructurePointInput = z.object({
  projectId: z.number().int().positive(),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(255).nullable().optional(),
  systemType: z.enum(INFRASTRUCTURE_SYSTEM_TYPES),
  status: z.enum(INFRASTRUCTURE_POINT_STATUSES),
  xPercent: z.number().int().min(0).max(100),
  yPercent: z.number().int().min(0).max(100),
  description: z.string().trim().max(5000).nullable().optional(),
  metricCodes: z.array(z.string().regex(/^[a-z0-9_]{1,100}$/i)).max(10),
  chartMetricCode: z.string().regex(/^[a-z0-9_]{1,100}$/i).nullable().optional(),
  documentTitle: z.string().trim().max(255).nullable().optional(),
  documentUrl: z.string().url().max(1000).nullable().optional(),
  technicalNote: z.string().trim().max(5000).nullable().optional(),
  technicalData: z.array(infrastructureTechnicalDatum).max(16).default([]),
  invoiceTypes: z.array(z.enum(infrastructureInvoiceTypes)).max(6).default([]),
  cardLayout: z.enum(infrastructureCardLayouts).default("standard"),
  cardAccent: z.enum(infrastructureCardAccents).default("teal"),
  cardImageUrl: z.string().url().max(1000).nullable().optional(),
  isFuture: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000),
});

const OPERATION_PROJECT_CODE = "SIN01";
const OPERATION_WRITE_ROLES = new Set(["admin", "dono_obra", "pm"]);

export async function assertOperationAccess(user: any, projectId: number, write = false) {
  const project = await assertProjectFeatureAccess(user, projectId, "operacao");
  if (!isOperationProject(project)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "A Operação está disponível apenas para o SIN01/NEST." });
  }
  if (write && !OPERATION_WRITE_ROLES.has(user.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para alterar dados de Operação." });
  }
  return project;
}

function parseOperationNumber(value: unknown): number | null {
  if (value && typeof value === "object" && "result" in value) return parseOperationNumber((value as { result: unknown }).result);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9,.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const normalized = cleaned.includes(",") && cleaned.includes(".")
    ? cleaned.replace(/,/g, "")
    : cleaned.replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function summarizeOperationQuality(readings: Array<{ dataQuality: string }>) {
  const total = readings.length;
  const valid = readings.filter(row => row.dataQuality === "valid").length;
  const warnings = readings.filter(row => row.dataQuality === "warning").length;
  const invalid = readings.filter(row => row.dataQuality === "invalid").length;
  return { total, valid, warnings, invalid, coveragePercent: total ? (valid / total) * 100 : null };
}

type OperationSettingsValues = Record<string, string | number | null | undefined>;
function operationSettingNumber(settings: OperationSettingsValues | null | undefined, key: string) {
  const value = settings?.[key];
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return null;
  const parsed = typeof value === "number" ? value : Number(String(value ?? ""));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function calculateOperationEnvironmentalMetrics(readings: Array<{ metricCode: string; value: number; dataQuality: string }>, settings: OperationSettingsValues | null | undefined) {
  const usable = readings.filter(reading => reading.dataQuality !== "invalid" && Number.isFinite(reading.value));
  const configurationMode = settings?.configurationMode === "illustrative" ? "illustrative" : "approved";
  const sum = (code: string) => usable.filter(reading => reading.metricCode === code).reduce((total, reading) => total + reading.value, 0);
  const latest = new Map<string, number>();
  for (const reading of usable) latest.set(reading.metricCode, reading.value);
  const electricityKwh = sum("site_energy_kwh_daily");
  const itEnergyKwh = sum("it_energy_kwh_daily");
  const electricityFactor = operationSettingNumber(settings, "electricityCarbonFactorKgKwh");
  const electricityCarbonKg = electricityFactor === null ? null : electricityKwh * electricityFactor;
  const cueKgKwh = electricityCarbonKg !== null && itEnergyKwh > 0 ? electricityCarbonKg / itEnergyKwh : null;
  const thresholdChecks = [
    { id: "pue", label: "PUE", value: latest.get("pue") ?? null, limit: operationSettingNumber(settings, "maxPue"), direction: "max" as const, unit: "rácio" },
    { id: "seawater_return_temp", label: "Temperatura de descarga", value: latest.get("seawater_return_temp_c") ?? null, limit: operationSettingNumber(settings, "maxSeawaterReturnTempC"), direction: "max" as const, unit: "°C" },
    { id: "seawater_flow_min", label: "Caudal mínimo de captação", value: latest.get("seawater_flow_lps") ?? null, limit: operationSettingNumber(settings, "minSeawaterFlowLps"), direction: "min" as const, unit: "L/s" },
    { id: "seawater_flow_max", label: "Caudal máximo de captação", value: latest.get("seawater_flow_lps") ?? null, limit: operationSettingNumber(settings, "maxSeawaterFlowLps"), direction: "max" as const, unit: "L/s" },
    { id: "seawater_delta_t", label: "ΔT água do mar", value: latest.get("seawater_delta_t_k") ?? null, limit: operationSettingNumber(settings, "maxSeawaterDeltaTK"), direction: "max" as const, unit: "K" },
  ].map(check => ({ ...check, status: check.limit === null ? "por_configurar" : check.value === null ? "sem_leitura" : configurationMode === "illustrative" ? "demonstracao" : (check.direction === "max" ? check.value <= check.limit : check.value >= check.limit) ? "conforme" : "desvio" }));
  return {
    electricityKwh,
    itEnergyKwh,
    electricityCarbonKg,
    cueKgKwh,
    configurationMode,
    carbonStatus: electricityFactor === null ? "factor_pendente" : configurationMode === "illustrative" ? "demonstracao" : itEnergyKwh > 0 ? "calculado" : "sem_energia_ti",
    thresholdChecks,
  };
}

/**
 * Estado da réplica operacional do NEST. Não representa um modelo CAD/3D:
 * traduz as leituras, limites e qualidade já registados numa vista de sistemas
 * explicável. Uma conclusão de operação só é emitida no modo aprovado; no modo
 * ilustrativo, os mesmos sinais permanecem visíveis mas são referências.
 */
export function buildOperationDigitalTwin(
  readings: Array<{ metricCode: string; value: number; measuredAt?: number; dataQuality: string }>,
  environmental: ReturnType<typeof calculateOperationEnvironmentalMetrics>,
  quality: { coveragePercent: number | null; valid: number; total: number },
) {
  const usable = readings.filter(reading => reading.dataQuality !== "invalid" && Number.isFinite(Number(reading.value)));
  const latest = new Map<string, { value: number; measuredAt: number | null }>();
  for (const reading of usable) latest.set(reading.metricCode, { value: Number(reading.value), measuredAt: Number.isFinite(reading.measuredAt) ? Number(reading.measuredAt) : null });
  const latestValue = (...codes: string[]) => codes.map(code => latest.get(code)).find(Boolean) || null;
  const check = (id: string) => environmental.thresholdChecks.find(item => item.id === id);
  const mode = environmental.configurationMode === "illustrative" ? "reference" : "approved";
  const statusForChecks = (checks: Array<{ status: string }>, hasReading: boolean) => {
    if (!hasReading) return "data_gap" as const;
    if (mode === "reference") return "reference" as const;
    if (checks.some(item => item.status === "desvio")) return "alert" as const;
    if (checks.some(item => item.status === "por_configurar" || item.status === "sem_leitura")) return "attention" as const;
    return "normal" as const;
  };
  const pue = latestValue("pue", "pue_15m");
  const itLoad = latestValue("it_power_avg_kw", "it_power_15m_kw");
  const seawaterFlow = latestValue("seawater_flow_lps", "seawater_flow_15m_lps");
  const seawaterReturn = latestValue("seawater_return_temp_c", "pcw_return_temp_c", "pcw_return_15m_c");
  const cop = latestValue("seawater_pumping_cop");
  const wue = latestValue("wue_calculated_daily", "wue_reportado", "wue_15m");
  const observedAt = Math.max(0, ...Array.from(latest.values()).map(item => item.measuredAt || 0)) || null;
  const systems = [
    {
      id: "power_it",
      label: "Energia e carga TI",
      status: statusForChecks([check("pue")].filter(Boolean) as Array<{ status: string }>, Boolean(pue || itLoad)),
      metrics: [
        { id: "pue", label: "PUE", value: pue?.value ?? null, unit: "rácio", source: pue ? "leitura" : "em_falta" },
        { id: "it_load", label: "Carga TI", value: itLoad?.value ?? null, unit: "kW", source: itLoad ? "leitura" : "em_falta" },
      ],
      checks: [check("pue")].filter(Boolean),
    },
    {
      id: "seawater",
      label: "Circuito de água do mar",
      status: statusForChecks([check("seawater_return_temp"), check("seawater_flow_min"), check("seawater_flow_max"), check("seawater_delta_t")].filter(Boolean) as Array<{ status: string }>, Boolean(seawaterFlow || seawaterReturn)),
      metrics: [
        { id: "flow", label: "Caudal", value: seawaterFlow?.value ?? null, unit: "L/s", source: seawaterFlow ? "leitura" : "em_falta" },
        { id: "discharge", label: "Descarga", value: seawaterReturn?.value ?? null, unit: "°C", source: seawaterReturn ? "leitura" : "em_falta" },
      ],
      checks: [check("seawater_return_temp"), check("seawater_flow_min"), check("seawater_flow_max"), check("seawater_delta_t")].filter(Boolean),
    },
    {
      id: "thermal",
      label: "Arrefecimento e permuta",
      status: !cop ? "data_gap" as const : mode === "reference" ? "reference" as const : "normal" as const,
      metrics: [
        { id: "cop", label: "COP de bombagem", value: cop?.value ?? null, unit: "térmico/elétrico", source: cop ? "leitura" : "em_falta" },
        { id: "wue", label: "WUE", value: wue?.value ?? null, unit: "L/kWh TI", source: wue ? "leitura" : "em_falta" },
      ],
      checks: [],
    },
    {
      id: "sustainability",
      label: "Sustentabilidade e carbono",
      status: environmental.cueKgKwh === null ? "data_gap" as const : mode === "reference" ? "reference" as const : "normal" as const,
      metrics: [
        { id: "cue", label: "CUE", value: environmental.cueKgKwh, unit: "kg CO₂e/kWh TI", source: environmental.cueKgKwh === null ? "em_falta" : mode === "reference" ? "estimativa" : "calculado" },
        { id: "carbon", label: "Carbono elétrico", value: environmental.electricityCarbonKg, unit: "kg CO₂e", source: environmental.electricityCarbonKg === null ? "em_falta" : mode === "reference" ? "estimativa" : "calculado" },
      ],
      checks: [],
    },
  ];
  const counts = systems.reduce((acc, system) => ({ ...acc, [system.status]: (acc[system.status] || 0) + 1 }), {} as Record<string, number>);
  return { mode, observedAt, dataCoveragePercent: quality.coveragePercent, validReadings: quality.valid, totalReadings: quality.total, systems, counts };
}

type OperationForecastReading = { metricCode: string; value: number; measuredAt: number; dataQuality: string };

function buildDailyAverageSeries(readings: OperationForecastReading[], metricCode: string) {
  const valuesByDay = new Map<string, number[]>();
  for (const reading of readings) {
    if (reading.metricCode !== metricCode || reading.dataQuality === "invalid" || !Number.isFinite(reading.value)) continue;
    const date = new Date(reading.measuredAt).toISOString().slice(0, 10);
    const values = valuesByDay.get(date) || [];
    values.push(Number(reading.value));
    valuesByDay.set(date, values);
  }
  return Array.from(valuesByDay.entries())
    .map(([date, values]) => ({ date, value: values.reduce((total, value) => total + value, 0) / values.length }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function buildOperationTrendForecast(readings: OperationForecastReading[], settings: OperationSettingsValues | null | undefined) {
  const minimumDays = 7;
  const horizonDays = Math.min(730, Math.max(7, Math.trunc(operationSettingNumber(settings, "forecastHorizonDays") || 30)));
  const buildMetricForecast = (metricCode: string, label: string, unit: string, multiplier = 1) => {
    const history = buildDailyAverageSeries(readings, metricCode).map(point => ({ ...point, value: point.value * multiplier }));
    if (history.length < minimumDays) return { metricCode, label, unit, status: "histórico_insuficiente" as const, observations: history.length, history, forecast: [] as Array<{ date: string; value: number }> };
    const n = history.length;
    const meanX = (n - 1) / 2;
    const meanY = history.reduce((total, point) => total + point.value, 0) / n;
    const denominator = history.reduce((total, _, index) => total + (index - meanX) ** 2, 0);
    const slope = denominator ? history.reduce((total, point, index) => total + (index - meanX) * (point.value - meanY), 0) / denominator : 0;
    const intercept = meanY - slope * meanX;
    const lastDate = new Date(`${history[history.length - 1].date}T00:00:00Z`);
    const forecast = Array.from({ length: horizonDays }, (_, index) => {
      const date = new Date(lastDate.getTime() + (index + 1) * 86_400_000).toISOString().slice(0, 10);
      return { date, value: Math.max(0, intercept + slope * (n + index)) };
    });
    return { metricCode, label, unit, status: "disponível" as const, observations: history.length, history, forecast, method: "tendência_linear" as const };
  };
  const electricityPrice = operationSettingNumber(settings, "electricityPriceEurKwh");
  return {
    minimumDays,
    horizonDays,
    configurationMode: settings?.configurationMode === "illustrative" ? "illustrative" : "approved",
    pue: buildMetricForecast("pue", "PUE", "rácio"),
    wue: buildMetricForecast("wue_calculated_daily", "WUE", "L/kWh TI"),
    cost: electricityPrice === null
      ? { metricCode: "site_energy_kwh_daily", label: "Custo de energia", unit: "€", status: "preço_pendente" as const, observations: 0, history: [], forecast: [] as Array<{ date: string; value: number }> }
      : buildMetricForecast("site_energy_kwh_daily", "Custo de energia", "€", electricityPrice),
  };
}

export function buildCalculatedWueReadings(readings: Array<{ metricCode: string; metricLabel?: string; category?: string; unit?: string; value: number; measuredAt: number; granularity: string; source?: string; dataQuality: string }>) {
  const dailyWater = new Map<number, number>();
  const dailyItEnergy = new Map<number, number>();
  for (const reading of readings) {
    if (reading.dataQuality === "invalid" || !Number.isFinite(reading.value)) continue;
    if (reading.metricCode === "water_consumption_m3_daily" && reading.granularity === "diario") dailyWater.set(Number(reading.measuredAt), Number(reading.value));
    if (reading.metricCode === "it_energy_kwh_daily" && reading.granularity === "diario") dailyItEnergy.set(Number(reading.measuredAt), Number(reading.value));
  }
  return Array.from(dailyWater.entries()).flatMap(([measuredAt, waterM3]) => {
    const itEnergy = dailyItEnergy.get(measuredAt);
    if (!Number.isFinite(itEnergy) || !itEnergy || waterM3 < 0) return [];
    return [{ metricCode: "wue_calculated_daily", metricLabel: "WUE calculado", category: "agua", unit: "L/kWh TI", value: (waterM3 * 1000) / itEnergy, measuredAt, granularity: "diario", source: "calculated", dataQuality: "valid", qualityNote: "Calculado a partir de consumo diário de água registado e energia TI medida." }];
  });
}

type OperationReconciliationInvoice = {
  invoiceType: string;
  quantity: number | string;
  unit: string;
  periodStart: string;
  periodEnd: string;
};

export function buildOperationReconciliationEntry(invoice: OperationReconciliationInvoice, measured: number | null) {
  const billed = Number(invoice.quantity);
  const variance = measured !== null && billed > 0 ? (measured - billed) / billed : null;
  return {
    invoiceType: invoice.invoiceType,
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    billed,
    unit: invoice.unit,
    measured,
    variance,
    status: measured === null ? "incompleta" : Math.abs(variance || 0) <= 0.05 ? "conforme" : "desvio",
  };
}

function parseReportDate(value: unknown) {
  if (value && typeof value === "object" && "result" in value) return parseReportDate((value as { result: unknown }).result);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  }
  const text = String(value ?? "");
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const isoDate = new Date(text);
    if (!Number.isNaN(isoDate.getTime())) return new Date(Date.UTC(isoDate.getUTCFullYear(), isoDate.getUTCMonth(), isoDate.getUTCDate()));
  }
  const match = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  const months: Record<string, number> = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 };
  if (!match || months[match[2].toLowerCase()] === undefined) return null;
  return new Date(Date.UTC(Number(match[3]), months[match[2].toLowerCase()], Number(match[1])));
}

function parseReportTimestamp(value: unknown) {
  if (value && typeof value === "object" && "result" in value) return parseReportTimestamp((value as { result: unknown }).result);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return new Date(value.getTime());
  const text = String(value ?? "").trim();
  const numeric = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (numeric) return new Date(Date.UTC(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1]), Number(numeric[4]), Number(numeric[5]), Number(numeric[6] || 0)));
  const date = parseReportDate(text);
  if (!date) return null;
  const time = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), Number(time?.[1] || 0), Number(time?.[2] || 0), Number(time?.[3] || 0)));
}

function dateKeyFromTimestamp(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function getWorksheetRowText(row: ExcelJS.Row) {
  return Array.from({ length: row.cellCount }, (_, index) => row.getCell(index + 1).text).join(" ");
}

type OperationReadingInput = {
  metricCode: string;
  metricLabel: string;
  category: "energia" | "agua" | "arrefecimento" | "carbono" | "conformidade" | "custo";
  unit: string;
  value: number;
  measuredAt: number;
  granularity: "quinze_minutos" | "diario" | "mensal" | "anual";
  source: "bms_report" | "invoice" | "manual" | "calculated";
  dataQuality: "valid" | "warning" | "invalid";
  qualityNote?: string;
};

const OPERATION_IMPORT_MAPPING_FIELDS = ["organizerTimestamp", "outdoorTemp", "seawaterTemp", "seawaterFlow", "coolingCycles", "wue", "pcwSupply", "pcwReturn", "hallPowerColumns", "sitePowerMw"] as const;
type OperationImportMappingField = typeof OPERATION_IMPORT_MAPPING_FIELDS[number];
export type OperationImportMapping = Record<OperationImportMappingField, string[]>;
export const DEFAULT_OPERATION_IMPORT_MAPPING: OperationImportMapping = {
  organizerTimestamp: ["time stamp", "timestamp"], outdoorTemp: ["temp exterior"], seawaterTemp: ["sw_tmp"], seawaterFlow: ["sw_flow"], coolingCycles: ["total_fc"], wue: ["wue"], pcwSupply: ["pcw_sp1"], pcwReturn: ["pcw_ret1"], hallPowerColumns: ["artic", "warhol", "blue"], sitePowerMw: ["site"],
};
const operationImportMappingInput = z.object(Object.fromEntries(OPERATION_IMPORT_MAPPING_FIELDS.map(field => [field, z.array(z.string().trim().min(1).max(80).regex(/^[^\r\n<>]{1,80}$/)).min(1).max(12)])) as Record<OperationImportMappingField, z.ZodArray<z.ZodString>>);
export function parseOperationImportMapping(raw: unknown): OperationImportMapping {
  const fallback = structuredClone(DEFAULT_OPERATION_IMPORT_MAPPING);
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object") return fallback;
    for (const field of OPERATION_IMPORT_MAPPING_FIELDS) {
      const aliases = (parsed as Record<string, unknown>)[field];
      if (Array.isArray(aliases)) {
        const clean = Array.from(new Set(aliases.filter((item): item is string => typeof item === "string" && /^[^\r\n<>]{1,80}$/.test(item.trim())).map(item => item.trim().toLowerCase()))).slice(0, 12);
        if (clean.length) fallback[field] = clean;
      }
    }
  } catch { /* Mantém mapeamento compatível se a configuração antiga for inválida. */ }
  return fallback;
}

export function extractOperationalReadings(workbook: ExcelJS.Workbook, configuredMapping?: unknown) {
  const importMapping = parseOperationImportMapping(configuredMapping);
  const daily = workbook.getWorksheet("Daily Report (v2)") || workbook.worksheets.find(sheet => /daily\s+report/i.test(sheet.name));
  if (!daily) throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro não contém a folha 'Daily Report' necessária." });
  const dateCell = daily.getRow(4).getCell(3).value;
  const date = parseReportDate(dateCell) || parseReportDate(getWorksheetRowText(daily.getRow(4)));
  if (!date) throw new TRPCError({ code: "BAD_REQUEST", message: "Não foi possível identificar a data do relatório operacional." });
  const measuredAt = date.getTime();
  const readings: OperationReadingInput[] = [];
  const add = (metricCode: string, metricLabel: string, category: OperationReadingInput["category"], unit: string, value: number | null, source: OperationReadingInput["source"] = "bms_report", dataQuality: OperationReadingInput["dataQuality"] = "valid", qualityNote?: string, granularity: OperationReadingInput["granularity"] = "diario", at = measuredAt) => {
    if (value === null || !Number.isFinite(value)) return;
    readings.push({ metricCode, metricLabel, category, unit, value, measuredAt: at, source, dataQuality, qualityNote, granularity });
  };
  const findRow = (needle: string) => {
    for (let index = 1; index <= daily.rowCount; index += 1) {
      if (getWorksheetRowText(daily.getRow(index)).toLowerCase().includes(needle.toLowerCase())) return daily.getRow(index);
    }
    return undefined;
  };
  const headerRow = (() => {
    for (let index = 1; index <= daily.rowCount; index += 1) {
      const text = getWorksheetRowText(daily.getRow(index)).toLowerCase();
      if (text.includes("site") && text.includes("it") && text.includes("esw")) return daily.getRow(index);
    }
    return undefined;
  })();
  const columnFor = (label: string) => {
    if (!headerRow) return -1;
    for (let index = 1; index <= headerRow.cellCount; index += 1) if (headerRow.getCell(index).text.trim().toLowerCase() === label.toLowerCase()) return index;
    return -1;
  };
  const averagePower = findRow("Average Power");
  const dailyEnergy = findRow("Total Daily Consumption");
  const powerAt = (label: string) => {
    const column = columnFor(label);
    return column > 0 && averagePower ? parseOperationNumber(averagePower.getCell(column).value) : null;
  };
  const energyAt = (label: string) => {
    const column = columnFor(label);
    return column > 0 && dailyEnergy ? parseOperationNumber(dailyEnergy.getCell(column).value) : null;
  };
  const sitePower = powerAt("Site"); const itPower = powerAt("IT"); const eswPower = powerAt("ESW");
  const siteEnergy = energyAt("Site"); const itEnergy = energyAt("IT"); const eswEnergy = energyAt("ESW");
  add("site_power_avg_kw", "Potência média do site", "energia", "kW", sitePower);
  add("it_power_avg_kw", "Carga TI média", "energia", "kW", itPower);
  add("esw_power_avg_kw", "Potência média do sistema de água do mar", "arrefecimento", "kW", eswPower);
  add("site_energy_kwh_daily", "Energia diária do site", "energia", "kWh", siteEnergy);
  add("it_energy_kwh_daily", "Energia TI diária", "energia", "kWh", itEnergy);
  add("esw_energy_kwh_daily", "Energia diária do sistema de água do mar", "arrefecimento", "kWh", eswEnergy);
  add("pue", "PUE", "energia", "rácio", siteEnergy !== null && itEnergy !== null && itEnergy > 0 ? siteEnergy / itEnergy : null, "calculated", itEnergy && itEnergy > 0 ? "valid" : "invalid", itEnergy && itEnergy > 0 ? undefined : "Sem carga TI válida para calcular PUE.");
  const reportedWue = findRow("Total Daily Consumption")?.getCell(13).value;
  const reportedWueNumber = parseOperationNumber(reportedWue);
  add("wue_reportado", "WUE reportado na origem", "agua", "L/kWh TI", reportedWueNumber, "bms_report", reportedWueNumber !== null && reportedWueNumber >= 0 ? "warning" : "invalid", reportedWueNumber !== null && reportedWueNumber < 0 ? "Valor negativo na origem; excluído de indicadores e exportações." : "WUE importado sem validação de balanço de água.");

  const seawater = workbook.getWorksheet("Seawater_strings (v2)") || workbook.worksheets.find(sheet => /seawater/i.test(sheet.name));
  if (seawater) {
    let averageRow: ExcelJS.Row | undefined;
    let labelsRow: ExcelJS.Row | undefined;
    for (let index = 1; index <= Math.min(seawater.rowCount, 20); index += 1) {
      const row = seawater.getRow(index);
      const rowText = getWorksheetRowText(row);
      if (/seawater\s+flow/i.test(rowText)) labelsRow = row;
      if (/^\s*(avrg|average)\b/i.test(rowText)) averageRow = row;
    }
    const averageByLabel = (label: string) => {
      if (!labelsRow || !averageRow) return null;
      for (let index = 1; index <= labelsRow.cellCount; index += 1) {
        if (labelsRow.getCell(index).text.trim().toLowerCase() === label.toLowerCase()) return parseOperationNumber(averageRow.getCell(index).value);
      }
      return null;
    };
    const seawaterTemp = averageByLabel("Seawater Temperature (ºC)");
    const outdoorTemp = averageByLabel("Air Temperature");
    const pcwSupply = averageByLabel("PCW Supply Temperature");
    const pcwReturn = averageByLabel("PCW Return Temperature");
    const seawaterReturn = averageByLabel("Seawater Return Temperature");
    const windSpeed = averageByLabel("Wind Speed (Km/h)");
    const seawaterFlow = averageByLabel("Seawater Flow (L/s)");
    add("seawater_intake_temp_c", "Temperatura média da água do mar na captação", "arrefecimento", "°C", seawaterTemp);
    add("outdoor_temp_avg_c", "Temperatura exterior média", "arrefecimento", "°C", outdoorTemp);
    add("pcw_supply_temp_c", "Temperatura média de fornecimento PCW", "arrefecimento", "°C", pcwSupply);
    add("pcw_return_temp_c", "Temperatura média de retorno PCW", "arrefecimento", "°C", pcwReturn);
    add("seawater_return_temp_c", "Temperatura média de descarga ao mar", "conformidade", "°C", seawaterReturn);
    add("seawater_flow_lps", "Caudal médio de captação", "arrefecimento", "L/s", seawaterFlow);
    add("seawater_delta_t_k", "ΔT água do mar", "arrefecimento", "K", seawaterReturn !== null && seawaterTemp !== null ? seawaterReturn - seawaterTemp : null, "calculated");
    add("pcw_delta_t_k", "ΔT circuito PCW", "arrefecimento", "K", pcwReturn !== null && pcwSupply !== null ? pcwReturn - pcwSupply : null, "calculated");
    add("heat_exchanger_approach_k", "Approach do permutador de titânio", "arrefecimento", "K", pcwSupply !== null && seawaterTemp !== null ? pcwSupply - seawaterTemp : null, "calculated");
    let thermalLoad: number | null = null;
    for (let index = 1; index <= seawater.rowCount; index += 1) {
      if (/thermal\s+load/i.test(getWorksheetRowText(seawater.getRow(index)))) {
        for (let next = index; next <= Math.min(seawater.rowCount, index + 4); next += 1) {
          const candidates = Array.from({ length: seawater.getRow(next).cellCount }, (_, cell) => parseOperationNumber(seawater.getRow(next).getCell(cell + 1).value)).filter((value): value is number => value !== null);
          if (candidates.length) { thermalLoad = candidates[candidates.length - 1]; break; }
        }
      }
      if (thermalLoad !== null) break;
    }
    add("seawater_thermal_load_kw", "Carga térmica rejeitada ao mar", "arrefecimento", "kW térmicos", thermalLoad);
    add("seawater_pumping_cop", "COP de bombagem do circuito de mar", "arrefecimento", "kWh térmico/kWh elétrico", thermalLoad !== null && eswPower !== null && eswPower > 0 ? thermalLoad / eswPower : null, "calculated", eswPower && eswPower > 0 ? "valid" : "invalid", eswPower && eswPower > 0 ? undefined : "Sem potência ESW válida para calcular COP.");
  }
  const auxiliary = workbook.getWorksheet("AUX") || workbook.worksheets.find(sheet => /^aux$/i.test(sheet.name));
  if (auxiliary) {
    const header = auxiliary.getRow(1);
    const column = (names: string[], last = false) => {
      const matches: number[] = [];
      for (let index = 1; index <= header.cellCount; index += 1) if (names.includes(header.getCell(index).text.trim().toLowerCase())) matches.push(index);
      return matches.length ? matches[last ? matches.length - 1 : 0] : -1;
    };
    const timestampColumn = column(["time", "time stamp", "timestamp"]);
    const wueColumn = column(["wue"], true);
    if (timestampColumn > 0 && wueColumn > 0) {
      for (let rowIndex = 2; rowIndex <= Math.min(auxiliary.rowCount, 4000); rowIndex += 1) {
        const row = auxiliary.getRow(rowIndex);
        const timestamp = parseReportTimestamp(row.getCell(timestampColumn).value) || parseReportTimestamp(row.getCell(timestampColumn).text);
        const value = parseOperationNumber(row.getCell(wueColumn).value);
        if (!timestamp || value === null) continue;
        const invalid = value < 0;
        add("wue_15m", "WUE de quinze minutos", "agua", "L/kWh TI", value, "bms_report", invalid ? "invalid" : "valid", invalid ? "WUE negativo na origem; excluído das correlações." : undefined, "quinze_minutos", timestamp.getTime());
      }
    }
  }
  const organizer = workbook.getWorksheet("EBO_Data organizer") || workbook.worksheets.find(sheet => /ebo.*organizer/i.test(sheet.name));
  if (organizer) {
    const header = organizer.getRow(1);
    const column = (names: string[]) => {
      for (let index = 1; index <= header.cellCount; index += 1) if (names.includes(header.getCell(index).text.trim().toLowerCase())) return index;
      return -1;
    };
    const timestampColumn = column(importMapping.organizerTimestamp);
    const rawMetrics = [
      { code: "outdoor_temp_15m_c", label: "Temperatura exterior", category: "arrefecimento" as const, unit: "°C", headers: importMapping.outdoorTemp },
      { code: "seawater_intake_15m_c", label: "Temperatura da água do mar na captação", category: "arrefecimento" as const, unit: "°C", headers: importMapping.seawaterTemp },
      { code: "seawater_flow_15m_lps", label: "Caudal de água do mar", category: "arrefecimento" as const, unit: "L/s", headers: importMapping.seawaterFlow },
      { code: "cooling_cycles_15m", label: "Ciclos de arrefecimento", category: "arrefecimento" as const, unit: "ciclos", headers: importMapping.coolingCycles },
      { code: "wue_15m", label: "WUE de quinze minutos", category: "agua" as const, unit: "L/kWh TI", headers: importMapping.wue },
      { code: "pcw_supply_15m_c", label: "Fornecimento PCW", category: "arrefecimento" as const, unit: "°C", headers: importMapping.pcwSupply },
      { code: "pcw_return_15m_c", label: "Retorno PCW", category: "arrefecimento" as const, unit: "°C", headers: importMapping.pcwReturn },
    ];
    if (timestampColumn > 0) {
      for (let rowIndex = 2; rowIndex <= Math.min(organizer.rowCount, 4000); rowIndex += 1) {
        const row = organizer.getRow(rowIndex); const timeText = row.getCell(timestampColumn).text;
        const match = timeText.match(/(\d{1,2}):(\d{2})/); if (!match) continue;
        const at = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), Number(match[1]), Number(match[2]));
        for (const metric of rawMetrics) {
          const metricColumn = column(metric.headers); const value = metricColumn > 0 ? parseOperationNumber(row.getCell(metricColumn).value) : null;
          const isInvalidWue = metric.code === "wue_15m" && value !== null && value < 0;
          add(metric.code, metric.label, metric.category, metric.unit, value, "bms_report", isInvalidWue ? "invalid" : "valid", isInvalidWue ? "WUE negativo na origem; excluído das correlações." : undefined, "quinze_minutos", at);
        }
        const dataHallColumns = importMapping.hallPowerColumns.map(name => column([name])).filter(index => index > 0);
        const itPower = dataHallColumns.reduce((total, index) => total + (parseOperationNumber(row.getCell(index).value) || 0), 0);
        const siteColumn = column(importMapping.sitePowerMw);
        const sitePowerMw = siteColumn > 0 ? parseOperationNumber(row.getCell(siteColumn).value) : null;
        const sitePowerKw = sitePowerMw === null ? null : sitePowerMw * 1000;
        add("it_power_15m_kw", "Carga TI", "energia", "kW", itPower > 0 ? itPower : null, "calculated", itPower > 0 ? "valid" : "invalid", itPower > 0 ? "Soma Artic, Warhol e Blue." : "Sem carga TI válida.", "quinze_minutos", at);
        add("site_power_15m_kw", "Potência do site", "energia", "kW", sitePowerKw, "bms_report", sitePowerKw !== null ? "valid" : "invalid", sitePowerKw !== null ? "Origem em MW convertida para kW." : "Sem potência do site válida.", "quinze_minutos", at);
        add("pue_15m", "PUE de quinze minutos", "energia", "rácio", sitePowerKw !== null && itPower > 0 ? sitePowerKw / itPower : null, "calculated", sitePowerKw !== null && itPower > 0 ? "valid" : "invalid", sitePowerKw !== null && itPower > 0 ? "Potência do site (MW convertidos para kW) / soma Artic, Warhol e Blue." : "Sem potência válida para calcular PUE.", "quinze_minutos", at);
      }
    }
  }
  if (!readings.length) throw new TRPCError({ code: "BAD_REQUEST", message: "O relatório não contém leituras operacionais reconhecíveis." });
  const invalid = readings.filter(reading => reading.dataQuality === "invalid").length;
  return { measuredDate: dateKeyFromTimestamp(measuredAt), readings, qualityStatus: invalid ? "warning" as const : "valid" as const, qualityNotes: invalid ? `${invalid} leitura(s) importada(s) como inválida(s) e excluída(s) dos indicadores.` : null };
}

export function buildOperationScenario(assumptions: {
  tiEnergyKwh: number; baselinePue: number; baselineWaterM3: number; baselineMaintenanceEur: number; electricityPriceEurKwh: number; waterPriceEurM3: number; carbonFactorKgKwh: number; targetPue: number; targetWueLkwh: number; maintenanceEur: number; systemMix: Record<string, number>;
}) {
  const baselineSiteEnergyKwh = assumptions.tiEnergyKwh * assumptions.baselinePue;
  const projectedSiteEnergyKwh = assumptions.tiEnergyKwh * assumptions.targetPue;
  const projectedWaterM3 = assumptions.tiEnergyKwh * assumptions.targetWueLkwh / 1000;
  const baselineCarbonKg = baselineSiteEnergyKwh * assumptions.carbonFactorKgKwh;
  const projectedCarbonKg = projectedSiteEnergyKwh * assumptions.carbonFactorKgKwh;
  const baselineCostEur = baselineSiteEnergyKwh * assumptions.electricityPriceEurKwh + assumptions.baselineWaterM3 * assumptions.waterPriceEurM3 + assumptions.baselineMaintenanceEur;
  const projectedCostEur = projectedSiteEnergyKwh * assumptions.electricityPriceEurKwh + projectedWaterM3 * assumptions.waterPriceEurM3 + assumptions.maintenanceEur;
  return { baselineSiteEnergyKwh, projectedSiteEnergyKwh, energyDeltaKwh: projectedSiteEnergyKwh - baselineSiteEnergyKwh, projectedWaterM3, waterDeltaM3: projectedWaterM3 - assumptions.baselineWaterM3, baselineCarbonKg, projectedCarbonKg, carbonDeltaKg: projectedCarbonKg - baselineCarbonKg, baselineCostEur, projectedCostEur, costDeltaEur: projectedCostEur - baselineCostEur, pueDelta: assumptions.targetPue - assumptions.baselinePue, systemMix: assumptions.systemMix, formulaVersion: "operacao-v1" };
}

type OperationInvoiceType = "eletricidade" | "agua_potavel" | "agua_industrial" | "hvo" | "gasoleo" | "outro";
type OperationInvoiceImport = { invoiceType: OperationInvoiceType; supplier: string | null; invoiceNumber: string | null; periodStart: string; periodEnd: string; quantity: number; unit: string; totalCost: number | null; notes: string | null; rowNumber: number };

function normalizeInvoiceHeader(value: unknown) {
  return String(value ?? "").trim().toLocaleLowerCase("pt-PT").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function normalizeInvoiceType(value: unknown): OperationInvoiceType | null {
  const normalized = normalizeInvoiceHeader(value).replace(/ /g, "_");
  const aliases: Record<string, OperationInvoiceType> = {
    eletricidade: "eletricidade", electricity: "eletricidade", energia: "eletricidade",
    agua_potavel: "agua_potavel", agua: "agua_potavel", potable_water: "agua_potavel",
    agua_industrial: "agua_industrial", industrial_water: "agua_industrial",
    hvo: "hvo", gasoleo: "gasoleo", diesel: "gasoleo", outro: "outro",
  };
  return aliases[normalized] || null;
}

export function parseOperationInvoicesWorkbook(workbook: ExcelJS.Workbook) {
  const sheet = workbook.getWorksheet("Faturas Operação") || workbook.worksheets.find(candidate => /faturas?|invoices?/i.test(candidate.name));
  if (!sheet) throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro não contém a folha 'Faturas Operação'." });
  if (sheet.rowCount > 2001) throw new TRPCError({ code: "BAD_REQUEST", message: "A importação de faturas está limitada a 2 000 linhas." });
  const headerPositions = new Map<string, number>();
  const headerAliases: Record<string, string[]> = {
    invoiceType: ["tipo", "tipo de fatura", "tipo fatura"],
    supplier: ["fornecedor"],
    invoiceNumber: ["n da fatura", "numero da fatura", "fatura", "invoice number"],
    periodStart: ["inicio", "inicio do periodo", "periodo inicio"],
    periodEnd: ["fim", "fim do periodo", "periodo fim"],
    quantity: ["quantidade", "consumo"],
    unit: ["unidade"],
    totalCost: ["custo total eur", "custo total", "valor eur", "valor"],
    notes: ["notas", "observacoes"],
  };
  const headers = sheet.getRow(1);
  for (let column = 1; column <= headers.cellCount; column += 1) {
    const header = normalizeInvoiceHeader(headers.getCell(column).text || headers.getCell(column).value);
    for (const [field, aliases] of Object.entries(headerAliases)) if (aliases.includes(header)) headerPositions.set(field, column);
  }
  for (const required of ["invoiceType", "periodStart", "periodEnd", "quantity", "unit"]) {
    if (!headerPositions.has(required)) throw new TRPCError({ code: "BAD_REQUEST", message: `Falta a coluna obrigatória '${required === "invoiceType" ? "Tipo" : required === "periodStart" ? "Início" : required === "periodEnd" ? "Fim" : required === "quantity" ? "Quantidade" : "Unidade"}'.` });
  }
  const cellValue = (row: ExcelJS.Row, field: string) => headerPositions.has(field) ? row.getCell(headerPositions.get(field)!).value : null;
  const rows: OperationInvoiceImport[] = [];
  const errors: string[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const typeCell = cellValue(row, "invoiceType");
    const quantityCell = cellValue(row, "quantity");
    if (!String(typeCell ?? "").trim() && parseOperationNumber(quantityCell) === null) continue;
    const invoiceType = normalizeInvoiceType(typeCell);
    const start = parseReportDate(cellValue(row, "periodStart"));
    const end = parseReportDate(cellValue(row, "periodEnd"));
    const quantity = parseOperationNumber(quantityCell);
    const unit = String(cellValue(row, "unit") ?? "").trim();
    const totalCostValue = headerPositions.has("totalCost") ? parseOperationNumber(cellValue(row, "totalCost")) : null;
    if (!invoiceType || !start || !end || quantity === null || quantity < 0 || !unit) {
      errors.push(`Linha ${rowNumber}: indique Tipo, Início, Fim, Quantidade não negativa e Unidade válidos.`);
      continue;
    }
    const periodStart = dateKeyFromTimestamp(start.getTime());
    const periodEnd = dateKeyFromTimestamp(end.getTime());
    if (periodEnd < periodStart) { errors.push(`Linha ${rowNumber}: o fim do período é anterior ao início.`); continue; }
    rows.push({ invoiceType, supplier: String(cellValue(row, "supplier") ?? "").trim().slice(0, 255) || null, invoiceNumber: String(cellValue(row, "invoiceNumber") ?? "").trim().slice(0, 120) || null, periodStart, periodEnd, quantity, unit: unit.slice(0, 50), totalCost: totalCostValue === null || totalCostValue < 0 ? null : totalCostValue, notes: String(cellValue(row, "notes") ?? "").trim().slice(0, 5000) || null, rowNumber });
  }
  if (errors.length) throw new TRPCError({ code: "BAD_REQUEST", message: `${errors.slice(0, 5).join(" ")}${errors.length > 5 ? ` Mais ${errors.length - 5} linha(s) com erro.` : ""}` });
  if (!rows.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Não foram encontradas faturas válidas para importar." });
  return rows;
}

function getSafePdfFilename(value: string) {
  const filename = value.trim();
  if (!filename.toLowerCase().endsWith(".pdf") || /[\\/\r\n\0]/.test(filename) || filename.length > 255) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Indique um nome de ficheiro PDF válido." });
  }
  return filename;
}

// Helper: check if user can submit forms (ee or rap)
function canSubmitForms(role: string) {
  return role === "ee" || role === "rap" || role === "admin" || role === "dono_obra";
}

type KpiWriteMode = "draft" | "submit" | "correct" | "import_draft" | "import_submit";
type KpiValueInput = { metricId: number; value: string };

async function resolveKpiContribution(user: any, database: any, projectId: number, requestedCompanyId: number) {
  if (!Number.isSafeInteger(requestedCompanyId) || requestedCompanyId < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione uma empresa válida para os KPI." });
  const assigned = await database.execute(sql`SELECT pc.companyId FROM project_companies pc JOIN companies c ON c.id = pc.companyId WHERE pc.projectId = ${projectId} AND pc.companyId = ${requestedCompanyId} AND c.companyType IN ('ee', 'ee_partner') LIMIT 1`);
  if (!(assigned as any)[0]?.length) throw new TRPCError({ code: "FORBIDDEN", message: "A empresa não está atribuída ao projeto seleccionado." });
  if (user.role === "ee_partner") {
    if (!user.companyId || requestedCompanyId !== user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Uma EEP só pode gerir os seus próprios KPI." });
    const profile = await getActivePartnerProfile(user, "kpi");
    return { companyId: user.companyId, parentCompanyId: profile!.parentCompanyId, sourceType: "ee_partner" as const };
  }
  if (user.role === "ee") {
    if (!user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "EE sem empresa associada." });
    if (requestedCompanyId === user.companyId) return { companyId: user.companyId, parentCompanyId: user.companyId, sourceType: "ee" as const };
    const partners = await database.execute(sql`SELECT companyId FROM partner_company_profiles WHERE companyId = ${requestedCompanyId} AND parentCompanyId = ${user.companyId} AND active = 1 LIMIT 1`);
    if (!(partners as any)[0]?.length) throw new TRPCError({ code: "FORBIDDEN", message: "A EE só pode corrigir contributos KPI das suas EEP." });
    return { companyId: requestedCompanyId, parentCompanyId: user.companyId, sourceType: "ee_partner" as const };
  }
  if (!isAdminOrDono(user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para gerir KPI." });
  const partner = await database.execute(sql`SELECT parentCompanyId FROM partner_company_profiles WHERE companyId = ${requestedCompanyId} AND active = 1 LIMIT 1`);
  return { companyId: requestedCompanyId, parentCompanyId: (partner as any)[0]?.[0]?.parentCompanyId || requestedCompanyId, sourceType: (partner as any)[0]?.[0] ? "ee_partner" as const : "ee" as const };
}

async function writeKpiSubmission(params: { user: any; database: any; projectId: number; weekNumber: number; weekYear: number; contribution: { companyId: number; parentCompanyId: number | null; sourceType: "ee" | "ee_partner" }; values: KpiValueInput[]; mode: KpiWriteMode; completeWeekSnapshot?: boolean; }) {
  const { user, database, projectId, weekNumber, weekYear, contribution, mode } = params;
  const suppliedMetricIds = params.values.map(row => Number(row.metricId));
  if (suppliedMetricIds.some(metricId => !Number.isInteger(metricId) || metricId < 1) || new Set(suppliedMetricIds).size !== suppliedMetricIds.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Cada métrica KPI só pode ser indicada uma vez." });
  }
  const valuesByMetric = new Map<number, string>();
  for (const row of params.values) { const value = String(row.value ?? "").trim(); if (value) valuesByMetric.set(Number(row.metricId), value); }
  if (valuesByMetric.size === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Preencha pelo menos um valor KPI." });
  if (suppliedMetricIds.length > 100) throw new TRPCError({ code: "BAD_REQUEST", message: "O limite é de 100 métricas por submissão." });
  const metricsResult = await database.execute(sql`SELECT id FROM kpi_metrics WHERE active = 1 AND inputType = 'manual'`);
  const activeMetricIds: number[] = ((metricsResult as any)[0] || []).map((metric: any) => Number(metric.id));
  const activeMetricSet = new Set(activeMetricIds);
  if (suppliedMetricIds.some(metricId => !activeMetricSet.has(metricId))) throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro inclui uma métrica KPI inactiva ou inexistente." });
  if (params.completeWeekSnapshot && (suppliedMetricIds.length !== activeMetricIds.length || activeMetricIds.some(metricId => !suppliedMetricIds.includes(metricId)))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "O registo manual deve incluir todos os KPI activos da semana." });
  }
  const actorName = getUserDisplayName(user);
  const action = mode === "draft" || mode === "import_draft" ? "draft_saved" : mode === "correct" ? "corrected" : mode === "import_submit" ? "imported" : "submitted";
  const finalStatus = mode === "draft" || mode === "import_draft" ? "draft" : contribution.sourceType === "ee_partner" ? "partial" : "submitted";
  const result = await database.transaction(async (tx: any) => {
    const existingRows = await tx.execute(sql`SELECT id, userId, parentCompanyId, sourceType, status FROM kpi_submissions WHERE projectId = ${projectId} AND companyId = ${contribution.companyId} AND weekNumber = ${weekNumber} AND weekYear = ${weekYear} LIMIT 1`);
    const existing = (existingRows as any)[0]?.[0] as any;
    let submissionId: number;
    let previousValues: any[] = [];
    if (existing) {
      const isOriginalAuthor = Number(existing.userId) === Number(user.id);
      const isParentEe = user.role === "ee" && Number(existing.parentCompanyId) === Number(user.companyId) && existing.sourceType === "ee_partner";
      if (!isOriginalAuthor && !isParentEe && !isAdminOrDono(user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Só o autor pode editar este KPI; a EE pode corrigir contributos das suas EEP." });
      if ((mode === "draft" || mode === "import_draft") && existing.status !== "draft") throw new TRPCError({ code: "CONFLICT", message: "Esta semana já foi submetida. Use a correção auditável para alterar os valores." });
      if (mode === "correct" && existing.status === "draft") throw new TRPCError({ code: "BAD_REQUEST", message: "Este registo ainda é um rascunho; guarde-o ou submeta-o normalmente." });
      submissionId = Number(existing.id);
      const previousRows = await tx.execute(sql`SELECT metricId, value FROM kpi_values WHERE submissionId = ${submissionId}`);
      previousValues = (previousRows as any)[0] || [];
      await tx.execute(sql`DELETE FROM kpi_values WHERE submissionId = ${submissionId}`);
      const preserveAuthor = mode === "correct" && !isOriginalAuthor;
      await tx.execute(sql`UPDATE kpi_submissions SET userId = ${preserveAuthor ? existing.userId : user.id}, parentCompanyId = ${contribution.parentCompanyId}, sourceType = ${contribution.sourceType}, status = ${finalStatus}, updatedAt = NOW() WHERE id = ${submissionId}`);
    } else {
      const inserted = await tx.execute(sql`INSERT INTO kpi_submissions (projectId, companyId, parentCompanyId, sourceType, userId, weekNumber, weekYear, status) VALUES (${projectId}, ${contribution.companyId}, ${contribution.parentCompanyId}, ${contribution.sourceType}, ${user.id}, ${weekNumber}, ${weekYear}, ${finalStatus})`);
      submissionId = Number((inserted as any)[0].insertId);
    }
    for (const [metricId, value] of Array.from(valuesByMetric.entries())) await tx.execute(sql`INSERT INTO kpi_values (submissionId, metricId, value) VALUES (${submissionId}, ${metricId}, ${value})`);
    const currentValues = Array.from(valuesByMetric.entries()).map(([metricId, value]) => ({ metricId, value }));
    const summary = action === "corrected" ? `${actorName} corrigiu os KPI da semana ${weekNumber}/${weekYear}.` : action === "draft_saved" ? `${actorName} guardou um retrato completo dos KPI da semana ${weekNumber}/${weekYear}.` : action === "imported" ? `${actorName} importou KPI da semana ${weekNumber}/${weekYear}.` : `${actorName} submeteu KPI da semana ${weekNumber}/${weekYear}.`;
    await tx.execute(sql`INSERT INTO kpi_submission_changes (submissionId, action, actorId, actorName, summary, changedValues) VALUES (${submissionId}, ${action}, ${user.id}, ${actorName}, ${summary}, ${JSON.stringify({ previous: previousValues, current: currentValues, completeWeekSnapshot: !!params.completeWeekSnapshot })})`);
    return { submissionId, currentValueCount: currentValues.length };
  });
  await db.insertAuditLog(user.id, actorName, `kpi_submission_${action}`, "kpi_submissions", result.submissionId, null, JSON.stringify({ projectId, companyId: contribution.companyId, weekNumber, weekYear, values: result.currentValueCount, completeWeekSnapshot: !!params.completeWeekSnapshot }));
  return { submissionId: result.submissionId, status: finalStatus, sourceType: contribution.sourceType, action };
}

async function archiveKpiSubmissionWhenFinal(projectId: number, contribution: { companyId: number; parentCompanyId: number | null; sourceType: "ee" | "ee_partner" }, weekNumber: number, weekYear: number, submissionId: number, values: KpiValueInput[], userId: number) {
  try {
    const { archiveDocument } = await import("./archive-provider");
    const [project, company] = await Promise.all([db.getProjectById(projectId), db.getCompanyById(contribution.companyId)]);
    await archiveDocument("kpi", project?.code || "UNKNOWN", weekYear, { submissionId, projectId, companyId: contribution.companyId, parentCompanyId: contribution.parentCompanyId, sourceType: contribution.sourceType, weekNumber, weekYear, values, userId }, { weekNumber, weekYear, companyId: contribution.companyId, companyName: company?.name || null });
  } catch (error) { console.warn("KPI archive failed (non-fatal):", error); }
}

// Helper: check if user can review forms (raa, admin, dono_obra)
function canReview(role: string) {
  return role === "raa" || role === "admin" || role === "dono_obra";
}

type ImportDestination = "review" | "historical";

const importedResponseSchema = z.object({
  measureId: z.number().int().positive(),
  status: z.enum(["I", "C", "NC", "NA"]),
  observations: z.string().max(10000).nullable().optional(),
});

const importedImageSchema = z.object({
  fileKey: z.string().min(1).max(500),
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  page: z.number().int().min(0).optional(),
});

function getImportedDocumentMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  throw new TRPCError({ code: "BAD_REQUEST", message: "Apenas ficheiros PDF ou Word (.docx) são permitidos." });
}

function getIsoWeekDateRange(weekNumber: number, year: number) {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - day + 1 + (weekNumber - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const format = (date: Date) => `${String(date.getUTCDate()).padStart(2, "0")}.${String(date.getUTCMonth() + 1).padStart(2, "0")}.${date.getUTCFullYear()}`;
  return { start: format(monday), end: format(sunday) };
}

async function assertImportPermission(user: any, projectId: number, companyId: number, destination: ImportDestination) {
  if (destination === "review" && !canSubmitForms(user.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para submeter fichas para revisão." });
  }
  if (destination === "historical" && user.role !== "admin" && user.role !== "raa") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores e RAA podem registar fichas como histórico aprovado." });
  }

  const project = await db.getProjectById(projectId);
  if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projecto não encontrado." });

  if (user.role !== "admin" && user.role !== "dono_obra") {
    if (project.code === "SIN01") {
      throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso a este projecto." });
    }
    const userProjects = await db.getUserProjects(user.id);
    const companyProjects = user.companyId ? await db.getProjectsForCompany(user.companyId) : [];
    const allowedProjectIds = new Set([
      ...userProjects.map((item: any) => item.projectId),
      ...companyProjects.map((item: any) => item.projectId),
    ]);
    if (!allowedProjectIds.has(projectId)) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
    }
  }

  if ((user.role === "ee" || user.role === "rap") && user.companyId !== companyId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Só pode importar fichas da sua empresa." });
  }

  const projectCompanies = await db.getProjectCompanies(projectId);
  if (!projectCompanies.some((item: any) => item.companyId === companyId)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "A empresa seleccionada não está associada a este projecto." });
  }

  return project;
}

async function assertStudioPageAccess(user: any, projectId: number | null, route: string) {
  const known = ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user", "lap", "client", "op"];
  if (!known.includes(user.role)) throw new TRPCError({ code: "FORBIDDEN" });
  if (projectId !== null) await assertProjectAccess(user, projectId);
  if (["/admin", "/painel-controle"].includes(route)) { assertAdminOnly(user); return; }
  if (["/perfil", "/standards-training", "/pedidos-acesso"].includes(route)) return;
  if (projectId === null) {
    if (!getVisibleNavigationPaths({ role: user.role, isAllProjects: true, isOperationOnly: false }).includes(route)) throw new TRPCError({ code: "FORBIDDEN" });
    return;
  }
  const project = await assertProjectAccess(user, projectId);
  const operation = isOperationProject(project);
  const assignment = user.role === "pm" ? (await db.getUserProjects(user.id)).find(p => p.projectId === projectId) : undefined;
  const partner = user.role === "ee_partner" ? await getActivePartnerProfile(user) : null;
  if (user.role === "ee_partner") {
    if (route === "/kpi") await assertPartnerProjectModuleAccess(user, projectId, "kpi");
    else if (route === "/mirr" || route === "/residuos") await assertPartnerProjectModuleAccess(user, projectId, "waste");
    else throw new TRPCError({ code: "FORBIDDEN" });
  }
  const permissionRoute = route.startsWith("/operacao/") ? "/operacao"
    : route === "/mirr" || route === "/residuos" ? (operation ? "/mirr" : "/residuos")
    : ({ "/historico": "/ficha", "/revisao": "/ficha", "/matriz": "/ficha", "/workflow": "/timeline", "/calendario-control": "/calendario", "/fases": operation ? "/fases" : "/timeline" } as Record<string, string>)[route] ?? route;
  const paths = getVisibleNavigationPaths({ role: user.role, isAllProjects: false, isOperationOnly: operation, enabledModules: project.enabledModules, pmAccessModules: assignment?.accessModules, partnerAccess: partner ? { allowKpi: !!partner.allowKpi, allowWaste: !!partner.allowWaste } : null });
  if (!paths.includes(permissionRoute) || (route === "/revisao" && !["admin", "dono_obra", "raa"].includes(user.role))
    || (route === "/certificacoes" && (project.code !== "SIN01" || !paths.includes("/documentacao")))) throw new TRPCError({ code: "FORBIDDEN" });
  if (permissionRoute === "/operacao") await assertOperationAccess(user, projectId);
}

export const appRouter = router({
  pageStudio: createPageStudioRouter({ assertPageAccess: assertStudioPageAccess, assertOperationAccess, assertAdminOnly }),
  ghg: createGhgRouter({ assertOperationAccess, assertAdminOnly }),
  admin: router({
    overview: adminProcedure.query(async () => db.getAdminDataHealth()),
    snapshot: adminProcedure.query(async () => db.getAdminBootstrapSnapshot()),
    userTypes: router({
      list: adminProcedure.query(async () => db.getAdminUserTypes()),
      save: adminProcedure
        .input(z.object({
          id: z.string().trim().min(1).max(80).optional(),
          code: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{1,48}$/i, "Use um código simples, sem espaços."),
          label: z.string().trim().min(2).max(120),
          description: z.string().trim().max(500),
          baseRole: z.enum(["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]),
          modules: z.array(z.string().trim().min(1).max(40)).max(40),
          active: z.boolean(),
        }))
        .mutation(async ({ ctx, input }) => {
          const current = await db.getAdminUserTypes();
          const code = input.code.toLowerCase();
          const existing = input.id ? current.find(item => item.id === input.id) : undefined;
          const duplicate = current.find(item => item.code === code && item.id !== input.id);
          if (duplicate) throw new TRPCError({ code: "CONFLICT", message: "Já existe um tipo com esse código." });
          if (existing?.system && existing.baseRole !== input.baseRole) {
            throw new TRPCError({ code: "FORBIDDEN", message: "O role-base dos tipos de sistema não pode ser alterado." });
          }
          const next = {
            id: existing?.id ?? `custom_${Date.now()}`,
            code,
            label: input.label,
            description: input.description,
            baseRole: existing?.system ? existing.baseRole : input.baseRole,
            modules: Array.from(new Set(input.modules)),
            active: input.active,
            system: existing?.system ?? false,
          } satisfies db.AdminUserType;
          const updated = existing ? current.map(item => item.id === existing.id ? next : item) : [...current, next];
          await db.saveAdminUserTypes(updated);
          await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), existing ? "admin_user_type_updated" : "admin_user_type_created", "admin_user_types", null, existing ? JSON.stringify(existing) : null, JSON.stringify({ id: next.id, code: next.code, baseRole: next.baseRole, active: next.active }));
          return next;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.string().trim().min(1).max(80) }))
        .mutation(async ({ ctx, input }) => {
          const current = await db.getAdminUserTypes();
          const target = current.find(item => item.id === input.id);
          if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Tipo de utilizador não encontrado." });
          if (target.system) throw new TRPCError({ code: "FORBIDDEN", message: "Os tipos de sistema não podem ser eliminados; pode desativá-los." });
          await db.saveAdminUserTypes(current.filter(item => item.id !== input.id));
          await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "admin_user_type_deleted", "admin_user_types", null, JSON.stringify(target), null);
          return { success: true };
        }),
    }),
  }),
  standards: createStandardsRouter(),
  standardsTraining: standardsTrainingRouter,
  gamma: createGammaRouter(),
  sin01Certifications: createSin01CertificationsRouter({
    assertProjectAccess,
    assertProjectModuleAccess,
    assertDocumentView: (user, projectId) => assertProjectFeatureAccess(user, projectId, "documentacao"),
    assertDocumentManage: async (user, projectId) => {
      if (!["admin", "dono_obra", "pm"].includes(user.role)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para gerir certificações." });
      }
      return assertProjectFeatureAccess(user, projectId, "documentacao");
    },
    logFileUpload,
  }),
  monthlyInspection: createMonthlyInspectionRouter({ assertProjectAccess, assertProjectModuleAccess, logFileUpload }),
  leedSiteReports: createLeedSiteReportsRouter({ assertProjectAccess, assertProjectModuleAccess, logFileUpload }),
  reportingControl: createReportingControlRouter({ assertProjectAccess }),
  dashboardIntelligence: createDashboardIntelligenceRouter({ assertProjectAccess, assertProjectModuleAccess, assertProjectFeatureAccess, getAccessibleProjectIds }),
  kpiForecast: createKpiForecastRouter({ assertProjectModuleAccess: async (user, projectId) => {
    await assertProjectModuleAccess(user, projectId, "forecast");
    return assertProjectModuleAccess(user, projectId, "kpi");
  } }),
  standardsRegister: createStandardsRegisterRouter({
    assertProjectAccess: (user, projectId) => assertProjectFeatureAccess(user, projectId, "standards"),
    getAccessibleProjectIds,
  }),
  projectStandards: createProjectStandardsRouter({
    assertProjectAccess: (user, projectId) => assertProjectFeatureAccess(user, projectId, "standards"),
    getAccessibleProjectIds,
  }),
  system: systemRouter,

  phaseEvidence: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number(), measureId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        return await db.getPhaseEvidence(input.projectId, input.measureId);
      }),

    addComment: protectedProcedure
      .input(z.object({ projectId: z.number(), measureId: z.number(), content: z.string().min(1), referenceYear: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A medida não pertence ao projecto seleccionado." });
        }
        const result = await db.addPhaseEvidence({
          measureId: input.measureId,
          projectId: input.projectId,
          type: "comment",
          content: input.content,
          createdBy: ctx.user.id,
          createdByName: ctx.user.name || ctx.user.email || "Utilizador",
          referenceYear: input.referenceYear ?? null,
        });
        return result;
      }),

    uploadFile: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        measureId: z.number(),
        filename: z.string(),
        mimeType: z.string(),
        data: z.string(), // base64
        isPhoto: z.boolean().default(false),
        category: z.string().trim().max(120).optional(),
        referenceYear: z.number().int().min(2000).max(2100).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A medida não pertence ao projecto seleccionado." });
        }
        // Security: validate file type and size
        if (!ALLOWED_FILE_TYPES.has(input.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Tipo de ficheiro não permitido" });
        if (input.data.length > MAX_FILE_SIZE_B64) throw new TRPCError({ code: "BAD_REQUEST", message: "Ficheiro demasiado grande (máx. 10MB)" });
        const buffer = Buffer.from(input.data, "base64");
        // Security: sanitize file content
        const sanitizeResult = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitizeResult.safe, sanitizeResult.threats, "phase-evidence");
        if (!sanitizeResult.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult.threats[0]}` });
        }
        const ext = input.filename.split(".").pop() || "bin";
        const timestamp = Date.now();
        const fileKey = `phase-evidence/${input.projectId}/${input.measureId}/${timestamp}.${ext}`;
        const { key, url } = await storagePut(fileKey, buffer, input.mimeType);

        const result = await db.addPhaseEvidence({
          measureId: input.measureId,
          projectId: input.projectId,
          type: input.isPhoto ? "photo" : "file",
          content: url,
          fileKey: key,
          filename: input.filename,
          mimeType: input.mimeType,
          category: input.category || null,
          createdBy: ctx.user.id,
          createdByName: ctx.user.name || ctx.user.email || "Utilizador",
          referenceYear: input.referenceYear ?? null,
        });
        return { id: result.id, url, filename: input.filename };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const evidence = await db.getPhaseEvidenceById(input.id);
        if (!evidence) throw new TRPCError({ code: "NOT_FOUND", message: "Evidência não encontrada." });
        await assertProjectModuleAccess(ctx.user, evidence.projectId, "timeline");
        await db.deletePhaseEvidence(input.id);
        return { success: true };
      }),

    updateCategory: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), category: z.string().trim().max(120).nullable() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão" });
        }
        const evidence = await db.getPhaseEvidenceById(input.id);
        if (!evidence || evidence.type !== "photo") {
          throw new TRPCError({ code: "NOT_FOUND", message: "Fotografia não encontrada." });
        }
        await assertProjectModuleAccess(ctx.user, evidence.projectId, "timeline");
        const category = input.category?.trim() || null;
        await db.updatePhaseEvidenceCategory(input.id, category);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "phase_evidence_category_updated", "phase_evidence", input.id, evidence.category ?? null, category);
        return { success: true, category };
      }),
  }),

  appSettings: router({
    get: protectedProcedure
      .input(z.object({ key: z.string() }))
      .query(async ({ ctx, input }) => {
        assertGenericSettingAllowed(input.key);
        if (!canReadAppSetting(ctx.user.role, input.key)) throw new TRPCError({ code: "FORBIDDEN" });
        const database = await db.getDb();
        if (!database) return null;
        const rows = await database.execute(sql`SELECT value FROM app_settings WHERE \`key\` = ${input.key}`);
        return (rows as any)?.[0]?.[0]?.value || null;
      }),
    getAll: protectedProcedure
      .query(async ({ ctx }) => {
        const database = await db.getDb();
        if (!database) return {};
        const rows = await database.execute(sql`SELECT \`key\`, value FROM app_settings`);
        const result: Record<string, string> = {};
        for (const r of (rows as any)?.[0] || []) {
          if (r.key === "email_smtp_pass" && ctx.user.role === "admin") result.smtpPasswordConfigured = r.value ? "true" : "false";
          if (!isDedicatedStandardsSetting(r.key) && canReadAppSetting(ctx.user.role, r.key)) result[r.key] = r.value;
        }
        return result;
      }),
    update: protectedProcedure
      .input(z.object({ key: z.string(), value: z.string() }))
      .mutation(async ({ ctx, input }) => {
        assertGenericSettingAllowed(input.key);
        if (isAdministrativeAppSetting(input.key) && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        if (isSecretAppSetting(input.key) && !input.value.trim()) return { success: true };
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await database.execute(sql`INSERT INTO app_settings (\`key\`, value) VALUES (${input.key}, ${input.value}) ON DUPLICATE KEY UPDATE value = ${input.value}`);
        return { success: true };
      }),
    uploadImage: protectedProcedure
      .input(z.object({
        key: z.string().regex(/^image_[a-z0-9_]{1,80}$/),
        filename: z.string().min(1).max(180),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        data: z.string().min(4),
      }))
      .mutation(async ({ ctx, input }) => {
        assertGenericSettingAllowed(input.key);
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        if (/[/\\\r\n\0]/.test(input.filename) || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A imagem selecionada é inválida." });
        }
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A imagem deve ter no máximo 5 MB." });
        }
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "branding-image");
        if (!sanitization.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A imagem foi rejeitada pela verificação de segurança." });
        }
        const extension = input.mimeType === "image/png" ? "png" : input.mimeType === "image/webp" ? "webp" : "jpg";
        const stored = await storagePut(`branding/${Date.now()}-${ctx.user.id}.${extension}`, buffer, input.mimeType);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await database.execute(sql`INSERT INTO app_settings (\`key\`, value) VALUES (${input.key}, ${stored.url}) ON DUPLICATE KEY UPDATE value = ${stored.url}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "branding_image_uploaded", "app_settings", null, null, JSON.stringify({ key: input.key, filename: input.filename, mimeType: input.mimeType, storageKey: stored.key }));
        return { success: true, url: stored.url, key: stored.key };
      }),
    delete: protectedProcedure
      .input(z.object({ key: z.string() }))
      .mutation(async ({ ctx, input }) => {
        assertGenericSettingAllowed(input.key);
        if (isAdministrativeAppSetting(input.key) && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        // Delete the key and all its associated presentation settings.
        await database.execute(sql`DELETE FROM app_settings WHERE \`key\` IN (${input.key}, ${input.key + "_position"}, ${input.key + "_mode"}, ${input.key + "_page"})`);
        return { success: true };
      }),
  }),

  auth: router({
    me: publicProcedure.query((opts) => {
      const u = opts.ctx.user;
      if (!u) return null;
      const passwordHash = u.passwordHash;
      // Exceção legada exclusiva de auth.me: disponibilidade, nunca o hash.
      return { ...toSafeUser(u), passwordHash: !!passwordHash };
    }),
    logout: partnerAllowedProcedure.mutation(async ({ ctx }) => {
      await db.incrementUserSessionVersion(ctx.user.id);
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      ctx.res.clearCookie(MFA_PENDING_COOKIE, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),

    // ─── Login with email + password ────────────────────────────────────────
    login: publicProcedure
      .input(z.object({ email: z.string().email(), password: z.string().min(1) }))
      .mutation(async ({ input, ctx }) => {
        const email = input.email.toLowerCase().trim();
        const rateLimitScope = `password:${email}`;
        await assertAuthenticationAttemptAllowed(ctx.req, rateLimitScope);
        const existingUsers = await db.getAllUsers();
        const user = existingUsers.find((u) => u.email?.toLowerCase().trim() === email);
        if (!user) {
          await recordAuthenticationFailure(ctx.req, rateLimitScope);
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Email ou palavra-passe incorretos." });
        }
        if ((user as any).accountStatus === "pending") {
          throw new TRPCError({ code: "FORBIDDEN", message: "A sua conta está pendente de aprovação. Contacte apoioamb@startcampus.pt" });
        }
        if ((user as any).accountStatus === "rejected") {
          throw new TRPCError({ code: "FORBIDDEN", message: "O seu pedido de acesso foi rejeitado. Contacte apoioamb@startcampus.pt" });
        }
        // Verify password
        const passwordHash = (user as any).passwordHash;
        if (!passwordHash) {
          await recordAuthenticationFailure(ctx.req, rateLimitScope);
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Conta sem palavra-passe definida. Contacte o administrador." });
        }
        const passwordValid = await bcrypt.compare(input.password, passwordHash);
        if (!passwordValid) {
          await recordAuthenticationFailure(ctx.req, rateLimitScope);
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Email ou palavra-passe incorretos." });
        }
        await clearAuthenticationFailures(ctx.req, rateLimitScope);
        // Check if 2FA is enabled
        if ((user as any).totpEnabled) {
          const pendingToken = await createMfaPendingToken(user.id);
          ctx.res.cookie(MFA_PENDING_COOKIE, pendingToken, getMfaPendingCookieOptions(ctx.req));
          return { success: true, requires2FA: true, userId: user.id, mustChangePassword: !!(user as any).mustChangePassword };
        }
        // Create session
        const sessionToken = await createLocalSessionToken(user);
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
        return { success: true, requires2FA: false, userId: user.id, mustChangePassword: !!(user as any).mustChangePassword };
      }),

    // ─── Forgot Password ─────────────────────────────────────────────────
    forgotPassword: publicProcedure
      .input(z.object({ email: z.string().email() }))
      .mutation(async ({ input }) => {
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [user] = await database.select().from(schema.users).where(eq(schema.users.email, input.email.toLowerCase().trim())).limit(1);
        if (!user) return { success: true, message: "Se o email existir no sistema, o administrador será notificado. Contacte apoioamb@startcampus.pt" };
        const crypto = await import("crypto");
        const token = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const expiry = Date.now() + 3600000;
        await database.update(schema.users).set({ passwordResetToken: tokenHash, passwordResetExpiry: expiry }).where(eq(schema.users.id, user.id));
        // The raw token is never persisted. Delivery is handled by the approved support flow.
        return { success: true, message: "Pedido de recuperação registado. Contacte apoioamb@startcampus.pt para receber as instruções de reset." };
      }),
    // ─── Reset Password with Token ──────────────────────────────────────
    resetPasswordWithToken: publicProcedure
      .input(z.object({ email: z.string().email(), token: z.string(), newPassword: z.string().min(8) }))
      .mutation(async ({ input }) => {
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [user] = await database.select().from(schema.users).where(eq(schema.users.email, input.email.toLowerCase().trim())).limit(1);
        if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "Utilizador não encontrado" });
        const u = user as any;
        const crypto = await import("crypto");
        const candidateHash = crypto.createHash("sha256").update(input.token).digest("hex");
        const storedToken = String(u.passwordResetToken || "");
        const storedBuffer = Buffer.from(storedToken);
        const candidateBuffer = Buffer.from(candidateHash);
        if (storedBuffer.length !== candidateBuffer.length || !crypto.timingSafeEqual(storedBuffer, candidateBuffer)) throw new TRPCError({ code: "BAD_REQUEST", message: "Token inválido" });
        if (u.passwordResetExpiry && Date.now() > u.passwordResetExpiry) throw new TRPCError({ code: "BAD_REQUEST", message: "Token expirado" });
        const hash = await bcrypt.hash(input.newPassword, 10);
        await database.update(schema.users).set({ passwordHash: hash, mustChangePassword: 0, passwordResetToken: null, passwordResetExpiry: null }).where(eq(schema.users.id, user.id));
        await db.incrementUserSessionVersion(user.id);
        return { success: true };
      }),
    // ─── Verify 2FA code ────────────────────────────────────────────────────
    verify2FA: publicProcedure
      .input(z.object({ userId: z.number(), code: z.string().length(6) }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserById(input.userId);
        if (!user) throw new TRPCError({ code: "NOT_FOUND" });
        const rateLimitScope = `totp:${user.id}`;
        await assertAuthenticationAttemptAllowed(ctx.req, rateLimitScope);
        if (user.accountStatus !== "active" || !await verifyMfaPendingRequest(ctx.req, user.id)) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "A sessão de verificação expirou. Volte a iniciar sessão." });
        }
        ctx.res.clearCookie(MFA_PENDING_COOKIE, { ...getSessionCookieOptions(ctx.req), maxAge: -1 });
        const totpSecret = (user as any).totpSecret;
        if (!totpSecret) throw new TRPCError({ code: "BAD_REQUEST", message: "2FA não configurado." });
        const totp = new TOTP({ secret: Secret.fromBase32(totpSecret), algorithm: "SHA1", digits: 6, period: 30 });
        const valid = totp.validate({ token: input.code, window: 1 }) !== null;
        if (!valid) {
          await recordAuthenticationFailure(ctx.req, rateLimitScope);
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Código inválido. Tente novamente." });
        }
        await clearAuthenticationFailures(ctx.req, rateLimitScope);
        const sessionToken = await createLocalSessionToken(user);
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
        return { success: true, mustChangePassword: !!(user as any).mustChangePassword };
      }),

    // ─── Register (creates pending account) ─────────────────────────────────
    register: publicProcedure
      .input(z.object({ email: z.string().email(), password: z.string().min(8), name: z.string().min(1), companyName: z.string().optional(), inviteToken: z.string().regex(/^[a-f0-9]{64}$/).optional() }))
      .mutation(async ({ input }) => {
        const email = input.email.toLowerCase().trim();
        const existingUsers = await db.getAllUsers();
        if (existingUsers.find((u) => u.email?.toLowerCase().trim() === email)) {
          return { success: true, message: "Conta criada com sucesso. Aguarde aprovação do administrador." };
        }
        if (input.inviteToken && !validAccessInvitationToken(await db.getPendingInvitationByEmail(email), input.inviteToken)) throw new TRPCError({ code: "BAD_REQUEST", message: "Convite inválido, expirado ou já utilizado. Contacte o administrador." });
        const crypto = await import("crypto");
        const openId = `email_${crypto.randomBytes(24).toString("hex")}`;
        const passwordHash = await bcrypt.hash(input.password, 10);
        const displayName = input.companyName ? `${input.name} (${input.companyName})` : input.name;
        await db.upsertUser({ openId, name: displayName, email, loginMethod: "email", role: "user" });
        const registeredUser = await db.getUserByOpenId(openId);
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`UPDATE users SET passwordHash = ${passwordHash}, mustChangePassword = 0, accountStatus = "pending" WHERE openId = ${openId}`);
        }
        if (input.inviteToken && registeredUser) {
          await applyApprovedAccessInvitation(registeredUser.id, email, input.inviteToken);
          return { success: true, message: "Convite aceite. A sua conta está ativa; já pode entrar." };
        }
        return { success: true, message: "Conta criada com sucesso. Aguarde aprovação do administrador." };
      }),

    // ─── Change password ────────────────────────────────────────────────────
    changePassword: partnerAllowedProcedure
      .input(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserById(ctx.user.id);
        if (!user) throw new TRPCError({ code: "NOT_FOUND" });
        const passwordHash = (user as any).passwordHash;
        if (passwordHash) {
          const valid = await bcrypt.compare(input.currentPassword, passwordHash);
          if (!valid) throw new TRPCError({ code: "UNAUTHORIZED", message: "Palavra-passe actual incorreta." });
        }
        const newHash = await bcrypt.hash(input.newPassword, 10);
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`UPDATE users SET passwordHash = ${newHash}, mustChangePassword = 0 WHERE id = ${ctx.user.id}`);
          await db.incrementUserSessionVersion(ctx.user.id);
        }
        return { success: true };
      }),

    // ─── Setup 2FA ──────────────────────────────────────────────────────────
    setup2FA: partnerAllowedProcedure.mutation(async ({ ctx }) => {
      const existingUser = await db.getUserById(ctx.user.id);
      if (existingUser?.totpEnabled) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "O segundo fator já está ativo. Desative-o com o código atual antes de configurar um novo dispositivo.",
        });
      }
      const secret = new Secret({ size: 20 });
      const totp = new TOTP({ issuer: "Controlo Ambiental", label: ctx.user.email || ctx.user.name || "user", secret, algorithm: "SHA1", digits: 6, period: 30 });
      const uri = totp.toString();
      const qrCode = await QRCode.toDataURL(uri);
      // Save secret temporarily (not enabled yet)
      const database = await db.getDb();
      if (database) {
        await database.execute(sql`UPDATE users SET totpSecret = ${secret.base32} WHERE id = ${ctx.user.id}`);
      }
      return { qrCode, secret: secret.base32, uri };
    }),

    // ─── Confirm 2FA setup ──────────────────────────────────────────────────
    confirm2FA: partnerAllowedProcedure
      .input(z.object({ code: z.string().length(6) }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserById(ctx.user.id);
        if (!user) throw new TRPCError({ code: "NOT_FOUND" });
        const totpSecret = (user as any).totpSecret;
        if (!totpSecret) throw new TRPCError({ code: "BAD_REQUEST", message: "Configure primeiro o 2FA." });
        const totp = new TOTP({ secret: Secret.fromBase32(totpSecret), algorithm: "SHA1", digits: 6, period: 30 });
        const valid = totp.validate({ token: input.code, window: 1 }) !== null;
        if (!valid) throw new TRPCError({ code: "UNAUTHORIZED", message: "Código inválido." });
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`UPDATE users SET totpEnabled = 1 WHERE id = ${ctx.user.id}`);
          await db.incrementUserSessionVersion(ctx.user.id);
        }
        return { success: true };
      }),

    // ─── Disable 2FA ────────────────────────────────────────────────────────
    disable2FA: partnerAllowedProcedure
      .input(z.object({ code: z.string().length(6) }))
      .mutation(async ({ ctx, input }) => {
        const user = await db.getUserById(ctx.user.id);
        const totpSecret = user?.totpSecret;
        if (!user || !user.totpEnabled || !totpSecret) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O segundo fator não está ativo nesta conta." });
        }
        const totp = new TOTP({ secret: Secret.fromBase32(totpSecret), algorithm: "SHA1", digits: 6, period: 30 });
        if (totp.validate({ token: input.code, window: 1 }) === null) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Código de autenticação inválido." });
        }
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`UPDATE users SET totpEnabled = 0, totpSecret = NULL WHERE id = ${ctx.user.id}`);
          await db.incrementUserSessionVersion(ctx.user.id);
        }
        return { success: true };
      }),

    // ─── Admin: reset user password ─────────────────────────────────────────
    adminResetPassword: protectedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const tempPassword = (await import("node:crypto")).randomBytes(18).toString("base64url");
        const hash = await bcrypt.hash(tempPassword, 10);
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`UPDATE users SET passwordHash = ${hash}, mustChangePassword = 1 WHERE id = ${input.userId}`);
          await db.incrementUserSessionVersion(input.userId);
        }
        return { success: true, tempPassword };
      }),
    // ─── Admin: delete non-admin user ───────────────────────────────────────
    deleteUser: protectedProcedure
      .input(z.object({ userId: z.number(), confirmName: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const allUsers = await db.getAllUsers();
        const targetUser = allUsers.find(u => u.id === input.userId);
        if (!targetUser) throw new TRPCError({ code: "NOT_FOUND", message: "Utilizador nao encontrado" });
        if (targetUser.role === "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Nao e possivel eliminar um administrador" });
        if ((targetUser.name || "").toLowerCase().trim() !== input.confirmName.toLowerCase().trim()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Nome nao corresponde" });
        }
        const database = await db.getDb();
        if (database) {
          await database.execute(sql`DELETE FROM users WHERE id = ${input.userId}`);
        }
        return { success: true };
      }),

    // ─── Admin: approve/reject pending accounts ─────────────────────────────
    approveAccount: protectedProcedure
      .input(z.object({ userId: z.number(), approve: z.boolean(), role: z.string().optional(), companyId: z.number().optional() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const status = input.approve ? "active" : "rejected";
        const database = await db.getDb();
        if (database) {
          const role = input.role || "user";
          const companyId = input.companyId || null;
          await database.execute(sql`UPDATE users SET accountStatus = ${status}, role = ${role}, companyId = ${companyId} WHERE id = ${input.userId}`);
          await db.incrementUserSessionVersion(input.userId);
        }
        return { success: true };
      }),

    // ─── List pending accounts (for admin) ──────────────────────────────────
    pendingAccounts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") return [];
      const database = await db.getDb();
      if (!database) return [];
      const rows = await database.execute(sql`SELECT id, name, email, createdAt FROM users WHERE accountStatus = 'pending'`);
      return (rows as any)?.[0] || [];
    }),

  }),

  // ─── LEED BD+C — scorecard, decisões de âmbito e dossiês de materiais ─────
  leed: router({
    ...createLeedElementRequirementsProcedures({ assertProjectFeatureAccess: (user, projectId) => assertProjectFeatureAccess(user, projectId, "leed"), getUserDisplayName }),
    workspace: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), certificationId: z.number().int().positive().optional() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && !["pm", "lap", "client"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "O espaço LEED está disponível apenas para perfis autorizados no projeto." });
        await assertProjectFeatureAccess(ctx.user, input.projectId, "leed");
        const certifications = await db.getLeedCertifications(input.projectId);
        const certification = input.certificationId
          ? certifications.find(item => item.id === input.certificationId)
          : certifications.find(item => item.status === "active") || certifications[0];
        if (!certification) return { certifications, certification: null, credits: [], materials: [], tasks: [], documentsByMaterial: {} };
        const [credits, materials, tasks] = await Promise.all([db.getLeedCredits(certification.id), db.getLeedMaterials(certification.id), db.getLeedTasks(certification.id)]);
        const documentLists = await Promise.all(materials.map(async material => [material.id, await db.getLeedMaterialDocuments(material.id)] as const));
        return { certifications, certification, credits, materials, tasks, documentsByMaterial: Object.fromEntries(documentLists) };
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        name: z.string().trim().min(3).max(255),
        leedSystem: z.string().trim().min(3).max(120),
        targetLevel: z.enum(["certified", "silver", "gold", "platinum"]),
        templateCertificationId: z.number().int().positive().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "pm") throw new TRPCError({ code: "FORBIDDEN" });
        await assertProjectFeatureAccess(ctx.user, input.projectId, "leed");
        if (input.templateCertificationId && !isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "A cópia de um scorecard entre projetos requer Administração ou Dono de Obra." });
        }
        const actorName = getUserDisplayName(ctx.user);
        const newId = await db.createLeedCertification({
          projectId: input.projectId,
          name: input.name,
          leedSystem: input.leedSystem,
          targetLevel: input.targetLevel,
          status: "planning",
          createdBy: ctx.user.id,
          createdByName: actorName,
        });
        if (input.templateCertificationId) {
          const source = await db.getLeedCertificationById(input.templateCertificationId);
          if (!source) throw new TRPCError({ code: "NOT_FOUND", message: "O scorecard-base não existe." });
          const sourceCredits = await db.getLeedCredits(source.id);
          await db.createLeedCredits(sourceCredits.map(({ id, createdAt, updatedAt, certificationId, deliveryStatus, evidenceStatus, deliveryDate, deliveryResponsible, projectComments, selectedForTarget, technicalStatus, sourceEvidenceUrl, ...credit }) => ({
            ...credit,
            certificationId: newId,
            deliveryStatus: "NOT PLANNED",
            evidenceStatus: "PENDING",
            deliveryDate: null,
            deliveryResponsible: null,
            projectComments: `Copiado do scorecard-base ${source.name}; validar âmbito, pontos e evidências para este projeto.`,
            selectedForTarget: false,
            technicalStatus: "not_assessed",
            sourceEvidenceUrl: null,
          })) as any);
        }
        await Promise.all(getLeedTaskTemplates().map((task) => db.createLeedTask({
          certificationId: newId,
          lifecycleStage: task.lifecycleStage,
          title: task.title,
          description: task.notes,
          cadence: task.cadence,
          responsibleName: task.responsibleName,
          externalSystem: task.externalSystem,
          createdBy: ctx.user.id,
          createdByName: actorName,
        })));
        await db.insertAuditLog(ctx.user.id, actorName, "leed_certification_created", "leed_certifications", newId, null, JSON.stringify({ projectId: input.projectId, leedSystem: input.leedSystem, targetLevel: input.targetLevel, templateCertificationId: input.templateCertificationId ?? null }));
        return { id: newId };
      }),

    importScorecard: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        filename: z.string().trim().regex(/^[^\\/\r\n\0]{1,255}\.csv$/i, "Carregue um CSV com nome válido."),
        data: z.string().min(4).max(3 * 1024 * 1024),
        name: z.string().trim().min(3).max(255).optional(),
        targetLevel: z.enum(["certified", "silver", "gold", "platinum"]).default("platinum"),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "pm") throw new TRPCError({ code: "FORBIDDEN" });
        await assertProjectFeatureAccess(ctx.user, input.projectId, "leed");
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do CSV é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024 || buffer.includes(0)) throw new TRPCError({ code: "BAD_REQUEST", message: "O CSV está vazio, excede 2 MB ou contém dados inválidos." });
        const sanitization = await sanitizeFile(buffer, "text/csv", input.filename);
        await logFileUpload(ctx.user.id, input.filename, "text/csv", sanitization.safe, sanitization.threats, "leed-scorecard-import");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "O CSV foi rejeitado pela verificação de segurança." });
        const csvText = buffer.toString("utf8").replace(/^\uFEFF/, "");
        const parsed = parseLeedScorecardCsv(csvText);
        if (parsed.credits.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Não foram encontrados créditos ou pré-requisitos no scorecard." });
        const actorName = getUserDisplayName(ctx.user);
        const stored = await storagePut(`leed/scorecards/${input.projectId}/${Date.now()}-${input.filename.replace(/[^A-Za-z0-9._-]/g, "_")}`, buffer, "text/csv");
        const hash = (await import("node:crypto")).createHash("sha256").update(buffer).digest("hex");
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const certificationId = await database.transaction(async tx => {
          const created = await tx.insert(schema.leedCertifications).values({
            projectId: input.projectId,
            name: input.name || `Scorecard LEED — ${input.filename.replace(/\.csv$/i, "")}`.slice(0, 255),
            leedSystem: parsed.leedSystem,
            targetLevel: input.targetLevel,
            status: "active",
            sourceFilename: input.filename,
            sourceFileKey: stored.key,
            sourceHash: hash,
            sourceSummaryJson: JSON.stringify(parsed.summary),
            createdBy: ctx.user.id,
            createdByName: actorName,
          });
          const id = Number(created[0].insertId);
          await tx.insert(schema.leedCredits).values(parsed.credits.map(credit => ({ ...credit, certificationId: id })) as any);
          return id;
        });
        await Promise.all(getLeedTaskTemplates().map((task) => db.createLeedTask({
          certificationId,
          lifecycleStage: task.lifecycleStage,
          title: task.title,
          description: task.notes,
          cadence: task.cadence,
          responsibleName: task.responsibleName,
          externalSystem: task.externalSystem,
          createdBy: ctx.user.id,
          createdByName: actorName,
        })));
        await db.insertAuditLog(ctx.user.id, actorName, "leed_scorecard_imported", "leed_certifications", certificationId, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, sourceHash: hash, credits: parsed.credits.length, summary: parsed.summary }));
        return { id: certificationId, creditCount: parsed.credits.length, summary: parsed.summary };
      }),

    updateCredit: protectedProcedure
      .input(z.object({
        creditId: z.number().int().positive(),
        selectedForTarget: z.boolean().optional(),
        technicalStatus: z.enum(["not_assessed", "evidence_pending", "under_review", "conform", "non_conform", "not_applicable"]).optional(),
        projectComments: z.string().trim().max(10_000).nullable().optional(),
        buildingAreas: z.array(z.enum(["estrutura", "fachada", "cobertura", "salas_servidores", "eletrico", "arrefecimento", "geradores", "agua", "conectividade", "exterior"])).max(10).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        if (ctx.user.role === "lap" && input.technicalStatus === "conform") throw new TRPCError({ code: "FORBIDDEN", message: "O LAP pode preparar o scorecard, mas a confirmação de conformidade requer revisão autorizada." });
        const credit = await db.getLeedCreditById(input.creditId);
        if (!credit) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(credit.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        if (input.technicalStatus === "conform" && (credit.creditType === "project_information" || !credit.sourceEvidenceUrl?.trim() || (input.projectComments ?? credit.projectComments ?? "").trim().length < 15)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A conformidade exige evidência ligada e uma decisão humana documentada com pelo menos 15 caracteres; informação do projeto não é um crédito." });
        }
        const { creditId, buildingAreas, ...update } = input;
        const persistedUpdate: Record<string, unknown> = { ...update };
        if (buildingAreas) persistedUpdate.buildingAreasJson = JSON.stringify(buildingAreas);
        await db.updateLeedCredit(creditId, persistedUpdate as any);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "leed_credit_updated", "leed_credits", creditId, null, JSON.stringify(persistedUpdate));
        return { success: true };
      }),

    createTask: protectedProcedure
      .input(z.object({
        certificationId: z.number().int().positive(),
        creditId: z.number().int().positive().optional(),
        lifecycleStage: z.enum(["strategy", "design", "procurement", "construction", "commissioning", "submission"]),
        title: z.string().trim().min(3).max(500),
        description: z.string().trim().max(10_000).optional(),
        cadence: z.enum(["one_off", "biweekly", "monthly", "quarterly", "on_change"]).default("one_off"),
        dueAt: z.number().int().positive().optional(),
        responsibleName: z.string().trim().max(255).optional(),
        externalSystem: z.enum(["manual", "acc", "sharepoint", "bms", "other"]).default("manual"),
        externalReferenceUrl: leedExternalUrl.optional(),
        externalReferenceLabel: z.string().trim().max(255).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const certification = await db.getLeedCertificationById(input.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        if (input.creditId) {
          const credit = await db.getLeedCreditById(input.creditId);
          if (!credit || credit.certificationId !== certification.id) throw new TRPCError({ code: "BAD_REQUEST", message: "O crédito não pertence a esta certificação." });
        }
        const actorName = getUserDisplayName(ctx.user);
        const taskId = await db.createLeedTask({
          ...input,
          dueAt: input.dueAt || null,
          description: input.description || null,
          responsibleName: input.responsibleName || null,
          externalReferenceUrl: input.externalReferenceUrl || null,
          externalReferenceLabel: input.externalReferenceLabel || null,
          createdBy: ctx.user.id,
          createdByName: actorName,
        });
        await db.insertAuditLog(ctx.user.id, actorName, "leed_task_created", "leed_tasks", taskId, null, JSON.stringify({ certificationId: certification.id, lifecycleStage: input.lifecycleStage, title: input.title, creditId: input.creditId || null }));
        return { id: taskId };
      }),
    seedTaskPlan: protectedProcedure
      .input(z.object({ certificationId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const certification = await db.getLeedCertificationById(input.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const existing = await db.getLeedTasks(certification.id);
        const existingTitles = new Set(existing.map((task) => task.title.trim().toLocaleLowerCase("pt-PT")));
        const actorName = getUserDisplayName(ctx.user);
        const missing = getLeedTaskTemplates().filter((task) => !existingTitles.has(task.title.toLocaleLowerCase("pt-PT")));
        await Promise.all(missing.map((task) => db.createLeedTask({
          certificationId: certification.id,
          lifecycleStage: task.lifecycleStage,
          title: task.title,
          description: task.notes,
          cadence: task.cadence,
          responsibleName: task.responsibleName,
          externalSystem: task.externalSystem,
          createdBy: ctx.user.id,
          createdByName: actorName,
        })));
        await db.insertAuditLog(ctx.user.id, actorName, "leed_task_plan_seeded", "leed_certifications", certification.id, null, JSON.stringify({ created: missing.length, existing: existing.length }));
        return { created: missing.length, existing: existing.length };
      }),
    seedDeliveryChecklist: protectedProcedure
      .input(z.strictObject({ certificationId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const certification = await db.getLeedCertificationById(input.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const { getLeedDeliveryChecklistTemplates } = await import("../shared/leed-delivery-checklists");
        const actor = { id: ctx.user.id, name: getUserDisplayName(ctx.user) };
        const result = await db.seedLeedDeliveryChecklist(certification.id, getLeedDeliveryChecklistTemplates(), actor);
        await db.insertAuditLog(actor.id, actor.name, "leed_delivery_checklist_seeded", "leed_certifications", certification.id, null, JSON.stringify(result));
        return result;
      }),
    updateTask: protectedProcedure
      .input(z.strictObject({
        taskId: z.number().int().positive(),
        completionNote: z.string().trim().max(10_000).nullable().optional(),
        status: z.enum(["not_started", "in_progress", "blocked", "done", "not_applicable"]).optional(),
        title: z.string().trim().min(3).max(500).optional(),
        description: z.string().trim().max(10_000).nullable().optional(),
        dueAt: z.number().int().positive().nullable().optional(),
        responsibleName: z.string().trim().max(255).nullable().optional(),
        externalSystem: z.enum(["manual", "acc", "sharepoint", "bms", "other"]).optional(),
        externalReferenceUrl: leedExternalUrl.nullable().optional(),
        externalReferenceLabel: z.string().trim().max(255).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const task = await db.getLeedTaskById(input.taskId);
        if (!task) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(task.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const { taskId, status, ...partial } = input;
        const update: Record<string, unknown> = { ...partial };
        if (status) {
          update.status = status;
          update.completedAt = status === "done" ? Date.now() : null;
          update.completedBy = status === "done" ? ctx.user.id : null;
        }
        await db.updateLeedTask(taskId, current => {
          if (/^\[LEED-CHECK:/.test(current.title)) {
            const prefix = current.title.match(/^\[LEED-CHECK:[^\]]+\]/)?.[0];
            if (input.title !== undefined && !input.title.startsWith(prefix || "[LEED-CHECK:")) throw new TRPCError({ code: "BAD_REQUEST", message: "O identificador do checklist não pode ser removido / Checklist identity cannot be removed." });
            const nextStatus = input.status ?? current.status;
            const note = input.completionNote !== undefined ? input.completionNote : current.completionNote;
            const url = input.externalReferenceUrl !== undefined ? input.externalReferenceUrl : current.externalReferenceUrl;
            if (nextStatus === "done" && (!url || !leedExternalUrl.safeParse(url).success || (note ?? "").trim().length < 15)) throw new TRPCError({ code: "BAD_REQUEST", message: "Concluir o checklist exige evidência HTTPS e nota de pelo menos 15 caracteres / Checklist completion requires HTTPS evidence and a note of at least 15 characters." });
            if (nextStatus === "not_applicable" && (note ?? "").trim().length < 15) throw new TRPCError({ code: "BAD_REQUEST", message: "Não aplicável exige motivo de pelo menos 15 caracteres / Not applicable requires a reason of at least 15 characters." });
          }
          return update as Partial<typeof schema.leedTasks.$inferInsert>;
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "leed_task_updated", "leed_tasks", taskId, null, JSON.stringify(update));
        return { success: true };
      }),

    createMaterial: protectedProcedure
      .input(createLeedMaterialInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const certification = await db.getLeedCertificationById(input.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const credits = await db.getLeedCredits(input.certificationId);
        const resolved = buildLeedProcurementCreate(input, certification.leedSystem, credits);
        const linked = credits.filter(credit => resolved.creditIds.includes(credit.id));
        if (linked.length !== resolved.creditIds.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Um dos créditos escolhidos não pertence a esta certificação." });
        const { metadata, creditIds, ...fields } = resolved;
        const id = await db.createLeedMaterial({
          ...fields,
          quantity: fields.quantity === undefined || fields.quantity === null ? null : String(fields.quantity),
          metadataJson: metadata ? JSON.stringify(metadata) : null,
          creditIdsJson: JSON.stringify(creditIds),
          requirementsSnapshot: JSON.stringify(currentLeedRequirements(linked, creditIds)),
          technicalStatus: "evidence_pending",
          createdBy: ctx.user.id,
        }, { id: ctx.user.id, name: getUserDisplayName(ctx.user) }, (currentCertification, currentCredits) => {
          if (!metadata?.procurementCategoryId) return {};
          const currentMetadata = attachConfirmedElementRequirements(metadata, fields.buildingArea as LeedBuildingArea, metadata.procurementCategoryId, currentCertification, currentCredits);
          const currentIds = Array.from(new Set(currentMetadata.elementRequirementsContext.confirmations.map(r => r.creditId)));
          return { metadataJson: JSON.stringify(currentMetadata), creditIdsJson: JSON.stringify(currentIds), requirementsSnapshot: JSON.stringify(currentLeedRequirements(currentCredits.filter(c => currentIds.includes(c.id)), currentIds)) };
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "leed_material_created", "leed_materials", id, null, JSON.stringify({ certificationId: input.certificationId, buildingArea: input.buildingArea, elementName: input.elementName, recordStatus: input.recordStatus, creditIds }));
        return { id };
      }),

    updateMaterial: protectedProcedure
      .input(updateLeedMaterialInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const material = await db.getLeedMaterialById(input.materialId);
        if (!material) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(material.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const credits = await db.getLeedCredits(certification.id);
        if (input.creditIds && credits.filter(credit => input.creditIds!.includes(credit.id)).length !== input.creditIds.length)
          throw new TRPCError({ code: "BAD_REQUEST", message: "Um dos créditos escolhidos não pertence a esta certificação." });
        const actor = { id: ctx.user.id, name: getUserDisplayName(ctx.user) };
        const updated = await db.updateLeedMaterial(material.id, (current, locked) => {
          const patch = buildLeedMaterialUpdate(current, input, locked?.credits || credits);
          const nextMetadata = readLeedMaterialMetadata(patch.metadataJson ?? current.metadataJson);
          if (!nextMetadata?.procurementCategoryId) return patch;
          const activeCertification = locked?.certification || certification;
          const currentMetadata = attachConfirmedElementRequirements(nextMetadata, (patch.buildingArea ?? current.buildingArea) as LeedBuildingArea, nextMetadata.procurementCategoryId, activeCertification, locked?.credits || credits);
          const ids = Array.from(new Set(currentMetadata.elementRequirementsContext.confirmations.map(r => r.creditId)));
          return { ...patch, metadataJson: JSON.stringify(currentMetadata), creditIdsJson: JSON.stringify(ids), requirementsSnapshot: JSON.stringify(currentLeedRequirements((locked?.credits || credits).filter(c => ids.includes(c.id)), ids)), technicalStatus: "evidence_pending", assessorConclusion: null, assessorConfidence: null };
        }, actor, "updated");
        await db.insertAuditLog(actor.id, actor.name, "leed_material_updated", "leed_materials", material.id, null, JSON.stringify({ fields: Object.keys(input).filter(key => key !== "materialId") }));
        return { success: true, material: updated };
      }),

    materialHistory: protectedProcedure
      .input(z.strictObject({ materialId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const material = await db.getLeedMaterialById(input.materialId);
        if (!material) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(material.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        return db.getLeedMaterialHistory(material.id, certification.id);
      }),

    uploadMaterialDocument: protectedProcedure
      .input(z.strictObject({
        materialId: z.number().int().positive(),
        documentType: z.enum(["datasheet", "epd", "hpd", "sds", "declaration", "test_report", "other"]),
        filename: z.string().trim().regex(/^[^\\/\r\n\0]{1,255}\.pdf$/i, "Carregue um PDF com nome válido."),
        data: z.string().min(4).max(16 * 1024 * 1024),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const material = await db.getLeedMaterialById(input.materialId);
        if (!material) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(material.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        assertLeedMaterialUploadContext(material, certification.leedSystem);
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do PDF é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        const hasPdfHeader = buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"));
        const hasPdfEnd = buffer.subarray(Math.max(0, buffer.length - 2048)).includes(Buffer.from("%%EOF"));
        if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024 || !hasPdfHeader || !hasPdfEnd || buffer.toString("base64") !== input.data) throw new TRPCError({ code: "BAD_REQUEST", message: "Carregue um PDF válido até 12 MB." });
        const sanitization = await sanitizeFile(buffer, "application/pdf", input.filename);
        await logFileUpload(ctx.user.id, input.filename, "application/pdf", sanitization.safe, sanitization.threats, "leed-material-document");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "O PDF foi rejeitado pela verificação de segurança." });
        const stored = await storagePut(`leed/materials/${certification.projectId}/${input.materialId}/${Date.now()}-${input.filename.replace(/[^A-Za-z0-9._-]/g, "_")}`, buffer, "application/pdf");
        const actor = { id: ctx.user.id, name: getUserDisplayName(ctx.user) };
        const id = await db.createLeedMaterialDocument({ materialId: input.materialId, documentType: input.documentType, fileKey: stored.key, filename: input.filename, mimeType: "application/pdf", fileSize: buffer.length, uploadedBy: actor.id, uploadedByName: actor.name }, actor);
        await db.insertAuditLog(actor.id, actor.name, "leed_material_document_uploaded", "leed_material_documents", id, null, JSON.stringify({ materialId: input.materialId, documentType: input.documentType, filename: input.filename, fileKey: stored.key }));
        return { id, url: stored.url, filename: input.filename };
      }),

    analyseMaterialDocument: protectedProcedure
      .input(z.strictObject({ documentId: z.number().int().positive(), language: z.enum(["pt", "en"]).default("pt") }))
      .mutation(async ({ ctx, input }) => {
        if (!canPrepareLeed(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const document = await db.getLeedMaterialDocumentById(input.documentId);
        if (!document) throw new TRPCError({ code: "NOT_FOUND" });
        const material = await db.getLeedMaterialById(document.materialId);
        if (!material) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(material.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const actor = { id: ctx.user.id, name: getUserDisplayName(ctx.user) };
        const procurementCredits = await db.getLeedCredits(certification.id);
        assertCurrentProcurementLinks(material, certification.leedSystem, procurementCredits);
        return withLeedAnalysisGuard(actor.id, document.id, async () => {
          const credits = await db.getLeedCredits(certification.id);
          assertCurrentProcurementLinks(material, certification.leedSystem, credits);
          const ids = parseJsonSafely<number[]>(material.creditIdsJson, []);
          const linked = credits.filter(credit => ids.includes(credit.id));
          const analysisContext = materialAnalysisContext(material, certification.leedSystem, credits, certification);
          const context = { version: certification.leedSystem, language: input.language, materialAtAnalysis: material, currentRequirements: currentLeedRequirements(linked, ids), context: analysisContext };
          await db.recordLeedMaterialDocumentAnalysis(document.id, { analysisStatus: "queued" }, actor, "analysis_started", context);
          try {
            const pdf = await extractLeedPdf(await readLeedStoredPdf(document.fileKey));
            const analysed = await analyseLeedMaterialPdf(material, linked, certification.leedSystem, pdf, input.language, { actor: { id: ctx.user.id }, documentId: document.id }, certification);
            if (analysed.version !== undefined && analysed.version !== certification.leedSystem) throw new Error("Analysis version mismatch");
            const review = { ...analysed, version: certification.leedSystem, context: analysisContext };
            const analysisJson = JSON.stringify(review);
            if (Buffer.byteLength(analysisJson, "utf8") > LEED_PDF_LIMITS.responseBytes) throw new TRPCError({ code: "BAD_REQUEST", message: "A análise com contexto excede 60 KB; reduza requisitos/metadados ou use um excerto / Analysis including context exceeds 60 KB; reduce requirements/metadata or use an excerpt." });
            await db.recordLeedMaterialDocumentAnalysis(document.id, { analysisStatus: "completed", analysisJson, analysedAt: new Date() }, actor, "analysis_completed", { ...context, pageCount: pdf.pageCount, review });
            // Deliberately no material assessment/status write: AI cannot overwrite a human conclusion.
            await db.insertAuditLog(actor.id, actor.name, "leed_material_document_analysed", "leed_material_documents", document.id, null, JSON.stringify({ materialId: material.id, confidence: review.confidence, evidenceAssessment: review.evidenceAssessment, humanReviewRequired: true }));
            return { review };
          } catch (error) {
            // Never store supplier text or raw model/provider error responses.
            await db.recordLeedMaterialDocumentAnalysis(document.id, { analysisStatus: "failed" }, actor, "analysis_failed", { ...context, error: error instanceof TRPCError ? error.message : "Não foi possível obter uma análise validada / Validated analysis unavailable." });
            if (error instanceof TRPCError) throw error;
            throw new TRPCError({ code: "BAD_GATEWAY", message: "Não foi possível obter uma análise validada. O ficheiro e as análises anteriores foram preservados / A validated analysis was unavailable; the file and previous analyses were preserved." });
          }
        });
      }),

    reviewMaterial: protectedProcedure
      .input(z.strictObject({ materialId: z.number().int().positive(), technicalStatus: z.enum(["conform", "non_conform", "evidence_pending", "not_applicable"]), conclusion: z.string().trim().min(15).max(10_000), documentIds: z.array(z.number().int().positive()).max(80).refine(ids => new Set(ids).size === ids.length, "Documentos duplicados / Duplicate documents.").default([]), evidenceReference: z.string().trim().max(1000).optional(), confirmed: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "pm") throw new TRPCError({ code: "FORBIDDEN" });
        const material = await db.getLeedMaterialById(input.materialId);
        if (!material) throw new TRPCError({ code: "NOT_FOUND" });
        const certification = await db.getLeedCertificationById(material.certificationId);
        if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectFeatureAccess(ctx.user, certification.projectId, "leed");
        const credits = await db.getLeedCredits(certification.id);
        if (input.technicalStatus === "conform") assertCurrentProcurementLinks(material, certification.leedSystem, credits);
        const documents = input.technicalStatus === "conform" || input.documentIds.length ? await db.getLeedMaterialDocuments(material.id) : [];
        if (input.documentIds.some(id => !documents.some(document => document.id === id && document.materialId === material.id))) throw new TRPCError({ code: "BAD_REQUEST", message: "Documento não pertence a este material / Document does not belong to this material." });
        if (input.technicalStatus === "conform") assertLeedMaterialConformEvidence(material, documents, credits, certification.leedSystem, input, certification);
        const details = { status: input.technicalStatus, conclusion: input.conclusion, documentIds: input.documentIds, evidenceReference: input.evidenceReference || null, confirmed: input.confirmed === true, context: materialAnalysisContext(material, certification.leedSystem, credits, certification), selectedDocuments: documents.filter(document => input.documentIds.includes(document.id)) };
        await db.updateLeedMaterial(material.id, (current, locked) => {
          assertLeedMaterialReviewSnapshot(current, material, certification.leedSystem, credits);
          if (locked && (locked.version !== certification.leedSystem || JSON.stringify(materialAnalysisContext(current, locked.version, locked.credits, locked.certification)) !== JSON.stringify(details.context))) throw new TRPCError({ code: "CONFLICT", message: "A versão ou requisitos mudaram; releia o dossiê / Version or requirements changed; reload the dossier." });
          if (input.technicalStatus === "conform") {
            assertCurrentProcurementLinks(current, locked?.version || certification.leedSystem, locked?.credits || credits);
            // Detect uploads/reanalysis after the initial read, even if material
            // status and second-resolution updatedAt happen to be unchanged.
            if (locked && JSON.stringify(locked.documents.map(document => [document.id, document.analysisStatus, document.analysisJson, document.fileKey]).sort()) !== JSON.stringify(documents.map(document => [document.id, document.analysisStatus, document.analysisJson, document.fileKey]).sort())) throw new TRPCError({ code: "CONFLICT", message: "Os documentos mudaram durante a revisão / Documents changed during review." });
            assertLeedMaterialConformEvidence(current, locked?.documents || documents, locked?.credits || credits, locked?.version || certification.leedSystem, input, locked?.certification || certification);
          }
          return { technicalStatus: input.technicalStatus, assessorConclusion: input.conclusion, assessorConfidence: null };
        }, { id: ctx.user.id, name: getUserDisplayName(ctx.user) }, "human_reviewed", details);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "leed_material_human_reviewed", "leed_materials", material.id, null, JSON.stringify({ status: input.technicalStatus, conclusion: input.conclusion, documentIds: input.documentIds, evidenceReference: input.evidenceReference || null, confirmed: input.confirmed === true, version: certification.leedSystem }));
        return { success: true };
      }),
  }),
  // ─── Companies ───────────────────────────────────────────────────────────
  companies: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const [companies, partnerProfiles] = await Promise.all([db.getAllCompanies(), db.getPartnerCompanyProfiles()]);
      let visible = companies;
      if (!isAdminOrDono(ctx.user.role)) {
        const projectIds = ctx.user.role === "user" ? [] : await getAccessibleProjectIds(ctx.user);
        const projectCompanies = await Promise.all(projectIds.map(id => db.getCompaniesForProject(id)));
        const allowed = new Set(projectCompanies.flat().map(company => company.id));
        if (ctx.user.companyId) allowed.add(ctx.user.companyId);
        visible = companies.filter(company => allowed.has(company.id));
      }
      return visible.map(company => {
        const profile = partnerProfiles.find(item => item.companyId === company.id);
        const parent = profile ? visible.find(item => item.id === profile.parentCompanyId) : null;
        return { ...company, parentCompanyId: profile?.parentCompanyId ?? null, parentCompanyName: parent?.shortName ?? parent?.name ?? null, allowKpi: !!profile?.allowKpi, allowWaste: !!profile?.allowWaste };
      });
    }),
    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.companyId !== input.id) {
          const projectIds = ctx.user.role === "user" ? [] : await getAccessibleProjectIds(ctx.user);
          const companies = await Promise.all(projectIds.map(id => db.getCompaniesForProject(id)));
          if (!companies.some(rows => rows.some(company => company.id === input.id))) throw new TRPCError({ code: "NOT_FOUND" });
        }
        return db.getCompanyById(input.id);
      }),
    create: adminProcedure
      .input(z.object({
        name: z.string().trim().min(2), shortName: z.string().trim().min(2),
        companyType: z.enum(["ee", "ee_partner", "rap", "dono_obra", "raa", "pm", "observador"]).default("ee"),
        projectIds: z.array(z.number().int().positive()).min(1, "Seleccione pelo menos um projecto."),
        parentCompanyId: z.number().int().positive().optional(), allowKpi: z.boolean().default(false), allowWaste: z.boolean().default(false),
      }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        if (input.companyType === "ee_partner") {
          if (!input.parentCompanyId || (!input.allowKpi && !input.allowWaste)) throw new TRPCError({ code: "BAD_REQUEST", message: "Uma EEP exige EE principal e acesso a KPI e/ou Resíduos." });
          const parent = await db.getCompanyById(input.parentCompanyId);
          const allowed = await db.getProjectsForCompany(input.parentCompanyId);
          const allowedIds = new Set(allowed.map(item => item.projectId));
          if (parent?.companyType !== "ee" || input.projectIds.some(id => !allowedIds.has(id))) throw new TRPCError({ code: "FORBIDDEN", message: "A EEP só pode receber projectos da EE principal seleccionada." });
        }
        const created = await db.createCompany({ name: input.name, shortName: input.shortName, companyType: input.companyType });
        await db.setCompanyProjects(created.id, input.projectIds);
        if (input.companyType === "ee_partner") await db.upsertPartnerCompanyProfile({ companyId: created.id, parentCompanyId: input.parentCompanyId!, allowKpi: input.allowKpi, allowWaste: input.allowWaste, active: true, configuredBy: ctx.user.id });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "company_created", "companies", created.id, null, JSON.stringify(input));
        return created;
      }),
    update: adminProcedure
      .input(z.object({ id: z.number(), name: z.string().optional(), shortName: z.string().optional(), active: z.number().optional(), companyType: z.enum(["ee", "ee_partner", "rap", "dono_obra", "raa", "pm", "observador"]).optional() }))
      .mutation(async ({ input, ctx }) => {
        assertAdminOnly(ctx.user);
        const { id, ...data } = input;
        const existing = await db.getCompanyById(id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Empresa não encontrada." });
        if (data.companyType && data.companyType !== existing.companyType) throw new TRPCError({ code: "BAD_REQUEST", message: "O tipo de empresa não pode ser alterado. Crie a empresa com o tipo correcto." });
        await db.updateCompany(id, data);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "company_updated", "companies", id, JSON.stringify(existing), JSON.stringify(data));
        return { success: true };
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        assertAdminOnly(ctx.user);
        const database = await db.getDb();
        if (database) {
          const counts = await database.execute(sql`SELECT
            (SELECT COUNT(*) FROM weekly_submissions WHERE companyId = ${input.id} AND status <> 'deleted') AS weeklyCount,
            (SELECT COUNT(*) FROM waste_egars WHERE companyId = ${input.id}) AS wasteCount,
            (SELECT COUNT(*) FROM kpi_submissions WHERE companyId = ${input.id}) AS kpiCount,
            (SELECT COUNT(*) FROM partner_company_profiles WHERE parentCompanyId = ${input.id} AND active = 1) AS childCount`);
          const row = ((counts as any)?.[0]?.[0] ?? {}) as Record<string, number>;
          if (Number(row.weeklyCount) + Number(row.wasteCount) + Number(row.kpiCount) > 0) throw new TRPCError({ code: "CONFLICT", message: "A empresa tem dados históricos. Desactive-a em vez de a eliminar." });
          if (Number(row.childCount) > 0) throw new TRPCError({ code: "CONFLICT", message: "A empresa tem EEP associadas. Reatribua ou desactive essas EEP antes de eliminar." });
          await database.transaction(async tx => {
            await tx.execute(sql`DELETE FROM project_users WHERE userId IN (SELECT id FROM users WHERE companyId = ${input.id})`);
            await tx.execute(sql`DELETE FROM partner_access_profiles WHERE userId IN (SELECT id FROM users WHERE companyId = ${input.id})`);
            await tx.execute(sql`UPDATE users SET companyId = NULL, role = 'user' WHERE companyId = ${input.id}`);
            await tx.execute(sql`DELETE FROM invitations WHERE companyId = ${input.id}`);
            await tx.execute(sql`DELETE FROM partner_company_profiles WHERE companyId = ${input.id}`);
            await tx.execute(sql`DELETE FROM project_companies WHERE companyId = ${input.id}`);
            await tx.execute(sql`DELETE FROM companies WHERE id = ${input.id}`);
          });
          await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "company_deleted", "companies", input.id, null, null);
        }
        return { success: true };
      }),
  }),

  // ─── Users Management (Admin / Dono de Obra) ──────────────────────────────
  users: router({
    list: adminProcedure.query(async ({ ctx }) => {
      assertAdminOnly(ctx.user);
      return (await db.getAllUsers()).map(toSafeUser);
    }),
    assignCompany: adminProcedure
      .input(z.object({ userId: z.number(), companyId: z.number().nullable() }))
      .mutation(async ({ input, ctx }) => {
        assertAdminOnly(ctx.user);
        const userBefore = await db.getUserById(input.userId);
        if (!userBefore) throw new TRPCError({ code: "NOT_FOUND", message: "Utilizador não encontrado." });
        const assignedCompany = input.companyId ? await db.getCompanyById(input.companyId) : null;
        if (input.companyId && !assignedCompany) throw new TRPCError({ code: "NOT_FOUND", message: "Empresa não encontrada." });
        await db.updateUserCompany(input.userId, input.companyId);
        // Auto-assign role based on company type
        if (input.companyId) {
          // Never demote an admin when assigning company
          const targetUser = await db.getUserById(input.userId);
          if (targetUser?.role !== "admin" && assignedCompany) {
            const roleMap: Record<string, string> = {
              ee: "ee",
              ee_partner: "ee_partner",
              rap: "rap",
              dono_obra: "dono_obra",
              raa: "raa",
              pm: "pm",
              observador: "observador",
            };
            const newRole = (roleMap[assignedCompany.companyType] || "user") as "user" | "admin" | "ee" | "ee_partner" | "raa" | "rap" | "dono_obra" | "observador" | "pm" | "lap" | "client" | "op";
            await db.updateUserRole(input.userId, newRole);
          }
        }
        const userAfter = await db.getUserById(input.userId);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "user_company_assigned", "users", input.userId, JSON.stringify({ companyId: userBefore.companyId ?? null, role: userBefore.role }), JSON.stringify({ companyId: userAfter?.companyId ?? null, role: userAfter?.role ?? null }));
        return { success: true };
      }),
    updateRole: adminProcedure
      .input(z.object({ userId: z.number(), role: z.enum(["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]) }))
      .mutation(async ({ input, ctx }) => {
        assertAdminOnly(ctx.user);
        // Only admin can promote to admin or dono_obra
        if ((input.role === "admin" || input.role === "dono_obra") && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem atribuir o papel de Admin ou Dono de Obra." });
        }
        // Prevent demoting an admin unless the requester is also an admin
        const targetUser = await db.getUserById(input.userId);
        if (targetUser?.role === "admin" && input.role !== "admin") {
          // Only admins can manage other admin roles
          throw new TRPCError({ code: "FORBIDDEN", message: "Não é possível remover o papel de Admin a outro administrador." });
        }
        // Prevent dono_obra from changing another dono_obra
        if (targetUser?.role === "dono_obra" && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem alterar o papel de um Dono de Obra." });
        }
        await db.updateUserRole(input.userId, input.role);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "user_role_updated", "users", input.userId, JSON.stringify({ role: targetUser?.role ?? null }), JSON.stringify({ role: input.role }));
        return { success: true };
      }),
  }),

  // ─── EE Partner configuration ─────────────────────────────────────────────
  partners: router({
    myAccess: partnerAllowedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "ee_partner") return null;
      const profile = await getActivePartnerProfile(ctx.user);
      const [parentCompany, partnerCompany] = await Promise.all([
        db.getCompanyById(profile!.parentCompanyId),
        ctx.user.companyId ? db.getCompanyById(ctx.user.companyId) : Promise.resolve(undefined),
      ]);
      return {
        parentCompanyId: profile!.parentCompanyId,
        parentCompanyName: parentCompany?.shortName ?? parentCompany?.name ?? null,
        companyId: ctx.user.companyId,
        companyName: partnerCompany?.shortName ?? partnerCompany?.name ?? null,
        allowKpi: !!profile!.allowKpi,
        allowWaste: !!profile!.allowWaste,
        active: !!profile!.active,
      };
    }),
    list: adminProcedure.query(async () => {
      const [allUsers, allCompanies, profiles, assignments, allProjects] = await Promise.all([
        db.getAllUsers(),
        db.getAllCompanies(),
        db.getPartnerAccessProfiles(),
        db.getAllUserProjectAssignments(),
        db.getAllProjects(),
      ]);
      return allUsers.filter(user => user.role === "ee_partner").map(user => {
        const profile = profiles.find(item => item.userId === user.id);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          companyId: user.companyId,
          companyName: allCompanies.find(company => company.id === user.companyId)?.shortName ?? null,
          parentCompanyId: profile?.parentCompanyId ?? null,
          parentCompanyName: allCompanies.find(company => company.id === profile?.parentCompanyId)?.shortName ?? null,
          allowKpi: !!profile?.allowKpi,
          allowWaste: !!profile?.allowWaste,
          active: profile?.active ?? false,
          projectIds: assignments.filter(item => item.userId === user.id).map(item => item.projectId),
          projects: assignments.filter(item => item.userId === user.id).map(item => allProjects.find(project => project.id === item.projectId)).filter(Boolean),
        };
      });
    }),
    configure: adminProcedure
      .input(z.object({
        userId: z.number().int().positive(),
        parentCompanyId: z.number().int().positive(),
        allowKpi: z.boolean(),
        allowWaste: z.boolean(),
        active: z.boolean().default(true),
        projectIds: z.array(z.number().int().positive()),
      }))
      .mutation(async ({ ctx, input }) => {
        const targetUser = await db.getUserById(input.userId);
        if (!targetUser || targetUser.role !== "ee_partner") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um utilizador com o papel EEP — Entidade Executante Parceira." });
        }
        if (!targetUser.companyId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O parceiro deve estar associado à sua empresa subcontratada." });
        }
        const [partnerCompany, parentCompany, parentAssignments] = await Promise.all([
          db.getCompanyById(targetUser.companyId),
          db.getCompanyById(input.parentCompanyId),
          db.getProjectsForCompany(input.parentCompanyId),
        ]);
        if (partnerCompany?.companyType !== "ee_partner") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A empresa do utilizador deve ser do tipo EEP — Entidade Executante Parceira." });
        }
        if (parentCompany?.companyType !== "ee") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A empresa principal deve ser uma EE." });
        }
        const parentProjectIds = new Set(parentAssignments.map(item => item.projectId));
        if (input.projectIds.some(projectId => !parentProjectIds.has(projectId))) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Um parceiro não pode receber projectos fora do âmbito da EE principal." });
        }
        await db.upsertPartnerAccessProfile({
          userId: input.userId,
          parentCompanyId: input.parentCompanyId,
          allowKpi: input.allowKpi,
          allowWaste: input.allowWaste,
          active: input.active,
          configuredBy: ctx.user.id,
        });
        await db.setUserProjects(input.userId, input.projectIds);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "partner_access_configured", "users", input.userId, null, JSON.stringify(input));
        return { success: true };
      }),
  }),

  eepRequests: router({
    mine: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas uma EE pode submeter pedidos EEP." });
      return db.getEepRequests({ parentCompanyId: ctx.user.companyId });
    }),
    create: protectedProcedure.input(z.object({
      companyName: z.string().trim().min(2).max(255), shortName: z.string().trim().min(2).max(50),
      allowKpi: z.boolean(), allowWaste: z.boolean(), projectIds: z.array(z.number().int().positive()).min(1),
      users: z.array(z.object({ fullName: z.string().trim().min(2).max(255), email: z.string().email() })).min(1).max(20),
    })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas uma EE pode submeter pedidos EEP." });
      if (!input.allowKpi && !input.allowWaste) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione acesso a KPI e/ou Resíduos." });
      const company = await db.getCompanyById(ctx.user.companyId);
      const allowed = await db.getProjectsForCompany(ctx.user.companyId);
      const allowedIds = new Set(allowed.map(item => item.projectId));
      if (company?.companyType !== "ee" || input.projectIds.some(id => !allowedIds.has(id))) throw new TRPCError({ code: "FORBIDDEN", message: "Só pode pedir EEP para projectos da sua EE." });
      const emails = input.users.map(user => user.email.toLowerCase().trim());
      if (new Set(emails).size !== emails.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Não repita o mesmo email no pedido." });
      const allUsers = await db.getAllUsers(); const allInvites = await db.getAllInvitations(); const allCompanies = await db.getAllCompanies();
      if (allCompanies.some(item => item.shortName.toLowerCase() === input.shortName.toLowerCase())) throw new TRPCError({ code: "CONFLICT", message: "Já existe uma empresa com esta sigla." });
      if (emails.some(email => allUsers.some(user => user.email?.toLowerCase() === email) || allInvites.some(invite => invite.email.toLowerCase() === email && invite.status === "pending"))) throw new TRPCError({ code: "CONFLICT", message: "Um dos emails já tem conta ou convite pendente." });
      const requestId = await db.createEepRequest({ requestedByUserId: ctx.user.id, parentCompanyId: ctx.user.companyId, companyName: input.companyName, shortName: input.shortName, allowKpi: input.allowKpi, allowWaste: input.allowWaste, projectIdsJson: JSON.stringify(input.projectIds) }, input.users.map((user, index) => ({ fullName: user.fullName, email: emails[index] })));
      await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "eep_request_created", "eep_requests", requestId, null, JSON.stringify({ ...input, users: input.users.map(user => ({ ...user, email: user.email.toLowerCase().trim() })) }));
      return { success: true, requestId };
    }),
    list: adminProcedure.query(async () => db.getEepRequests()),
    approve: adminProcedure.input(z.object({ id: z.number().int().positive(), notes: z.string().trim().max(2000).optional() })).mutation(async ({ ctx, input }) => {
      const request = await db.getEepRequestById(input.id); if (!request || request.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Pedido inexistente ou já decidido." });
      const users = await db.getEepRequestUsers(input.id); const allInvites = await db.getAllInvitations(); const allUsers = await db.getAllUsers(); const allCompanies = await db.getAllCompanies();
      if (allCompanies.some(item => item.shortName.toLowerCase() === request.shortName.toLowerCase())) throw new TRPCError({ code: "CONFLICT", message: "Já existe uma empresa com esta sigla." });
      if (users.some(item => allUsers.some(user => user.email?.toLowerCase() === item.email) || allInvites.some(invite => invite.email.toLowerCase() === item.email && invite.status === "pending"))) throw new TRPCError({ code: "CONFLICT", message: "Um dos emails já tem conta ou convite pendente." });
      const result = await db.approveEepRequest(input.id, ctx.user.id, input.notes ?? null); if (!result) throw new TRPCError({ code: "CONFLICT", message: "O pedido já foi decidido." });
      await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "eep_request_approved", "eep_requests", input.id, null, JSON.stringify({ companyId: result.companyId }));
      return { success: true, companyId: result.companyId };
    }),
    reject: adminProcedure.input(z.object({ id: z.number().int().positive(), notes: z.string().trim().min(3).max(2000) })).mutation(async ({ ctx, input }) => {
      if (!await db.rejectEepRequest(input.id, ctx.user.id, input.notes)) throw new TRPCError({ code: "CONFLICT", message: "O pedido já foi decidido." });
      await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "eep_request_rejected", "eep_requests", input.id, null, input.notes);
      return { success: true };
    }),
  }),

  accessRequests: createAccessRequestRouter(getAccessibleProjectIds),
  // ─── Invitations ────────────────────────────────────────────────────────────
  invitations: router({
    list: adminProcedure.query(async ({ ctx }) => {
      assertAdminOnly(ctx.user);
      const allInvitations = await db.getAllInvitations();
      const allCompanies = await db.getAllCompanies();
      return allInvitations.map((inv) => ({
        ...inv,
        companyName: allCompanies.find((c) => c.id === inv.companyId)?.shortName || "—",
      }));
    }),
    create: adminProcedure
      .input(z.object({
        inviteeName: z.string().trim().min(2, "Indique o nome da pessoa.").max(255),
        email: z.string().email(),
        companyId: z.number(),
        role: z.enum(["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"]),
      }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        // Check if there's already a pending invitation for this email
        const inviteeName = input.inviteeName.trim();
        const normalizedEmail = input.email.toLowerCase().trim();
        const existing = await db.getPendingInvitationByEmail(normalizedEmail);
        if (existing) {
          throw new TRPCError({ code: "CONFLICT", message: "Já existe um convite pendente para este email." });
        }
        const created = await db.createInvitation({
          inviteeName,
          email: normalizedEmail,
          companyId: input.companyId,
          role: input.role,
          invitedBy: ctx.user.id,
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "invitation_created", "invitations", (created as any)?.[0]?.insertId ?? null, null, JSON.stringify({ email: normalizedEmail, companyId: input.companyId, role: input.role }));
        // Send invitation email (async, don't block)
        try {
          const company = await db.getCompanyById(input.companyId);
          const roleLabels: Record<string, string> = {
            user: "Utilizador", admin: "Administrador", ee: "Entidade Executante", ee_partner: "EEP — Entidade Executante Parceira",
            raa: "RAA", rap: "RAP", dono_obra: "Dono de Obra", observador: "Observador", lap: "LEED AP", client: "Cliente", op: "Operation Partner",
          };
          sendInvitationEmail(
            normalizedEmail, inviteeName,
            company?.shortName || company?.name || "—",
            roleLabels[input.role] || input.role,
            ctx.user.name || ctx.user.email || "Admin"
          ).catch(() => {});
        } catch {}
        return { success: true, emailSent: true };
      }),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        assertAdminOnly(ctx.user);
        await db.deleteInvitation(input.id);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "invitation_deleted", "invitations", input.id, null, null);
        return { success: true };
      }),
  }),

  // ─── Sections & Measures ───────────────────────────────────────────────────
  sections: router({
    list: protectedProcedure.input(z.object({ projectId: z.number(), catalogueScope: z.enum(["weekly", "dcape"]).default("weekly") })).query(async ({ ctx, input }) => {
      await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
      return db.getProjectSections(input.projectId, input.catalogueScope);
    }),
  }),

  measures: router({
    list: protectedProcedure.input(z.object({ projectId: z.number(), catalogueScope: z.enum(["weekly", "dcape"]).default("weekly") })).query(async ({ ctx, input }) => {
      await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
      return db.getProjectMeasures(input.projectId, input.catalogueScope);
    }),
    bySection: protectedProcedure
      .input(z.object({ projectId: z.number(), sectionId: z.number(), catalogueScope: z.enum(["weekly", "dcape"]).default("weekly") }))
      .query(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
        const section = (await db.getProjectSections(input.projectId, input.catalogueScope)).find(item => item.id === input.sectionId);
        if (!section) throw new TRPCError({ code: "NOT_FOUND", message: "Secção não encontrada neste projeto." });
        return db.getMeasuresBySection(input.sectionId, input.projectId, input.catalogueScope);
      }),
    create: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        catalogueScope: z.enum(["weekly", "dcape"]).default("weekly"),
        number: z.string().min(1),
        description: z.string().min(1),
        responsible: z.string().default("DO"),
        sectionId: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
       if (!isAdminOrDono(ctx.user.role)) {
         throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra" });
       }
       await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
       const section = (await db.getProjectSections(input.projectId, input.catalogueScope)).find(item => item.id === input.sectionId);
       if (!section) throw new TRPCError({ code: "NOT_FOUND", message: "Secção não encontrada neste projeto." });
       const id = await db.createMeasure({
         projectId: input.projectId,
         catalogueScope: input.catalogueScope,
         number: input.number,
         description: input.description,
         responsible: input.responsible,
         sectionId: input.sectionId,
       });
       return { id };
     }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        projectId: z.number(),
        catalogueScope: z.enum(["weekly", "dcape"]).default("weekly"),
        number: z.string().optional(),
        description: z.string().optional(),
        responsible: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin pode editar medidas" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
        const measure = await db.getMeasureById(input.id, input.projectId, input.catalogueScope);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada neste projeto." });
        await db.updateMeasure(input.id, { number: input.number, description: input.description, responsible: input.responsible });
        return { success: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number(), projectId: z.number(), catalogueScope: z.enum(["weekly", "dcape"]).default("weekly") }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin pode eliminar medidas" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, input.catalogueScope === "weekly" ? "ficha" : "timeline");
        const measure = await db.getMeasureById(input.id, input.projectId, input.catalogueScope);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada neste projeto." });
        await db.deleteMeasure(input.id);
        return { success: true };
      }),
  }),

  // ─── Weekly Submissions ────────────────────────────────────────────────────
  submissions: router({
    // Create or get existing submission for a week
    createOrGet: protectedProcedure
      .input(z.object({ weekNumber: z.number(), weekYear: z.number(), weekStartDate: z.string(), weekEndDate: z.string(), projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const user = ctx.user;
        if (!canSubmitForms(user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para criar fichas." });
        }
        if (!input.projectId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um projeto específico para criar uma ficha." });
        }
        await assertProjectModuleAccess(user, input.projectId, "ficha");
        if (!user.companyId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Utilizador não está associado a nenhuma empresa." });
        }

        // Limit to 5 open drafts
        const drafts = await db.getDraftCountForCompany(user.companyId);
        if (drafts >= 5) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Limite de 5 fichas em rascunho atingido. Submeta ou elimine fichas existentes." });
        }

        // Check if already exists
        const existing = await db.getSubmissionForWeek(user.companyId, input.weekNumber, input.weekYear, input.projectId);
        if (existing) return existing;

        // Capture the previous ficha before creating this week. Querying after
        // the insert would find the new empty draft and silently disable the
        // promised pre-load of the last submitted record.
        const latest = await db.getLatestSubmissionForCompany(user.companyId, input.projectId);

        // Create new
        const { id } = await db.createWeeklySubmission({
          companyId: user.companyId,
          projectId: input.projectId ?? null,
          weekNumber: input.weekNumber,
          weekYear: input.weekYear,
          weekStartDate: input.weekStartDate,
          weekEndDate: input.weekEndDate,
          createdBy: user.id,
        });

        // Pre-fill from the last ficha of the same company and project.
        if (latest) {
          const prevResponses = await db.getResponsesBySubmission(latest.id);
          const weeklyMeasureIds = new Set(
            (await db.getProjectMeasures(input.projectId, "weekly")).map((measure) => measure.id),
          );
          const weeklyResponses = prevResponses.filter((response) => weeklyMeasureIds.has(response.measureId));
          if (weeklyResponses.length > 0) {
            await db.bulkUpsertResponses(
              id,
              weeklyResponses.map((r) => ({
                measureId: r.measureId,
                status: r.status,
                observations: r.observations ?? null,
              }))
            );
          }
        }

        return db.getSubmissionById(id);
      }),

    // Get submission by ID
    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.id);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return sub;
      }),

    // List submissions for current user's company
    mySubmissions: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user.companyId) return [];
      const projectIds = await getAccessibleModuleProjectIds(ctx.user, "ficha");
      return db.getSubmissionsByProjectIds(projectIds, undefined, ctx.user.companyId);
    }),

    // Admin/Dono/RAA: list all submissions
    listAll: protectedProcedure
      .input(z.object({ companyId: z.number().optional(), year: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && !["raa", "observador", "pm"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        return db.getSubmissionsByProjectIds(await getAccessibleModuleProjectIds(ctx.user, "ficha"), input?.year, input?.companyId);
      }),

    // Submit (finalize) - EE/RAP can submit
    submit: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.id);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        if (sub.projectId) await assertProjectModuleAccess(ctx.user, sub.projectId, "ficha");
        // Only the creator or admin can submit
        if (!isAdminOrDono(ctx.user.role) && sub.createdBy !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o criador ou admin pode submeter esta ficha." });
        }
        // Não gravar N/A artificial nas medidas de outras entidades. A RAA
        // revê apenas as respostas efetivamente submetidas por cada EE/RAP;
        // N/A fica reservado a uma escolha expressa numa medida atribuída.
        await db.submitWeeklySubmission(input.id, ctx.user.id);
        // Send email notification to RAA users (async, don't block)
        try {
          const project = sub.projectId ? await db.getProjectById(sub.projectId) : null;
          const companyForNotif = sub.companyId ? await db.getCompanyById(sub.companyId) : null;
          // Use configured notification recipients for this project, fallback to all RAA/admin/DO
          let raaEmails: string[] = [];
          if (sub.projectId) {
            const recipients = await db.getNotificationRecipients(sub.projectId, "submission");
            raaEmails = recipients.filter((r: any) => r.userEmail).map((r: any) => r.userEmail!);
          }
          // Only send if there are configured recipients (no fallback = no spam)
          if (raaEmails.length > 0) {
            sendFichaSubmittedNotification(
              input.id, sub.weekNumber, sub.weekYear,
              companyForNotif?.shortName || "—", project?.code || "—", raaEmails
            ).catch(() => {});
          }
        } catch {}
        return { success: true };
      }),

    // Resubmit after rejection - EE/RAP can resubmit
    resubmit: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.id);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        if (sub.projectId) await assertProjectModuleAccess(ctx.user, sub.projectId, "ficha");
        if (sub.status !== "rejected") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Só fichas rejeitadas podem ser re-submetidas." });
        }
        // Only the creator or admin can resubmit
        if (!isAdminOrDono(ctx.user.role) && sub.createdBy !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o criador ou admin pode resubmeter esta ficha." });
        }
        await db.resubmitSubmission(input.id, ctx.user.id);
        return { success: true };
      }),

    // Delete submission - only creator or admin can delete, only draft/rejected
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.id);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        if (sub.projectId) await assertProjectModuleAccess(ctx.user, sub.projectId, "ficha");
        // Non-admin users can only delete draft or rejected fichas
        if (!isAdminOrDono(ctx.user.role) && sub.status !== "draft" && sub.status !== "rejected") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Apenas fichas em rascunho ou rejeitadas podem ser eliminadas." });
        }
        // Only creator or admin can delete
        if (!isAdminOrDono(ctx.user.role) && sub.createdBy !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o criador ou admin pode eliminar esta ficha." });
        }
        // Log the deletion before deleting
        const company = sub.companyId ? await db.getCompanyById(sub.companyId) : null;
        await db.createDeletionLog({
          submissionId: input.id,
          projectId: sub.projectId || null,
          weekNumber: sub.weekNumber,
          weekYear: sub.weekYear,
          companyId: sub.companyId,
          companyName: company?.shortName || null,
          createdBy: sub.createdBy || null,
          deletedBy: ctx.user.id,
          deletedByName: ctx.user.name || null,
          deletedByEmail: ctx.user.email || null,
        });
        await db.softDeleteWeeklySubmission(input.id, ctx.user.id);
        // Send email notification to the submitter
        try {
          if (sub.createdBy) {
            const creator = await db.getUserById(sub.createdBy);
            if (creator?.email) {
              const { sendFichaDeletedNotification } = await import("./email");
              await sendFichaDeletedNotification(
                creator.email,
                company?.shortName || "?",
                sub.weekNumber,
                sub.weekYear,
                ctx.user.name || ctx.user.email || "Admin",
                new Date().toLocaleString("pt-PT")
              );
            }
          }
        } catch (e) { console.error("Email notification failed:", e); }
        return { success: true };
      }),

    // Recover a soft-deleted submission - only creator or admin, within 21 days
    recover: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.id);
        if (!sub) {
          // Submission was permanently deleted before soft-delete was implemented
          // Mark the log as irrecoverable
          await db.markDeletionLogRecovered(input.id);
          throw new TRPCError({ code: "NOT_FOUND", message: "Esta ficha foi eliminada permanentemente e não pode ser recuperada." });
        }
        if (sub.status !== "deleted") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Esta ficha não está eliminada." });
        }
        // Check 21-day recovery window
        const deletedAt = sub.deletedAt;
        if (!deletedAt) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Data de eliminação não encontrada." });
        }
        const daysSinceDeletion = (Date.now() - deletedAt) / (1000 * 60 * 60 * 24);
        if (daysSinceDeletion > 21) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O prazo de 21 dias para recuperação expirou." });
        }
        // Only creator or admin can recover
        if (!isAdminOrDono(ctx.user.role) && sub.createdBy !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o criador ou admin pode recuperar esta ficha." });
        }
        await db.recoverWeeklySubmission(input.id);
        // Mark the deletion log as recovered
        await db.markDeletionLogRecovered(input.id);
        return { success: true };
      }),

    // Review (approve/reject) - RAA/Admin/Dono can review
    review: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(["approved", "rejected"]),
        notes: z.string().nullable(),
        measureReviews: z.array(z.object({
          measureId: z.number(),
          verdict: z.enum(["ok", "nok"]),
          comment: z.string().nullable(),
        })).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!canReview(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para rever fichas." });
        }
        const sub = await db.getSubmissionById(input.id);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReviewAccess(ctx.user, sub);
        // FLOW-04 FIX: Separation of duties — submitter cannot approve own ficha
        if (sub.createdBy === ctx.user.id || sub.submittedBy === ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Não pode aprovar uma ficha que criou ou submeteu. Separação de funções obrigatória." });
        }
        if (sub.status !== "submitted") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Só fichas submetidas podem ser revistas." });
        }
        // Save per-measure reviews if provided
        if (input.measureReviews && input.measureReviews.length > 0) {
          await Promise.all(input.measureReviews.map(review => assertMeasureBelongsToSubmission(sub, review.measureId)));
          await db.bulkUpsertMeasureReviews(input.id, ctx.user.id, input.measureReviews);
        }
        await db.reviewSubmission(input.id, ctx.user.id, input.status, input.notes);
        // Audit log
        db.insertAuditLog(ctx.user.id, ctx.user.name || ctx.user.email || null, `ficha_${input.status}`, "weekly_submissions", input.id, null, JSON.stringify({ weekNumber: sub.weekNumber, weekYear: sub.weekYear, notes: input.notes })).catch(() => {});
        // Send email notification to submitter (async, don't block)
        try {
          if (input.status === "approved" || input.status === "rejected") {
            const projectForNotif = sub.projectId ? await db.getProjectById(sub.projectId) : null;
            const submitterForNotif = sub.submittedBy ? await db.getUserById(sub.submittedBy) : null;
            if (submitterForNotif?.email) {
              sendFichaReviewedNotification(
                input.id, sub.weekNumber, sub.weekYear,
                projectForNotif?.code || "—",
                input.status as "approved" | "rejected",
                input.notes, submitterForNotif.email
              ).catch(() => {});
            }
          }
        } catch {}
        // A ficha semanal e a DCAPE são controlos distintos. A aprovação da
        // RAA é auditada na ficha, mas não pode concluir automaticamente uma
        // obrigação da Timeline/Fases.
        if (input.status === "approved" && sub.projectId) {
          const responses = await db.getResponsesBySubmission(input.id);
          // ─── ARCHIVE: Send approved ficha to external storage ─────────
          try {
            const { archiveDocument } = await import("./archive-provider");
            const project = await db.getProjectById(sub.projectId);
            const company = sub.companyId ? await db.getCompanyById(sub.companyId) : null;
            const evidence = await db.getImagesBySubmission(input.id);
            const comments = await db.getCommentsBySubmission(input.id);

            await archiveDocument("ficha", project?.code || "UNKNOWN", sub.weekYear || new Date().getFullYear(), {
              submission: { ...sub, status: "approved", reviewedBy: ctx.user.id, reviewedAt: Date.now(), reviewNotes: input.notes },
              responses,
              evidenceUrls: evidence.map((e: any) => e.url),
              reviewComments: comments,
              companyName: company?.name || null,
              projectName: project?.name || null,
            }, {
              weekNumber: sub.weekNumber,
              weekYear: sub.weekYear,
              companyId: sub.companyId,
              companyName: company?.name || null,
              submissionId: input.id,
              status: "approved",
            });
          } catch (archiveErr) {
            // Archive failure is non-fatal — data stays in DB as fallback
            console.warn("Archive to external storage failed (non-fatal):", archiveErr);
          }
        }
        return { success: true };
      }),
    // ─── Import external PDF/Word with preview ───────────────────────────
    analyzeImport: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        companyId: z.number().int().positive(),
        weekNumber: z.number().int().min(1).max(53),
        year: z.number().int().min(2020).max(2100),
        destination: z.enum(["review", "historical"]),
        fileBase64: z.string().min(1).max(MAX_FILE_SIZE_B64),
        filename: z.string().min(1).max(255),
      }))
      .mutation(async ({ ctx, input }) => {
        await assertImportPermission(ctx.user, input.projectId, input.companyId, input.destination);

        const existing = await db.getSubmissionForWeek(input.companyId, input.weekNumber, input.year, input.projectId);
        if (existing) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Já existe uma ficha para a Semana ${input.weekNumber}/${input.year} desta empresa neste projecto.`,
          });
        }

        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });

        const mimeType = getImportedDocumentMimeType(input.filename);
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 10 * 1024 * 1024) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Ficheiro demasiado grande (máximo 10 MB)." });
        }

        const sanitizeResult = await sanitizeFile(buffer, mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, mimeType, sanitizeResult.safe, sanitizeResult.threats, "ficha-import-preview");
        if (!sanitizeResult.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult.threats[0]}` });
        }

        const { callApprovedAi } = await import("./ai-gateway");
        const { extractDocumentText, extractImagesFromPdf, extractImagesFromDocx } = await import("./image-extractor");
        let documentText = "";
        try {
          documentText = await extractDocumentText(buffer, input.filename);
        } catch (error) {
          console.warn("Document text extraction failed:", error);
        }
        if (documentText.trim().length < 20) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Não foi possível extrair texto suficiente do documento. Confirme se o ficheiro contém texto pesquisável." });
        }

        let extractedImages: Awaited<ReturnType<typeof extractImagesFromPdf>> = [];
        try {
          extractedImages = input.filename.toLowerCase().endsWith(".docx")
            ? await extractImagesFromDocx(buffer)
            : await extractImagesFromPdf(buffer);
        } catch (error) {
          console.warn("Image extraction failed (non-fatal):", error);
        }

        const allMeasures = await database
          .select()
          .from(schema.measures)
          .where(and(
            eq(schema.measures.projectId, input.projectId),
            eq(schema.measures.catalogueScope, "weekly"),
          ));
        const measureList = allMeasures
          .map((measure: any) => `ID:${measure.id} | ${measure.number || ""} | ${measure.description}`)
          .join("\n");
        const llmResponse = await callApprovedAi({
          purpose: "weekly_import_preview", actor: { id: ctx.user.id }, entity: "projects", entityId: input.projectId,
          maxTokens: 16384, temperature: 0.1, messages: [
          {
            role: "system",
            content: "Analisa fichas portuguesas de controlo ambiental. Devolve exclusivamente JSON válido. Para cada medida identificada, indica measureId, status (I, C, NC ou NA) e observations. Não inventes respostas que não estejam no documento.",
          },
          {
            role: "user",
            content: `MEDIDAS DISPONÍVEIS:\n${measureList}\n\nTEXTO EXTRAÍDO DA FICHA:\n${documentText.slice(0, 90000)}\n\nDevolve {"responses":[{"measureId":1,"status":"C","observations":"texto ou null"}]}.`,
          },
        ] });

        let rawResponses: any[] = [];
        try {
          const rawContent = llmResponse.choices?.[0]?.message?.content;
          const content = typeof rawContent === "string" ? rawContent : "{}";
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
          rawResponses = Array.isArray(parsed.responses) ? parsed.responses : [];
        } catch {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível interpretar a análise do documento. Tente novamente." });
        }

        const measureMap = new Map(allMeasures.map((measure: any) => [measure.id, measure]));
        const uniqueResponses = new Map<number, any>();
        for (const response of rawResponses) {
          const measureId = Number(response.measureId);
          const status = String(response.status || "").toUpperCase();
          if (!measureMap.has(measureId) || !["I", "C", "NC", "NA"].includes(status)) continue;
          const measure: any = measureMap.get(measureId);
          uniqueResponses.set(measureId, {
            measureId,
            measureCode: measure?.number || `M${measureId}`,
            measureDescription: measure?.description || "",
            status,
            observations: typeof response.observations === "string" ? response.observations.slice(0, 10000) : null,
          });
        }
        const responses = Array.from(uniqueResponses.values());
        if (responses.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Não foram encontradas respostas associáveis às medidas da plataforma." });
        }

        const previewPrefix = `pdf-imports/previews/${ctx.user.id}/${Date.now()}`;
        const { key: fileKey, url: fileUrl } = await storagePut(`${previewPrefix}/${input.filename}`, buffer, mimeType);
        const imagesToUpload = extractedImages.slice(0, 80);
        const images: Array<{ fileKey: string; url: string; filename: string; mimeType: string; page: number }> = [];
        for (let index = 0; index < imagesToUpload.length; index += 8) {
          const batch = imagesToUpload.slice(index, index + 8);
          const uploaded = await Promise.all(batch.map(async (image, batchIndex) => {
            const key = `${previewPrefix}/evidence/${index + batchIndex}_${image.filename}`;
            const stored = await storagePut(key, image.buffer, image.mimeType);
            return { fileKey: stored.key, url: stored.url, filename: image.filename, mimeType: image.mimeType, page: image.page };
          }));
          images.push(...uploaded);
        }

        const counts = responses.reduce((acc: Record<string, number>, response: any) => {
          acc[response.status] = (acc[response.status] || 0) + 1;
          return acc;
        }, { I: 0, C: 0, NC: 0, NA: 0 });

        return {
          fileKey,
          fileUrl,
          filename: input.filename,
          mimeType,
          responses,
          images,
          counts,
          matchedMeasures: responses.length,
          totalMeasures: allMeasures.length,
          extractedPhotos: images.length,
          provider: "azure_openai" as const,
          warnings: extractedImages.length > 80 ? ["Foram extraídas mais de 80 imagens; apenas as primeiras 80 serão associadas."] : [],
        };
      }),

    commitImport: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        companyId: z.number().int().positive(),
        weekNumber: z.number().int().min(1).max(53),
        year: z.number().int().min(2020).max(2100),
        destination: z.enum(["review", "historical"]),
        fileKey: z.string().min(1).max(500),
        filename: z.string().min(1).max(255),
        mimeType: z.string().min(1).max(100),
        responses: z.array(importedResponseSchema).min(1).max(500),
        images: z.array(importedImageSchema).max(80),
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await assertImportPermission(ctx.user, input.projectId, input.companyId, input.destination);
        const expectedPrefix = `pdf-imports/previews/${ctx.user.id}/`;
        if (!input.fileKey.startsWith(expectedPrefix) || input.images.some(image => !image.fileKey.startsWith(expectedPrefix))) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Referência de ficheiro inválida." });
        }
        if (getImportedDocumentMimeType(input.filename) !== input.mimeType) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O tipo do ficheiro não corresponde ao nome indicado." });
        }

        const existing = await db.getSubmissionForWeek(input.companyId, input.weekNumber, input.year, input.projectId);
        if (existing) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Já existe uma ficha para a Semana ${input.weekNumber}/${input.year} desta empresa neste projecto.`,
          });
        }

        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
        const allMeasures = await database
          .select()
          .from(schema.measures)
          .where(and(
            eq(schema.measures.projectId, input.projectId),
            eq(schema.measures.catalogueScope, "weekly"),
          ));
        const weeklyMeasuresById = new Map(allMeasures.map(item => [item.id, item]));
        const mayImportWholeWeeklyForm = isAdminOrDono(ctx.user.role) || ctx.user.role === "raa";
        const validResponses = input.responses.filter(response => {
          const measure = weeklyMeasuresById.get(response.measureId);
          return !!measure && (mayImportWholeWeeklyForm || canWriteWeeklyMeasure(ctx.user, measure));
        });
        if (validResponses.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A pré-visualização não contém medidas válidas." });
        }

        const company = await db.getCompanyById(input.companyId);
        if (!company) throw new TRPCError({ code: "NOT_FOUND", message: "Empresa não encontrada." });
        const dates = getIsoWeekDateRange(input.weekNumber, input.year);
        const storedFile = await storageGet(input.fileKey);
        const resolvedImages = await Promise.all(input.images.map(async image => ({ ...image, url: (await storageGet(image.fileKey)).url })));

        const submissionId = await database.transaction(async tx => {
          const isHistorical = input.destination === "historical";
          const now = Date.now();
          const [submissionResult] = await tx.insert(schema.weeklySubmissions).values({
            projectId: input.projectId,
            companyId: input.companyId,
            weekNumber: input.weekNumber,
            weekYear: input.year,
            weekStartDate: dates.start,
            weekEndDate: dates.end,
            status: isHistorical ? "approved" : "submitted",
            createdBy: ctx.user.id,
            submittedBy: ctx.user.id,
            submittedAt: now,
            reviewedBy: isHistorical ? ctx.user.id : null,
            reviewedAt: isHistorical ? now : null,
            reviewNotes: isHistorical ? "Ficha histórica aprovada importada de PDF/Word" : "Ficha externa importada e submetida para revisão",
          }).$returningId();

          const responseIds: number[] = [];
          for (const response of validResponses) {
            const [responseResult] = await tx.insert(schema.measureResponses).values({
              submissionId: submissionResult.id,
              measureId: response.measureId,
              status: response.status,
              observations: response.observations || null,
            }).$returningId();
            responseIds.push(responseResult.id);
          }

          if (responseIds.length > 0) {
            for (let index = 0; index < resolvedImages.length; index++) {
              const responseIndex = Math.min(Math.floor((index / Math.max(resolvedImages.length, 1)) * responseIds.length), responseIds.length - 1);
              const image = resolvedImages[index];
              await tx.insert(schema.evidenceImages).values({
                responseId: responseIds[responseIndex],
                fileKey: image.fileKey,
                url: image.url,
                filename: image.filename,
                mimeType: image.mimeType,
              });
            }
          }

          await tx.insert(schema.historicalPdfs).values({
            companyId: input.companyId,
            projectId: input.projectId,
            weekNumber: input.weekNumber,
            weekYear: input.year,
            fileKey: input.fileKey,
            url: storedFile.url,
            filename: input.filename,
            uploadedBy: ctx.user.id,
          });

          await tx.insert(schema.auditLog).values({
            userId: ctx.user.id,
            userName: ctx.user.name || ctx.user.email || "Utilizador",
            action: isHistorical ? "historical_ficha_imported" : "external_ficha_submitted",
            entity: "weekly_submission",
            entityId: submissionResult.id,
            newValue: JSON.stringify({
              projectId: input.projectId,
              companyId: input.companyId,
              weekNumber: input.weekNumber,
              weekYear: input.year,
              source: "pdf_word_import",
              destination: input.destination,
              matchedMeasures: validResponses.length,
              extractedPhotos: resolvedImages.length,
            }),
          });

          return submissionResult.id;
        });

        if (input.destination === "review") {
          try {
            const recipients = await db.getNotificationRecipients(input.projectId, "submission");
            const emails = recipients.filter((recipient: any) => recipient.userEmail).map((recipient: any) => recipient.userEmail as string);
            if (emails.length > 0) {
              sendFichaSubmittedNotification(
                submissionId,
                input.weekNumber,
                input.year,
                company.shortName,
                project.code,
                emails,
              ).catch(() => {});
            }
          } catch (error) {
            console.warn("Imported ficha notification failed (non-fatal):", error);
          }
        } else {
          try {
            const { archiveDocument } = await import("./archive-provider");
            await archiveDocument("ficha", project.code, input.year, {
              submission: {
                id: submissionId,
                projectId: input.projectId,
                companyId: input.companyId,
                weekNumber: input.weekNumber,
                weekYear: input.year,
                status: "approved",
                sourceFileUrl: storedFile.url,
              },
              responses: validResponses,
              evidenceUrls: resolvedImages.map(image => image.url),
            }, {
              submissionId,
              weekNumber: input.weekNumber,
              companyId: input.companyId,
              companyName: company.shortName,
              status: "approved",
              source: "historical_import",
            });
          } catch (error) {
            console.warn("Historical import archive failed (non-fatal):", error);
          }
        }

        return {
          success: true,
          submissionId,
          status: input.destination === "historical" ? "approved" as const : "submitted" as const,
          matchedMeasures: validResponses.length,
          extractedPhotos: resolvedImages.length,
        };
      }),

    // Legacy direct import kept for old clients; restricted to administrators.
    importPdf: adminProcedure
      .input(z.object({
        projectId: z.number(),
        weekNumber: z.number(),
        year: z.number(),
        pdfBase64: z.string(), // base64 encoded PDF data
        pdfFilename: z.string(),
      }))
      .mutation(async ({ ctx, input }) => {
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
        const { callApprovedAi } = await import("./ai-gateway");
        const { extractImagesFromPdf, extractImagesFromDocx } = await import("./image-extractor");

        // Upload PDF to storage first
        const buffer = Buffer.from(input.pdfBase64, "base64");
        const mimeType = input.pdfFilename.toLowerCase().endsWith(".docx")
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf";
        // Security: sanitize imported document
        const sanitizeResult = await sanitizeFile(buffer, mimeType, input.pdfFilename);
        await logFileUpload(ctx.user.id, input.pdfFilename, mimeType, sanitizeResult.safe, sanitizeResult.threats, "pdf-import");
        if (!sanitizeResult.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult.threats[0]}` });
        }
        const fileKey = `pdf-imports/${input.projectId}/${Date.now()}_${input.pdfFilename}`;
        const { url: pdfStorageUrl } = await storagePut(fileKey, buffer, mimeType);

        // Extract images from the document in parallel with LLM processing
        let extractedImages: Awaited<ReturnType<typeof extractImagesFromPdf>> = [];
        try {
          if (input.pdfFilename.toLowerCase().endsWith(".docx")) {
            extractedImages = await extractImagesFromDocx(buffer);
          } else {
            extractedImages = await extractImagesFromPdf(buffer);
          }
        } catch (e) {
          console.warn("Image extraction failed (non-fatal):", e);
        }

        // Get all measures for this project
        const allMeasures = await db.getProjectMeasures(input.projectId, "weekly");
        const measureList = allMeasures.map((m: any) => `ID:${m.id} - ${m.number || ''} ${m.description}`).join('\n');
        
        // Use LLM to extract responses from the PDF
        const llmResponse = await callApprovedAi({
          purpose: "weekly_import_legacy", actor: { id: ctx.user.id }, entity: "projects", entityId: input.projectId,
          maxTokens: 16384, temperature: 0.1, messages: [
          { role: "system", content: "You are an environmental compliance document parser. Extract measure responses from a Portuguese environmental control sheet (Ficha de Controlo Ambiental). For each measure found in the PDF, return the measure ID, status (I=Implementado, C=Conforme, NC=Não Conforme, NA=Não Aplicável), and any observations text. Return JSON only." },
          { role: "user", content: `Here are the measures in our system:\n${measureList}\n\nI have uploaded a PDF environmental control sheet. The PDF content has been uploaded to: ${pdfStorageUrl}\nMatch each response to the correct measure ID. Return a JSON object with a "responses" array of objects with: measureId (number), status (string: I/C/NC/NA), observations (string or null).` }
        ] });

        let extractedResponses: any[] = [];
        try {
          const rawContent = llmResponse.choices?.[0]?.message?.content;
          const content = typeof rawContent === "string" ? rawContent : "{}";
          // Try to extract JSON from the response (may be wrapped in markdown code blocks)
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
          extractedResponses = parsed.responses || [];
        } catch (e) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível processar o PDF. Tente novamente." });
        }

        // Create a new submission for this historical ficha
        const [result] = await database!.insert(schema.weeklySubmissions).values({
          projectId: input.projectId,
          companyId: (ctx.user as any).companyId || null,
          weekNumber: input.weekNumber,
          weekYear: input.year,
          weekStartDate: "01.01." + input.year,
          weekEndDate: "07.01." + input.year,
          status: "approved", // Historical fichas are already approved
          createdBy: ctx.user.id,
          submittedBy: ctx.user.id,
          submittedAt: Date.now(),
          reviewedBy: ctx.user.id,
          reviewedAt: Date.now(),
          reviewNotes: "Importado via PDF histórico",
        }).$returningId();
        
        const submissionId = result.id;
        
        // Save each extracted response
        const responseIds: { measureId: number; responseId: number }[] = [];
        for (const resp of extractedResponses) {
          if (resp.measureId && resp.status) {
            const [resResult] = await database!.insert(schema.measureResponses).values({
              submissionId,
              measureId: resp.measureId,
              status: resp.status,
              observations: resp.observations || null,
            }).$returningId();
            responseIds.push({ measureId: resp.measureId, responseId: resResult.id });
          }
        }
        
        // Upload extracted images as evidence photos
        let photoCount = 0;
        if (extractedImages.length > 0 && responseIds.length > 0) {
          // Strategy: distribute images across measure responses
          // If LLM returned page info per measure, use that; otherwise distribute evenly
          for (let i = 0; i < extractedImages.length; i++) {
            const img = extractedImages[i];
            // Associate image with the closest measure response (by index distribution)
            const responseIndex = Math.min(
              Math.floor((i / extractedImages.length) * responseIds.length),
              responseIds.length - 1
            );
            const targetResponse = responseIds[responseIndex];

            try {
              const imgFileKey = `evidence/${submissionId}/${Date.now()}_${img.filename}`;
              const { url: imgUrl } = await storagePut(imgFileKey, img.buffer, img.mimeType);
              await database!.insert(schema.evidenceImages).values({
                responseId: targetResponse.responseId,
                fileKey: imgFileKey,
                url: imgUrl,
                filename: img.filename,
                mimeType: img.mimeType,
              });
              photoCount++;
            } catch (e) {
              console.warn(`Failed to upload image ${img.filename}:`, e);
            }
          }
        }

        return {
          success: true,
          submissionId,
          matchedMeasures: extractedResponses.length,
          totalMeasures: allMeasures.length,
          extractedPhotos: photoCount,
        };
      }),
  }),

  // ─── Review Comments ──────────────────────────────────────────────────────
  reviewComments: router({
    getBySubmission: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return db.getCommentsBySubmission(input.submissionId);
      }),
    getMeasureReviews: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return db.getMeasureReviewsBySubmission(input.submissionId);
      }),
    add: protectedProcedure
      .input(z.object({ submissionId: z.number(), measureId: z.number().nullable(), comment: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReviewAccess(ctx.user, sub);
        return db.addReviewComment({
          submissionId: input.submissionId,
          measureId: input.measureId,
          userId: ctx.user.id,
          comment: input.comment,
        });
      }),
  }),

  // ─── Measure Responses ─────────────────────────────────────────────────────
  responses: router({
    getBySubmission: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return db.getResponsesBySubmission(input.submissionId);
      }),

    // Get responses for multiple submissions at once (for RDCD report)
    getBySubmissions: protectedProcedure
      .input(z.object({ submissionIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem gerar RDCD" });
        }
        if (input.submissionIds.length === 0) return [];
        const database = await db.getDb();
        if (!database) return [];
        const results = await database.execute(sql`SELECT mr.submissionId, mr.measureId, mr.status, mr.observations FROM measure_responses mr WHERE mr.submissionId IN (${sql.join(input.submissionIds.map(id => sql`${id}`), sql`, `)})`);
        return (results as any)[0] || [];
      }),

    save: protectedProcedure
      .input(
        z.object({
          submissionId: z.number(),
          responses: z.array(
            z.object({
              measureId: z.number(),
              status: z.enum(["I", "C", "NC", "NA"]).nullable(),
              observations: z.string().nullable(),
            })
          ),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        // Can only edit if draft or rejected
        if (sub.status !== "draft" && sub.status !== "rejected" && !isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Ficha não pode ser editada neste estado." });
        }
        if (!isAdminOrDono(ctx.user.role) && sub.companyId !== ctx.user.companyId) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await Promise.all(input.responses.map(response => assertWeeklyMeasureWriteAccess(ctx.user, sub, response.measureId)));
        await db.bulkUpsertResponses(input.submissionId, input.responses);
        return { success: true };
      }),
  }),

  // ─── Evidence Images ───────────────────────────────────────────────────────
  evidence: router({
    getBySubmission: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return db.getImagesBySubmission(input.submissionId);
      }),

    // Get evidence images for multiple submissions at once (for RDCD report)
    getBySubmissions: protectedProcedure
      .input(z.object({ submissionIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem gerar RDCD" });
        }
        if (input.submissionIds.length === 0) return [];
        const database = await db.getDb();
        if (!database) return [];
        const responsesResult = await database.execute(sql`SELECT id, submissionId, measureId FROM measure_responses WHERE submissionId IN (${sql.join(input.submissionIds.map(id => sql`${id}`), sql`, `)})`);
        const responses = (responsesResult as any)[0] || [];
        if (responses.length === 0) return [];
        const responseIds = responses.map((r: any) => r.id);
        const imagesResult = await database.execute(sql`SELECT ei.id, ei.responseId, ei.url, ei.filename, ei.mimeType FROM evidence_images ei WHERE ei.responseId IN (${sql.join(responseIds.map((id: number) => sql`${id}`), sql`, `)})`);
        const images = (imagesResult as any)[0] || [];
        return images.map((img: any) => {
          const resp = responses.find((r: any) => r.id === img.responseId);
          return { ...img, measureId: resp?.measureId, submissionId: resp?.submissionId };
        });
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string().trim().max(500).optional() }))
      .mutation(async ({ ctx, input }) => {
        const image = await db.getImageById(input.id);
        if (!image) throw new TRPCError({ code: "NOT_FOUND" });
        const response = await db.getResponseById(image.responseId);
        if (!response) throw new TRPCError({ code: "NOT_FOUND" });
        const sub = await db.getSubmissionById(response.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        if (!isAdminOrDono(ctx.user.role) && sub.companyId !== ctx.user.companyId) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await assertWeeklyMeasureWriteAccess(ctx.user, sub, response.measureId);
        assertWeeklyEvidenceEditable(ctx.user.role, sub.status, input.reason);
        assertWeeklyEvidenceRemovalAvailable();
      }),
  }),

  // ─── Historical PDFs ──────────────────────────────────────────────────────
  historical: router({
    list: protectedProcedure
      .input(z.object({ companyId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        const projects = new Set(await getAccessibleModuleProjectIds(ctx.user, "ficha"));
        if (isAdminOrDono(ctx.user.role) || ["raa", "observador", "pm"].includes(ctx.user.role)) {
          const rows = await db.getHistoricalPdfs(input?.companyId);
          return rows.filter(row => row.projectId !== null && projects.has(row.projectId));
        }
        if (!ctx.user.companyId) return [];
        return (await db.getHistoricalPdfs(ctx.user.companyId)).filter(row => row.projectId !== null && projects.has(row.projectId));
      }),
    upload: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        companyId: z.number(),
        weekNumber: z.number(),
        weekYear: z.number(),
        filename: z.string(),
        mimeType: z.string(),
        data: z.string(), // base64
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && !canSubmitForms(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "ficha");
        if (!(await db.getCompaniesForProject(input.projectId)).some(company => company.id === input.companyId)) throw new TRPCError({ code: "FORBIDDEN", message: "A empresa não está associada ao projeto." });
        // EE/RAP can only upload for their own company
        if (!isAdminOrDono(ctx.user.role) && ctx.user.companyId !== input.companyId) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        // Security: validate file type and size
        if (!ALLOWED_FILE_TYPES.has(input.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Tipo de ficheiro não permitido" });
        if (input.data.length > MAX_FILE_SIZE_B64) throw new TRPCError({ code: "BAD_REQUEST", message: "Ficheiro demasiado grande (máx. 10MB)" });
        const buffer = Buffer.from(input.data, "base64");
        // Security: sanitize historical document
        const sanitizeResult = await sanitizeFile(buffer, input.mimeType, `historical_S${input.weekNumber}_${input.weekYear}.pdf`);
        await logFileUpload(ctx.user.id, `historical_S${input.weekNumber}_${input.weekYear}`, input.mimeType, sanitizeResult.safe, sanitizeResult.threats, "historical-pdf");
        if (!sanitizeResult.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult.threats[0]}` });
        }
        const company = await db.getCompanyById(input.companyId);
        const companyName = company?.shortName || `EE${input.companyId}`;
        const fileKey = `historical/${input.projectId}/${input.companyId}/FichaS${String(input.weekNumber).padStart(2, "0")}_${input.weekYear}_${companyName}_${crypto.randomUUID()}.pdf`;
        const { key, url } = await storagePut(fileKey, buffer, input.mimeType);

        return db.addHistoricalPdf({
          projectId: input.projectId,
          companyId: input.companyId,
          weekNumber: input.weekNumber,
          weekYear: input.weekYear,
          fileKey: key,
          url,
          filename: input.filename,
          uploadedBy: ctx.user.id,
        });
      }),
  }),

  // ─── Biblioteca Documental ────────────────────────────────────────────────
  documentLibrary: router({
    list: protectedProcedure.input(z.object({ projectId: z.number().int().positive().optional() }).optional()).query(async ({ ctx, input }) => {
      if (!canReadDocumentLibrary(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Sem autorização para consultar a biblioteca documental." });
      }
      const isAdmin = ctx.user.role === "admin";
      const projectId = input?.projectId;
      if (!isAdmin && !projectId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para consultar a documentação." });
      }
      if (projectId) await assertProjectFeatureAccess(ctx.user, projectId, "documentacao");
      const documents = await db.listDocumentLibrary(isAdmin && !projectId, projectId);
      return documents.map(({ fileKey, projectIds, ...document }) => isAdmin ? { ...document, projectIds } : document);
    }),
    create: adminProcedure
      .input(z.object({
        topic: z.enum(["obrigacoes_ambientais", "certificacoes", "recomendacoes"]),
        subtopic: z.string().trim().max(100).nullable().optional(),
        title: z.string().trim().min(3).max(255),
        language: z.string().trim().min(2).max(50),
        description: z.string().trim().max(2_000).nullable().optional(),
        status: z.enum(["draft", "published"]).default("draft"),
        isProjectCentral: z.boolean().default(false),
        isMandatoryRead: z.boolean().default(false),
        centralOrder: z.number().int().min(0).max(999).default(0),
        appliesToAllProjects: z.boolean().default(false),
        projectIds: z.array(z.number().int().positive()).max(50).default([]),
        filename: z.string().trim().min(1).max(255),
        mimeType: z.literal("application/pdf"),
        data: z.string().min(16).max(MAX_FILE_SIZE_B64),
      }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        if (input.topic !== "certificacoes" && input.subtopic) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Os subtópicos são permitidos apenas em Certificações." });
        }
        if (input.isMandatoryRead && !input.isProjectCentral) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A leitura obrigatória requer destaque na Central de Documentos." });
        }
        const projectIds = Array.from(new Set(input.projectIds));
        if (!input.appliesToAllProjects && projectIds.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione pelo menos um projeto ou aplique o documento a todos os projetos." });
        }
        const validProjectIds = new Set((await db.getAllProjects()).filter(project => project.code !== "main").map(project => project.id));
        if (projectIds.some(projectId => !validProjectIds.has(projectId))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Um ou mais projetos selecionados não são válidos." });
        }
        const filename = getSafePdfFilename(input.filename);
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do PDF é inválido." });
        }
        const buffer = Buffer.from(input.data, "base64");
        const hasPdfHeader = buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"));
        const hasPdfEndMarker = buffer.subarray(Math.max(0, buffer.length - 1024)).includes(Buffer.from("%%EOF"));
        if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024 || !hasPdfHeader || !hasPdfEndMarker) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Carregue um PDF válido até 10 MB." });
        }
        const sanitizeResult = await sanitizeFile(buffer, input.mimeType, filename);
        await logFileUpload(ctx.user.id, filename, input.mimeType, sanitizeResult.safe, sanitizeResult.threats, "document-library");
        if (!sanitizeResult.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult.threats[0]}` });
        }
        const { key } = await storagePut(`document-library/${input.topic}/${filename}`, buffer, input.mimeType);
        const created = await db.createDocumentLibraryItem({
          topic: input.topic,
          subtopic: input.subtopic || null,
          title: input.title,
          language: input.language,
          description: input.description || null,
          appliesToAllProjects: input.appliesToAllProjects ? 1 : 0,
          fileKey: key,
          filename,
          mimeType: input.mimeType,
          fileSize: buffer.length,
          status: input.status,
          isProjectCentral: input.isProjectCentral ? 1 : 0,
          isMandatoryRead: input.isMandatoryRead ? 1 : 0,
          centralOrder: input.centralOrder,
          createdBy: ctx.user.id,
          createdByName: getUserDisplayName(ctx.user),
        });
        if (created?.id && !input.appliesToAllProjects) {
          await db.replaceDocumentLibraryProjects(created.id, projectIds);
        }
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "document_library_created", "document_library", created?.id ?? null, null, JSON.stringify({
          topic: input.topic, subtopic: input.subtopic || null, title: input.title, language: input.language, status: input.status,
          isProjectCentral: input.isProjectCentral, isMandatoryRead: input.isMandatoryRead, centralOrder: input.centralOrder,
          appliesToAllProjects: input.appliesToAllProjects, projectCount: input.appliesToAllProjects ? "todos" : projectIds.length,
        }));
        return created;
      }),
    update: adminProcedure
      .input(z.object({
        id: z.number().int().positive(),
        topic: z.enum(["obrigacoes_ambientais", "certificacoes", "recomendacoes"]).optional(),
        subtopic: z.string().trim().max(100).nullable().optional(),
        title: z.string().trim().min(3).max(255).optional(),
        language: z.string().trim().min(2).max(50).optional(),
        description: z.string().trim().max(2_000).nullable().optional(),
        status: z.enum(["draft", "published", "archived"]).optional(),
        isProjectCentral: z.boolean().optional(),
        isMandatoryRead: z.boolean().optional(),
        centralOrder: z.number().int().min(0).max(999).optional(),
        appliesToAllProjects: z.boolean().optional(),
        projectIds: z.array(z.number().int().positive()).max(50).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        const { id, isProjectCentral: centralInput, isMandatoryRead: mandatoryInput, appliesToAllProjects: allProjectsInput, projectIds: projectIdsInput, ...data } = input;
        const existing = await db.getDocumentLibraryItemById(id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Documento não encontrado." });
        const effectiveTopic = data.topic ?? existing.topic;
        const effectiveSubtopic = data.subtopic === undefined ? existing.subtopic : data.subtopic;
        if (effectiveTopic !== "certificacoes" && effectiveSubtopic) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Os subtópicos são permitidos apenas em Certificações." });
        }
        const isProjectCentral = centralInput ?? existing.isProjectCentral === 1;
        const isMandatoryRead = mandatoryInput ?? existing.isMandatoryRead === 1;
        if (isMandatoryRead && !isProjectCentral) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A leitura obrigatória requer destaque na Central de Documentos." });
        }
        const appliesToAllProjects = allProjectsInput ?? existing.appliesToAllProjects === 1;
        const projectIds = projectIdsInput === undefined ? await db.getDocumentLibraryProjectIds(id) : Array.from(new Set(projectIdsInput));
        if (!appliesToAllProjects && projectIds.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione pelo menos um projeto ou aplique o documento a todos os projetos." });
        }
        const validProjectIds = new Set((await db.getAllProjects()).filter(project => project.code !== "main").map(project => project.id));
        if (projectIds.some(projectId => !validProjectIds.has(projectId))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Um ou mais projetos selecionados não são válidos." });
        }
        const updateData = {
          ...data,
          ...(centralInput === undefined ? {} : { isProjectCentral: centralInput ? 1 : 0 }),
          ...(mandatoryInput === undefined ? {} : { isMandatoryRead: mandatoryInput ? 1 : 0 }),
          ...(allProjectsInput === undefined ? {} : { appliesToAllProjects: allProjectsInput ? 1 : 0 }),
          ...(centralInput === false ? { isMandatoryRead: 0, centralOrder: 0 } : {}),
        };
        const updated = await db.updateDocumentLibraryItem(id, updateData);
        if (projectIdsInput !== undefined || appliesToAllProjects) {
          await db.replaceDocumentLibraryProjects(id, appliesToAllProjects ? [] : projectIds);
        }
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "document_library_updated", "document_library", id, JSON.stringify({ title: existing.title, appliesToAllProjects: existing.appliesToAllProjects }), JSON.stringify({ ...updateData, projectCount: appliesToAllProjects ? "todos" : projectIds.length }));
        return updated;
      }),
    delete: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        const existing = await db.getDocumentLibraryItemById(input.id);
        if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Documento não encontrado." });
        await db.deleteDocumentLibraryItem(input.id);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "document_library_deleted", "document_library", input.id, JSON.stringify({ title: existing.title }), null);
        return { success: true };
      }),
  }),

  // ─── Dashboard Analytics ───────────────────────────────────────────────────
  analytics: router({
    overview: protectedProcedure
      .input(
        z.object({
          companyId: z.number().optional(),
          weekYear: z.number().optional(),
          weekNumber: z.number().optional(),
          sectionId: z.number().optional(),
          projectId: z.number().optional(),
        }).optional()
      )
      .query(async ({ ctx, input }) => {
        const filters: {
          companyId?: number;
          weekYear?: number;
          weekNumber?: number;
          sectionId?: number;
          projectId?: number;
          projectIds?: number[];
        } = { ...input };
        if (input?.projectId) {
          await assertProjectModuleAccess(ctx.user, input.projectId, "dashboard");
        } else if (!isAdminOrDono(ctx.user.role)) {
          filters.projectIds = await getAccessibleModuleProjectIds(ctx.user, "dashboard");
        }
        if (!canReadProjectModule(ctx.user.role, "dashboard")) throw new TRPCError({ code: "FORBIDDEN" });
        // EE/RAP can only see own company
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa" && ctx.user.companyId) {
          filters.companyId = ctx.user.companyId;
        }
        return db.getAnalytics(filters);
      }),
  }),

  // ─── Profile ───────────────────────────────────────────────────────────────
  profile: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const user = await db.getUserByOpenId(ctx.user.openId);
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        fullName: (user as any).fullName ?? null,
        jobTitle: (user as any).jobTitle ?? null,
        email: user.email,
        role: user.role,
      };
    }),
    update: protectedProcedure
      .input(z.object({
        fullName: z.string().max(255).optional(),
        jobTitle: z.string().max(255).optional(),
        displayName: z.string().max(100).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const user = await db.getUserByOpenId(ctx.user.openId);
        if (!user) throw new Error("User not found");
        await db.updateUserProfile(user.id, {
          fullName: input.fullName ?? null,
          jobTitle: input.jobTitle ?? null,
          name: input.displayName ?? null,
        });
        return { success: true };
      }),
  }),

  // ─── Projects ─────────────────────────────────────────────────────────────
  projects: router({
    list: partnerAllowedProcedure.query(async ({ ctx }) => {
      const allProjects = (await db.getAllProjects()).filter(project => isAdminOrDono(ctx.user.role) || project.active !== 0).map(withEffectiveProjectModules);
      const role = ctx.user.role;
      // Admin e Dono de Obra mantêm a visão global.
      if (role === "admin" || role === "dono_obra") {
        return allProjects;
      }
      if (role === "pm") {
        const assignments = await db.getUserProjects(ctx.user.id);
        const assigned = new Map(assignments.map(item => [item.projectId, item.accessModules]));
        return allProjects.filter(project => assigned.has(project.id)).map(project => ({ ...project, pmAccessModules: assigned.get(project.id) ?? null }));
      }
      if (role === "ee_partner") {
        const profile = await getActivePartnerProfile(ctx.user);
        const allowedIds = new Set(await db.getPartnerAllowedProjectIds(ctx.user.id, profile!.parentCompanyId));
        // SIN01 é operacional, mas pode ser atribuído explicitamente a uma
        // empresa parceira. A atribuição continua a ser a fronteira de acesso.
        return allProjects.filter(project => allowedIds.has(project.id));
      }
      // Todos os cargos não globais: apenas atribuição direta ou da própria empresa.
      const userProjectAssocs = await db.getUserProjects(ctx.user.id);
      const userProjectIds = new Set(userProjectAssocs.map(up => up.projectId));
      let companyProjectIds = new Set<number>();
      if (ctx.user.companyId) {
        const companyProjectAssocs = await db.getProjectsForCompany(ctx.user.companyId);
        companyProjectIds = new Set(companyProjectAssocs.map(cp => cp.projectId));
      }
      return allProjects.filter(project => isProjectWithinUserScope({ role, projectId: project.id, projectCode: project.code, userProjectIds, companyProjectIds }));
    }),
    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        return assertProjectAccess(ctx.user, input.id);
      }),
    create: projectAdminProcedure
      .input(z.object({
        code: z.string().min(1).max(50),
        name: z.string().min(1).max(255),
        description: z.string().optional(),
        enabledModules: z.array(z.enum(PROJECT_MODULE_IDS)).min(1).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { enabledModules, ...projectData } = input;
        const resolvedModules = Array.from(new Set(enabledModules || (input.code.trim().toUpperCase() === "SIN01" ? OPERATION_PROJECT_MODULES : DEFAULT_PROJECT_MODULES)));
        if (isOperationProject({ code: input.code, enabledModules: JSON.stringify(resolvedModules) }) && resolvedModules.some(module => ["ficha", "forecast", "leed"].includes(module))) throw new TRPCError({ code: "BAD_REQUEST", message: "Operação não pode incluir módulos de construção." });
        const created = await db.createProject({
          ...projectData,
          enabledModules: JSON.stringify(resolvedModules),
        });
        const projectId = Number((created as any)?.id ?? (created as any)?.[0]?.insertId ?? (created as any)?.insertId ?? 0) || null;
        if (projectId) {
          const sin02Template = (await db.getAllProjects()).find((project) => project.code === "SIN02");
          const isOperationProject = resolvedModules.includes("operacao") || input.code.trim().toUpperCase() === "SIN01";
          // SIN02 é o modelo aprovado de obra. Projetos de construção recebem
          // linhas novas nos âmbitos pedidos; projetos operacionais não recebem
          // fichas semanais nem obrigações DCAPE de construção.
          if (sin02Template) {
            await db.cloneProjectEnvironmentalCatalogues(sin02Template.id, projectId, {
              weekly: !isOperationProject && resolvedModules.includes("ficha"),
              dcape: !isOperationProject && resolvedModules.includes("timeline"),
            });
          }
        }
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "project_created", "projects", projectId, null, JSON.stringify({
          code: input.code,
          name: input.name,
          enabledModules: resolvedModules,
        }));
        return created;
      }),
    update: projectAdminProcedure
      .input(z.object({
        id: z.number(),
        code: z.string().min(1).max(50).optional(),
        name: z.string().min(1).max(255).optional(),
        description: z.string().optional(),
        active: z.number().optional(),
        enabledModules: z.array(z.enum(PROJECT_MODULE_IDS)).min(1).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { id, enabledModules, ...data } = input;
        const project = await db.getProjectById(id);
        if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projeto não encontrado." });
        const normalizedModules = enabledModules ? Array.from(new Set(enabledModules)) : undefined;
        if (normalizedModules && isOperationProject({ code: data.code || project.code, enabledModules: JSON.stringify(normalizedModules) }) && normalizedModules.some(module => ["ficha", "forecast", "leed"].includes(module))) throw new TRPCError({ code: "BAD_REQUEST", message: "Operação não pode incluir módulos de construção." });
        await db.updateProject(id, {
          ...data,
          ...(normalizedModules ? { enabledModules: JSON.stringify(normalizedModules) } : {}),
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "project_updated", "projects", id, null, JSON.stringify({
          ...data,
          ...(normalizedModules ? { enabledModules: normalizedModules } : {}),
        }));
        return { success: true };
      }),
    // Company associations
    getCompanies: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa" && ctx.user.role !== "pm") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para listar empresas do projecto." });
        }
        await assertProjectAccess(ctx.user, input.projectId);
        return db.getCompaniesForProject(input.projectId);
      }),
    addCompany: projectAdminProcedure
      .input(z.object({ projectId: z.number(), companyId: z.number() }))
      .mutation(async ({ input }) => {
        await db.addCompanyToProject(input.projectId, input.companyId);
        return { success: true };
      }),
    removeCompany: projectAdminProcedure
      .input(z.object({ projectId: z.number(), companyId: z.number() }))
      .mutation(async ({ input }) => {
        await db.removeCompanyFromProject(input.projectId, input.companyId);
        return { success: true };
      }),
    // User associations
    getUsers: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa" && ctx.user.role !== "pm") throw new TRPCError({ code: "FORBIDDEN" });
        await assertProjectAccess(ctx.user, input.projectId);
        return db.getProjectUsers(input.projectId);
      }),
    // Get all user-project assignments (for admin panel)
    allUserAssignments: projectAdminProcedure.query(async () => {
      return db.getAllUserProjectAssignments();
    }),
    // Get all company-project assignments (for admin panel)
    allCompanyAssignments: projectAdminProcedure.query(async () => {
      return db.getAllCompanyProjectAssignments();
    }),
    // Set user projects (replace all assignments for a user)
    setUserProjects: projectAdminProcedure
      .input(z.object({ userId: z.number(), projectIds: z.array(z.number()) }))
      .mutation(async ({ input }) => {
        await db.setUserProjects(input.userId, input.projectIds);
        return { success: true };
      }),
    setPmAccessModules: projectAdminProcedure
      .input(z.object({
        userId: z.number().int().positive(),
        accessByProject: z.array(z.object({
          projectId: z.number().int().positive(),
          modules: z.array(z.enum(["dashboard", "planos", "calendar", "timeline", "ficha", "residuos", "kpi", "operacao", "documentacao"])).max(20),
        })).min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const user = await db.getUserById(input.userId);
        if (!user || user.role !== "pm") throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um utilizador com o papel PM." });
        const assignedProjects = new Set((await db.getUserProjects(user.id)).map(assignment => assignment.projectId));
        if (input.accessByProject.some(item => !assignedProjects.has(item.projectId))) throw new TRPCError({ code: "FORBIDDEN", message: "O PM só pode receber permissões nos projectos que lhe estão atribuídos." });
        await db.setUserProjectAccessModules(user.id, input.accessByProject.map(item => ({ projectId: item.projectId, accessModules: JSON.stringify(Array.from(new Set(item.modules))) })));
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "pm_project_access_configured", "project_users", user.id, null, JSON.stringify({ userId: user.id, accessByProject: input.accessByProject }));
        return { success: true };
      }),
    // Set company projects (replace all assignments for a company)
    setCompanyProjects: projectAdminProcedure
      .input(z.object({ companyId: z.number(), projectIds: z.array(z.number().int().positive()).min(1, "Seleccione pelo menos um projecto.") }))
      .mutation(async ({ input }) => {
        const company = await db.getCompanyById(input.companyId);
        if (!company) throw new TRPCError({ code: "NOT_FOUND", message: "Empresa não encontrada." });
        if (company.companyType === "ee_partner") {
          const profile = await db.getPartnerCompanyProfile(input.companyId);
          if (!profile) throw new TRPCError({ code: "CONFLICT", message: "Configure primeiro a EE principal desta EEP." });
          const parentProjects = await db.getProjectsForCompany(profile.parentCompanyId);
          const allowedIds = new Set(parentProjects.map(item => item.projectId));
          if (input.projectIds.some(projectId => !allowedIds.has(projectId))) throw new TRPCError({ code: "FORBIDDEN", message: "A EEP só pode receber projectos da sua EE principal." });
        }
        await db.setCompanyProjects(input.companyId, input.projectIds);
        return { success: true };
      }),
    addUser: projectAdminProcedure
      .input(z.object({ projectId: z.number(), userId: z.number() }))
      .mutation(async ({ input }) => {
        await db.addUserToProject(input.projectId, input.userId);
        return { success: true };
      }),
    removeUser: projectAdminProcedure
      .input(z.object({ projectId: z.number(), userId: z.number() }))
      .mutation(async ({ input }) => {
        await db.removeUserFromProject(input.projectId, input.userId);
        return { success: true };
      }),
  }),

  // ─── Deletion Logs ──────────────────────────────────────────────────────────
  deletionLogs: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      // Only admin and dono_obra can see deletion logs
      if (ctx.user.role !== "admin" && ctx.user.role !== "dono_obra") {
        return [];
      }
      return db.getDeletionLogs();
    }),
  }),

  // ─── Matrix (Acompanhamento) ──────────────────────────────────────────────
  matrix: router({
    getData: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), year: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        return getScopedMatrixData(ctx.user, input.projectId, input.year);
      }),
  }),

  // ─── Evidence Files (ficheiros por medida) ────────────────────────────────
  files: router({
    upload: protectedProcedure
      .input(z.object({
        submissionId: z.number(),
        measureId: z.number(),
        filename: z.string(),
        mimeType: z.string(),
        data: z.string(), // base64
        fileSize: z.number().optional(),
        reason: z.string().trim().max(500).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        if (!isAdminOrDono(ctx.user.role) && sub.companyId !== ctx.user.companyId) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await assertWeeklyMeasureWriteAccess(ctx.user, sub, input.measureId);
        assertWeeklyEvidenceEditable(ctx.user.role, sub.status, input.reason);
        // Decode base64
        // Security: validate file type and size
        if (!ALLOWED_FILE_TYPES.has(input.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Tipo de ficheiro não permitido" });
        if (input.data.length > MAX_FILE_SIZE_B64) throw new TRPCError({ code: "BAD_REQUEST", message: "Ficheiro demasiado grande (máx. 10MB)" });
        const buffer = Buffer.from(input.data, "base64");
        // Security: sanitize evidence file
        const sanitizeResult2 = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitizeResult2.safe, sanitizeResult2.threats, "evidence-upload");
        if (!sanitizeResult2.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitizeResult2.threats[0]}` });
        }
        const timestamp = new Date().toISOString().slice(0, 10);
        const ext = input.filename.split(".").pop() || "bin";
        const fileKey = `files/${input.submissionId}/Medida${input.measureId}_${timestamp}.${ext}`;
        const contentType = input.mimeType || "application/octet-stream";

        const { storagePut } = await import("./storage");
        const { key, url } = await storagePut(fileKey, buffer, contentType);

        // Attachment and business audit commit under a current submission lock.
        const result = await insertWeeklyEvidenceFileSafely({
          submissionId: input.submissionId,
          measureId: input.measureId,
          expectedProjectId: sub.projectId,
          expectedCompanyId: sub.companyId,
          actor: { id: ctx.user.id, name: ctx.user.name || "Utilizador", role: ctx.user.role },
          reason: input.reason,
          file: { fileKey: key, url, filename: input.filename, mimeType: contentType, fileSize: buffer.length },
        });

        return { id: result.id, url, fileKey: key, filename: input.filename };
      }),

    getBySubmission: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ ctx, input }) => {
        const sub = await db.getSubmissionById(input.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        return db.getFilesBySubmission(input.submissionId);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string().trim().max(500).optional() }))
      .mutation(async ({ ctx, input }) => {
        const file = await db.getFileById(input.id);
        if (!file) throw new TRPCError({ code: "NOT_FOUND" });
        const response = await db.getResponseById(file.responseId);
        if (!response) throw new TRPCError({ code: "NOT_FOUND" });
        const sub = await db.getSubmissionById(response.submissionId);
        if (!sub) throw new TRPCError({ code: "NOT_FOUND" });
        await assertSubmissionReadAccess(ctx.user, sub);
        if (!isAdminOrDono(ctx.user.role) && sub.companyId !== ctx.user.companyId) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await assertWeeklyMeasureWriteAccess(ctx.user, sub, response.measureId);
        assertWeeklyEvidenceEditable(ctx.user.role, sub.status, input.reason);
        assertWeeklyEvidenceRemovalAvailable();
      }),
  }),

  // ─── Workflow por Projeto ─────────────────────────────────────────────────
  workflow: router({
    get: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        return { projectId: project.id, workflowDescription: project.workflowDescription || "" };
      }),

    update: protectedProcedure
      .input(z.object({ projectId: z.number(), workflowDescription: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem editar o workflow" });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        await db.updateProjectWorkflow(input.projectId, input.workflowDescription);
        return { success: true };
      }),
  }),

  // ─── Overdue Detection (3 semanas sem ficha) ──────────────────────────────
  overdue: router({
    check: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        // Only show overdue to admin, dono_obra, raa (and EE/RAP for their own company)
        // Calculate current week
        const now = new Date();
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
        const currentWeek = Math.ceil((dayOfYear + startOfYear.getDay() + 1) / 7);
        const currentYear = now.getFullYear();

        // Get all active EE/RAP companies (optionally filtered by project)
        const matrixData = await getScopedMatrixData(ctx.user, input.projectId);
        const { submissions, companies } = matrixData;

        // For each company, find the latest submission week
        const overdueCompanies: Array<{
          companyId: number;
          companyName: string;
          companyType: string;
          weeksBehind: number;
          lastWeekKey: string | null;
        }> = [];

        for (const company of companies) {
          const companySubs = submissions.filter(s => s.companyId === company.id && s.status !== "draft");
          let lastWeekNum = 0;
          let lastWeekYear = 0;
          let lastWeekKey: string | null = null;

          for (const sub of companySubs) {
            if (sub.weekYear > lastWeekYear || (sub.weekYear === lastWeekYear && sub.weekNumber > lastWeekNum)) {
              lastWeekNum = sub.weekNumber;
              lastWeekYear = sub.weekYear;
              lastWeekKey = sub.weekKey;
            }
          }

          // Calculate weeks behind
          let weeksBehind = 0;
          if (lastWeekYear === 0) {
            // Never submitted - only flag if there are ANY submissions in this project
            // (meaning the project is active and others have submitted)
            const anyProjectSubs = submissions.filter(s => s.status !== "draft");
            if (anyProjectSubs.length === 0) {
              continue; // Project has no submissions at all, skip
            }
            // Find the earliest submission in the project to determine project start
            let earliestWeekNum = 99;
            let earliestWeekYear = 9999;
            for (const s of anyProjectSubs) {
              if (s.weekYear < earliestWeekYear || (s.weekYear === earliestWeekYear && s.weekNumber < earliestWeekNum)) {
                earliestWeekNum = s.weekNumber;
                earliestWeekYear = s.weekYear;
              }
            }
            const totalWeeksNow = currentYear * 52 + currentWeek;
            const totalWeeksEarliest = earliestWeekYear * 52 + earliestWeekNum;
            weeksBehind = totalWeeksNow - totalWeeksEarliest;
          } else {
            // Calculate difference in weeks
            const totalWeeksNow = currentYear * 52 + currentWeek;
            const totalWeeksLast = lastWeekYear * 52 + lastWeekNum;
            weeksBehind = totalWeeksNow - totalWeeksLast;
          }

          if (weeksBehind >= 3) {
            // For EE/RAP users, only show their own company
            if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "raa") {
              if (ctx.user.companyId !== company.id) continue;
            }
            overdueCompanies.push({
              companyId: company.id,
              companyName: company.shortName,
              companyType: company.companyType,
              weeksBehind,
              lastWeekKey,
            });
          }
        }

        return { overdueCompanies, currentWeek, currentYear };
      }),
  }),

  // ─── Monitoring Plans (Planos de Monitorização) ─────────────────────────────
  monitoringPlans: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number().optional() }).optional())
      .query(async ({ ctx, input }) => {
        if (ctx.user.role === "pm" && !input?.projectId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para consultar os planos." });
        if (input?.projectId) await assertProjectFeatureAccess(ctx.user, input.projectId, "planos");
        const projectIds = isAdminOrDono(ctx.user.role)
          ? undefined
          : input?.projectId
            ? [input.projectId]
            : await getAccessibleProjectIds(ctx.user);
        return projectIds === undefined
          ? db.getMonitoringPlanOverview()
          : db.getMonitoringPlanOverview(projectIds);
      }),

    apaReportingBoard: protectedProcedure
      .input(z.object({ year: z.number().int().min(2020).max(2100) }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar a timeline global de reporte APA." });
        }
        const [events, cycles] = await Promise.all([
          db.getCalendarEvents(undefined, false),
          db.getApaReportingCycles(),
        ]);
        const cycleByOccurrence = new Map(
          cycles.map(cycle => [`${cycle.calendarEventId}:${cycle.occurrenceAt}`, cycle]),
        );
        const anchors = events.filter(event => {
          const searchable = [event.name, event.description, event.category, event.entityToDeliver]
            .filter(Boolean).join(" ").toLocaleLowerCase("pt-PT");
          return /\brdcd\b|relat[oó]rio anual.*dcape/.test(searchable);
        });
        return anchors.flatMap(event => {
          const anchorAt = event.firstDate || event.nextDate;
          if (!anchorAt) return [];
          return reportingOccurrencesForYear(anchorAt, event.periodicity, input.year).map(occurrenceAt => ({
            calendarEvent: event,
            occurrenceAt,
            cycle: cycleByOccurrence.get(`${event.id}:${occurrenceAt}`) ?? null,
          }));
        }).sort((a, b) => a.occurrenceAt - b.occurrenceAt);
      }),

    configureApaReportingCycle: protectedProcedure
      .input(z.object({
        id: z.number().int().positive().optional(),
        calendarEventId: z.number().int().positive(),
        occurrenceAt: z.number().int().positive(),
        reportType: z.enum(["rdcd", "relatorio_anual_dcape", "outro"]),
        receivedAt: z.number().int().positive(),
        submissionDueAt: z.number().int().positive().nullable().optional(),
        submittedAt: z.number().int().positive().nullable().optional(),
        planIds: z.array(z.number().int().positive()).min(1).max(40),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem configurar ciclos RDCD e reporte à APA." });
        }
        const event = await db.getCalendarEventById(input.calendarEventId);
        if (!event?.active) throw new TRPCError({ code: "NOT_FOUND", message: "Evento de calendário não encontrado." });
        const searchable = [event.name, event.description, event.category, event.entityToDeliver]
          .filter(Boolean).join(" ").toLocaleLowerCase("pt-PT");
        if (!/\brdcd\b|relat[oó]rio anual.*dcape/.test(searchable)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O ciclo APA tem de partir de um evento RDCD ou Relatório Anual DCAPE já registado no calendário." });
        }
        const anchorAt = event.firstDate || event.nextDate;
        if (!anchorAt || !reportingOccurrencesForYear(anchorAt, event.periodicity, new Date(input.occurrenceAt).getUTCFullYear()).includes(input.occurrenceAt)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A ocorrência selecionada não pertence ao ciclo anual ou semestral do evento RDCD." });
        }
        const maximumDueAt = addCivilMonths(input.receivedAt, 3);
        const dueAt = input.submissionDueAt ?? maximumDueAt;
        if (dueAt < input.receivedAt || dueAt > maximumDueAt) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O envio à APA deve ocorrer entre a receção e o limite de três meses civis." });
        }
        if (input.submittedAt && input.submittedAt < input.receivedAt) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O envio efetivo à APA tem de ser posterior à receção do reporte." });
        }
        const selectedPlans = await Promise.all(input.planIds.map(id => db.getMonitoringPlanById(id)));
        if (selectedPlans.some(plan => !plan?.active)) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Um dos planos selecionados já não está disponível." });
        }
        const existing = input.id ? await db.getApaReportingCycleById(input.id) : undefined;
        if (input.id && !existing) throw new TRPCError({ code: "NOT_FOUND", message: "Ciclo APA não encontrado." });

        const cycleId = await db.saveApaReportingCycle({
          id: input.id,
          calendarEventId: event.id,
          occurrenceAt: input.occurrenceAt,
          projectId: event.projectId ?? null,
          reportType: input.reportType,
          receivedAt: input.receivedAt,
          submissionDueAt: dueAt,
          submittedAt: input.submittedAt ?? null,
          planIds: input.planIds,
          userId: ctx.user.id,
        });
        await db.syncApaReportingCycleCalendarEvent(cycleId);
        const affectedPlans = Array.from(new Set([
          ...input.planIds,
          ...(existing?.plans.map(plan => plan.id) ?? []),
        ]));
        await Promise.all(affectedPlans.map(planId => db.syncMonitoringPlanApaCalendarEvent(planId)));
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: existing ? "apa_reporting_cycle_updated" : "apa_reporting_cycle_created",
          entity: "apa_reporting_cycle",
          entityId: cycleId,
          newValue: JSON.stringify({ calendarEventId: event.id, occurrenceAt: input.occurrenceAt, reportType: input.reportType, receivedAt: input.receivedAt, dueAt, submittedAt: input.submittedAt ?? null, planIds: input.planIds }),
        });
        return { id: cycleId, maximumDueAt, submissionDueAt: dueAt };
      }),

    responsibleCandidates: protectedProcedure
      .input(z.object({ projectId: z.number().optional() }).optional())
      .query(async ({ ctx }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar responsáveis internos." });
        }
        const allUsers = await db.getAllUsers();
        return allUsers
          .filter(candidate => candidate.accountStatus === "active" && candidate.email)
          .map(candidate => ({ id: candidate.id, name: getUserDisplayName(candidate), email: candidate.email!, role: candidate.role }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt"));
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number().optional(),
        planNumber: z.string().trim().min(1).max(50).optional(),
        name: z.string().min(1),
        category: z.enum(["programa_monitorizacao", "plano_projeto"]),
        periodicity: z.string().optional(),
        phase: z.string().default("construcao"),
        notes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem criar planos" });
        }
        const id = await db.createMonitoringPlan({
          projectId: null,
          planNumber: input.planNumber ?? null,
          name: input.name,
          category: input.category,
          periodicity: input.periodicity ?? null,
          phase: input.phase,
          notes: input.notes ?? null,
          active: 1,
          lastReportingDate: null,
          nextReportingDate: null,
        });
        return { id };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        planNumber: z.string().trim().min(1).max(50).optional(),
        name: z.string().optional(),
        periodicity: z.string().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem editar planos" });
        }
        const { id, ...data } = input;
        await db.updateMonitoringPlan(id, data as any);
        return { success: true };
      }),

    configure: protectedProcedure
      .input(z.object({
        planId: z.number(),
        ownerId: z.number().nullable().optional(),
        supportName: z.string().trim().max(255).nullable().optional(),
        supportCompany: z.string().trim().max(255).nullable().optional(),
        supportEmail: z.string().trim().email().max(320).nullable().optional(),
        supportPhone: z.string().trim().max(80).nullable().optional(),
        nextReportingDate: z.number().nullable().optional(),
        lastReportingDate: z.number().nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem configurar responsáveis e prazos." });
        }
        const plan = await db.getMonitoringPlanById(input.planId);
        if (!plan || !plan.active) throw new TRPCError({ code: "NOT_FOUND", message: "Plano não encontrado." });

        let ownerName: string | null | undefined = undefined;
        if (input.ownerId !== undefined) {
          if (input.ownerId === null) {
            ownerName = null;
          } else {
            const owner = await db.getUserById(input.ownerId);
            if (!owner || owner.accountStatus !== "active" || !owner.email) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "O responsável seleccionado não está activo ou não tem email." });
            }
            ownerName = getUserDisplayName(owner);
          }
        }

        const changes: any = {};
        if (input.ownerId !== undefined) {
          changes.ownerId = input.ownerId;
          changes.ownerName = ownerName;
        }
        if (input.nextReportingDate !== undefined) changes.nextReportingDate = input.nextReportingDate;
        if (input.lastReportingDate !== undefined) changes.lastReportingDate = input.lastReportingDate;
        if (input.supportName !== undefined) changes.supportName = input.supportName;
        if (input.supportCompany !== undefined) changes.supportCompany = input.supportCompany;
        if (input.supportEmail !== undefined) changes.supportEmail = input.supportEmail;
        if (input.supportPhone !== undefined) changes.supportPhone = input.supportPhone;
        await db.updateMonitoringPlan(plan.id, changes);
        await db.syncMonitoringPlanCalendarEvent(plan.id);

        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "monitoring_plan_configured",
          entity: "monitoring_plan",
          entityId: plan.id,
          newValue: JSON.stringify(changes),
        });
        return { success: true, planId: plan.id };
      }),

    configureApaReporting: protectedProcedure
      .input(z.object({
        planId: z.number().int().positive(),
        apaReportType: z.enum(["rdcd", "relatorio_anual_dcape", "outro"]).optional(),
        apaReceivedAt: z.number().int().positive().nullable().optional(),
        apaSubmissionDueAt: z.number().int().positive().nullable().optional(),
        apaSubmittedAt: z.number().int().positive().nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem alterar o ciclo de reporte à APA." });
        }
        const plan = await db.getMonitoringPlanById(input.planId);
        if (!plan || !plan.active) throw new TRPCError({ code: "NOT_FOUND", message: "Plano não encontrado." });

        const receivedAt = input.apaReceivedAt === undefined ? plan.apaReceivedAt : input.apaReceivedAt;
        const automaticDueAt = receivedAt ? addCivilMonths(receivedAt, 3) : null;
        const requestedDueAt = input.apaSubmissionDueAt === undefined ? plan.apaSubmissionDueAt : input.apaSubmissionDueAt;
        let dueAt = requestedDueAt;

        if (receivedAt === null) {
          if (input.apaSubmissionDueAt !== undefined && input.apaSubmissionDueAt !== null) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Indique primeiro a data de receção para definir o prazo APA." });
          }
          dueAt = null;
        } else if (automaticDueAt) {
          if (dueAt === null || dueAt === undefined) dueAt = automaticDueAt;
          if (dueAt < receivedAt) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "O limite APA não pode ser anterior à receção do plano." });
          }
          if (dueAt > automaticDueAt) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "O envio à APA não pode ultrapassar três meses civis após a receção." });
          }
        }

        const submittedAt = input.apaSubmittedAt === undefined ? plan.apaSubmittedAt : input.apaSubmittedAt;
        if (submittedAt && (!receivedAt || submittedAt < receivedAt)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O envio à APA tem de ser posterior à receção do plano." });
        }

        const changes = {
          ...(input.apaReportType !== undefined ? { apaReportType: input.apaReportType } : {}),
          ...(input.apaReceivedAt !== undefined ? { apaReceivedAt: receivedAt } : {}),
          ...(input.apaSubmissionDueAt !== undefined || input.apaReceivedAt !== undefined ? { apaSubmissionDueAt: dueAt } : {}),
          ...(input.apaSubmittedAt !== undefined ? { apaSubmittedAt: submittedAt } : {}),
        };
        await db.updateMonitoringPlan(plan.id, changes as any);
        await db.syncMonitoringPlanApaCalendarEvent(plan.id);
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "monitoring_plan_apa_reporting_configured",
          entity: "monitoring_plan",
          entityId: plan.id,
          newValue: JSON.stringify({ ...changes, automaticDueAt }),
        });
        return { success: true, planId: plan.id, automaticDueAt, apaSubmissionDueAt: dueAt };
      }),

    addUpdate: protectedProcedure
      .input(z.object({
        planId: z.number(),
        projectId: z.number().int().positive().optional(),
        status: z.enum(["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]),
        updateText: z.string().trim().min(3).max(5000),
      }))
      .mutation(async ({ ctx, input }) => {
        const plan = await db.getMonitoringPlanById(input.planId);
        if (!plan || !plan.active) throw new TRPCError({ code: "NOT_FOUND", message: "Plano não encontrado." });
        if (ctx.user.role === "pm") {
          if (!input.projectId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para actualizar um plano." });
          await assertProjectFeatureAccess(ctx.user, input.projectId, "planos");
        }
        if (!canUpdatePlanProgress(ctx.user, plan)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o responsável, a RAA, Admin ou Dono de Obra podem actualizar este plano." });
        }
        const updateId = await db.addMonitoringPlanUpdate({
          assignmentId: null,
          planId: plan.id,
          status: input.status,
          updateText: input.updateText,
          createdBy: ctx.user.id,
          createdByName: getUserDisplayName(ctx.user),
        });
        await db.updateMonitoringPlan(plan.id, { trackingStatus: input.status });
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "monitoring_plan_status_update",
          entity: "monitoring_plan",
          entityId: plan.id,
          newValue: JSON.stringify({ updateId, status: input.status }),
        });
        return { success: true, updateId };
      }),

    history: protectedProcedure
      .input(z.object({ planId: z.number(), projectId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        if (ctx.user.role === "pm") {
          if (!input.projectId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para consultar o histórico do plano." });
          await assertProjectFeatureAccess(ctx.user, input.projectId, "planos");
        }
        return {
          updates: await db.getMonitoringPlanUpdates(input.planId),
          attachments: await db.getMonitoringPlanAttachments(input.planId),
        };
      }),

    uploadAttachment: protectedProcedure
      .input(z.object({
        planId: z.number(),
        projectId: z.number().optional(),
        filename: z.string().trim().min(1).max(255),
        mimeType: z.string().trim().min(1).max(100),
        fileBase64: z.string().min(1).max(MAX_FILE_SIZE_B64),
      }))
      .mutation(async ({ ctx, input }) => {
        const plan = await db.getMonitoringPlanById(input.planId);
        if (!plan || !plan.active) throw new TRPCError({ code: "NOT_FOUND", message: "Plano não encontrado." });
        if (ctx.user.role === "pm") {
          if (!input.projectId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para anexar a um plano." });
          await assertProjectFeatureAccess(ctx.user, input.projectId, "planos");
        }
        if (!canUpdatePlanProgress(ctx.user, plan)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para anexar ficheiros a este plano." });
        }
        if (!ALLOWED_FILE_TYPES.has(input.mimeType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Tipo de ficheiro não permitido." });
        }
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 10 * 1024 * 1024) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Ficheiro demasiado grande (máx. 10MB)." });
        }
        const sanitized = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitized.safe, sanitized.threats, "monitoring-plan");
        if (!sanitized.safe) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitized.threats[0]}` });
        }
        const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
        const fileKey = `monitoring-plans/${plan.id}/${Date.now()}-${safeFilename}`;
        const stored = await storagePut(fileKey, buffer, input.mimeType);
        const attachmentId = await db.addMonitoringPlanAttachment({
          assignmentId: null,
          planId: plan.id,
          updateId: null,
          type: input.mimeType.startsWith("image/") ? "photo" : "file",
          fileKey: stored.key,
          url: stored.url,
          filename: input.filename,
          mimeType: input.mimeType,
          fileSize: buffer.length,
          uploadedBy: ctx.user.id,
          uploadedByName: getUserDisplayName(ctx.user),
        });
        return { success: true, attachmentId, url: stored.url };
      }),

    confirmDelivery: protectedProcedure
      .input(z.object({ planId: z.number(), projectId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const plan = await db.getMonitoringPlanById(input.planId);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND" });
        if (ctx.user.role === "pm") {
          if (!input.projectId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione um projeto individual para confirmar uma entrega." });
          await assertProjectFeatureAccess(ctx.user, input.projectId, "planos");
        }
        if (!canUpdatePlanProgress(ctx.user, plan)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para confirmar esta entrega." });
        }

        const now = Date.now();
        let nextDate: number | null = null;
        const periodicity = (plan.periodicity || "").toLowerCase();
        if (periodicity.includes("anual") || periodicity.includes("annual")) {
          nextDate = now + 365 * 24 * 60 * 60 * 1000; // +1 year
        } else if (periodicity.includes("semestral")) {
          nextDate = now + 182 * 24 * 60 * 60 * 1000; // +6 months
        } else if (periodicity.includes("trimestral")) {
          nextDate = now + 91 * 24 * 60 * 60 * 1000; // +3 months
        } else if (periodicity.includes("trienal") || periodicity.includes("3 anos") || periodicity.includes("3 em 3")) {
          nextDate = now + 3 * 365 * 24 * 60 * 60 * 1000; // +3 years
        } else {
          // Default: +1 year
          nextDate = now + 365 * 24 * 60 * 60 * 1000;
        }

        await db.updateMonitoringPlan(plan.id, {
          submissionStatus: "delivered",
          confirmedDeliveryAt: now,
          lastReportingDate: now,
          nextReportingDate: nextDate,
        });
        await db.syncMonitoringPlanCalendarEvent(plan.id);
        return { success: true, nextReportingDate: nextDate };
      }),
  }),

  // ─── Project Phases ─────────────────────────────────────────────────────────
  projectPhases: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        return await db.getProjectPhases(input.projectId);
      }),

    listAll: protectedProcedure
      .query(async ({ ctx }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar fases de todos os projectos." });
        }
        return await db.getAllProjectPhases();
      }),
    responsibleCandidates: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar responsáveis internos." });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const allUsers = await db.getAllUsers();
        const candidates: Array<{ id: number; name: string; email: string; role: string }> = [];
        for (const candidate of allUsers) {
          if (candidate.accountStatus !== "active" || !candidate.email) continue;
          try {
            await assertProjectAccess(candidate, input.projectId);
            candidates.push({ id: candidate.id, name: getUserDisplayName(candidate), email: candidate.email, role: candidate.role });
          } catch {
            // Não expor utilizadores sem acesso ao projecto.
          }
        }
        return candidates.sort((a, b) => a.name.localeCompare(b.name, "pt"));
      }),
    configureTracking: protectedProcedure
      .input(z.object({
        phaseId: z.number(),
        ownerId: z.number().nullable().optional(),
        supportName: z.string().trim().max(255).nullable().optional(),
        supportCompany: z.string().trim().max(255).nullable().optional(),
        supportEmail: z.string().trim().email().max(320).nullable().optional(),
        supportPhone: z.string().trim().max(80).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem configurar responsáveis das fases." });
        }
        const phase = await db.getProjectPhaseById(input.phaseId);
        if (!phase) throw new TRPCError({ code: "NOT_FOUND", message: "Fase não encontrada." });
        await assertProjectAccess(ctx.user, phase.projectId);

        let ownerName: string | null | undefined;
        if (input.ownerId !== undefined) {
          if (input.ownerId === null) ownerName = null;
          else {
            const owner = await db.getUserById(input.ownerId);
            if (!owner || owner.accountStatus !== "active" || !owner.email) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "O responsável seleccionado não está activo ou não tem email." });
            }
            await assertProjectAccess(owner, phase.projectId);
            ownerName = getUserDisplayName(owner);
          }
        }

        const changes: any = {};
        if (input.ownerId !== undefined) { changes.ownerId = input.ownerId; changes.ownerName = ownerName; }
        if (input.supportName !== undefined) changes.supportName = input.supportName;
        if (input.supportCompany !== undefined) changes.supportCompany = input.supportCompany;
        if (input.supportEmail !== undefined) changes.supportEmail = input.supportEmail;
        if (input.supportPhone !== undefined) changes.supportPhone = input.supportPhone;
        await db.updateProjectPhaseTracking(phase.id, changes);

        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "project_phase_configured",
          entity: "project_phase",
          entityId: phase.id,
          newValue: JSON.stringify(changes),
        });
        return { success: true };
      }),
    addStatusUpdate: protectedProcedure
      .input(z.object({
        phaseId: z.number(),
        status: z.enum(["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]),
        updateText: z.string().trim().min(3).max(5000),
      }))
      .mutation(async ({ ctx, input }) => {
        const phase = await db.getProjectPhaseById(input.phaseId);
        if (!phase) throw new TRPCError({ code: "NOT_FOUND", message: "Fase não encontrada." });
        await assertProjectModuleAccess(ctx.user, phase.projectId, "timeline");
        if (!canUpdatePlanProgress(ctx.user, phase)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o responsável, a RAA, Admin ou Dono de Obra podem actualizar esta fase." });
        }
        const updateId = await db.addProjectPhaseUpdate({
          phaseId: phase.id,
          status: input.status,
          updateText: input.updateText,
          createdBy: ctx.user.id,
          createdByName: getUserDisplayName(ctx.user),
        });
        await db.updateProjectPhaseTracking(phase.id, { trackingStatus: input.status });
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "project_phase_status_update",
          entity: "project_phase",
          entityId: phase.id,
          newValue: JSON.stringify({ updateId, status: input.status }),
        });
        return { success: true, updateId };
      }),
    updateHistory: protectedProcedure
      .input(z.object({ phaseId: z.number() }))
      .query(async ({ ctx, input }) => {
        const phase = await db.getProjectPhaseById(input.phaseId);
        if (!phase) throw new TRPCError({ code: "NOT_FOUND", message: "Fase não encontrada." });
        await assertProjectModuleAccess(ctx.user, phase.projectId, "timeline");
        return db.getProjectPhaseUpdates(phase.id);
      }),
    updateSettings: protectedProcedure
      .input(z.object({ id: z.number(), startDate: z.string().optional(), endDate: z.string().optional(), hidden: z.number().optional(), progress: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await database.execute(sql`UPDATE project_phases SET startDate = ${data.startDate || null}, endDate = ${data.endDate || null}, hidden = COALESCE(${data.hidden ?? null}, hidden), progress = COALESCE(${data.progress ?? null}, progress) WHERE id = ${id}`);
        return { success: true };
      }),
  }),

  phaseMeasures: router({
    getAllProjectsProgress: protectedProcedure
      .query(async ({ ctx }) => {
        // Get all projects
        const allProjects = await db.getAllProjects();
        // Get all phase measure statuses for all projects
        const results: any[] = [];
        const ppDb = await db.getDb(); const allProjectPhases = ppDb ? await ppDb.select().from(schema.projectPhases) : [];
        for (const proj of allProjects) {
          try {
            await assertProjectModuleAccess(ctx.user, proj.id, "timeline");
          } catch {
            continue;
          }
          const [statuses, projectSections, projectMeasures] = await Promise.all([
            db.getPhaseMeasureStatuses(proj.id),
            db.getProjectSections(proj.id, "dcape"),
            db.getProjectMeasures(proj.id, "dcape"),
          ]);
          const projPhases = allProjectPhases.filter((pp: any) => pp.projectId === proj.id);
          const statusMap = new Map<number, string>();
          statuses.forEach((s: any) => statusMap.set(s.measureId, s.trackingStatus));

          const applicablePhases = proj.code === "SIN01"
            ? DCAPE_PHASES.filter((phase) => phase.key === "exploracao" || phase.key === "desativacao")
            : DCAPE_PHASES;
          const phases: any[] = [];

          for (const phase of applicablePhases) {
            const logicalMeasures = new Map<string, any[]>();
            for (const measure of projectMeasures) {
              const itemPhase = getDcapePhaseForItem(measure.number);
              if (!itemPhase || itemPhase.key !== phase.key || isLegacySupportingItem(measure.number)) continue;
              const key = isDcapeMeasure(measure.number)
                ? `measure-${baseDcapeNumber(measure.number)}`
                : `element-${measure.number}`;
              logicalMeasures.set(key, [...(logicalMeasures.get(key) || []), measure]);
            }
            const total = logicalMeasures.size;
            const concluido = Array.from(logicalMeasures.values()).filter((items) =>
              items.length > 0 && items.every((item) => statusMap.get(item.id) === "concluido"),
            ).length;
            const ppMatch = projPhases.find((pp: any) => pp.active && pp.phaseKey === phase.key);
            phases.push({
              key: phase.key,
              total,
              concluido,
              progress: total > 0 ? Math.round((concluido / total) * 100) : 0,
              endDate: ppMatch?.endDate || null,
            });
          }
          results.push({ projectId: proj.id, code: proj.code, phases });
        }
        return results;
      }),

    /**
     * Transition briefing for one project.  It deliberately returns only the
     * currently blocking logical DCAPE obligations, rather than a flat export
     * of the whole catalogue.  This is the source of truth for the handover
     * report: item state, assigned owner/support and the latest immutable
     * status update all come from the project tracking records.
     */
    transitionReport: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const project = await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const [projectMeasures, statuses, updates] = await Promise.all([
          db.getProjectMeasures(input.projectId, "dcape"),
          db.getPhaseMeasureStatuses(input.projectId),
          db.getPhaseMeasureUpdatesForProject(input.projectId),
        ]);

        const statusByMeasureId = new Map(statuses.map((item: any) => [item.measureId, item]));
        const latestUpdateByMeasureId = new Map<number, any>();
        for (const update of updates as any[]) {
          if (!latestUpdateByMeasureId.has(update.measureId)) latestUpdateByMeasureId.set(update.measureId, update);
        }
        const applicablePhases = project.code === "SIN01"
          ? DCAPE_PHASES.filter(phase => phase.key === "exploracao" || phase.key === "desativacao")
          : DCAPE_PHASES;

        const phaseSummaries = applicablePhases.map(phase => {
          const rawItems = projectMeasures
            .filter(item => getDcapePhaseForItem(item.number)?.key === phase.key)
            .filter(item => !isLegacySupportingItem(item.number));
          const hasCanonicalExploration = phase.key === "exploracao" && rawItems.some(item => {
            const number = baseDcapeNumber(item.number);
            return number !== null && number >= 92 && number <= 110;
          });
          const visibleItems = hasCanonicalExploration
            ? rawItems.filter(item => !/^EX-/i.test(String(item.number).trim()))
            : rawItems;
          const groups = new Map<string, any[]>();
          for (const item of visibleItems) {
            const key = isDcapeElement(item.number)
              ? String(item.number).trim().toUpperCase()
              : String(baseDcapeNumber(item.number) ?? item.number);
            groups.set(key, [...(groups.get(key) || []), item]);
          }

          const obligations = Array.from(groups.values()).map(items => {
            const root = items.find(item => !isDcapeElement(item.number) && String(item.number).trim() === String(baseDcapeNumber(item.number))) || items[0];
            const trackingRows = items.map(item => statusByMeasureId.get(item.id)).filter(Boolean);
            const trackingStates = items.map(item => statusByMeasureId.get(item.id)?.trackingStatus || statusByMeasureId.get(item.id)?.status || "nao_iniciado");
            const status = trackingStates.length > 0 && trackingStates.every(value => value === "concluido")
              ? "concluido"
              : trackingStates.some(value => value === "bloqueado")
                ? "bloqueado"
                : trackingStates.some(value => value === "em_validacao")
                  ? "em_validacao"
                  : trackingStates.some(value => value === "em_curso" || value === "pendente")
                    ? "em_curso"
                    : "nao_iniciado";
            const latestUpdate = items
              .map(item => latestUpdateByMeasureId.get(item.id))
              .filter(Boolean)
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] || null;
            const ownerNames = Array.from(new Set(trackingRows.map((row: any) => row.ownerName).filter(Boolean)));
            const supportNames = Array.from(new Set(trackingRows.map((row: any) => [row.supportName, row.supportCompany].filter(Boolean).join(" — ")).filter(Boolean)));
            return {
              measureId: root.id,
              key: isDcapeElement(root.number) ? String(root.number).trim().toUpperCase() : String(baseDcapeNumber(root.number) ?? root.number),
              number: root.number,
              description: root.description,
              kind: isDcapeElement(root.number) ? "element" : "measure",
              status,
              ownerName: ownerNames.join(" / ") || null,
              supportName: supportNames.join(" / ") || null,
              latestUpdate,
            };
          }).sort((a, b) => {
            const aNumber = isDcapeElement(a.number) ? Number.parseInt(String(a.number).split("-")[1] || "0", 10) : baseDcapeNumber(a.number) || 0;
            const bNumber = isDcapeElement(b.number) ? Number.parseInt(String(b.number).split("-")[1] || "0", 10) : baseDcapeNumber(b.number) || 0;
            return aNumber - bNumber;
          });
          const concluded = obligations.filter(item => item.status === "concluido").length;
          return {
            ...phase,
            total: obligations.length,
            concluded,
            pending: obligations.filter(item => item.status !== "concluido"),
            // O briefing mostra as pendências; o RDCD OPS também precisa da
            // lista integral, com estados, responsáveis e updates rastreáveis.
            obligations,
          };
        });

        const currentIndex = phaseSummaries.findIndex(phase => phase.total > 0 && phase.pending.length > 0);
        const current = currentIndex >= 0 ? phaseSummaries[currentIndex] : null;
        const next = currentIndex >= 0
          ? phaseSummaries.slice(currentIndex + 1).find(phase => phase.total > 0) || null
          : null;
        return {
          project: { id: project.id, code: project.code, name: project.name },
          current,
          next: next ? { key: next.key, name: next.name, nameEn: next.nameEn } : null,
          // O RDCD OPS precisa do inventário completo de obrigações e não apenas
          // da primeira fase com pendências usada pelo briefing de transição.
          phases: phaseSummaries,
          generatedAt: Date.now(),
        };
      }),

    getStatuses: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        return await db.getPhaseMeasureStatuses(input.projectId);
      }),

    responsibleCandidates: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar responsáveis internos das medidas." });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const allUsers = await db.getAllUsers();
        const candidates: Array<{ id: number; name: string; email: string; role: string }> = [];
        for (const candidate of allUsers) {
          if (candidate.accountStatus !== "active" || !candidate.email) continue;
          try {
            await assertProjectAccess(candidate, input.projectId);
            candidates.push({ id: candidate.id, name: getUserDisplayName(candidate), email: candidate.email, role: candidate.role });
          } catch {
            // Não expor utilizadores sem acesso ao projecto da medida.
          }
        }
        return candidates.sort((a, b) => a.name.localeCompare(b.name, "pt"));
      }),

    configureTracking: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        measureId: z.number(),
        ownerId: z.number().nullable().optional(),
        supportName: z.string().trim().max(255).nullable().optional(),
        supportCompany: z.string().trim().max(255).nullable().optional(),
        supportEmail: z.string().trim().email().max(320).nullable().optional(),
        supportPhone: z.string().trim().max(80).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem configurar responsáveis das medidas." });
        }
        await assertProjectAccess(ctx.user, input.projectId);
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada." });

        let ownerName: string | null | undefined;
        if (input.ownerId !== undefined) {
          if (input.ownerId === null) ownerName = null;
          else {
            const owner = await db.getUserById(input.ownerId);
            if (!owner || owner.accountStatus !== "active" || !owner.email) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "O responsável seleccionado não está activo ou não tem email." });
            }
            await assertProjectAccess(owner, input.projectId);
            ownerName = getUserDisplayName(owner);
          }
        }

        await db.configurePhaseMeasureTracking({
          projectId: input.projectId,
          measureId: input.measureId,
          ownerId: input.ownerId,
          ownerName,
          supportName: input.supportName,
          supportCompany: input.supportCompany,
          supportEmail: input.supportEmail,
          supportPhone: input.supportPhone,
          updatedBy: ctx.user.id,
        });
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "phase_measure_tracking_configured",
          entity: "phase_measure_status",
          entityId: input.measureId,
          newValue: JSON.stringify({ projectId: input.projectId, ownerId: input.ownerId, ownerName, supportName: input.supportName, supportCompany: input.supportCompany, supportEmail: input.supportEmail, supportPhone: input.supportPhone }),
        });
        return { success: true };
      }),

    addStatusUpdate: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        measureId: z.number(),
        status: z.enum(["nao_iniciado", "em_curso", "em_validacao", "concluido", "bloqueado"]),
        updateText: z.string().trim().min(3).max(5000),
      }))
      .mutation(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada." });
        const tracking = await db.getPhaseMeasureStatus(input.projectId, input.measureId);
        if (!(isAdminOrDono(ctx.user.role) || ctx.user.role === "raa" || tracking?.ownerId === ctx.user.id)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o responsável, a RAA, Admin ou Dono de Obra podem actualizar esta medida." });
        }
        const updateId = await db.addPhaseMeasureUpdate({
          projectId: input.projectId,
          measureId: input.measureId,
          status: input.status,
          updateText: input.updateText,
          createdBy: ctx.user.id,
          createdByName: getUserDisplayName(ctx.user),
        });
        const database = await db.getDb();
        if (database) await database.insert(schema.auditLog).values({
          userId: ctx.user.id,
          userName: getUserDisplayName(ctx.user),
          action: "phase_measure_status_update",
          entity: "phase_measure_status",
          entityId: input.measureId,
          newValue: JSON.stringify({ projectId: input.projectId, status: input.status, updateId }),
        });
        return { success: true, updateId };
      }),

    updateHistory: protectedProcedure
      .input(z.object({ projectId: z.number(), measureId: z.number() }))
      .query(async ({ ctx, input }) => {
        await assertProjectModuleAccess(ctx.user, input.projectId, "timeline");
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada." });
        return await db.getPhaseMeasureUpdates(input.projectId, input.measureId);
      }),

    updateStatus: protectedProcedure
      .input(z.object({
        measureId: z.number(),
        projectId: z.number(),
        status: z.enum(["pendente", "em_curso", "concluido"]),
        notes: z.string().nullable().default(null),
      }))
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra" });
        }
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada neste projeto." });
        await db.upsertPhaseMeasureStatus({
          measureId: input.measureId,
          projectId: input.projectId,
          status: input.status,
          notes: input.notes,
          updatedBy: ctx.user.id,
        });
        return { success: true };
      }),

    setDeliveryDate: protectedProcedure
      .input(z.object({
        measureId: z.number(),
        projectId: z.number(),
        firstDeliveryDate: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada neste projeto." });
        // Set first delivery date and calculate next (+1 year)
        const nextDate = input.firstDeliveryDate + 365 * 24 * 60 * 60 * 1000;
        await db.upsertPhaseMeasureStatus({
          measureId: input.measureId,
          projectId: input.projectId,
          status: "pendente",
          notes: null,
          updatedBy: ctx.user.id,
          firstDeliveryDate: input.firstDeliveryDate,
          nextDeliveryDate: nextDate,
        } as any);
        return { success: true, nextDeliveryDate: nextDate };
      }),

    confirmAnnualDelivery: protectedProcedure
      .input(z.object({
        measureId: z.number(),
        projectId: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        await assertProjectAccess(ctx.user, input.projectId);
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const measure = await db.getMeasureById(input.measureId, input.projectId);
        if (!measure) throw new TRPCError({ code: "NOT_FOUND", message: "Medida não encontrada neste projeto." });
        // Mark as delivered, set next delivery date to +1 year from now
        const now = Date.now();
        const nextDate = now + 365 * 24 * 60 * 60 * 1000;
        await db.upsertPhaseMeasureStatus({
          measureId: input.measureId,
          projectId: input.projectId,
          status: "concluido",
          notes: null,
          updatedBy: ctx.user.id,
          lastDeliveryDate: now,
          nextDeliveryDate: nextDate,
        } as any);
      return { success: true, nextDeliveryDate: nextDate };
      }),
  }),

  // ─── Calendar Events ─────────────────────────────────────────────────────────
  calendarEvents: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive().optional() }).optional())
      .query(async ({ ctx, input }) => {
        if (!input?.projectId && !isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Seleccione um projecto autorizado para consultar o calendário." });
        }
        if (input?.projectId) await assertProjectModuleAccess(ctx.user, input.projectId, "calendar");
        return await db.getCalendarEvents(input?.projectId);
      }),

    listAll: protectedProcedure
      .query(async ({ ctx }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        return await db.getCalendarEvents(undefined, true);
      }),

    create: protectedProcedure
      .input(z.object({
        projectId: z.number().optional(),
        name: z.string().min(1),
        description: z.string().optional(),
        periodicity: z.string().optional(),
        firstDate: z.number(),
        nextDate: z.number().optional(),
        category: z.string().optional(),
        entityToDeliver: z.string().optional(),
        entityLink: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra" });
        }
        const id = await db.createCalendarEvent({
          projectId: input.projectId ?? null,
          name: input.name,
          description: input.description ?? null,
          periodicity: input.periodicity ?? null,
          firstDate: input.firstDate,
          nextDate: input.nextDate ?? input.firstDate,
          category: input.category ?? null,
          entityToDeliver: input.entityToDeliver ?? null,
          entityLink: input.entityLink ?? null,
          createdBy: ctx.user.id,
          active: 1,
        });
        return { id };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().optional(),
        description: z.string().optional(),
        periodicity: z.string().optional(),
        firstDate: z.number().optional(),
        nextDate: z.number().optional(),
        category: z.string().optional(),
        entityToDeliver: z.string().optional(),
        entityLink: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const current = await db.getCalendarEventById(input.id);
        if (isModuleManagedCalendarEvent(current?.sourceType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Este evento é gerido no módulo de origem. Actualize-o nessa página." });
        }
        const { id, ...data } = input;
        await db.updateCalendarEvent(id, data as any);
        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const current = await db.getCalendarEventById(input.id);
        if (isModuleManagedCalendarEvent(current?.sourceType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Este evento é gerido no módulo de origem e não pode ser eliminado no calendário global." });
        }
        await db.deleteCalendarEvent(input.id);
        return { success: true };
      }),

    updateStatus: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(["pending", "reported", "confirmed"]),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const sourceEvent = await db.getCalendarEventById(input.id);
        if (isModuleManagedCalendarEvent(sourceEvent?.sourceType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O estado deste evento deve ser actualizado no módulo de origem." });
        }
        const updateData: any = { status: input.status };
        // When marked as reported OR confirmed, auto-advance date to next period
        if (input.status === "reported" || input.status === "confirmed") {
          const events = await db.getCalendarEvents();
          const evt = events.find(e => e.id === input.id);
          if (evt && input.status === "reported") {
            // Calculate next date from the CURRENT nextDate (not today)
            // e.g., if nextDate was March 2026 and periodicity is annual, next = March 2027
            const baseDate = evt.nextDate || Date.now();
            let nextDate = baseDate + 365 * 24 * 60 * 60 * 1000; // default +1 year
            const periodicity = (evt.periodicity || "").toLowerCase();
            if (periodicity.includes("semestral")) nextDate = baseDate + 182 * 24 * 60 * 60 * 1000;
            else if (periodicity.includes("trimestral")) nextDate = baseDate + 91 * 24 * 60 * 60 * 1000;
            else if (periodicity.includes("mensal")) nextDate = baseDate + 30 * 24 * 60 * 60 * 1000;
            updateData.lastDeliveredDate = Date.now();
            updateData.nextDate = nextDate;
            updateData.status = "pending"; // Reset to pending for next cycle with new date
          }
        }
        await db.updateCalendarEvent(input.id, updateData);
        return { success: true };
      }),

    assignOwner: protectedProcedure
      .input(z.object({
        id: z.number(),
        ownerId: z.number(),
        ownerName: z.string(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const current = await db.getCalendarEventById(input.id);
        if (isModuleManagedCalendarEvent(current?.sourceType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O responsável deste evento deve ser definido no módulo de origem." });
        }
        await db.updateCalendarEvent(input.id, { ownerId: input.ownerId, ownerName: input.ownerName });
        return { success: true };
      }),
  }),

  wasteEgars: router({
    ...createWasteTreatmentProcedures({ assertPartnerProjectModuleAccess }),
    scanPdf: partnerAllowedProcedure
      .input(z.strictObject({
        projectId: z.number().int().positive(),
        filename: z.string().min(1).max(180).regex(/^[^/\\\r\n\0]+\.pdf$/i),
        data: z.string().min(4).max(14 * 1024 * 1024),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && !["ee", "ee_partner"].includes(ctx.user.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para analisar e-GAR / e-GAR scan forbidden." });
        }
        await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "waste");
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "PDF inválido / Invalid PDF." });
        }
        const buffer = Buffer.from(input.data, "base64");
        if (!buffer.length || buffer.length > 10 * 1024 * 1024 || !buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um PDF até 10 MB / Select a PDF up to 10 MB." });
        }
        const safe = await sanitizeFile(buffer, "application/pdf", input.filename);
        await logFileUpload(ctx.user.id, input.filename, "application/pdf", safe.safe, safe.threats, "waste-egar-scan");
        if (!safe.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "PDF rejeitado pela verificação de segurança / PDF rejected by security checks." });
        try {
          const extraction = await parseWasteEgarPdf(buffer);
          return { extraction, prefill: wasteEgarPrefill(extraction), sourceMode: "pdf_text" as const, requiresReview: true as const };
        } catch {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Não foi possível ler este PDF. Pode preencher manualmente / Could not read this PDF. You may fill the form manually." });
        }
      }),
    subprojects: partnerAllowedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "waste");
        return db.getWasteSubprojects(input.projectId);
      }),
    createSubproject: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), name: z.string().trim().min(1).max(255), code: z.string().trim().max(80).optional() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "ee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin, Dono de Obra ou a EE podem criar subprojectos." });
        }
        await assertProjectModuleAccess(ctx.user, input.projectId, "residuos");
        if (ctx.user.role === "ee") {
          const companyProjects = ctx.user.companyId ? await db.getProjectsForCompany(ctx.user.companyId) : [];
          if (!companyProjects.some(item => item.projectId === input.projectId)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "A sua EE não está associada a este projecto." });
          }
        }
        return db.createWasteSubproject({ projectId: input.projectId, name: input.name, code: input.code || null, active: true, createdBy: ctx.user.id });
      }),
    archiveSubproject: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const subproject = await db.getWasteSubprojectById(input.id);
        if (!subproject) throw new TRPCError({ code: "NOT_FOUND" });
        await assertProjectModuleAccess(ctx.user, subproject.projectId, "residuos");
        await db.archiveWasteSubproject(input.id);
        return { success: true };
      }),
    list: partnerAllowedProcedure
      .input(z.object({ projectId: z.number(), year: z.number().optional(), subProjectId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const profile = await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "waste");
        if (ctx.user.role === "ee_partner") {
          if (!ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Parceiro sem empresa associada." });
          return db.getWasteEgars(input.projectId, input.year, { subProjectId: input.subProjectId, companyId: ctx.user.companyId });
        }
        if (ctx.user.role === "ee" && ctx.user.companyId) {
          return db.getWasteEgars(input.projectId, input.year, { subProjectId: input.subProjectId, networkCompanyId: ctx.user.companyId });
        }
        return db.getWasteEgars(input.projectId, input.year, { subProjectId: input.subProjectId });
      }),
    create: partnerAllowedProcedure
      .input(z.object({
        projectId: z.number(),
        subProjectId: z.number().int().positive().optional(),
        companyId: z.number().int().positive().optional(),
        date: z.number(),
        egarId: z.string().optional(),
        egarLink: z.string().optional(),
        operator: z.string().optional(),
        lerCode: z.string().min(1),
        designation: z.string().min(1),
        quantity: z.string().min(1),
        correctedQuantity: z.string().optional(),
        treatmentBreakdown: wasteTreatmentInputSchema.nullable().optional(),
        destination: z.enum(["recycled", "incinerated", "landfill"]).optional(),
        month: z.number(),
        year: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "ee" && ctx.user.role !== "ee_partner") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para registar Resíduos." });
        }
        const profile = await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "waste");
        if (input.subProjectId) {
          const subProject = await db.getWasteSubprojectById(input.subProjectId);
          if (!subProject || subProject.projectId !== input.projectId || !subProject.active) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Subprojecto inválido para o projecto seleccionado." });
          }
        }
        let contributorCompanyId = input.companyId ?? ctx.user.companyId ?? null;
        let parentCompanyId: number | null = contributorCompanyId;
        if (ctx.user.role === "ee_partner") {
          contributorCompanyId = ctx.user.companyId;
          parentCompanyId = profile!.parentCompanyId;
        } else if (ctx.user.role === "ee") {
          contributorCompanyId = ctx.user.companyId;
          parentCompanyId = ctx.user.companyId;
        }
        const result = await db.createWasteEgar({
          ...input,
          subProjectId: input.subProjectId ?? null,
          companyId: contributorCompanyId,
          parentCompanyId,
          egarId: input.egarId ?? null,
          egarLink: input.egarLink ?? null,
          operator: input.operator ?? null,
          correctedQuantity: input.correctedQuantity || null,
          treatmentBreakdown: input.treatmentBreakdown ? buildWasteTreatmentStored(input.treatmentBreakdown, ctx.user.id) : null,
          destination: input.destination ?? "recycled",
          createdBy: ctx.user.id,
        }, { id: ctx.user.id, name: getUserDisplayName(ctx.user) });
        // Registos QA existem apenas para validação transitória e não podem sair do
        // âmbito transacional da aplicação. Os restantes resíduos são arquivados.
        const archivedExternally = await archiveWasteEgarIfRequired(input.egarId, async () => {
          try {
            const { archiveDocument } = await import("./archive-provider");
            const project = await db.getProjectById(input.projectId);
            await archiveDocument("residuo", project?.code || "UNKNOWN", input.year, {
              ...input, id: result.id, createdBy: ctx.user.id,
            }, { month: input.month, year: input.year, lerCode: input.lerCode });
          } catch (e) { console.warn("Waste archive failed (non-fatal):", e); }
        });
        if (!shouldArchiveWasteEgar(input.egarId)) console.info("[Waste] QA e-GAR mantida fora do arquivo externo", { projectId: input.projectId, egarId: input.egarId });
        return { ...result, archiveStatus: archivedExternally ? "arquivado" : "excluido_qa" };
      }),
    delete: partnerAllowedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const record = await db.getWasteEgarById(input.id);
        if (!record) throw new TRPCError({ code: "NOT_FOUND" });
        await assertPartnerProjectModuleAccess(ctx.user, record.projectId, "waste");
        const ownsRecord = record.createdBy === ctx.user.id || (!!ctx.user.companyId && record.companyId === ctx.user.companyId);
        if (!isAdminOrDono(ctx.user.role) && !ownsRecord) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Só pode eliminar registos da sua entidade." });
        }
        if (!isAdminOrDono(ctx.user.role)) {
          if (!isWithinWasteEgarDeletionWindow(record.createdAt)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "A e-GAR só pode ser eliminada pelo autor ou pela sua entidade nas primeiras 48 horas. A Administração pode eliminá-la posteriormente." });
          }
        }
        await db.deleteWasteEgar(input.id);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "waste_egar_delete", "waste_egars", input.id, JSON.stringify({ projectId: record.projectId, egarId: record.egarId, lerCode: record.lerCode, createdAt: record.createdAt }), null);
        return { success: true };
      }),
    wasteMap: partnerAllowedProcedure
      .input(z.object({ projectId: z.number().int().positive(), year: z.number().int().min(2020).max(2100), companyIds: z.array(z.number().int().positive()).max(100).optional() }))
      .query(async ({ ctx, input }) => {
        const profile = await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "waste");
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        let scopeSql = sql``;
        if (ctx.user.role === "ee_partner") {
          scopeSql = sql` AND e.companyId = ${ctx.user.companyId}`;
        } else if (ctx.user.role === "ee") {
          scopeSql = sql` AND (e.companyId = ${ctx.user.companyId} OR e.parentCompanyId = ${ctx.user.companyId})`;
        } else if (input.companyIds?.length) {
          scopeSql = sql` AND e.companyId IN (${sql.join(input.companyIds.map(id => sql`${id}`), sql`, `)})`;
        }
        const rows = await database.execute(sql`
          SELECT e.lerCode, e.designation, e.month, e.year, e.companyId, COALESCE(c.shortName, c.name, 'Sem entidade') AS companyName,
                 SUM(CAST(COALESCE(e.correctedQuantity, e.quantity) AS DECIMAL(20,6))) AS quantity
          FROM waste_egars e
          LEFT JOIN companies c ON c.id = e.companyId
          WHERE e.projectId = ${input.projectId} AND e.year = ${input.year}${scopeSql}
          GROUP BY e.lerCode, e.designation, e.month, e.year, e.companyId, c.shortName, c.name
          ORDER BY e.lerCode ASC, e.month ASC, companyName ASC
        `);
        return ((rows as any)[0] || []).map((row: any) => ({ ...row, month: Number(row.month), year: Number(row.year), companyId: row.companyId === null ? null : Number(row.companyId), quantity: Number(row.quantity) }));
      }),
  }),

  partnerDashboard: router({
    entities: protectedProcedure.input(z.object({ projectId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Dashboard exclusivo da EE." });
      const project = await assertProjectModuleAccess(ctx.user, input.projectId, "kpi");
      if (!getEnabledProjectModules(project).some(module => module === "kpi" || module === "residuos")) throw new TRPCError({ code: "FORBIDDEN" });
      const assigned = await db.getProjectsForCompany(ctx.user.companyId);
      if (!assigned.some(item => item.projectId === input.projectId)) throw new TRPCError({ code: "FORBIDDEN", message: "A sua EE não está associada a este projecto." });
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const rows = await database.execute(sql`
        SELECT c.id, c.name, c.shortName, 'ee' AS entityType, 1 AS allowKpi, 1 AS allowWaste
        FROM companies c WHERE c.id = ${ctx.user.companyId} AND c.active = 1
        UNION ALL
        SELECT c.id, c.name, c.shortName, 'eep' AS entityType, p.allowKpi, p.allowWaste
        FROM partner_company_profiles p
        JOIN companies c ON c.id = p.companyId AND c.active = 1
        JOIN project_companies pc ON pc.companyId = c.id AND pc.projectId = ${input.projectId}
        WHERE p.parentCompanyId = ${ctx.user.companyId} AND p.active = 1
        ORDER BY entityType ASC, shortName ASC`);
      return (rows as any)[0] || [];
    }),
    kpiMatrix: protectedProcedure.input(z.object({ projectId: z.number().int().positive(), year: z.number().int().min(2020).max(2100), startWeek: z.number().int().min(1).max(53).default(1), endWeek: z.number().int().min(1).max(53).default(53) })).query(async ({ ctx, input }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Dashboard exclusivo da EE." });
      await assertProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const rows = await database.execute(sql`
        SELECT ks.id, ks.companyId, c.shortName, ks.weekNumber, ks.weekYear, ks.status, ks.updatedAt
        FROM kpi_submissions ks JOIN companies c ON c.id = ks.companyId
        WHERE ks.projectId = ${input.projectId} AND ks.weekYear = ${input.year}
          AND ks.weekNumber BETWEEN ${input.startWeek} AND ${input.endWeek}
          AND (ks.companyId = ${ctx.user.companyId} OR ks.parentCompanyId = ${ctx.user.companyId})
        ORDER BY ks.weekNumber ASC, c.shortName ASC`);
      return (rows as any)[0] || [];
    }),
    kpiSeries: protectedProcedure.input(z.object({ projectId: z.number().int().positive(), year: z.number().int().min(2020).max(2100), companyId: z.number().int().positive().nullable().default(null) })).query(async ({ ctx, input }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Dashboard exclusivo da EE." });
      await assertProjectModuleAccess(ctx.user, input.projectId, "residuos");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.companyId) {
        const allowed = await database.execute(sql`SELECT c.id FROM companies c LEFT JOIN partner_company_profiles p ON p.companyId = c.id WHERE c.id = ${input.companyId} AND (c.id = ${ctx.user.companyId} OR (p.parentCompanyId = ${ctx.user.companyId} AND p.active = 1)) LIMIT 1`);
        if (!(allowed as any)[0]?.length) throw new TRPCError({ code: "FORBIDDEN", message: "Entidade fora da rede da sua EE." });
      }
      let companyScope = sql` AND (ks.companyId = ${ctx.user.companyId} OR ks.parentCompanyId = ${ctx.user.companyId})`;
      if (input.companyId) companyScope = sql` AND ks.companyId = ${input.companyId}`;
      const [metrics, values] = await Promise.all([
        database.execute(sql`SELECT id, name, unit, target, category, sortOrder FROM kpi_metrics WHERE active = 1 ORDER BY sortOrder ASC, id ASC`),
        database.execute(sql`SELECT kv.metricId, kv.value, ks.companyId, c.shortName, ks.weekNumber, ks.weekYear FROM kpi_values kv JOIN kpi_submissions ks ON ks.id = kv.submissionId JOIN companies c ON c.id = ks.companyId WHERE ks.projectId = ${input.projectId} AND ks.weekYear = ${input.year}${companyScope} ORDER BY kv.metricId, ks.weekNumber, c.shortName`),
      ]);
      return { metrics: (metrics as any)[0] || [], values: (values as any)[0] || [] };
    }),
    wasteMap: protectedProcedure.input(z.object({ projectId: z.number().int().positive(), year: z.number().int().min(2020).max(2100), companyId: z.number().int().positive().nullable().default(null) })).query(async ({ ctx, input }) => {
      if (ctx.user.role !== "ee" || !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN", message: "Dashboard exclusivo da EE." });
      await assertProjectModuleAccess(ctx.user, input.projectId, "residuos");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.companyId) {
        const allowed = await database.execute(sql`SELECT c.id FROM companies c LEFT JOIN partner_company_profiles p ON p.companyId = c.id WHERE c.id = ${input.companyId} AND (c.id = ${ctx.user.companyId} OR (p.parentCompanyId = ${ctx.user.companyId} AND p.active = 1)) LIMIT 1`);
        if (!(allowed as any)[0]?.length) throw new TRPCError({ code: "FORBIDDEN", message: "Entidade fora da rede da sua EE." });
      }
      let companyScope = sql` AND (we.companyId = ${ctx.user.companyId} OR we.parentCompanyId = ${ctx.user.companyId})`;
      if (input.companyId) companyScope = sql` AND we.companyId = ${input.companyId}`;
      const rows = await database.execute(sql`SELECT we.id, we.companyId, c.shortName, we.subProjectId, sp.name AS subProjectName, sp.code AS subProjectCode, we.lerCode, we.designation, we.quantity, we.correctedQuantity, we.destination, we.month, we.year FROM waste_egars we JOIN companies c ON c.id = we.companyId LEFT JOIN waste_subprojects sp ON sp.id = we.subProjectId WHERE we.projectId = ${input.projectId} AND we.year = ${input.year}${companyScope} ORDER BY we.month ASC, c.shortName ASC`);
      return (rows as any)[0] || [];
    }),
  }),

  feedback: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin" && ctx.user.role !== "dono_obra") return [];
      const database = await db.getDb(); if (!database) return []; const result = await database.execute(sql`SELECT * FROM user_feedback ORDER BY createdAt DESC`);
      return (result as any)[0] as any[];
    }),
    create: protectedProcedure.input(z.object({ content: z.string().min(1), category: z.string().optional() })).mutation(async ({ ctx, input }) => {
      const database2 = await db.getDb(); if (!database2) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" }); await database2.execute(sql`INSERT INTO user_feedback (userId, userName, userEmail, content, category) VALUES (${ctx.user.id}, ${ctx.user.name}, ${ctx.user.email}, ${input.content}, ${input.category || "melhoria"})`);
      return { success: true };
    }),
    updateStatus: protectedProcedure.input(z.object({ id: z.number(), status: z.string(), adminNotes: z.string().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const database3 = await db.getDb(); if (!database3) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" }); await database3.execute(sql`UPDATE user_feedback SET status = ${input.status}, adminNotes = ${input.adminNotes || null} WHERE id = ${input.id}`);
      return { success: true };
    }),
  }),

  // ─── KPI's de Sustentabilidade ──────────────────────────────────────────
  kpi: router({
    metrics: partnerAllowedProcedure.query(async ({ ctx }) => {
      await getActivePartnerProfile(ctx.user, "kpi");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const rows = await database.execute(sql`SELECT * FROM kpi_metrics WHERE active = 1 ORDER BY sortOrder ASC`);
      return (rows as any)[0] || [];
    }),
    editableCompanies: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (ctx.user.role === "ee_partner") return ctx.user.companyId ? (await database.execute(sql`SELECT c.id, c.name, c.shortName, 'ee_partner' AS sourceType FROM companies c WHERE c.id = ${ctx.user.companyId} AND c.active = 1 LIMIT 1`) as any)[0] || [] : [];
      if (ctx.user.role === "ee" && ctx.user.companyId) {
        const rows = await database.execute(sql`SELECT c.id, c.name, c.shortName, CASE WHEN c.id = ${ctx.user.companyId} THEN 'ee' ELSE 'ee_partner' END AS sourceType FROM companies c JOIN project_companies pc ON pc.companyId = c.id AND pc.projectId = ${input.projectId} LEFT JOIN partner_company_profiles p ON p.companyId = c.id AND p.active = 1 WHERE c.active = 1 AND (c.id = ${ctx.user.companyId} OR p.parentCompanyId = ${ctx.user.companyId}) ORDER BY sourceType ASC, c.shortName ASC`);
        return (rows as any)[0] || [];
      }
      if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
      const rows = await database.execute(sql`SELECT c.id, c.name, c.shortName, CASE WHEN p.companyId IS NULL THEN 'ee' ELSE 'ee_partner' END AS sourceType FROM companies c JOIN project_companies pc ON pc.companyId = c.id AND pc.projectId = ${input.projectId} LEFT JOIN partner_company_profiles p ON p.companyId = c.id AND p.active = 1 WHERE c.active = 1 AND c.companyType IN ('ee', 'ee_partner') ORDER BY c.shortName ASC`);
      return (rows as any)[0] || [];
    }),
    matrix: partnerAllowedProcedure.input(z.object({ projectId: z.number() })).query(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (["ee", "ee_partner", "rap"].includes(ctx.user.role) && !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN" });
      let scope = sql``;
      if (["ee_partner", "rap"].includes(ctx.user.role)) scope = sql` AND ks.companyId = ${ctx.user.companyId}`;
      else if (ctx.user.role === "ee" && ctx.user.companyId) scope = sql` AND (ks.companyId = ${ctx.user.companyId} OR ks.parentCompanyId = ${ctx.user.companyId})`;
      const rows = await database.execute(sql`SELECT ks.id, ks.companyId, ks.parentCompanyId, ks.sourceType, ks.userId, ks.weekNumber, ks.weekYear, ks.status, ks.createdAt, c.name as companyName, c.shortName, u.name as contributorName FROM kpi_submissions ks JOIN companies c ON c.id = ks.companyId LEFT JOIN users u ON u.id = ks.userId WHERE ks.projectId = ${input.projectId}${scope} ORDER BY ks.weekYear DESC, ks.weekNumber DESC, c.shortName ASC`);
      return (rows as any)[0] || [];
    }),
    values: partnerAllowedProcedure.input(z.object({ submissionId: z.number() })).query(async ({ ctx, input }) => {
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const headers = await database.execute(sql`SELECT projectId, companyId, parentCompanyId FROM kpi_submissions WHERE id = ${input.submissionId} LIMIT 1`);
      const header = (headers as any)[0]?.[0];
      if (!header) throw new TRPCError({ code: "NOT_FOUND" });
      await assertPartnerProjectModuleAccess(ctx.user, Number(header.projectId), "kpi");
      if (["ee_partner", "rap"].includes(ctx.user.role) && (!ctx.user.companyId || Number(header.companyId) !== Number(ctx.user.companyId))) throw new TRPCError({ code: "FORBIDDEN" });
      if (ctx.user.role === "ee" && (!ctx.user.companyId || (Number(header.companyId) !== Number(ctx.user.companyId) && Number(header.parentCompanyId) !== Number(ctx.user.companyId)))) throw new TRPCError({ code: "FORBIDDEN" });
      const rows = await database.execute(sql`SELECT * FROM kpi_values WHERE submissionId = ${input.submissionId}`);
      return (rows as any)[0] || [];
    }),
    draft: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), companyId: z.number().int().positive().optional(), weekNumber: z.number().int().min(1).max(53), weekYear: z.number().int().min(2020).max(2100) })).query(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const contribution = await resolveKpiContribution(ctx.user, database, input.projectId, input.companyId || ctx.user.companyId || 0);
      const rows = await database.execute(sql`SELECT id, companyId, parentCompanyId, sourceType, userId, weekNumber, weekYear, status, createdAt, updatedAt FROM kpi_submissions WHERE projectId = ${input.projectId} AND companyId = ${contribution.companyId} AND weekNumber = ${input.weekNumber} AND weekYear = ${input.weekYear} LIMIT 1`);
      const submission = (rows as any)[0]?.[0];
      if (!submission) return null;
      const [values, changes] = await Promise.all([
        database.execute(sql`SELECT metricId, value FROM kpi_values WHERE submissionId = ${submission.id} ORDER BY metricId ASC`),
        database.execute(sql`SELECT action, actorId, actorName, summary, createdAt FROM kpi_submission_changes WHERE submissionId = ${submission.id} ORDER BY createdAt DESC LIMIT 20`),
      ]);
      return { ...submission, values: (values as any)[0] || [], changes: (changes as any)[0] || [] };
    }),
    allValues: partnerAllowedProcedure.input(z.object({ projectId: z.number(), weekYear: z.number().optional(), weekNumber: z.number().optional(), startWeek: z.number().int().min(1).max(53).optional(), endWeek: z.number().int().min(1).max(53).optional() })).query(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      if (input.startWeek && input.endWeek && input.startWeek > input.endWeek) throw new TRPCError({ code: "BAD_REQUEST", message: "A semana inicial não pode ser posterior à semana final." });
      if ((input.startWeek || input.endWeek) && !input.weekYear) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione o ano do período KPI." });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (["ee", "ee_partner", "rap"].includes(ctx.user.role) && !ctx.user.companyId) throw new TRPCError({ code: "FORBIDDEN" });
      let q = sql`SELECT kv.metricId, kv.value, ks.weekNumber, ks.weekYear, ks.companyId, ks.parentCompanyId, ks.sourceType, c.shortName as companyName FROM kpi_values kv JOIN kpi_submissions ks ON ks.id = kv.submissionId JOIN companies c ON c.id = ks.companyId WHERE ks.projectId = ${input.projectId} AND ks.status <> 'draft'`;
      if (["ee_partner", "rap"].includes(ctx.user.role)) q = sql`${q} AND ks.companyId = ${ctx.user.companyId}`;
      else if (ctx.user.role === "ee" && ctx.user.companyId) q = sql`${q} AND (ks.companyId = ${ctx.user.companyId} OR ks.parentCompanyId = ${ctx.user.companyId})`;
      if (input.weekYear) q = sql`${q} AND ks.weekYear = ${input.weekYear}`;
      if (input.weekNumber) q = sql`${q} AND ks.weekNumber = ${input.weekNumber}`;
      if (input.startWeek) q = sql`${q} AND ks.weekNumber >= ${input.startWeek}`;
      if (input.endWeek) q = sql`${q} AND ks.weekNumber <= ${input.endWeek}`;
      const rows = await database.execute(q);
      return (rows as any)[0] || [];
    }),
    saveDraft: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), companyId: z.number().int().positive(), weekNumber: z.number().int().min(1).max(53), weekYear: z.number().int().min(2020).max(2100), values: z.array(z.object({ metricId: z.number().int().positive(), value: z.string().max(255) })).max(100), completeWeekSnapshot: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "ee" && ctx.user.role !== "ee_partner") throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para guardar rascunhos KPI." });
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const contribution = await resolveKpiContribution(ctx.user, database, input.projectId, input.companyId);
      return writeKpiSubmission({ user: ctx.user, database, projectId: input.projectId, weekNumber: input.weekNumber, weekYear: input.weekYear, contribution, values: input.values, mode: "draft", completeWeekSnapshot: input.completeWeekSnapshot });
    }),
    submit: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), companyId: z.number().int().positive(), weekNumber: z.number().int().min(1).max(53), weekYear: z.number().int().min(2020).max(2100), values: z.array(z.object({ metricId: z.number().int().positive(), value: z.string().max(255) })).max(100), completeWeekSnapshot: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      if (!isAdminOrDono(ctx.user.role) && ctx.user.role !== "ee" && ctx.user.role !== "ee_partner") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas a EE, as EEP autorizadas ou a administração podem submeter KPI." });
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const contribution = await resolveKpiContribution(ctx.user, database, input.projectId, input.companyId);
      const result = await writeKpiSubmission({ user: ctx.user, database, projectId: input.projectId, weekNumber: input.weekNumber, weekYear: input.weekYear, contribution, values: input.values, mode: "submit", completeWeekSnapshot: input.completeWeekSnapshot });
      await archiveKpiSubmissionWhenFinal(input.projectId, contribution, input.weekNumber, input.weekYear, result.submissionId, input.values, ctx.user.id);
      return { success: true, ...result };
    }),
    correct: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), companyId: z.number().int().positive(), weekNumber: z.number().int().min(1).max(53), weekYear: z.number().int().min(2020).max(2100), values: z.array(z.object({ metricId: z.number().int().positive(), value: z.string().max(255) })).max(100), completeWeekSnapshot: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const contribution = await resolveKpiContribution(ctx.user, database, input.projectId, input.companyId);
      const result = await writeKpiSubmission({ user: ctx.user, database, projectId: input.projectId, weekNumber: input.weekNumber, weekYear: input.weekYear, contribution, values: input.values, mode: "correct", completeWeekSnapshot: input.completeWeekSnapshot });
      await archiveKpiSubmissionWhenFinal(input.projectId, contribution, input.weekNumber, input.weekYear, result.submissionId, input.values, ctx.user.id);
      return result;
    }),
    importExcel: partnerAllowedProcedure.input(z.object({ projectId: z.number().int().positive(), companyId: z.number().int().positive(), weekYear: z.number().int().min(2020).max(2100), mode: z.enum(["draft", "submit"]).default("draft"), filename: z.string().min(1).max(255), data: z.string().min(20).max(15 * 1024 * 1024) })).mutation(async ({ ctx, input }) => {
      if (!/\.xlsx$/i.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "Importe apenas ficheiros Excel (.xlsx) gerados pelo modelo KPI." });
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const contribution = await resolveKpiContribution(ctx.user, database, input.projectId, input.companyId);
      let workbook: ExcelJS.Workbook;
      try { workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(Buffer.from(input.data, "base64") as any); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro Excel não é válido." }); }
      const worksheet = workbook.getWorksheet("Importar KPI") || workbook.worksheets[0];
      if (!worksheet || worksheet.rowCount > 5001) throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro Excel está vazio ou excede 5 000 linhas." });
      const grouped = new Map<string, { weekNumber: number; weekYear: number; values: KpiValueInput[] }>();
      const addValue = (weekYear: number, weekNumber: number, metricId: number, valueRaw: unknown, rowNumber: number) => {
        const value = String(valueRaw ?? "").trim();
        if (!value) return;
        if (!Number.isInteger(weekYear) || weekYear < 2020 || weekYear > 2100 || !Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 53 || !Number.isInteger(metricId) || metricId < 1 || value.length > 255) throw new TRPCError({ code: "BAD_REQUEST", message: `Linha ${rowNumber}: confirme o ID da métrica e o valor da semana.` });
        const key = `${weekYear}-${weekNumber}`; const group = grouped.get(key) || { weekNumber, weekYear, values: [] }; group.values.push({ metricId, value }); grouped.set(key, group);
      };
      let headerRowNumber = 0;
      let headerValues: string[] = [];
      worksheet.eachRow((row, rowNumber) => {
        if (headerRowNumber || rowNumber > 10) return;
        const values = (row.values as any[]).slice(1).map(value => String(value ?? "").trim());
        if (values.some(value => value.toLowerCase() === "id da métrica")) { headerRowNumber = rowNumber; headerValues = values; }
      });
      const metricIdColumn = headerValues.findIndex(value => value.toLowerCase() === "id da métrica") + 1;
      const weekColumns = headerValues.map((header, index) => {
        const match = /^semana\s*(\d{1,2})$/i.exec(header) || /^s(\d{1,2})$/i.exec(header);
        return match ? { column: index + 1, weekNumber: Number(match[1]) } : null;
      }).filter((value): value is { column: number; weekNumber: number } => value !== null);
      if (headerRowNumber && metricIdColumn && weekColumns.length > 0) {
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber <= headerRowNumber) return;
          const metricId = Number(row.getCell(metricIdColumn).value);
          const hasValue = weekColumns.some(({ column }) => { const value = row.getCell(column).value; return value !== undefined && value !== null && String(value).trim() !== ""; });
          if (!hasValue) return;
          if (!Number.isInteger(metricId) || metricId < 1) throw new TRPCError({ code: "BAD_REQUEST", message: `Linha ${rowNumber}: confirme o ID da métrica.` });
          for (const { column, weekNumber } of weekColumns) addValue(input.weekYear, weekNumber, metricId, row.getCell(column).value, rowNumber);
        });
      } else {
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber === 1) return;
          const [, yearRaw, weekRaw, metricIdRaw, _metricName, _unit, valueRaw] = row.values as any[];
          if ([yearRaw, weekRaw, metricIdRaw, valueRaw].every(value => value === undefined || value === null || value === "")) return;
          addValue(Number(yearRaw), Number(weekRaw), Number(metricIdRaw), valueRaw, rowNumber);
        });
      }
      if (!grouped.size) throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel não contém valores KPI para importar." });
      if (grouped.size > 53) throw new TRPCError({ code: "BAD_REQUEST", message: "O limite de importação é 53 semanas de cada vez." });
      const results = [];
      for (const group of Array.from(grouped.values())) {
        const result = await writeKpiSubmission({ user: ctx.user, database, projectId: input.projectId, weekNumber: group.weekNumber, weekYear: group.weekYear, contribution, values: group.values, mode: input.mode === "draft" ? "import_draft" : "import_submit" });
        if (input.mode === "submit") await archiveKpiSubmissionWhenFinal(input.projectId, contribution, group.weekNumber, group.weekYear, result.submissionId, group.values, ctx.user.id);
        results.push(result);
      }
      return { success: true, importedWeeks: results.length, mode: input.mode, results };
    }),
    upsertMetric: protectedProcedure.input(z.object({ id: z.number().int().positive().optional(), name: z.string().trim().min(3).max(120), nameEn: z.string().trim().max(120).optional(), unit: z.string().trim().min(1).max(24), target: z.string().trim().max(80).optional(), category: z.enum(["workforce", "transport", "fuel", "generators", "energy", "water", "emissions", "air_noise", "incidents", "other"]), inputType: z.enum(["manual", "calculated"]).default("manual"), formulaType: z.enum(["fuel_to_co2", "sum_co2"]).optional(), formulaSourceMetricId: z.number().int().positive().optional(), pci: z.string().trim().max(40).optional(), emissionFactor: z.string().trim().max(40).optional(), density: z.string().trim().max(40).optional(), sortOrder: z.number().int().min(0).max(999).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.inputType === "calculated" && !input.formulaType) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione a fórmula para a métrica calculada." });
      if (input.formulaType === "fuel_to_co2" && !input.formulaSourceMetricId) throw new TRPCError({ code: "BAD_REQUEST", message: "Seleccione a métrica de origem para o cálculo." });
      const duplicateQuery = input.id
        ? sql`SELECT id FROM kpi_metrics WHERE LOWER(name) = LOWER(${input.name}) AND active = 1 AND id <> ${input.id} LIMIT 1`
        : sql`SELECT id FROM kpi_metrics WHERE LOWER(name) = LOWER(${input.name}) AND active = 1 LIMIT 1`;
      const duplicates = await database.execute(duplicateQuery);
      if ((duplicates as any)[0]?.length) throw new TRPCError({ code: "CONFLICT", message: "Já existe uma métrica KPI activa com este nome." });
      const calculated = input.inputType === "calculated";
      if (input.id) {
        await database.execute(sql`UPDATE kpi_metrics SET name=${input.name}, nameEn=${input.nameEn||null}, unit=${input.unit}, target=${input.target||null}, category=${input.category}, inputType=${input.inputType}, formulaType=${calculated ? input.formulaType || null : null}, formulaSourceMetricId=${calculated ? input.formulaSourceMetricId || null : null}, pci=${calculated ? input.pci || null : null}, emissionFactor=${calculated ? input.emissionFactor || null : null}, density=${calculated ? input.density || null : null}, sortOrder=${input.sortOrder||0} WHERE id=${input.id}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "kpi_metric_updated", "kpi_metrics", input.id, null, JSON.stringify({ name: input.name, category: input.category, inputType: input.inputType }));
        return { success: true, id: input.id };
      } else {
        const result = await database.execute(sql`INSERT INTO kpi_metrics (name, nameEn, unit, target, category, inputType, formulaType, formulaSourceMetricId, pci, emissionFactor, density, sortOrder) VALUES (${input.name}, ${input.nameEn||null}, ${input.unit}, ${input.target||null}, ${input.category}, ${input.inputType}, ${calculated ? input.formulaType || null : null}, ${calculated ? input.formulaSourceMetricId || null : null}, ${calculated ? input.pci || null : null}, ${calculated ? input.emissionFactor || null : null}, ${calculated ? input.density || null : null}, ${input.sortOrder||0})`);
        const id = (result as any)[0].insertId;
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "kpi_metric_created", "kpi_metrics", id, null, JSON.stringify({ name: input.name, category: input.category, inputType: input.inputType }));
        return { success: true, id };
      }
    }),
    deleteMetric: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await database.execute(sql`UPDATE kpi_metrics SET active = 0 WHERE id = ${input.id}`);
      await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "kpi_metric_archived", "kpi_metrics", input.id, null, null);
      return { success: true };
    }),
    // KPI Targets (Metas)
    targets: partnerAllowedProcedure.input(z.object({ projectId: z.number(), year: z.number().optional() })).query(async ({ ctx, input }) => {
      await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      let q = sql`SELECT * FROM kpi_targets WHERE projectId = ${input.projectId}`;
      if (input.year) q = sql`${q} AND year = ${input.year}`;
      const rows = await database.execute(q);
      return (rows as any)[0] || [];
    }),
    upsertTarget: protectedProcedure.input(z.object({ id: z.number().optional(), metricId: z.number(), projectId: z.number(), targetType: z.string(), targetValue: z.string(), targetDirection: z.string(), year: z.number(), month: z.number().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (input.id) {
        await database.execute(sql`UPDATE kpi_targets SET targetValue=${input.targetValue}, targetDirection=${input.targetDirection}, targetType=${input.targetType}, month=${input.month||null} WHERE id=${input.id}`);
        return { success: true, id: input.id };
      } else {
        const result = await database.execute(sql`INSERT INTO kpi_targets (metricId, projectId, targetType, targetValue, targetDirection, year, month, createdBy) VALUES (${input.metricId}, ${input.projectId}, ${input.targetType}, ${input.targetValue}, ${input.targetDirection}, ${input.year}, ${input.month||null}, ${ctx.user.id})`);
        return { success: true, id: (result as any)[0].insertId };
      }
    }),
    deleteTarget: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await database.execute(sql`DELETE FROM kpi_targets WHERE id = ${input.id}`);
      return { success: true };
    }),
    // KPI Incidents
    listIncidents: partnerAllowedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertPartnerProjectModuleAccess(ctx.user, input.projectId, "kpi");
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        return database.select().from(schema.kpiIncidents)
          .where(eq(schema.kpiIncidents.projectId, input.projectId));
      }),
    createIncident: protectedProcedure
      .input(z.object({ projectId: z.number(), name: z.string(), date: z.string(), status: z.string(), severity: z.string(), link: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await database.insert(schema.kpiIncidents).values({ ...input, createdBy: ctx.user.email });
        return { success: true };
      }),
    deleteIncident: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await database.delete(schema.kpiIncidents).where(eq(schema.kpiIncidents.id, input.id));
        return { success: true };
      }),
  }),

  // ─── Resiliência e recuperação — exclusivamente Administração ────────────
  resilience: router({
    health: protectedProcedure.query(async ({ ctx }) => {
      assertAdminOnly(ctx.user);
      const readiness = await checkReadiness();
      return { ...readiness, checkedAt: new Date().toISOString() };
    }),
    listIncidents: protectedProcedure.query(async ({ ctx }) => {
      assertAdminOnly(ctx.user);
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
      return database.select().from(schema.operationalIncidents).orderBy(sql`${schema.operationalIncidents.occurredAt} DESC`).limit(100);
    }),
    createIncident: protectedProcedure
      .input(operationalIncidentInput)
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
        const created = await database.insert(schema.operationalIncidents).values({
          ...input,
          impactSummary: input.impactSummary || null,
          recoverySteps: input.recoverySteps || null,
          followUpActions: input.followUpActions || null,
          occurredAt: new Date(input.occurredAt),
          resolvedAt: input.status === "resolved" ? new Date() : null,
          createdBy: ctx.user.id,
          createdByName: getUserDisplayName(ctx.user),
        }).$returningId();
        const id = Number(created[0]?.id || 0);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operational_incident_create", "operational_incident", id, null, JSON.stringify({ title: input.title, severity: input.severity, status: input.status, affectedServices: input.affectedServices }));
        return { success: true, id };
      }),
    updateIncident: protectedProcedure
      .input(operationalIncidentInput.extend({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
        const [previous] = await database.select().from(schema.operationalIncidents).where(eq(schema.operationalIncidents.id, input.id)).limit(1);
        if (!previous) throw new TRPCError({ code: "NOT_FOUND", message: "Incidente não encontrado." });
        const { id, ...incident } = input;
        await database.update(schema.operationalIncidents).set({
          ...incident,
          impactSummary: incident.impactSummary || null,
          recoverySteps: incident.recoverySteps || null,
          followUpActions: incident.followUpActions || null,
          occurredAt: new Date(incident.occurredAt),
          resolvedAt: incident.status === "resolved" ? previous.resolvedAt || new Date() : null,
        }).where(eq(schema.operationalIncidents.id, id));
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operational_incident_update", "operational_incident", id, JSON.stringify({ status: previous.status, severity: previous.severity, title: previous.title }), JSON.stringify({ status: incident.status, severity: incident.severity, title: incident.title }));
        return { success: true };
      }),
  }),

  // ─── Operação do edifício — SIN01 / NEST ─────────────────────────────────
  operation: router({
    overview: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        // A resolução de quinze minutos só é necessária para análises de
        // desempenho. O resumo diário mantém o cockpit rápido por defeito.
        includeDetailed: z.boolean().default(false),
        detailWindowDays: z.number().int().min(1).max(31).default(3),
      }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
        const start = input.startDate ? Date.parse(`${input.startDate}T00:00:00Z`) : 0;
        const end = input.endDate ? Date.parse(`${input.endDate}T23:59:59Z`) : Date.now() + 86_400_000;
        const detailStart = Math.max(start, end - ((input.detailWindowDays - 1) * 86_400_000));
        const detailFilter = input.includeDetailed
          ? sql`AND (granularity <> 'quinze_minutos' OR measuredAt >= ${detailStart})`
          : sql`AND granularity <> 'quinze_minutos'`;
        const result = await database.execute(sql`
          SELECT metricCode, metricLabel, category, unit, value, measuredAt, granularity, source, dataQuality, qualityNote, isDemo
          FROM operation_readings
          WHERE projectId = ${input.projectId} AND measuredAt >= ${start} AND measuredAt <= ${end} ${detailFilter}
          ORDER BY measuredAt ASC, metricCode ASC
          LIMIT 12000
        `);
        const rawReadings = ((result as any)[0] || []).map((row: any) => ({ ...row, measuredAt: Number(row.measuredAt), value: Number(row.value), isDemo: Boolean(row.isDemo) }));
        const readings = [...rawReadings, ...buildCalculatedWueReadings(rawReadings)];
        const usable = readings.filter((row: any) => row.dataQuality !== "invalid");
        const latest = new Map<string, any>();
        for (const reading of usable) latest.set(reading.metricCode, reading);
        const quality = summarizeOperationQuality(readings);
        const invoiceSummaryResult = await database.execute(sql`
          SELECT COUNT(*) AS invoiceCount, COALESCE(SUM(CAST(totalCost AS DECIMAL(20,6))), 0) AS totalCostEur
          FROM operation_invoices
          WHERE projectId = ${input.projectId} AND periodEnd >= ${input.startDate || "0000-01-01"} AND periodStart <= ${input.endDate || "9999-12-31"}
        `);
        const invoiceSummary = (invoiceSummaryResult as any)[0]?.[0] || {};
        const settingsResult = await database.execute(sql`SELECT configurationMode, electricityCarbonFactorKgKwh, waterPotableCarbonFactorKgM3, waterIndustrialCarbonFactorKgM3, maxPue, maxSeawaterReturnTempC, minSeawaterFlowLps, maxSeawaterFlowLps, maxSeawaterDeltaTK, electricityPriceEurKwh, waterPriceEurM3, annualMaintenanceBudgetEur, targetPue, targetWueLkwh, forecastHorizonDays, coolingStrategyBaseline, operationImportMappingJson, updatedAt FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        const settings = (settingsResult as any)[0]?.[0] || null;
        const environmental = calculateOperationEnvironmentalMetrics(readings, settings);
        const forecast = buildOperationTrendForecast(readings, settings);
        const digitalTwin = buildOperationDigitalTwin(readings, environmental, quality);
        return { readings, hasDemoData: rawReadings.some((row: any) => row.isDemo), latest: Object.fromEntries(latest), quality, settings, environmental, digitalTwin, forecast, financial: { invoiceCount: Number(invoiceSummary.invoiceCount || 0), totalCostEur: Number(invoiceSummary.totalCostEur || 0), carbonStatus: environmental.carbonStatus } };
      }),
    settings: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT configurationMode, electricityCarbonFactorKgKwh, waterPotableCarbonFactorKgM3, waterIndustrialCarbonFactorKgM3, maxPue, maxSeawaterReturnTempC, minSeawaterFlowLps, maxSeawaterFlowLps, maxSeawaterDeltaTK, electricityPriceEurKwh, waterPriceEurM3, annualMaintenanceBudgetEur, targetPue, targetWueLkwh, forecastHorizonDays, coolingStrategyBaseline, operationImportMappingJson, updatedAt FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        return (result as any)[0]?.[0] || null;
      }),
    updateSettings: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        configurationMode: z.enum(["illustrative", "approved"]),
        electricityCarbonFactorKgKwh: z.number().finite().min(0).max(10).nullable(),
        waterPotableCarbonFactorKgM3: z.number().finite().min(0).max(100).nullable(),
        waterIndustrialCarbonFactorKgM3: z.number().finite().min(0).max(100).nullable(),
        maxPue: z.number().finite().positive().max(10).nullable(),
        maxSeawaterReturnTempC: z.number().finite().min(-20).max(100).nullable(),
        minSeawaterFlowLps: z.number().finite().min(0).max(100000).nullable(),
        maxSeawaterFlowLps: z.number().finite().min(0).max(100000).nullable(),
        maxSeawaterDeltaTK: z.number().finite().min(0).max(100).nullable(),
        electricityPriceEurKwh: z.number().finite().min(0).max(100).nullable(),
        waterPriceEurM3: z.number().finite().min(0).max(10000).nullable(),
        annualMaintenanceBudgetEur: z.number().finite().min(0).max(100_000_000).nullable(),
        targetPue: z.number().finite().positive().max(10).nullable(),
        targetWueLkwh: z.number().finite().min(0).max(10000).nullable(),
        forecastHorizonDays: z.number().int().min(7).max(730).nullable(),
        coolingStrategyBaseline: z.enum(["agua_mar", "chiller", "hibrido_adiabatico", "torres_evaporativas", "outro"]).nullable(),
      }).superRefine((value, issue) => {
        if (value.minSeawaterFlowLps !== null && value.maxSeawaterFlowLps !== null && value.minSeawaterFlowLps > value.maxSeawaterFlowLps) issue.addIssue({ code: "custom", message: "O caudal mínimo não pode exceder o máximo.", path: ["minSeawaterFlowLps"] });
      }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const previousResult = await database.execute(sql`SELECT configurationMode, electricityCarbonFactorKgKwh, waterPotableCarbonFactorKgM3, waterIndustrialCarbonFactorKgM3, maxPue, maxSeawaterReturnTempC, minSeawaterFlowLps, maxSeawaterFlowLps, maxSeawaterDeltaTK, electricityPriceEurKwh, waterPriceEurM3, annualMaintenanceBudgetEur, targetPue, targetWueLkwh, forecastHorizonDays, coolingStrategyBaseline FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        const previous = (previousResult as any)[0]?.[0] || null;
        await database.execute(sql`
          INSERT INTO operation_settings (projectId, configurationMode, electricityCarbonFactorKgKwh, waterPotableCarbonFactorKgM3, waterIndustrialCarbonFactorKgM3, maxPue, maxSeawaterReturnTempC, minSeawaterFlowLps, maxSeawaterFlowLps, maxSeawaterDeltaTK, electricityPriceEurKwh, waterPriceEurM3, annualMaintenanceBudgetEur, targetPue, targetWueLkwh, forecastHorizonDays, coolingStrategyBaseline, updatedBy)
          VALUES (${input.projectId}, ${input.configurationMode}, ${input.electricityCarbonFactorKgKwh === null ? null : String(input.electricityCarbonFactorKgKwh)}, ${input.waterPotableCarbonFactorKgM3 === null ? null : String(input.waterPotableCarbonFactorKgM3)}, ${input.waterIndustrialCarbonFactorKgM3 === null ? null : String(input.waterIndustrialCarbonFactorKgM3)}, ${input.maxPue === null ? null : String(input.maxPue)}, ${input.maxSeawaterReturnTempC === null ? null : String(input.maxSeawaterReturnTempC)}, ${input.minSeawaterFlowLps === null ? null : String(input.minSeawaterFlowLps)}, ${input.maxSeawaterFlowLps === null ? null : String(input.maxSeawaterFlowLps)}, ${input.maxSeawaterDeltaTK === null ? null : String(input.maxSeawaterDeltaTK)}, ${input.electricityPriceEurKwh === null ? null : String(input.electricityPriceEurKwh)}, ${input.waterPriceEurM3 === null ? null : String(input.waterPriceEurM3)}, ${input.annualMaintenanceBudgetEur === null ? null : String(input.annualMaintenanceBudgetEur)}, ${input.targetPue === null ? null : String(input.targetPue)}, ${input.targetWueLkwh === null ? null : String(input.targetWueLkwh)}, ${input.forecastHorizonDays}, ${input.coolingStrategyBaseline}, ${ctx.user.id})
          ON DUPLICATE KEY UPDATE configurationMode = VALUES(configurationMode), electricityCarbonFactorKgKwh = VALUES(electricityCarbonFactorKgKwh), waterPotableCarbonFactorKgM3 = VALUES(waterPotableCarbonFactorKgM3), waterIndustrialCarbonFactorKgM3 = VALUES(waterIndustrialCarbonFactorKgM3), maxPue = VALUES(maxPue), maxSeawaterReturnTempC = VALUES(maxSeawaterReturnTempC), minSeawaterFlowLps = VALUES(minSeawaterFlowLps), maxSeawaterFlowLps = VALUES(maxSeawaterFlowLps), maxSeawaterDeltaTK = VALUES(maxSeawaterDeltaTK), electricityPriceEurKwh = VALUES(electricityPriceEurKwh), waterPriceEurM3 = VALUES(waterPriceEurM3), annualMaintenanceBudgetEur = VALUES(annualMaintenanceBudgetEur), targetPue = VALUES(targetPue), targetWueLkwh = VALUES(targetWueLkwh), forecastHorizonDays = VALUES(forecastHorizonDays), coolingStrategyBaseline = VALUES(coolingStrategyBaseline), updatedBy = VALUES(updatedBy)
        `);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_settings_update", "operation_settings", input.projectId, previous ? JSON.stringify(previous) : null, JSON.stringify({ ...input, projectId: undefined }));
        return { success: true };
      }),
    updateImportMapping: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), mapping: operationImportMappingInput }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const previousResult = await database.execute(sql`SELECT operationImportMappingJson FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        const previous = (previousResult as any)[0]?.[0]?.operationImportMappingJson || null;
        const mapping = parseOperationImportMapping(input.mapping);
        await database.execute(sql`INSERT INTO operation_settings (projectId, operationImportMappingJson, updatedBy) VALUES (${input.projectId}, ${JSON.stringify(mapping)}, ${ctx.user.id}) ON DUPLICATE KEY UPDATE operationImportMappingJson = VALUES(operationImportMappingJson), updatedBy = VALUES(updatedBy)`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_import_mapping_update", "operation_settings", input.projectId, previous, JSON.stringify(mapping));
        return { success: true, mapping };
      }),
    sustainabilitySnapshots: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), limit: z.number().int().min(1).max(120).default(24) }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT id, recordedAt, hvoLiters, dieselLiters, absoluteCo2Tonnes, notes, createdBy, createdAt, updatedAt FROM operation_sustainability_snapshots WHERE projectId = ${input.projectId} ORDER BY recordedAt DESC, id DESC LIMIT ${input.limit}`);
        return ((result as any)[0] || []).map((row: any) => ({ ...row, hvoLiters: row.hvoLiters === null ? null : Number(row.hvoLiters), dieselLiters: row.dieselLiters === null ? null : Number(row.dieselLiters), absoluteCo2Tonnes: row.absoluteCo2Tonnes === null ? null : Number(row.absoluteCo2Tonnes) }));
      }),
    recordSustainabilitySnapshot: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), recordedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hvoLiters: z.number().finite().min(0).max(10_000_000).nullable(), dieselLiters: z.number().finite().min(0).max(10_000_000).nullable(), absoluteCo2Tonnes: z.number().finite().min(0).max(10_000_000).nullable(), notes: z.string().trim().max(2000).nullable() }))
      .mutation(async ({ ctx, input }) => {
        if (!["admin", "dono_obra", "pm"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para registar inventário operacional." });
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [created] = await database.insert(schema.operationSustainabilitySnapshots).values({ projectId: input.projectId, recordedAt: input.recordedAt, hvoLiters: input.hvoLiters === null ? null : String(input.hvoLiters), dieselLiters: input.dieselLiters === null ? null : String(input.dieselLiters), absoluteCo2Tonnes: input.absoluteCo2Tonnes === null ? null : String(input.absoluteCo2Tonnes), notes: input.notes?.trim() || null, createdBy: ctx.user.id }).$returningId();
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_sustainability_snapshot_create", "operation_sustainability_snapshot", created.id, null, JSON.stringify({ ...input, projectId: undefined }));
        return { success: true, id: created.id };
      }),
    chemicalInventory: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT id, chemicalName, quantity, unit, safetyThreshold, location, notes, updatedBy, createdAt, updatedAt FROM operation_chemical_inventory WHERE projectId = ${input.projectId} ORDER BY chemicalName ASC, id ASC`);
        return ((result as any)[0] || []).map((row: any) => ({ ...row, quantity: Number(row.quantity), safetyThreshold: row.safetyThreshold === null ? null : Number(row.safetyThreshold) }));
      }),
    upsertChemicalInventory: protectedProcedure
      .input(z.object({ id: z.number().int().positive().optional(), projectId: z.number().int().positive(), chemicalName: z.string().trim().min(2).max(255), quantity: z.number().finite().min(0).max(10_000_000), unit: z.string().trim().min(1).max(40), safetyThreshold: z.number().finite().min(0).max(10_000_000).nullable(), location: z.string().trim().max(255).nullable(), notes: z.string().trim().max(2000).nullable() }))
      .mutation(async ({ ctx, input }) => {
        if (!["admin", "dono_obra", "pm"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para atualizar inventário químico." });
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const payload = { chemicalName: input.chemicalName, quantity: String(input.quantity), unit: input.unit, safetyThreshold: input.safetyThreshold === null ? null : String(input.safetyThreshold), location: input.location?.trim() || null, notes: input.notes?.trim() || null, updatedBy: ctx.user.id };
        let id = input.id;
        let previous: any = null;
        if (id) {
          const existing = await database.execute(sql`SELECT id, projectId, chemicalName, quantity, unit, safetyThreshold, location, notes FROM operation_chemical_inventory WHERE id = ${id} LIMIT 1`);
          previous = (existing as any)[0]?.[0] || null;
          if (!previous || Number(previous.projectId) !== input.projectId) throw new TRPCError({ code: "NOT_FOUND", message: "Produto químico não encontrado." });
          await database.update(schema.operationChemicalInventory).set(payload).where(eq(schema.operationChemicalInventory.id, id));
        } else {
          const [created] = await database.insert(schema.operationChemicalInventory).values({ projectId: input.projectId, ...payload }).$returningId();
          id = created.id;
        }
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), previous ? "operation_chemical_update" : "operation_chemical_create", "operation_chemical_inventory", id!, previous ? JSON.stringify(previous) : null, JSON.stringify({ ...input, projectId: undefined, id: undefined }));
        return { success: true, id };
      }),
    deleteChemicalInventory: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!["admin", "dono_obra", "pm"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const existing = await database.execute(sql`SELECT id, projectId, chemicalName, quantity, unit, safetyThreshold, location, notes FROM operation_chemical_inventory WHERE id = ${input.id} LIMIT 1`);
        const chemical = (existing as any)[0]?.[0];
        if (!chemical) throw new TRPCError({ code: "NOT_FOUND", message: "Produto químico não encontrado." });
        await assertOperationAccess(ctx.user, Number(chemical.projectId));
        await database.delete(schema.operationChemicalInventory).where(eq(schema.operationChemicalInventory.id, input.id));
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_chemical_delete", "operation_chemical_inventory", input.id, JSON.stringify(chemical), null);
        return { success: true };
      }),
    infrastructurePoints: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT id, title, subtitle, systemType, status, xPercent, yPercent, description, metricCodesJson, chartMetricCode, documentTitle, documentUrl, technicalNote, technicalDataJson, invoiceTypesJson, chartDataJson, chartFileName, cardLayout, cardAccent, cardImageKey, cardImageUrl, isFuture, sortOrder, updatedAt FROM operation_infrastructure_points WHERE projectId = ${input.projectId} ORDER BY sortOrder ASC, id ASC`);
        return ((result as any)[0] || []).map(parseInfrastructurePoint);
      }),
    infrastructureMapLayout: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT infrastructureFutureAreaJson, infrastructureMapLabelsJson FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        return { futureArea: parseInfrastructureFutureArea((result as any)[0]?.[0]?.infrastructureFutureAreaJson), labels: parseInfrastructureMapLabels((result as any)[0]?.[0]?.infrastructureMapLabelsJson) };
      }),
    seedInfrastructurePoints: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const existing = await database.execute(sql`SELECT id FROM operation_infrastructure_points WHERE projectId = ${input.projectId} LIMIT 1`);
        if ((existing as any)[0]?.length) throw new TRPCError({ code: "CONFLICT", message: "Já existe uma configuração de infraestrutura para este projeto." });
        await database.insert(schema.operationInfrastructurePoints).values(INFRASTRUCTURE_REFERENCE_POINTS.map((point) => ({
          projectId: input.projectId,
          title: point.title,
          subtitle: point.subtitle,
          systemType: point.systemType,
          status: point.status,
          xPercent: point.xPercent,
          yPercent: point.yPercent,
          description: point.description,
          metricCodesJson: JSON.stringify(point.metricCodes),
          chartMetricCode: point.chartMetricCode,
          technicalNote: point.technicalNote,
          isFuture: point.isFuture,
          sortOrder: point.sortOrder,
          createdBy: ctx.user.id,
          updatedBy: ctx.user.id,
        })));
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_seed", "operation_infrastructure", input.projectId, null, JSON.stringify({ source: "reference_model", count: INFRASTRUCTURE_REFERENCE_POINTS.length }));
        return { success: true, count: INFRASTRUCTURE_REFERENCE_POINTS.length };
      }),
    replaceInfrastructureReferencePoints: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.transaction(async (tx: any) => {
          const existingResult = await tx.execute(sql`SELECT id, title FROM operation_infrastructure_points WHERE projectId = ${input.projectId} ORDER BY sortOrder ASC, id ASC`);
          const previous = (existingResult as any)[0] || [];
          await tx.execute(sql`DELETE FROM operation_infrastructure_points WHERE projectId = ${input.projectId}`);
          await tx.insert(schema.operationInfrastructurePoints).values(INFRASTRUCTURE_REFERENCE_POINTS.map((point) => ({
            projectId: input.projectId, title: point.title, subtitle: point.subtitle, systemType: point.systemType, status: point.status, xPercent: point.xPercent, yPercent: point.yPercent, description: point.description, metricCodesJson: JSON.stringify(point.metricCodes), chartMetricCode: point.chartMetricCode, technicalNote: point.technicalNote, isFuture: point.isFuture, sortOrder: point.sortOrder, createdBy: ctx.user.id, updatedBy: ctx.user.id,
          })));
          return { previousCount: previous.length };
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_reference_replaced", "operation_infrastructure", input.projectId, JSON.stringify({ replacedPoints: result.previousCount }), JSON.stringify({ source: "yellow_marker_layout", count: INFRASTRUCTURE_REFERENCE_POINTS.length }));
        return { success: true, count: INFRASTRUCTURE_REFERENCE_POINTS.length, replaced: result.previousCount };
      }),
    createInfrastructurePoint: protectedProcedure
      .input(infrastructurePointInput)
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { metricCodes, technicalData, invoiceTypes, ...point } = input;
        const payload = { ...point, metricCodesJson: JSON.stringify(Array.from(new Set(metricCodes))), technicalDataJson: JSON.stringify(technicalData), invoiceTypesJson: JSON.stringify(Array.from(new Set(invoiceTypes))), updatedBy: ctx.user.id, createdBy: ctx.user.id };
        const created = await database.insert(schema.operationInfrastructurePoints).values(payload as any);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_create", "operation_infrastructure", input.projectId, null, JSON.stringify({ ...input, documentUrl: input.documentUrl ? "configured" : null }));
        return { success: true, id: Number((created as any)[0]?.insertId || 0) };
      }),
    updateInfrastructurePoint: protectedProcedure
      .input(infrastructurePointInput.extend({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const previousResult = await database.execute(sql`SELECT title, subtitle, systemType, status, xPercent, yPercent, description, metricCodesJson, chartMetricCode, documentTitle, documentUrl, technicalNote, technicalDataJson, invoiceTypesJson, chartDataJson, chartFileName, cardLayout, cardAccent, cardImageUrl, isFuture, sortOrder FROM operation_infrastructure_points WHERE id = ${input.id} AND projectId = ${input.projectId} LIMIT 1`);
        const previous = (previousResult as any)[0]?.[0];
        if (!previous) throw new TRPCError({ code: "NOT_FOUND", message: "Ponto de infraestrutura não encontrado." });
        await database.execute(sql`
          UPDATE operation_infrastructure_points SET title = ${input.title}, subtitle = ${input.subtitle || null}, systemType = ${input.systemType}, status = ${input.status}, xPercent = ${input.xPercent}, yPercent = ${input.yPercent}, description = ${input.description || null}, metricCodesJson = ${JSON.stringify(Array.from(new Set(input.metricCodes)))}, chartMetricCode = ${input.chartMetricCode || null}, documentTitle = ${input.documentTitle || null}, documentUrl = ${input.documentUrl || null}, technicalNote = ${input.technicalNote || null}, technicalDataJson = ${JSON.stringify(input.technicalData)}, invoiceTypesJson = ${JSON.stringify(Array.from(new Set(input.invoiceTypes)))}, cardLayout = ${input.cardLayout}, cardAccent = ${input.cardAccent}, cardImageUrl = ${input.cardImageUrl || null}, isFuture = ${input.isFuture}, sortOrder = ${input.sortOrder}, updatedBy = ${ctx.user.id} WHERE id = ${input.id} AND projectId = ${input.projectId}
        `);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_update", "operation_infrastructure", input.id, JSON.stringify(previous), JSON.stringify({ ...input, projectId: undefined, documentUrl: input.documentUrl ? "configured" : null }));
        return { success: true };
      }),
    uploadInfrastructureChart: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), id: z.number().int().positive(), filename: z.string().min(1).max(255), mimeType: z.literal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), data: z.string().min(8) }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        if (!input.filename.toLowerCase().endsWith(".xlsx") || /[\\/\r\n\0]/.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "Indique um Excel (.xlsx) com nome de ficheiro válido." });
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do Excel é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel do gráfico deve ter no máximo 5 MB." });
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "operation-infrastructure-chart");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitization.threats[0] || "ameaça não identificada"}.` });
        const workbook = new ExcelJS.Workbook();
        try { await workbook.xlsx.load(buffer as any); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "O Excel do gráfico não é válido." }); }
        const chart = extractInfrastructureChart(workbook);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const existingResult = await database.execute(sql`SELECT chartFileName FROM operation_infrastructure_points WHERE id = ${input.id} AND projectId = ${input.projectId} LIMIT 1`);
        if (!(existingResult as any)[0]?.[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Ponto de infraestrutura não encontrado." });
        const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
        const stored = await storagePut(`operation/${input.projectId}/infrastructure/${input.id}/${Date.now()}-${safeFilename}`, buffer, input.mimeType);
        await database.execute(sql`UPDATE operation_infrastructure_points SET chartDataJson = ${JSON.stringify(chart)}, chartFileKey = ${stored.key}, chartFileUrl = ${stored.url}, chartFileName = ${input.filename}, updatedBy = ${ctx.user.id} WHERE id = ${input.id} AND projectId = ${input.projectId}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_chart_upload", "operation_infrastructure", input.id, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, rows: chart.rows.length, series: chart.series.map(item => item.label) }));
        return { success: true, filename: input.filename, rows: chart.rows.length, series: chart.series.map(item => item.label) };
      }),
    uploadInfrastructureCardImage: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), id: z.number().int().positive(), filename: z.string().min(1).max(255), mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(8) }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        if (!/\.(jpg|jpeg|png|webp)$/i.test(input.filename) || /[\\/\r\n\0]/.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "Indique uma imagem JPG, PNG ou WebP com nome válido." });
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo da imagem é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "A imagem do cartão deve ter no máximo 5 MB." });
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "operation-infrastructure-card-image");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: `Imagem rejeitada por segurança: ${sanitization.threats[0] || "ameaça não identificada"}.` });
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const exists = await database.execute(sql`SELECT id FROM operation_infrastructure_points WHERE id = ${input.id} AND projectId = ${input.projectId} LIMIT 1`);
        if (!(exists as any)[0]?.[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Ponto de infraestrutura não encontrado." });
        const extension = input.filename.split(".").pop()?.toLowerCase() || "webp";
        const stored = await storagePut(`operation/${input.projectId}/infrastructure/${input.id}/card/${Date.now()}.${extension}`, buffer, input.mimeType);
        await database.execute(sql`UPDATE operation_infrastructure_points SET cardImageKey = ${stored.key}, cardImageUrl = ${stored.url}, updatedBy = ${ctx.user.id} WHERE id = ${input.id} AND projectId = ${input.projectId}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_card_image_upload", "operation_infrastructure", input.id, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, mimeType: input.mimeType }));
        return { success: true, url: stored.url, filename: input.filename };
      }),
    deleteInfrastructurePoint: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        assertAdminOnly(ctx.user);
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const previousResult = await database.execute(sql`SELECT title FROM operation_infrastructure_points WHERE id = ${input.id} AND projectId = ${input.projectId} LIMIT 1`);
        const previous = (previousResult as any)[0]?.[0];
        if (!previous) throw new TRPCError({ code: "NOT_FOUND", message: "Ponto de infraestrutura não encontrado." });
        await database.execute(sql`DELETE FROM operation_infrastructure_points WHERE id = ${input.id} AND projectId = ${input.projectId}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_infrastructure_delete", "operation_infrastructure", input.id, JSON.stringify(previous), null);
        return { success: true };
      }),
    imports: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT id, sourceFilename, sourceType, measuredDate, rowsImported, qualityStatus, qualityNotes, importedAt FROM operation_import_batches WHERE projectId = ${input.projectId} ORDER BY importedAt DESC LIMIT 50`);
        return (result as any)[0] || [];
      }),
    createWaterReading: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), waterM3: z.number().finite().min(0).max(1_000_000), note: z.string().max(500).optional() }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Base de dados indisponível." });
        const measuredAt = Date.parse(`${input.date}T00:00:00Z`);
        await database.execute(sql`
          INSERT INTO operation_readings (projectId, batchId, metricCode, metricLabel, category, unit, value, measuredAt, granularity, source, dataQuality, qualityNote)
          VALUES (${input.projectId}, NULL, 'water_consumption_m3_daily', 'Consumo diário de água', 'agua', 'm³', ${String(input.waterM3)}, ${measuredAt}, 'diario', 'manual', 'valid', ${input.note || 'Leitura manual auditável de consumo diário de água.'})
          ON DUPLICATE KEY UPDATE value = VALUES(value), dataQuality = VALUES(dataQuality), qualityNote = VALUES(qualityNote)
        `);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_water_reading_upsert", "operation_reading", input.projectId, null, JSON.stringify({ date: input.date, waterM3: input.waterM3, source: "manual" }));
        return { success: true, measuredAt };
      }),
    importDailyReport: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), filename: z.string().min(1).max(255), mimeType: z.literal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), data: z.string().min(8) }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        if (!input.filename.toLowerCase().endsWith(".xlsx") || /[\\/\r\n\0]/.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "Indique um relatório Excel (.xlsx) com um nome de ficheiro válido." });
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do relatório operacional é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "O relatório operacional deve ter no máximo 15 MB." });
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "operation-daily-report");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitization.threats[0] || "ameaça não identificada"}.` });
        const workbook = new ExcelJS.Workbook();
        try { await workbook.xlsx.load(buffer as any); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro Excel não é válido." }); }
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const mappingResult = await database.execute(sql`SELECT operationImportMappingJson FROM operation_settings WHERE projectId = ${input.projectId} LIMIT 1`);
        const extracted = extractOperationalReadings(workbook, (mappingResult as any)[0]?.[0]?.operationImportMappingJson);
        const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
        const stored = await storagePut(`operation/${input.projectId}/reports/${Date.now()}-${safeFilename}`, buffer, input.mimeType);
        const result = await database.transaction(async (tx: any) => {
          const [batch] = await tx.insert(schema.operationImportBatches).values({ projectId: input.projectId, sourceFilename: input.filename, sourceFileKey: stored.key, sourceFileUrl: stored.url, sourceType: "daily_report", measuredDate: extracted.measuredDate, rowsImported: extracted.readings.length, qualityStatus: extracted.qualityStatus, qualityNotes: extracted.qualityNotes, importedBy: ctx.user.id }).$returningId();
          for (const reading of extracted.readings) {
            await tx.execute(sql`
              INSERT INTO operation_readings (projectId, batchId, metricCode, metricLabel, category, unit, value, measuredAt, granularity, source, dataQuality, qualityNote)
              VALUES (${input.projectId}, ${batch.id}, ${reading.metricCode}, ${reading.metricLabel}, ${reading.category}, ${reading.unit}, ${String(reading.value)}, ${reading.measuredAt}, ${reading.granularity}, ${reading.source}, ${reading.dataQuality}, ${reading.qualityNote || null})
              ON DUPLICATE KEY UPDATE batchId = VALUES(batchId), metricLabel = VALUES(metricLabel), category = VALUES(category), unit = VALUES(unit), value = VALUES(value), dataQuality = VALUES(dataQuality), qualityNote = VALUES(qualityNote)
            `);
          }
          return batch;
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_report_import", "operation_import_batches", result.id, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, measuredDate: extracted.measuredDate, rowsImported: extracted.readings.length, qualityStatus: extracted.qualityStatus }));
        return { batchId: result.id, measuredDate: extracted.measuredDate, rowsImported: extracted.readings.length, qualityStatus: extracted.qualityStatus, qualityNotes: extracted.qualityNotes };
      }),
    importInvoicesExcel: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), filename: z.string().min(1).max(255), mimeType: z.literal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), data: z.string().min(8) }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        if (!input.filename.toLowerCase().endsWith(".xlsx") || /[\\/\r\n\0]/.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "Indique um ficheiro Excel (.xlsx) de faturas com nome válido." });
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo do ficheiro de faturas é inválido." });
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro de faturas deve ter no máximo 10 MB." });
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "operation-invoices-import");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitization.threats[0] || "ameaça não identificada"}.` });
        const workbook = new ExcelJS.Workbook();
        try { await workbook.xlsx.load(buffer as any); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "O ficheiro Excel de faturas não é válido." }); }
        const invoices = parseOperationInvoicesWorkbook(workbook);
        const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
        const stored = await storagePut(`operation/${input.projectId}/invoices-import/${Date.now()}-${safeFilename}`, buffer, input.mimeType);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.transaction(async (tx: any) => {
          let created = 0; let skipped = 0;
          for (const invoice of invoices) {
            const existing = await tx.execute(sql`SELECT id FROM operation_invoices WHERE projectId = ${input.projectId} AND invoiceType = ${invoice.invoiceType} AND periodStart = ${invoice.periodStart} AND periodEnd = ${invoice.periodEnd} AND quantity = ${String(invoice.quantity)} AND unit = ${invoice.unit} AND COALESCE(invoiceNumber, '') = ${invoice.invoiceNumber || ""} LIMIT 1`);
            if ((existing as any)[0]?.length) { skipped += 1; continue; }
            await tx.insert(schema.operationInvoices).values({ projectId: input.projectId, invoiceType: invoice.invoiceType, supplier: invoice.supplier, invoiceNumber: invoice.invoiceNumber, periodStart: invoice.periodStart, periodEnd: invoice.periodEnd, quantity: String(invoice.quantity), unit: invoice.unit, totalCost: invoice.totalCost === null ? null : String(invoice.totalCost), currency: "EUR", fileKey: stored.key, fileUrl: stored.url, filename: input.filename, mimeType: input.mimeType, notes: invoice.notes, createdBy: ctx.user.id });
            created += 1;
          }
          return { created, skipped };
        });
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_invoices_import", "operation_invoices", null, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, rowsRead: invoices.length, ...result }));
        return { rowsRead: invoices.length, ...result };
      }),
    invoices: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const start = input.startDate || "0000-01-01"; const end = input.endDate || "9999-12-31";
        const result = await database.execute(sql`SELECT id, invoiceType, supplier, invoiceNumber, periodStart, periodEnd, quantity, unit, totalCost, currency, filename, mimeType, reconciliationStatus, notes, createdAt FROM operation_invoices WHERE projectId = ${input.projectId} AND periodEnd >= ${start} AND periodStart <= ${end} ORDER BY periodEnd DESC, id DESC`);
        return ((result as any)[0] || []).map((row: any) => ({ ...row, quantity: Number(row.quantity), totalCost: row.totalCost === null ? null : Number(row.totalCost) }));
      }),
    createInvoice: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(), invoiceType: z.enum(["electricidade", "agua_potavel", "agua_industrial", "hvo", "gasoleo", "outro"]), supplier: z.string().max(255).optional(), invoiceNumber: z.string().max(120).optional(), periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), quantity: z.number().finite().min(0), unit: z.string().min(1).max(50), totalCost: z.number().finite().min(0).optional(), currency: z.string().min(3).max(8).default("EUR"), notes: z.string().max(5000).optional(), filename: z.string().max(255).optional(), mimeType: z.string().max(100).optional(), data: z.string().optional(),
      }).superRefine((value, issue) => {
        if ((value.filename || value.mimeType || value.data) && !(value.filename && value.mimeType && value.data)) issue.addIssue({ code: "custom", message: "O comprovativo de fatura deve incluir nome, tipo e conteúdo.", path: ["data"] });
        if (value.periodEnd < value.periodStart) issue.addIssue({ code: "custom", message: "O fim do período não pode ser anterior ao início.", path: ["periodEnd"] });
      }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        let file: { key: string; url: string; filename: string; mimeType: string } | null = null;
        if (input.data && input.filename && input.mimeType) {
          const allowed = new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv"]);
          if (!allowed.has(input.mimeType) || /[\\/\r\n\0]/.test(input.filename)) throw new TRPCError({ code: "BAD_REQUEST", message: "O comprovativo deve ser PDF, Excel ou CSV com nome válido." });
          if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "O comprovativo de fatura é inválido." });
          const buffer = Buffer.from(input.data, "base64");
          if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "O comprovativo deve ter no máximo 10 MB." });
          const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
          await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "operation-invoice");
          if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: `Ficheiro rejeitado por segurança: ${sanitization.threats[0] || "ameaça não identificada"}.` });
          const safeFilename = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
          const stored = await storagePut(`operation/${input.projectId}/invoices/${Date.now()}-${safeFilename}`, buffer, input.mimeType);
          file = { ...stored, filename: input.filename, mimeType: input.mimeType };
        }
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [created] = await database.insert(schema.operationInvoices).values({ projectId: input.projectId, invoiceType: input.invoiceType, supplier: input.supplier?.trim() || null, invoiceNumber: input.invoiceNumber?.trim() || null, periodStart: input.periodStart, periodEnd: input.periodEnd, quantity: String(input.quantity), unit: input.unit.trim(), totalCost: input.totalCost === undefined ? null : String(input.totalCost), currency: input.currency.trim().toUpperCase(), fileKey: file?.key || null, fileUrl: file?.url || null, filename: file?.filename || null, mimeType: file?.mimeType || null, notes: input.notes?.trim() || null, createdBy: ctx.user.id }).$returningId();
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_invoice_create", "operation_invoices", created.id, null, JSON.stringify({ projectId: input.projectId, invoiceType: input.invoiceType, periodStart: input.periodStart, periodEnd: input.periodEnd, quantity: input.quantity, unit: input.unit, totalCost: input.totalCost }));
        return { id: created.id };
      }),
    invoiceDownload: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), invoiceId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT fileKey, filename FROM operation_invoices WHERE id = ${input.invoiceId} AND projectId = ${input.projectId} LIMIT 1`);
        const invoice = (result as any)[0]?.[0];
        if (!invoice) throw new TRPCError({ code: "NOT_FOUND", message: "Fatura não encontrada." });
        if (!invoice.fileKey) throw new TRPCError({ code: "NOT_FOUND", message: "Esta fatura não tem comprovativo guardado." });
        return { ...(await storageGet(invoice.fileKey)), filename: invoice.filename };
      }),
    reconciliation: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const start = input.startDate || "0000-01-01"; const end = input.endDate || "9999-12-31";
        const invoicesResult = await database.execute(sql`SELECT invoiceType, quantity, unit, periodStart, periodEnd FROM operation_invoices WHERE projectId = ${input.projectId} AND periodEnd >= ${start} AND periodStart <= ${end}`);
        const invoices = (invoicesResult as any)[0] || [];
        const metricByInvoice: Record<string, string> = { eletricidade: "site_energy_kwh_daily", agua_potavel: "water_potable_m3_daily", agua_industrial: "water_industrial_m3_daily", hvo: "hvo_l_daily", gasoleo: "diesel_l_daily" };
        const entries = [];
        for (const invoice of invoices) {
          const code = metricByInvoice[invoice.invoiceType];
          const from = Date.parse(`${invoice.periodStart}T00:00:00Z`); const until = Date.parse(`${invoice.periodEnd}T23:59:59Z`);
          const measuredResult = code ? await database.execute(sql`SELECT COUNT(*) AS samples, SUM(CAST(value AS DECIMAL(20,6))) AS measured FROM operation_readings WHERE projectId = ${input.projectId} AND metricCode = ${code} AND measuredAt >= ${from} AND measuredAt <= ${until} AND dataQuality != 'invalid'`) : null;
          const aggregate = measuredResult ? (measuredResult as any)[0]?.[0] : null;
          const measured = aggregate && Number(aggregate.samples || 0) > 0 ? Number(aggregate.measured) : null;
          entries.push(buildOperationReconciliationEntry(invoice, measured));
        }
        return entries;
      }),
    scenarios: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT id, name, coolingStrategy, assumptionsJson, resultJson, baselineStart, baselineEnd, createdBy, createdAt, updatedAt FROM operation_scenarios WHERE projectId = ${input.projectId} ORDER BY updatedAt DESC, id DESC`);
        return ((result as any)[0] || []).map((row: any) => ({ ...row, assumptions: JSON.parse(row.assumptionsJson), results: JSON.parse(row.resultJson) }));
      }),
    createScenario: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), name: z.string().trim().min(3).max(255), coolingStrategy: z.enum(["agua_mar", "chiller", "hibrido_adiabatico", "torres_evaporativas", "outro"]), baselineStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), baselineEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), assumptions: z.object({ tiEnergyKwh: z.number().positive(), baselinePue: z.number().positive(), baselineWaterM3: z.number().min(0), baselineMaintenanceEur: z.number().min(0), electricityPriceEurKwh: z.number().min(0), waterPriceEurM3: z.number().min(0), carbonFactorKgKwh: z.number().min(0), targetPue: z.number().positive(), targetWueLkwh: z.number().min(0), maintenanceEur: z.number().min(0), systemMix: z.record(z.string(), z.number().min(0).max(100)) }).superRefine((value, issue) => { if (Object.values(value.systemMix).reduce((sum, item) => sum + item, 0) > 100.001) issue.addIssue({ code: "custom", message: "A mistura de sistemas não pode ultrapassar 100%." }); }) }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        if (input.baselineStart && input.baselineEnd && input.baselineEnd < input.baselineStart) throw new TRPCError({ code: "BAD_REQUEST", message: "O período-base do cenário é inválido." });
        const results = buildOperationScenario(input.assumptions);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [created] = await database.insert(schema.operationScenarios).values({ projectId: input.projectId, name: input.name, coolingStrategy: input.coolingStrategy, assumptionsJson: JSON.stringify(input.assumptions), resultJson: JSON.stringify(results), baselineStart: input.baselineStart || null, baselineEnd: input.baselineEnd || null, createdBy: ctx.user.id }).$returningId();
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_scenario_create", "operation_scenarios", created.id, null, JSON.stringify({ projectId: input.projectId, name: input.name, coolingStrategy: input.coolingStrategy, formulaVersion: results.formulaVersion }));
        return { id: created.id, results };
      }),
    deleteScenario: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await assertOperationAccess(ctx.user, input.projectId, true);
        const database = await db.getDb(); if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.execute(sql`SELECT createdBy FROM operation_scenarios WHERE id = ${input.id} AND projectId = ${input.projectId} LIMIT 1`);
        const scenario = (result as any)[0]?.[0];
        if (!scenario) throw new TRPCError({ code: "NOT_FOUND", message: "Cenário não encontrado." });
        if (!isAdminOrDono(ctx.user.role) && Number(scenario.createdBy) !== Number(ctx.user.id)) throw new TRPCError({ code: "FORBIDDEN", message: "Só o autor ou a Administração pode remover o cenário." });
        await database.execute(sql`DELETE FROM operation_scenarios WHERE id = ${input.id} AND projectId = ${input.projectId}`);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "operation_scenario_delete", "operation_scenarios", input.id, null, JSON.stringify({ projectId: input.projectId }));
        return { success: true };
      }),
  }),

  // ─── RDCD — rascunhos editoriais e anexo e-GAR ─────────────────────────────
  // Não armazena cópias de documentos ou fotografias: preserva exclusivamente a
  // configuração editorial e referências às fontes já autorizadas na plataforma.
  rdcd: router({
    uploadLogo: protectedProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        filename: z.string().trim().min(1).max(180),
        mimeType: z.enum(["image/jpeg", "image/png"]),
        data: z.string().min(4).max(4 * 1024 * 1024),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem definir marcas de um RDCD." });
        await assertProjectAccess(ctx.user, input.projectId);
        if (/[/\\\r\n\0]/.test(input.filename) || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || input.data.length % 4 !== 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O logótipo selecionado é inválido." });
        }
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "O logótipo deve ter no máximo 2 MB." });
        const sanitization = await sanitizeFile(buffer, input.mimeType, input.filename);
        await logFileUpload(ctx.user.id, input.filename, input.mimeType, sanitization.safe, sanitization.threats, "rdcd-brand-logo");
        if (!sanitization.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "O logótipo foi rejeitado pela verificação de segurança." });
        const extension = input.mimeType === "image/png" ? "png" : "jpg";
        const stored = await storagePut(`rdcd-branding/${input.projectId}/${Date.now()}-${ctx.user.id}.${extension}`, buffer, input.mimeType);
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "rdcd_logo_uploaded", "rdcd_reports", null, null, JSON.stringify({ projectId: input.projectId, filename: input.filename, mimeType: input.mimeType, storageKey: stored.key }));
        return { url: stored.url, type: extension as "png" | "jpg" };
      }),
    uploadFigure: protectedProcedure
      .input(
        z.object({
          projectId: z.number().int().positive(),
          filename: z.string().trim().min(1).max(180),
          mimeType: z.enum(["image/jpeg", "image/png"]),
          data: z
            .string()
            .min(4)
            .max(8 * 1024 * 1024),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role))
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "Apenas Admin ou Dono de Obra podem adicionar figuras a um RDCD.",
          });
        await assertProjectAccess(ctx.user, input.projectId);
        if (
          /[/\\\r\n\0]/.test(input.filename) ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) ||
          input.data.length % 4 !== 0
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A figura selecionada é inválida.",
          });
        }
        const buffer = Buffer.from(input.data, "base64");
        if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A figura deve ter no máximo 4 MB.",
          });
        const sanitization = await sanitizeFile(
          buffer,
          input.mimeType,
          input.filename
        );
        await logFileUpload(
          ctx.user.id,
          input.filename,
          input.mimeType,
          sanitization.safe,
          sanitization.threats,
          "rdcd-editorial-figure"
        );
        if (!sanitization.safe)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A figura foi rejeitada pela verificação de segurança.",
          });
        const extension = input.mimeType === "image/png" ? "png" : "jpg";
        const stored = await storagePut(
          `rdcd-assets/${input.projectId}/${Date.now()}-${ctx.user.id}.${extension}`,
          buffer,
          input.mimeType
        );
        await db.insertAuditLog(
          ctx.user.id,
          getUserDisplayName(ctx.user),
          "rdcd_figure_uploaded",
          "rdcd_reports",
          null,
          null,
          JSON.stringify({
            projectId: input.projectId,
            filename: input.filename,
            mimeType: input.mimeType,
            storageKey: stored.key,
          })
        );
        return { url: stored.url, type: extension as "png" | "jpg" };
      }),
    list: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar rascunhos RDCD." });
        await assertProjectAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const result = await database.select().from(schema.rdcdReports).where(eq(schema.rdcdReports.projectId, input.projectId)).orderBy(sql`${schema.rdcdReports.updatedAt} DESC`);
        return result.map((report: any) => ({
          ...report,
          content: parseJsonSafely(report.contentJson, {}),
          selections: parseJsonSafely(report.selectionJson, {}),
          planIds: parseJsonSafely(report.planIdsJson, []),
          monthlyReportIds: parseJsonSafely(report.monthlyReportIdsJson, []),
          contentJson: undefined,
          selectionJson: undefined,
          planIdsJson: undefined,
          monthlyReportIdsJson: undefined,
        }));
      }),
    save: protectedProcedure
      .input(z.object({
        id: z.number().int().positive().optional(),
        projectId: z.number().int().positive(),
        reportNumber: z.string().trim().max(160).optional(),
        reportYear: z.number().int().min(2020).max(2100),
        startWeek: z.number().int().min(1).max(53),
        endWeek: z.number().int().min(1).max(53),
        sourceType: rdcdSourceInput.default("legacy_weekly"),
        startMonth: rdcdMonthInput.optional(),
        endMonth: rdcdMonthInput.optional(),
        monthlyReportIds: z.array(z.number().int().positive()).max(6).optional(),
        reportPhase: z.string().trim().min(2).max(160),
        revision: z.string().trim().min(1).max(40),
        brandProfile: z.enum(["startcampus_gleeds_quadrante", "startcampus_gleeds", "startcampus"]),
        preparedBy: z.string().trim().max(500).optional(),
        reviewedBy: z.string().trim().max(500).optional(),
        includePlans: z.boolean(),
        includeWaste: z.boolean(),
        planIds: z.array(z.number().int().positive()).max(40),
        content: rdcdContentInput,
        selections: z.record(z.string(), z.object({
          selectedWeeks: z.array(z.string().regex(/^\d{4}-W\d{1,2}$/)).max(80),
          selectedImageUrls: z.array(z.string().max(1_000)).max(30),
          notes: z.string().trim().max(4_000).optional(),
        })).refine(value => Object.keys(value).length <= 250, { message: "Foram selecionadas demasiadas medidas para um único RDCD." }),
      }).superRefine((value, issue) => {
        if (value.sourceType === "legacy_weekly" && value.endWeek < value.startWeek) issue.addIssue({ code: "custom", path: ["endWeek"], message: "A semana de fim não pode ser anterior à semana de início." });
        if (value.sourceType === "monthly_inspection") {
          const error = validateRdcdMonthPeriod(value.startMonth, value.endMonth);
          if (error) issue.addIssue({ code: "custom", path: ["endMonth"], message: error });
        }
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem guardar rascunhos RDCD." });
        await assertProjectAccess(ctx.user, input.projectId);
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const monthlyIds = input.sourceType === "monthly_inspection"
          ? validateRdcdMonthlySources(await readRdcdMonthlySources(database, Array.from(new Set(input.monthlyReportIds || []))), input)
          : [];
        const payload = {
          projectId: input.projectId,
          reportNumber: input.reportNumber?.trim() || null,
          reportYear: input.reportYear,
          startWeek: input.startWeek,
          endWeek: input.endWeek,
          sourceType: input.sourceType,
          startMonth: input.sourceType === "monthly_inspection" ? input.startMonth! : null,
          endMonth: input.sourceType === "monthly_inspection" ? input.endMonth! : null,
          monthlyReportIdsJson: JSON.stringify(monthlyIds),
          reportPhase: input.reportPhase,
          revision: input.revision,
          brandProfile: input.brandProfile,
          preparedBy: input.preparedBy?.trim() || null,
          reviewedBy: input.reviewedBy?.trim() || null,
          includePlans: input.includePlans,
          includeWaste: input.includeWaste,
          planIdsJson: JSON.stringify(Array.from(new Set(input.planIds))),
          contentJson: JSON.stringify(input.content),
          selectionJson: JSON.stringify(input.selections),
          updatedBy: ctx.user.id,
        };
        const auditSummary = JSON.stringify({
          projectId: input.projectId,
          reportYear: input.reportYear,
          startWeek: input.startWeek,
          endWeek: input.endWeek,
          sourceType: input.sourceType,
          startMonth: input.startMonth,
          endMonth: input.endMonth,
          monthlyReportIds: monthlyIds,
          monthlyPresentation: input.sourceType === "monthly_inspection" ? input.content.monthlyPresentation || "compiled_by_measure" : null,
          reportNumber: input.reportNumber?.trim() || null,
          selectedPlans: input.planIds.length,
          selectedMeasures: Object.keys(input.selections).length,
          selectedImages: Object.values(input.selections).reduce((total, selection) => total + selection.selectedImageUrls.length, 0),
          includeWaste: input.includeWaste,
        });
        if (input.id) {
          const existing = await database.select().from(schema.rdcdReports).where(eq(schema.rdcdReports.id, input.id)).limit(1);
          if (!existing[0] || existing[0].projectId !== input.projectId) throw new TRPCError({ code: "NOT_FOUND", message: "Rascunho RDCD não encontrado." });
          await database.update(schema.rdcdReports).set(payload).where(eq(schema.rdcdReports.id, input.id));
          await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "rdcd_draft_updated", "rdcd_reports", input.id, JSON.stringify({ reportNumber: existing[0].reportNumber, updatedAt: existing[0].updatedAt }), auditSummary);
          return { id: input.id, created: false };
        }
        const [created] = await database.insert(schema.rdcdReports).values({ ...payload, createdBy: ctx.user.id }).$returningId();
        await db.insertAuditLog(ctx.user.id, getUserDisplayName(ctx.user), "rdcd_draft_created", "rdcd_reports", created.id, null, auditSummary);
        return { id: created.id, created: true };
      }),
    wasteRows: protectedProcedure
      .input(z.object({ projectId: z.number().int().positive(), startAt: z.number().int().positive(), endAt: z.number().int().positive() }).refine(value => value.endAt >= value.startAt, { message: "Período e-GAR inválido.", path: ["endAt"] }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas Admin ou Dono de Obra podem consultar o anexo e-GAR do RDCD." });
        await assertProjectAccess(ctx.user, input.projectId);
        const egars = await db.getWasteEgars(input.projectId);
        return egars.filter((egar: any) => Number(egar.date) >= input.startAt && Number(egar.date) <= input.endAt).map((egar: any) => ({
          id: egar.id,
          egarId: egar.egarId || "—",
          date: Number(egar.date),
          lerCode: egar.lerCode,
          designation: egar.designation,
          quantity: egar.correctedQuantity || egar.quantity,
          destination: egar.destination,
          companyName: egar.companyName || "—",
          subProjectName: egar.subProjectName || "—",
        }));
      }),
  }),

  // Audit log
  audit: {
    list: protectedProcedure.input(z.object({
      limit: z.number().optional().default(100),
      userId: z.number().optional(),
      action: z.string().optional(),
    })).query(async ({ ctx, input }) => {
      if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const conditions = [sql`1=1`];
      if (input.userId) conditions.push(sql`userId = ${input.userId}`);
      if (input.action) conditions.push(sql`action = ${input.action}`);
      const rows = await database.execute(
        sql`SELECT * FROM audit_log WHERE ${sql.join(conditions, sql` AND `)} ORDER BY createdAt DESC LIMIT ${input.limit}`
      );
      return (rows as unknown) as any[];
    }),
  },

  // ─── Company Active Periods ──────────────────────────────────────────────
  companyPeriods: router({
    getByProject: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        return db.getProjectCompaniesWithPeriods(input.projectId);
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        startWeek: z.number().int().min(1).max(53).nullable(),
        startYear: z.number().int().min(2020).max(2100).nullable(),
        endWeek: z.number().int().min(1).max(53).nullable(),
        endYear: z.number().int().min(2020).max(2100).nullable(),
        bufferWeeks: z.number().int().min(0).max(12).default(4),
      }).superRefine((period, validation) => {
        if ((period.startWeek === null) !== (period.startYear === null)) validation.addIssue({ code: "custom", message: "Indique a semana e o ano de início.", path: ["startWeek"] });
        if ((period.endWeek === null) !== (period.endYear === null)) validation.addIssue({ code: "custom", message: "Indique a semana e o ano de fim.", path: ["endWeek"] });
        if (period.startWeek !== null && period.startYear !== null && period.endWeek !== null && period.endYear !== null) {
          const start = period.startYear * 53 + period.startWeek;
          const end = period.endYear * 53 + period.endWeek;
          if (end < start) validation.addIssue({ code: "custom", message: "O fim dos trabalhos não pode ser anterior ao início.", path: ["endWeek"] });
        }
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const updated = await db.updateCompanyPeriod(input.id, input.startWeek, input.startYear, input.endWeek, input.endYear, input.bufferWeeks);
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "A associação entre empresa e projecto já não existe." });
        await db.insertAuditLog(ctx.user.id, ctx.user.name || ctx.user.email, "company_period_update", "project_companies", input.id, null, JSON.stringify({ startWeek: input.startWeek, startYear: input.startYear, endWeek: input.endWeek, endYear: input.endYear, bufferWeeks: input.bufferWeeks }));
        return { success: true };
      }),
  }),

  // ─── Weeks Without Work ──────────────────────────────────────────────────
  weeksWithoutWork: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        return db.getWeeksWithoutWork(input.projectId);
      }),
    add: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        weekNumber: z.number(),
        weekYear: z.number(),
        reason: z.string().nullable(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await db.addWeekWithoutWork(input.projectId, input.weekNumber, input.weekYear, input.reason, ctx.user.id);
        await db.insertAuditLog(ctx.user.id, ctx.user.name || ctx.user.email, "week_without_work_add", "weeks_without_work", null, null, JSON.stringify({ projectId: input.projectId, weekNumber: input.weekNumber, weekYear: input.weekYear, reason: input.reason }));
        return { success: true };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await db.removeWeekWithoutWork(input.id);
        await db.insertAuditLog(ctx.user.id, ctx.user.name || ctx.user.email, "week_without_work_remove", "weeks_without_work", input.id, null, null);
        return { success: true };
      }),
  }),

  // Notification recipients per project
  notificationRecipients: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        return db.listNotificationRecipientsByProject(input.projectId);
      }),
    add: protectedProcedure
      .input(z.object({
        projectId: z.number(),
        userId: z.number(),
        notificationType: z.enum(["submission", "approval", "rejection", "all"]),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        await db.addNotificationRecipient(input.projectId, input.userId, input.notificationType);
        return { success: true };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!isAdminOrDono(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
        await db.removeNotificationRecipient(input.id);
        return { success: true };
      }),
  }),

  // In-app notification counts
  notifications: router({
    pending: partnerAllowedProcedure.query(async ({ ctx }) => {
      const user = ctx.user;
      const role = user.role || "user";
      const items: { type: string; count: number; label: string; path: string; requestId?: number }[] = [];

      // Get all submissions
      const allSubs = await db.getAllSubmissions();

      if (role === "raa") {
        // Fichas waiting for review (submitted status)
        const toReview = allSubs.filter((s: any) => s.status === "submitted" || s.status === "under_review");
        // Filter by RAA's assigned projects
        const userProjects = await db.getUserProjects(user.id);
        const projectIds = userProjects.map((p: any) => p.projectId);
        const count = toReview.filter((s: any) => projectIds.includes(s.projectId)).length;
        if (count > 0) {
          items.push({ type: "review", count, label: `${count} ficha${count > 1 ? "s" : ""} para revisão`, path: "/ficha" });
        }
      }

      if (role === "ee" || role === "rap") {
        // Rejected fichas that need correction
        const rejected = allSubs.filter((s: any) =>
          s.status === "rejected" &&
          (s.createdBy === user.id || s.submittedBy === user.id)
        );
        if (rejected.length > 0) {
          items.push({ type: "rejected", count: rejected.length, label: `${rejected.length} ficha${rejected.length > 1 ? "s" : ""} rejeitada${rejected.length > 1 ? "s" : ""}`, path: "/ficha" });
        }
        // Draft fichas
        const drafts = allSubs.filter((s: any) =>
          s.status === "draft" &&
          s.createdBy === user.id
        );
        if (drafts.length > 0) {
          items.push({ type: "draft", count: drafts.length, label: `${drafts.length} rascunho${drafts.length > 1 ? "s" : ""}`, path: "/ficha" });
        }
      }

      if (role === "admin") {
        // Users pending approval
        const allUsers = await db.getAllUsers();
        const pendingUsers = allUsers.filter((u: any) => u.accountStatus === "pending");
        if (pendingUsers.length > 0) {
          items.push({ type: "users", count: pendingUsers.length, label: `${pendingUsers.length} utilizador${pendingUsers.length > 1 ? "es" : ""} pendente${pendingUsers.length > 1 ? "s" : ""}`, path: "/admin" });
        }
      }

      if (role === "admin") {
        const count = (await db.getAllGenericAccessRequests()).filter(request => request.status === "pending").length;
        if (count) items.push({ type: "access", count, label: "Pedidos de acesso para aprovação", path: "/admin?tab=pedidos" });
      }
      for (const request of await db.getAccessRequestsByUser(user.id)) {
        if (["approved", "rejected"].includes(request.status) && !request.notificationReadAt) items.push({ type: request.status === "rejected" ? "rejected" : "access", count: 1, label: accessDecisionLabel(request.status, request.emailStatus), path: "/pedidos-acesso", requestId: request.id });
      }
      const totalCount = items.reduce((sum, i) => sum + i.count, 0);
      return { items, totalCount };
    }),
  }),
});

export type AppRouter = typeof appRouter;

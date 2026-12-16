import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "./db";
import {
  auditLog, companies, projectCompanies, projects, users, leedCertifications,
  measures, sections, measureResponses, weeklySubmissions, evidenceImages, evidenceFiles,
  leedSiteReports as reports, leedSiteReportPhotos as photos, leedSiteReportSettings as settings,
} from "../drizzle/schema";
import type { User, LeedSiteReport, LeedSiteReportPhoto } from "../drizzle/schema";
import type { SiteReportContent } from "../shared/leed-site-reports";
import { siteReportContentSchema, normalizeFcNumber, sourceWeekOverlapsPeriod } from "../shared/leed-site-reports";
import { blankSiteReportContent, getSiteReportTemplate } from "../shared/leed-site-reports-templates";
import { summarizeSiteReportActions, type SiteReportInsight } from "../shared/leed-site-report-dashboard";

export type ReportType = "esq" | "iaq";
export type ReportCadence = "fortnightly" | "monthly";
export const SITE_REPORT_PHOTO_LIMIT = 300;
export const SITE_REPORT_ITEM_PHOTO_LIMIT = 20;
export const SOURCE_STATUSES = ["submitted", "under_review", "approved"] as const;
export const MIN_REPORT_DATE = Date.UTC(2000, 0, 1);
export const MAX_REPORT_DATE = Date.UTC(2101, 0, 1) - 1;
const DAY = 86_400_000;
const notFound = () => new TRPCError({ code: "NOT_FOUND", message: "Relatório ou evidência não encontrado." });
const conflict = () => new TRPCError({ code: "CONFLICT", message: "A revisão mudou ou o relatório foi finalizado. Atualize antes de guardar." });
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Base de dados indisponível." });
  return db;
}
type Database = Awaited<ReturnType<typeof database>>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Connection = Database | Transaction;
export function canReadSiteReports(role: string) { return ["admin", "ee", "raa", "pm", "dono_obra", "lap", "client"].includes(role); }
export function canWriteSiteReports(actor: Pick<User, "role" | "companyId">, companyId: number) {
  return actor.role === "admin" || (actor.role === "ee" && actor.companyId === companyId);
}
/** Inclusive UTC-day intervals: 14 whole days, or one entire calendar month. */
export function validateSiteReportPeriod(cadence: ReportCadence, periodStart: number, periodEnd: number) {
  if (!Number.isSafeInteger(periodStart) || !Number.isSafeInteger(periodEnd) || periodStart < MIN_REPORT_DATE || periodEnd > MAX_REPORT_DATE || periodEnd < periodStart || periodStart % DAY !== 0 || (periodEnd + 1) % DAY !== 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Indique um período completo em dias UTC entre 2000 e 2100." });
  const start = new Date(periodStart);
  const expectedEnd = cadence === "fortnightly" ? periodStart + 14 * DAY - 1 : Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) - 1;
  if ((cadence === "monthly" && start.getUTCDate() !== 1) || periodEnd !== expectedEnd)
    throw new TRPCError({ code: "BAD_REQUEST", message: "O período deve ter 14 dias consecutivos ou um mês civil completo." });
}
export function siteReportItems(type: ReportType) { return getSiteReportTemplate(type).groups.flatMap(group => group.items); }
export function validateSiteReportContent(type: ReportType, content: SiteReportContent) {
  if (!siteReportContentSchema.safeParse(content).success)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Estrutura do relatório inválida." });
  const numbers = siteReportItems(type).map(item => item.number);
  if (content.items.length !== numbers.length || new Set(content.items.map(item => item.number)).size !== numbers.length || content.items.some(item => !numbers.includes(item.number)))
    throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo deve conter exatamente os itens do modelo." });
  if (Buffer.byteLength(JSON.stringify(content), "utf8") > 1024 * 1024)
    throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Conteúdo do relatório excede 1 MB." });
}
export function copiedSiteReportContent(type: ReportType, previous: SiteReportContent): SiteReportContent {
  const blank = blankSiteReportContent(type);
  return {
    ...structuredClone(previous),
    items: blank.items.map(item => ({ ...item, comment: previous.items.find(old => old.number === item.number)?.comment ?? "", status: "pending" })),
    closedActions: [],
    signoff: Object.fromEntries(Object.keys(blank.signoff).map(key => [key, ""])),
  };
}
export function siteReportFinalizationProblems(type: ReportType, content: SiteReportContent, selected: Pick<LeedSiteReportPhoto, "itemNumber" | "takenAt" | "location">[]) {
  const problems: string[] = [];
  for (const templateItem of siteReportItems(type)) {
    const item = content.items.find(row => row.number === templateItem.number);
    if (!item || item.status === "pending") problems.push(`Item ${templateItem.number}: avaliação em falta.`);
    if (item?.status === "I" && !item.comment.trim()) problems.push(`Item ${templateItem.number}: indique a ação corretiva no comentário.`);
  }
  for (const photo of selected) {
    if (!photo.location?.trim() || photo.takenAt == null || !Number.isSafeInteger(photo.takenAt) || photo.takenAt < MIN_REPORT_DATE || photo.takenAt > MAX_REPORT_DATE)
      problems.push(`Item ${photo.itemNumber}: fotografia sem data válida ou localização.`);
  }
  return problems;
}
export function reportContent(report: Pick<LeedSiteReport, "contentJson" | "type">): SiteReportContent {
  try { const content = JSON.parse(report.contentJson) as SiteReportContent; validateSiteReportContent(report.type, content); return content; }
  catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Conteúdo do relatório inválido." }); }
}
export async function getSiteReport(reportId: number, connection?: Connection) {
  const db = connection ?? await database();
  const [report] = await db.select().from(reports).where(eq(reports.id, reportId)).limit(1);
  if (!report) throw notFound();
  return report;
}
export async function getSiteReportPhotos(reportId: number, connection?: Connection) {
  const db = connection ?? await database();
  return db.select().from(photos).where(eq(photos.reportId, reportId)).orderBy(asc(photos.itemNumber), asc(photos.id));
}
export async function getSiteReportCompanies(projectId: number, companyId?: number, connection?: Connection) {
  const db = connection ?? await database();
  const rows = await db.select({ company: companies }).from(companies)
    .innerJoin(projectCompanies, eq(projectCompanies.companyId, companies.id))
    .where(and(eq(projectCompanies.projectId, projectId), eq(companies.active, 1), eq(companies.companyType, "ee"), companyId ? eq(companies.id, companyId) : undefined))
    .orderBy(asc(companies.name));
  return Array.from(new Map(rows.map(row => [row.company.id, row.company])).values());
}
export async function getSiteReportResponsibles(companyIds: number[], includeAdmin = false) {
  if (!companyIds.length) return [];
  const db = await database();
  return db.select({ id: users.id, fullName: users.fullName, name: users.name, role: users.role, companyId: users.companyId })
    .from(users).where(and(eq(users.accountStatus, "active"), or(includeAdmin ? eq(users.role, "admin") : undefined, and(eq(users.role, "ee"), inArray(users.companyId, companyIds)))))
    .orderBy(asc(users.fullName), asc(users.id));
}
export async function listSiteReports(projectId: number, companyId?: number, allowedCompanyIds?: number[]) {
  // The router resolves active authorized companies FIRST. Avoid transferring
  // unrelated companies' persisted content to the application at all.
  if (allowedCompanyIds && !allowedCompanyIds.length) return { reports: [], settings: [] };
  const db = await database();
  const [reportRows, settingRows] = await Promise.all([
    db.select().from(reports).where(and(eq(reports.projectId, projectId), companyId ? eq(reports.companyId, companyId) : undefined, allowedCompanyIds ? inArray(reports.companyId, allowedCompanyIds) : undefined)).orderBy(desc(reports.periodStart), desc(reports.id)),
    db.select().from(settings).where(and(eq(settings.projectId, projectId), companyId ? eq(settings.companyId, companyId) : undefined, allowedCompanyIds ? inArray(settings.companyId, allowedCompanyIds) : undefined)),
  ]);
  return { reports: reportRows, settings: settingRows };
}

export interface SiteReportPhotoSummary {
  reportId: number;
  photos: number;
  uniquePhotos: number;
  completePhotos: number;
  invalidForFinalizePhotos: number;
}

/** One bounded grouped query for the already-authorized IDs. File keys are
 * used ONLY by COUNT(DISTINCT), never returned; no URLs, bytes, storage, source
 * evidence, or per-report queries. A photo linked to several items counts as
 * several selections (photos), but one physical key (uniquePhotos). */
export async function getSiteReportPhotoSummaries(reportIds: number[]): Promise<SiteReportPhotoSummary[]> {
  const ids = Array.from(new Set(reportIds));
  if (!ids.length) return [];
  const db = await database();
  const validDate = sql`${photos.takenAt} is not null and ${photos.takenAt} >= ${MIN_REPORT_DATE} and ${photos.takenAt} <= ${MAX_REPORT_DATE}`;
  const hasLocation = sql`coalesce(${photos.location}, '') regexp '[^[:space:]]'`;
  const hasCaption = sql`coalesce(${photos.caption}, '') regexp '[^[:space:]]'`;
  const rows = await db.select({
    reportId: photos.reportId,
    photos: sql<number>`count(*)`,
    uniquePhotos: sql<number>`count(distinct ${photos.fileKey})`,
    completePhotos: sql<number>`sum(case when ${validDate} and ${hasLocation} and ${hasCaption} then 1 else 0 end)`,
    // Caption is deliberately NOT a finalize condition in the current server.
    invalidForFinalizePhotos: sql<number>`sum(case when ${validDate} and ${hasLocation} then 0 else 1 end)`,
  }).from(photos).where(inArray(photos.reportId, ids)).groupBy(photos.reportId).limit(ids.length);
  // MySQL COUNT/SUM can be returned as decimal strings by the driver.
  return rows.map(row => ({ reportId: row.reportId, photos: Number(row.photos), uniquePhotos: Number(row.uniquePhotos), completePhotos: Number(row.completePhotos), invalidForFinalizePhotos: Number(row.invalidForFinalizePhotos) }));
}

/** Persisted content is never repaired/defaulted into a compliance result. The
 * get endpoint retains its full content; list only returns bounded insights. */
export function summarizeSiteReport(report: Pick<LeedSiteReport, "contentJson" | "type" | "status">, selected?: SiteReportPhotoSummary, now = Date.now()) {
  const totalItems = siteReportItems(report.type).length;
  const insight: SiteReportInsight = {
    totalItems, assessed: 0, pending: totalItems, incorrect: 0, missingCorrectiveComments: 0,
    photos: selected?.photos ?? 0, uniquePhotos: selected?.uniquePhotos ?? 0,
    completePhotos: selected?.completePhotos ?? 0,
    missingPhotoMetadata: (selected?.photos ?? 0) - (selected?.completePhotos ?? 0),
    declaredAttachments: 0, totalAttachments: 0,
    activeNC: 0, closedNC: 0, overdueNC: 0, undatedNC: 0,
    readyToFinalize: false, invalidContent: false,
  };
  try {
    const content = reportContent(report);
    insight.assessed = content.items.filter(item => item.status !== "pending").length;
    insight.pending = totalItems - insight.assessed;
    insight.incorrect = content.items.filter(item => item.status === "I").length;
    insight.missingCorrectiveComments = content.items.filter(item => item.status === "I" && !item.comment.trim()).length;
    insight.declaredAttachments = content.attachments.filter(item => item.checked).length;
    insight.totalAttachments = content.attachments.length;
    const { activeActions, ...actions } = summarizeSiteReportActions(content, now);
    Object.assign(insight, actions);
    insight.readyToFinalize = report.status === "draft" && siteReportFinalizationProblems(report.type, content, []).length === 0 && (selected?.invalidForFinalizePhotos ?? 0) === 0;
    return { insight, activeActions };
  } catch {
    insight.invalidContent = true;
    return { insight, activeActions: [] };
  }
}

export async function enrichSiteReportList(reportRows: LeedSiteReport[], now = Date.now()) {
  const summaries = new Map((await getSiteReportPhotoSummaries(reportRows.map(report => report.id))).map(row => [row.reportId, row]));
  return reportRows.map(report => {
    const { contentJson: _contentJson, ...metadata } = report;
    return { ...metadata, ...summarizeSiteReport(report, summaries.get(report.id), now) };
  });
}

export async function getSiteReportLeedSystem(projectId: number) {
  const db = await database();
  const [certification] = await db.select({ leedSystem: leedCertifications.leedSystem }).from(leedCertifications)
    .where(and(eq(leedCertifications.projectId, projectId), inArray(leedCertifications.status, ["planning", "active", "submitted", "certified"])))
    .orderBy(desc(leedCertifications.id)).limit(1);
  return certification?.leedSystem ?? null;
}
export function itemNumbersForFc(type: ReportType, number: string) {
  const normalized = normalizeFcNumber(number);
  return normalized ? siteReportItems(type).filter(item => item.fcRefs.some(ref => normalizeFcNumber(ref) === normalized)).map(item => item.number) : [];
}
export function safeSiteReportStorageKey(key: string) {
  return key.length <= 500 && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) && !key.split("/").some(segment => segment === "." || segment === "..");
}
export type SiteReportCandidate = {
  id: number; sourceKind: "image" | "file"; itemNumbers: number[]; url: string; fileKey: string;
  filename: string; mimeType: string; weekYear: number; weekNumber: number; measureNumber: string;
  submissionId: number; companyName: string; sourceStatus: string;
};
/** Resolve only this project's weekly catalogue. Never use DCAPE, and never
 * fall back to legacy null-project rows when any project weekly rows exist. */
async function weeklyCatalogue(projectId: number, db: Connection) {
  const [hasProject] = await db.select({ id: measures.id }).from(measures)
    .where(and(eq(measures.projectId, projectId), eq(measures.catalogueScope, "weekly"))).limit(1);
  return db.select({ id: measures.id, number: measures.number, projectId: measures.projectId }).from(measures)
    .innerJoin(sections, eq(sections.id, measures.sectionId))
    .where(and(eq(measures.catalogueScope, "weekly"), eq(sections.catalogueScope, "weekly"),
      hasProject ? eq(measures.projectId, projectId) : isNull(measures.projectId),
      hasProject ? eq(sections.projectId, projectId) : isNull(sections.projectId)));
}
export async function getSiteReportMappingDiagnostics(report: Pick<LeedSiteReport, "projectId" | "type">) {
  const catalogue = await weeklyCatalogue(report.projectId, await database());
  const available = new Set(catalogue.map(row => normalizeFcNumber(row.number)).filter(Boolean));
  const required = Array.from(new Set(siteReportItems(report.type).flatMap(item => item.fcRefs.map(normalizeFcNumber)).filter(Boolean)));
  const unmatchedFcRefs = required.filter(ref => !available.has(ref));
  return { catalogueMeasureCount: catalogue.length, matchedFcRefs: required.filter(ref => available.has(ref)), unmatchedFcRefs,
    unmappedItems: siteReportItems(report.type).filter(item => item.fcRefs.length > 0 && item.fcRefs.every(ref => !available.has(normalizeFcNumber(ref)))).map(item => item.number),
    manualOnlyItems: siteReportItems(report.type).filter(item => !item.fcRefs.length).map(item => item.number) };
}
export async function getSiteReportCandidates(report: Pick<LeedSiteReport, "projectId" | "companyId" | "type" | "periodStart" | "periodEnd">, connection?: Connection, source?: { sourceId: number; sourceKind: "image" | "file" }): Promise<SiteReportCandidate[]> {
  const db = connection ?? await database();
  const catalogue = (await weeklyCatalogue(report.projectId, db)).filter(row => itemNumbersForFc(report.type, row.number).length);
  if (!catalogue.length) return [];
  const startDay = new Date(report.periodStart).toISOString().slice(0, 10);
  const endDay = new Date(report.periodEnd).toISOString().slice(0, 10);
  async function fromSource(table: typeof evidenceImages | typeof evidenceFiles, sourceKind: "image" | "file") {
    if (source && source.sourceKind !== sourceKind) return [];
    const rows = await db.select({ id: table.id, fileKey: table.fileKey, filename: table.filename, mimeType: table.mimeType,
      weekYear: weeklySubmissions.weekYear, weekNumber: weeklySubmissions.weekNumber, measureNumber: measures.number,
      submissionId: weeklySubmissions.id, companyName: companies.name, sourceStatus: weeklySubmissions.status })
      .from(table).innerJoin(measureResponses, eq(measureResponses.id, table.responseId))
      .innerJoin(weeklySubmissions, eq(weeklySubmissions.id, measureResponses.submissionId))
      .innerJoin(measures, eq(measures.id, measureResponses.measureId)).innerJoin(sections, eq(sections.id, measures.sectionId))
      .innerJoin(companies, eq(companies.id, weeklySubmissions.companyId))
      .where(and(eq(weeklySubmissions.projectId, report.projectId), eq(weeklySubmissions.companyId, report.companyId),
        eq(companies.companyType, "ee"), eq(companies.active, 1),
        inArray(measures.id, catalogue.map(row => row.id)), eq(measures.catalogueScope, "weekly"), eq(sections.catalogueScope, "weekly"),
        catalogue[0].projectId === null ? isNull(measures.projectId) : eq(measures.projectId, report.projectId),
        catalogue[0].projectId === null ? isNull(sections.projectId) : eq(sections.projectId, report.projectId),
        inArray(weeklySubmissions.status, [...SOURCE_STATUSES]), isNull(weeklySubmissions.deletedAt),
        lte(weeklySubmissions.weekStartDate, endDay), gte(weeklySubmissions.weekEndDate, startDay),
        inArray(table.mimeType, ["image/jpeg", "image/png", "image/webp", "image/gif"]),
        source ? eq(table.id, source.sourceId) : undefined)).orderBy(asc(weeklySubmissions.weekYear), asc(weeklySubmissions.weekNumber), asc(table.id));
    return rows.flatMap(row => {
      const itemNumbers = itemNumbersForFc(report.type, row.measureNumber);
      return row.mimeType && /^(image\/jpeg|image\/png|image\/webp|image\/gif)$/.test(row.mimeType) && itemNumbers.length && safeSiteReportStorageKey(row.fileKey) && sourceWeekOverlapsPeriod(row.weekYear, row.weekNumber, report.periodStart, report.periodEnd)
        ? [{ ...row, sourceKind, itemNumbers, filename: row.filename ?? `photo-${row.id}`, mimeType: row.mimeType, url: `/api/storage/object/${row.fileKey}` }] : [];
    });
  }
  const rows = [...await fromSource(evidenceImages, "image"), ...await fromSource(evidenceFiles, "file")];
  // Same original can occur in both legacy evidence tables. Preserve all exact
  // FC item mappings while displaying/preloading each physical source once.
  const unique = new Map<string, SiteReportCandidate>();
  for (const row of rows) {
    const key = `${row.submissionId}:${row.fileKey}:${normalizeFcNumber(row.measureNumber)}`;
    const existing = unique.get(key);
    if (existing) existing.itemNumbers = Array.from(new Set([...existing.itemNumbers, ...row.itemNumbers]));
    else unique.set(key, row);
  }
  return Array.from(unique.values());
}
async function audit(tx: Transaction, actor: User, report: Pick<LeedSiteReport, "id" | "projectId" | "companyId" | "revision">, action: string, extra: Record<string, unknown> = {}) {
  await tx.insert(auditLog).values({ userId: actor.id, userName: actor.fullName ?? actor.name,
    action: `leed_site_report_${action}`, entity: "leed_site_report", entityId: report.id,
    oldValue: JSON.stringify({ revision: report.revision }), newValue: JSON.stringify({ projectId: report.projectId, companyId: report.companyId, ...extra }) });
}
async function lockedDraft(tx: Transaction, reportId: number, expectedRevision: number, actor: User) {
  const [report] = await tx.select().from(reports).where(eq(reports.id, reportId)).for("update");
  if (!report) throw notFound();
  if (!canWriteSiteReports(actor, report.companyId)) throw new TRPCError({ code: "FORBIDDEN" });
  if (report.status !== "draft" || report.revision !== expectedRevision) throw conflict();
  return report;
}
async function touch(tx: Transaction, report: LeedSiteReport, actor: User, action: string, extra: Record<string, unknown> = {}, patch: Partial<typeof reports.$inferInsert> = {}) {
  const revision = report.revision + 1;
  await tx.update(reports).set({ ...patch, revision, updatedBy: actor.id, updatedAt: Date.now() }).where(and(eq(reports.id, report.id), eq(reports.revision, report.revision)));
  await audit(tx, actor, report, action, { ...extra, revision });
  return revision;
}
export async function createSiteReport(input: { projectId: number; companyId: number; type: ReportType; cadence: ReportCadence; periodStart: number; periodEnd: number; copyFromId?: number }, actor: User) {
  validateSiteReportPeriod(input.cadence, input.periodStart, input.periodEnd);
  if (!canWriteSiteReports(actor, input.companyId)) throw new TRPCError({ code: "FORBIDDEN" });
  const db = await database();
  return db.transaction(async tx => {
    const [project] = await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).for("update");
    if (!project || !(await getSiteReportCompanies(input.projectId, input.companyId, tx)).length) throw notFound();
    let content = blankSiteReportContent(input.type);
    if (input.copyFromId) {
      const previous = await getSiteReport(input.copyFromId, tx);
      if (previous.projectId !== input.projectId || previous.companyId !== input.companyId || previous.type !== input.type) throw new TRPCError({ code: "BAD_REQUEST", message: "A cópia deve pertencer ao mesmo projeto, empresa e tipo." });
      content = copiedSiteReportContent(input.type, reportContent(previous));
    }
    validateSiteReportContent(input.type, content);
    const [last] = await tx.select({ reportNumber: reports.reportNumber }).from(reports).where(and(eq(reports.projectId, input.projectId), eq(reports.companyId, input.companyId), eq(reports.type, input.type))).orderBy(desc(reports.reportNumber)).limit(1);
    const now = Date.now();
    const result = await tx.insert(reports).values({ projectId: input.projectId, companyId: input.companyId, type: input.type, cadence: input.cadence,
      periodStart: input.periodStart, periodEnd: input.periodEnd, reportNumber: (last?.reportNumber ?? 0) + 1, copiedFromId: input.copyFromId ?? null,
      status: "draft", revision: 1, contentJson: JSON.stringify(content), createdBy: actor.id, updatedBy: actor.id, createdAt: now, updatedAt: now });
    const id = Number(result[0].insertId);
    await audit(tx, actor, { id, projectId: input.projectId, companyId: input.companyId, revision: 0 }, "create", { revision: 1, copiedFromId: input.copyFromId ?? null });
    // Evidence is deliberately neither copied nor automatically preloaded.
    return { id };
  });
}
export async function saveSiteReport(input: { reportId: number; expectedRevision: number; content: SiteReportContent }, actor: User) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    validateSiteReportContent(report.type, input.content);
    const contentJson = JSON.stringify(input.content);
    return { revision: await touch(tx, report, actor, "save", { contentHash: createHash("sha256").update(contentJson).digest("hex") }, { contentJson }) };
  });
}
function assertItem(report: LeedSiteReport, itemNumber: number) {
  if (!siteReportItems(report.type).some(item => item.number === itemNumber)) throw notFound();
}
export function assertSiteReportPhotoLimits(existing: Pick<LeedSiteReportPhoto, "itemNumber">[], additions: { itemNumber: number }[]) {
  if (existing.length + additions.length > SITE_REPORT_PHOTO_LIMIT) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Limite de 300 fotografias por relatório." });
  const counts = new Map<number, number>();
  for (const photo of [...existing, ...additions]) counts.set(photo.itemNumber, (counts.get(photo.itemNumber) ?? 0) + 1);
  if (Array.from(counts.values()).some(count => count > SITE_REPORT_ITEM_PHOTO_LIMIT)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Limite de 20 fotografias por item." });
}
function sourcePhoto(reportId: number, itemNumber: number, source: SiteReportCandidate, actor: User, metadata: { caption?: string; location?: string; takenAt?: number | null } = {}): typeof photos.$inferInsert {
  return { reportId, itemNumber, sourceKind: source.sourceKind, sourceId: source.id, fileKey: source.fileKey, url: `/api/storage/object/${source.fileKey}`,
    filename: source.filename, mimeType: source.mimeType, caption: metadata.caption ?? "", location: metadata.location ?? "", takenAt: metadata.takenAt ?? null,
    weekYear: source.weekYear, weekNumber: source.weekNumber, measureNumber: source.measureNumber, submissionId: source.submissionId, createdBy: actor.id, createdAt: Date.now() };
}
export async function preloadSiteReport(input: { reportId: number; expectedRevision: number }, actor: User) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    const existing = await getSiteReportPhotos(report.id, tx);
    const selected = new Set(existing.map(row => `${row.itemNumber}:${row.fileKey}`));
    const additions: (typeof photos.$inferInsert)[] = [];
    for (const candidate of await getSiteReportCandidates(report, tx)) for (const itemNumber of candidate.itemNumbers) {
      const key = `${itemNumber}:${candidate.fileKey}`;
      if (!selected.has(key)) { selected.add(key); additions.push(sourcePhoto(report.id, itemNumber, candidate, actor)); }
    }
    assertSiteReportPhotoLimits(existing, additions);
    if (additions.length) await tx.insert(photos).values(additions);
    return { added: additions.length, revision: await touch(tx, report, actor, "preload", { added: additions.length }) };
  });
}
export async function addSiteReportPhoto(input: { reportId: number; expectedRevision: number; itemNumber: number; sourceId: number; sourceKind: "image" | "file"; caption?: string; location?: string; takenAt?: number | null }, actor: User) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    assertItem(report, input.itemNumber);
    const [source] = await getSiteReportCandidates(report, tx, input);
    if (!source || !source.itemNumbers.includes(input.itemNumber)) throw notFound();
    const existing = await getSiteReportPhotos(report.id, tx);
    if (existing.some(row => row.itemNumber === input.itemNumber && row.fileKey === source.fileKey)) throw new TRPCError({ code: "CONFLICT", message: "Fotografia já selecionada neste item." });
    assertSiteReportPhotoLimits(existing, [input]);
    const result = await tx.insert(photos).values(sourcePhoto(report.id, input.itemNumber, source, actor, input));
    const id = Number(result[0].insertId);
    return { id, revision: await touch(tx, report, actor, "add_photo", { photoId: id, sourceKind: input.sourceKind, sourceId: input.sourceId }) };
  });
}
export async function insertOwnSiteReportPhoto(input: { reportId: number; expectedRevision: number; itemNumber: number; caption?: string; location?: string; takenAt?: number | null }, own: { fileKey: string; filename: string; mimeType: string }, actor: User) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    assertItem(report, input.itemNumber);
    if (!safeSiteReportStorageKey(own.fileKey) || !own.fileKey.startsWith(`leed-reports/${report.projectId}/${report.id}/`)) throw notFound();
    assertSiteReportPhotoLimits(await getSiteReportPhotos(report.id, tx), [input]);
    const result = await tx.insert(photos).values({ ...own, reportId: report.id, itemNumber: input.itemNumber, sourceKind: "own", sourceId: null,
      url: `/api/storage/object/${own.fileKey}`, caption: input.caption ?? "", location: input.location ?? "", takenAt: input.takenAt ?? null, createdBy: actor.id, createdAt: Date.now() });
    const id = Number(result[0].insertId);
    return { id, revision: await touch(tx, report, actor, "upload_photo", { photoId: id }) };
  });
}
export async function editSiteReportPhoto(input: { reportId: number; expectedRevision: number; photoId: number }, actor: User, metadata?: { caption: string; location: string; takenAt: number | null }) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    const [photo] = await tx.select().from(photos).where(and(eq(photos.reportId, report.id), eq(photos.id, input.photoId))).limit(1);
    if (!photo) throw notFound();
    if (metadata) await tx.update(photos).set(metadata).where(and(eq(photos.id, input.photoId), eq(photos.reportId, report.id)));
    else await tx.delete(photos).where(and(eq(photos.id, input.photoId), eq(photos.reportId, report.id)));
    return { revision: await touch(tx, report, actor, metadata ? "update_photo" : "remove_photo", { photoId: input.photoId }) };
  });
}
export async function finalizeSiteReport(input: { reportId: number; expectedRevision: number }, actor: User) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedDraft(tx, input.reportId, input.expectedRevision, actor);
    const content = reportContent(report);
    const problems = siteReportFinalizationProblems(report.type, content, await getSiteReportPhotos(report.id, tx));
    if (problems.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: problems.slice(0, 15).join("\n") });
    return { revision: await touch(tx, report, actor, "finalize", {}, { status: "finalized", finalizedAt: Date.now() }) };
  });
}
export async function saveSiteReportSettings(input: { projectId: number; companyId: number; type: ReportType; cadence: ReportCadence; startAt: number | null; dueAt: number | null; responsibleId: number | null }, actor: User) {
  if (!canWriteSiteReports(actor, input.companyId)) throw new TRPCError({ code: "FORBIDDEN" });
  const db = await database();
  return db.transaction(async tx => {
    const [project] = await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).for("update");
    if (!project || !(await getSiteReportCompanies(input.projectId, input.companyId, tx)).length) throw notFound();
    const value = { ...input, updatedBy: actor.id, updatedAt: Date.now() };
    await tx.insert(settings).values(value).onDuplicateKeyUpdate({ set: value });
    await tx.insert(auditLog).values({ userId: actor.id, userName: actor.fullName ?? actor.name, action: "leed_site_report_settings", entity: "leed_site_report_settings", newValue: JSON.stringify(input) });
    return { success: true };
  });
}

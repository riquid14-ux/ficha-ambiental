import { and, desc, eq, sql, or, isNull, inArray } from "drizzle-orm";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import {
  createDatabasePool,
  type DatabaseStatement,
  type IdempotentWriteApproval,
  type ManagedDatabasePool,
} from "./database-retry";
import {
  companies,
  auditLog,
  evidenceImages,
  InsertCompany,
  InsertEvidenceImage,
  InsertMeasureResponse,
  InsertUser,
  InsertWeeklySubmission,
  measureResponses,
  measures,
  sections,
  users,
  weeklySubmissions,
} from "../drizzle/schema";
import { historicalPdfs, InsertHistoricalPdf, InsertReviewComment, reviewComments } from "../drizzle/schema";
import { measureReviews, InsertMeasureReview } from "../drizzle/schema";
import { invitations, InsertInvitation, accessRequests, InsertAccessRequest } from "../drizzle/schema";
import { projects, projectCompanies, projectUsers, InsertProject, InsertProjectCompany, InsertProjectUser } from "../drizzle/schema";
import { evidenceFiles, InsertEvidenceFile } from "../drizzle/schema";
import {
  monitoringPlans,
  monitoringPlanAssignments,
  monitoringPlanUpdates,
  monitoringPlanAttachments,
  apaReportingCycles,
  apaReportingCyclePlans,
  calendarReminderLogs,
  InsertMonitoringPlan,
  InsertMonitoringPlanAssignment,
  InsertMonitoringPlanUpdate,
  InsertMonitoringPlanAttachment,
  InsertApaReportingCycle,
  documentLibrary,
  documentLibraryProjects,
  InsertDocumentLibraryItem,
  projectPhases,
  projectPhaseUpdates,
  phaseMeasureUpdates,
  InsertProjectPhase,
  InsertProjectPhaseUpdate,
  InsertPhaseMeasureUpdate,
} from "../drizzle/schema";
import { calendarEvents, InsertCalendarEvent } from "../drizzle/schema";
import {
  partnerAccessProfiles,
  partnerCompanyProfiles,
  eepRequests,
  eepRequestUsers,
  wasteSubprojects,
  InsertPartnerAccessProfile,
  InsertPartnerCompanyProfile,
  InsertEepRequest,
  InsertEepRequestUser,
  InsertWasteSubproject,
} from "../drizzle/schema";
import { leedCertifications, leedCredits, leedMaterials, leedMaterialDocuments, leedMaterialEvents, leedTasks } from "../drizzle/schema";
import { ENV } from "./_core/env";
import type { LeedMaterialActor } from "../shared/leed-material-record";

let _db: MySql2Database | null = null;
let _databasePool: ManagedDatabasePool | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      const pool = createDatabasePool(process.env.DATABASE_URL);
      _databasePool = pool;
      _db = drizzle({ client: pool.pool });
    } catch {
      // Never log URL, credentials, SQL parameters or a driver error object.
      console.warn("[Database] Invalid database pool configuration");
      if (_databasePool) await _databasePool.close().catch(() => undefined);
      _databasePool = null;
      _db = null;
    }
  }
  return _db;
}

/** Approved autonomous SELECT, not a transaction callback or streaming read. */
export async function databaseRead(statement: DatabaseStatement, values?: unknown[]) {
  await getDb();
  if (!_databasePool) throw new Error("database_unavailable");
  return _databasePool.read(statement, values);
}

/** Opt-in for ONE statement with fixed values and reviewed durable idempotency. */
export async function databaseIdempotentWrite(
  statement: DatabaseStatement,
  values: unknown[],
  approval: IdempotentWriteApproval,
) {
  await getDb();
  if (!_databasePool) throw new Error("database_unavailable");
  return _databasePool.idempotentWrite(statement, values, approval);
}

/** Hook for readiness: new bounded pool acquisition each call; no sticky failure. */
export async function probeDatabaseConnection(timeoutMs = 2_000): Promise<void> {
  await getDb();
  if (!_databasePool) throw new Error("database_unavailable");
  await _databasePool.probe(timeoutMs);
}

/** Graceful shutdown hook; never call on an individual request failure. */
export async function closeDatabasePool(): Promise<void> {
  const pool = _databasePool;
  _databasePool = null;
  _db = null;
  if (pool) await pool.close();
}

// ─── Users ───────────────────────────────────────────────────────────────────

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod"] as const;
  type TextField = (typeof textFields)[number];
  const assignNullable = (field: TextField) => {
    const value = user[field];
    if (value === undefined) return;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  };
  textFields.forEach(assignNullable);

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  if (user.accountStatus !== undefined) {
    values.accountStatus = user.accountStatus;
    updateSet.accountStatus = user.accountStatus;
  }

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });

  // ─── Auto-assign from pending invitation on first login ───────────────
  // Check if this user has a pending invitation by email and hasn't been
  // assigned a company yet. If so, apply the invited company + role.
  if (user.email && user.loginMethod !== "email") {
    const emailLower = user.email.toLowerCase();
    const existingUser = await db.select().from(users).where(eq(users.openId, user.openId)).limit(1);
    if (existingUser.length > 0) {
      const dbUser = existingUser[0];
      // Only auto-assign if user has no company yet (first login scenario)
      if (!dbUser.companyId || dbUser.role === "user") {
        const invitation = await getPendingInvitationByEmail(emailLower);
        if (invitation) {
          await db.update(users).set({
            companyId: invitation.companyId,
            role: invitation.role as any,
          }).where(eq(users.openId, user.openId));
          await acceptInvitation(invitation.id);
          if (invitation.role === "ee_partner") {
            const [companyProfile] = await db.select().from(partnerCompanyProfiles).where(eq(partnerCompanyProfiles.companyId, invitation.companyId)).limit(1);
            const [approvedRequest] = companyProfile ? [] : await db.select().from(eepRequests)
              .where(and(eq(eepRequests.createdCompanyId, invitation.companyId), eq(eepRequests.status, "approved"))).limit(1);
            const access = companyProfile ?? approvedRequest;
            if (access) {
              const projectIds = approvedRequest
                ? JSON.parse(approvedRequest.projectIdsJson) as number[]
                : (await db.select().from(projectCompanies).where(eq(projectCompanies.companyId, invitation.companyId))).map(item => item.projectId);
              const configuredBy = companyProfile?.configuredBy ?? approvedRequest?.reviewedBy ?? approvedRequest!.requestedByUserId;
              await db.insert(partnerAccessProfiles).values({
                userId: dbUser.id,
                parentCompanyId: access.parentCompanyId,
                allowKpi: access.allowKpi,
                allowWaste: access.allowWaste,
                active: true,
                configuredBy,
              }).onDuplicateKeyUpdate({ set: {
                parentCompanyId: access.parentCompanyId,
                allowKpi: access.allowKpi,
                allowWaste: access.allowWaste,
                active: true,
                configuredBy,
              }});
              await db.delete(projectUsers).where(eq(projectUsers.userId, dbUser.id));
              if (projectIds.length > 0) await db.insert(projectUsers).values(projectIds.map(projectId => ({ projectId, userId: dbUser.id })));
            }
          }
          if (invitation.accessRequestId && invitation.projectIdsJson) {
            const scope = JSON.parse(invitation.projectIdsJson) as number[];
            await db.delete(projectUsers).where(eq(projectUsers.userId, dbUser.id));
            if (scope.length) await db.insert(projectUsers).values(scope.map(projectId => ({ projectId, userId: dbUser.id })));
            await db.update(users).set({ accountStatus: "active" }).where(eq(users.id, dbUser.id));
          }
          // Auto-assigned user to company
        }
      }
    }
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

/** Invalida todas as sessões emitidas antes de uma alteração de segurança. */
export async function incrementUserSessionVersion(userId: number) {
  const database = await getDb();
  if (!database) return;
  await database.update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId));
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users);
}

export async function updateUserCompany(userId: number, companyId: number | null) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ companyId }).where(eq(users.id, userId));
}

export async function updateUserRole(userId: number, role: "user" | "admin" | "ee" | "ee_partner" | "raa" | "rap" | "dono_obra" | "observador" | "pm" | "lap" | "client" | "op") {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ role }).where(eq(users.id, userId));
}

export async function updateUserProfile(userId: number, data: { fullName?: string | null; jobTitle?: string | null; name?: string | null }) {
  const db = await getDb();
  if (!db) return;
  const updateSet: Record<string, unknown> = {};
  if (data.fullName !== undefined) updateSet.fullName = data.fullName;
  if (data.jobTitle !== undefined) updateSet.jobTitle = data.jobTitle;
  if (data.name !== undefined) updateSet.name = data.name;
  if (Object.keys(updateSet).length > 0) {
    await db.update(users).set(updateSet).where(eq(users.id, userId));
  }
}

// ─── Companies ───────────────────────────────────────────────────────────────

export async function getAllCompanies() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(companies);
}

export async function getCompanyById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
  return result[0];
}

export async function createCompany(data: InsertCompany) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(companies).values(data);
  return { id: result[0].insertId };
}

export async function updateCompany(id: number, data: Partial<InsertCompany>) {
  const db = await getDb();
  if (!db) return;
  await db.update(companies).set(data).where(eq(companies.id, id));
}

// ─── Sections & Measures ─────────────────────────────────────────────────────

export type CatalogueScope = "weekly" | "dcape";

export async function getAllSections() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sections).orderBy(sections.orderIndex);
}

export async function getProjectSections(projectId: number, catalogueScope: CatalogueScope = "weekly") {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(sections)
    .where(and(eq(sections.projectId, projectId), eq(sections.catalogueScope, catalogueScope)))
    .orderBy(sections.orderIndex);
}

export async function getAllMeasures(catalogueScope: CatalogueScope = "weekly") {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(measures).where(eq(measures.catalogueScope, catalogueScope)).orderBy(measures.orderIndex);
}

export async function getProjectMeasures(projectId: number, catalogueScope: CatalogueScope = "weekly") {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(measures)
    .where(and(eq(measures.projectId, projectId), eq(measures.catalogueScope, catalogueScope)))
    .orderBy(measures.sectionId, measures.orderIndex);
}

export async function getMeasureById(id: number, projectId?: number, catalogueScope?: CatalogueScope) {
  const db = await getDb();
  if (!db) return undefined;
  const predicates = [eq(measures.id, id)];
  if (projectId !== undefined) predicates.push(eq(measures.projectId, projectId));
  if (catalogueScope !== undefined) predicates.push(eq(measures.catalogueScope, catalogueScope));
  const condition = predicates.length === 1 ? predicates[0] : and(...predicates);
  const result = await db.select().from(measures).where(condition).limit(1);
  return result[0];
}

export async function getMeasuresBySection(sectionId: number, projectId?: number, catalogueScope: CatalogueScope = "weekly") {
  const db = await getDb();
  if (!db) return [];
  const condition = projectId === undefined
    ? and(eq(measures.sectionId, sectionId), eq(measures.catalogueScope, catalogueScope))
    : and(eq(measures.sectionId, sectionId), eq(measures.projectId, projectId), eq(measures.catalogueScope, catalogueScope));
  return db.select().from(measures).where(condition).orderBy(measures.orderIndex);
}

export async function createMeasure(data: { projectId: number; catalogueScope?: CatalogueScope; number: string; description: string; responsible: string; sectionId: number }) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const catalogueScope = data.catalogueScope || "weekly";
  const existing = await db.select().from(measures)
    .where(and(eq(measures.sectionId, data.sectionId), eq(measures.projectId, data.projectId), eq(measures.catalogueScope, catalogueScope)))
    .orderBy(desc(measures.orderIndex));
  const nextOrder = existing.length > 0 ? existing[0].orderIndex + 1 : 1;
  const result = await db.insert(measures).values({ ...data, catalogueScope, orderIndex: nextOrder });
  return result[0].insertId;
}

export async function updateMeasure(id: number, data: { number?: string; description?: string; responsible?: string }) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const updates: any = {};
  if (data.number !== undefined) updates.number = data.number;
  if (data.description !== undefined) updates.description = data.description;
  if (data.responsible !== undefined) updates.responsible = data.responsible;
  if (Object.keys(updates).length === 0) return;
  await db.update(measures).set(updates).where(eq(measures.id, id));
}

export async function deleteMeasure(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(measures).where(eq(measures.id, id));
}

// ─── Weekly Submissions ──────────────────────────────────────────────────────

export async function createWeeklySubmission(data: InsertWeeklySubmission) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(weeklySubmissions).values(data);
  return { id: result[0].insertId };
}

export async function getSubmissionById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(weeklySubmissions).where(eq(weeklySubmissions.id, id)).limit(1);
  return result[0];
}

export async function getSubmissionsByCompany(companyId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(weeklySubmissions)
    .where(and(eq(weeklySubmissions.companyId, companyId), sql`${weeklySubmissions.status} != 'deleted'`))
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber));
}

export async function getAllSubmissions() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(weeklySubmissions)
    .where(sql`${weeklySubmissions.status} != 'deleted'`)
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber))
    .limit(500);
}

export async function getAllSubmissionsByYear(year: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(weeklySubmissions)
    .where(and(sql`${weeklySubmissions.status} != 'deleted'`, eq(weeklySubmissions.weekYear, year)))
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber));
}

export async function getLatestSubmissionForCompany(companyId: number, projectId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(weeklySubmissions)
    .where(and(
      eq(weeklySubmissions.companyId, companyId),
      eq(weeklySubmissions.projectId, projectId),
      sql`${weeklySubmissions.status} IN ('submitted', 'approved')`,
    ))
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber))
    .limit(1);
  return result[0];
}

export async function submitWeeklySubmission(id: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(weeklySubmissions)
    .set({ status: "submitted", submittedBy: userId, submittedAt: Date.now() })
    .where(eq(weeklySubmissions.id, id));
}

export async function getSubmissionForWeek(companyId: number, weekNumber: number, weekYear: number, projectId?: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(weeklySubmissions)
    .where(
      and(
        eq(weeklySubmissions.companyId, companyId),
        eq(weeklySubmissions.weekNumber, weekNumber),
        eq(weeklySubmissions.weekYear, weekYear),
        sql`${weeklySubmissions.status} != 'deleted'`,
        ...(projectId ? [eq(weeklySubmissions.projectId, projectId)] : [])
      )
    )
    .limit(1);
  return result[0];
}

export async function getDraftCountForCompany(companyId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const result = await db
    .select()
    .from(weeklySubmissions)
    .where(and(eq(weeklySubmissions.companyId, companyId), eq(weeklySubmissions.status, "draft")));
  return result.length;
}

export async function deleteWeeklySubmission(id: number) {
  const db = await getDb();
  if (!db) return;
  // Soft-delete: mark as deleted instead of removing data
  await db.update(weeklySubmissions).set({
    status: "deleted",
    deletedAt: Date.now(),
    deletedBy: id, // Will be overridden by caller
  }).where(eq(weeklySubmissions.id, id));
}

export async function softDeleteWeeklySubmission(id: number, deletedByUserId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(weeklySubmissions).set({
    status: "deleted",
    deletedAt: Date.now(),
    deletedBy: deletedByUserId,
  }).where(eq(weeklySubmissions.id, id));
}

export async function recoverWeeklySubmission(id: number) {
  const db = await getDb();
  if (!db) return;
  // Recover to draft status
  await db.update(weeklySubmissions).set({
    status: "draft",
    deletedAt: null,
    deletedBy: null,
  }).where(eq(weeklySubmissions.id, id));
}

export async function permanentlyDeleteWeeklySubmission(id: number) {
  const db = await getDb();
  if (!db) return;
  // Permanently delete - remove all related data (used for cleanup after 21 days)
  const responses = await db.select().from(measureResponses).where(eq(measureResponses.submissionId, id));
  if (responses.length > 0) {
    const responseIds = responses.map(r => r.id);
    await db.delete(evidenceImages).where(sql`${evidenceImages.responseId} IN (${sql.join(responseIds.map(rid => sql`${rid}`), sql`, `)})`);
    await db.delete(measureResponses).where(eq(measureResponses.submissionId, id));
  }
  await db.delete(measureReviews).where(eq(measureReviews.submissionId, id));
  await db.delete(reviewComments).where(eq(reviewComments.submissionId, id));
  await db.delete(weeklySubmissions).where(eq(weeklySubmissions.id, id));
}

export async function markDeletionLogRecovered(submissionId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(deletionLogs).set({ recoveredAt: Date.now() }).where(eq(deletionLogs.submissionId, submissionId));
}

export async function reviewSubmission(id: number, userId: number, status: "approved" | "rejected", notes: string | null) {
  const db = await getDb();
  if (!db) return;
  await db.update(weeklySubmissions).set({ status, reviewedBy: userId, reviewedAt: Date.now(), reviewNotes: notes }).where(eq(weeklySubmissions.id, id));
}

export async function resubmitSubmission(id: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(weeklySubmissions).set({ status: "submitted", submittedBy: userId, submittedAt: Date.now(), reviewedBy: null, reviewedAt: null, reviewNotes: null }).where(eq(weeklySubmissions.id, id));
}

// ─── Review Comments ────────────────────────────────────────────────────────

export async function addReviewComment(data: InsertReviewComment) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(reviewComments).values(data);
  return { id: result[0].insertId };
}

export async function getCommentsBySubmission(submissionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(reviewComments).where(eq(reviewComments.submissionId, submissionId)).orderBy(desc(reviewComments.createdAt));
}

// ─── Measure Reviews (per-measure verdicts by RAA) ────────────────────────────

export async function getMeasureReviewsBySubmission(submissionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(measureReviews).where(eq(measureReviews.submissionId, submissionId));
}

export async function bulkUpsertMeasureReviews(submissionId: number, reviewerId: number, reviews: { measureId: number; verdict: "ok" | "nok"; comment: string | null }[]) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  for (const r of reviews) {
    const existing = await db.select().from(measureReviews)
      .where(and(eq(measureReviews.submissionId, submissionId), eq(measureReviews.measureId, r.measureId)))
      .limit(1);
    if (existing.length > 0) {
      await db.update(measureReviews)
        .set({ verdict: r.verdict, comment: r.comment, reviewerId })
        .where(eq(measureReviews.id, existing[0].id));
    } else {
      await db.insert(measureReviews).values({ submissionId, measureId: r.measureId, reviewerId, verdict: r.verdict, comment: r.comment });
    }
  }
}

// ─── Historical PDFs ────────────────────────────────────────────────────────

export async function addHistoricalPdf(data: InsertHistoricalPdf) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(historicalPdfs).values(data);
  return { id: result[0].insertId };
}

export async function getHistoricalPdfs(companyId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (companyId) {
    return db.select().from(historicalPdfs).where(eq(historicalPdfs.companyId, companyId)).orderBy(desc(historicalPdfs.weekYear), desc(historicalPdfs.weekNumber));
  }
  return db.select().from(historicalPdfs).orderBy(desc(historicalPdfs.weekYear), desc(historicalPdfs.weekNumber));
}

// ─── Measure Responses ───────────────────────────────────────────────────────

export async function getResponsesBySubmission(submissionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(measureResponses).where(eq(measureResponses.submissionId, submissionId));
}

export async function upsertMeasureResponse(data: InsertMeasureResponse) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");

  // Check if response already exists
  const existing = await db
    .select()
    .from(measureResponses)
    .where(
      and(
        eq(measureResponses.submissionId, data.submissionId),
        eq(measureResponses.measureId, data.measureId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(measureResponses)
      .set({ status: data.status, observations: data.observations })
      .where(eq(measureResponses.id, existing[0].id));
    return { id: existing[0].id };
  } else {
    const result = await db.insert(measureResponses).values(data);
    return { id: result[0].insertId };
  }
}

export async function bulkUpsertResponses(submissionId: number, responses: { measureId: number; status: "I" | "C" | "NC" | "NA" | null; observations: string | null }[]) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");

  for (const r of responses) {
    await upsertMeasureResponse({
      submissionId,
      measureId: r.measureId,
      status: r.status,
      observations: r.observations,
    });
  }
}

// ─── Evidence Images ─────────────────────────────────────────────────────────

export async function addEvidenceImage(data: InsertEvidenceImage) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(evidenceImages).values(data);
  return { id: result[0].insertId };
}

export async function getImagesByResponse(responseId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(evidenceImages).where(eq(evidenceImages.responseId, responseId));
}

export async function getImagesBySubmission(submissionId: number) {
  const db = await getDb();
  if (!db) return [];
  const responses = await db.select().from(measureResponses).where(eq(measureResponses.submissionId, submissionId));
  if (responses.length === 0) return [];
  const responseIds = responses.map((r) => r.id);
  return db.select().from(evidenceImages).where(sql`${evidenceImages.responseId} IN (${sql.join(responseIds.map(id => sql`${id}`), sql`, `)})`);
}

export async function deleteEvidenceImage(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(evidenceImages).where(eq(evidenceImages.id, id));
}

export async function getImageById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(evidenceImages).where(eq(evidenceImages.id, id)).limit(1);
  return result[0];
}

export async function getResponseById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(measureResponses).where(eq(measureResponses.id, id)).limit(1);
  return result[0];
}

// ─── Dashboard Analytics ─────────────────────────────────────────────────────

export async function getAnalytics(filters?: {
  companyId?: number;
  weekYear?: number;
  weekNumber?: number;
  sectionId?: number;
  projectId?: number;
  projectIds?: number[];
}) {
  const db = await getDb();
  if (!db) return { total: 0, byStatus: {}, byWeek: [], bySection: [] };

  // Build conditions for submissions
  const subConditions = [];
  if (filters?.companyId) subConditions.push(eq(weeklySubmissions.companyId, filters.companyId));
  if (filters?.weekYear) subConditions.push(eq(weeklySubmissions.weekYear, filters.weekYear));
  if (filters?.weekNumber) subConditions.push(eq(weeklySubmissions.weekNumber, filters.weekNumber));
  if (filters?.projectId) subConditions.push(eq(weeklySubmissions.projectId, filters.projectId));
  else if (filters?.projectIds) {
    if (filters.projectIds.length === 0) return { total: 0, byStatus: { I: 0, C: 0, NC: 0, NA: 0 }, byWeek: [], bySection: [], byCompany: [] };
    subConditions.push(inArray(weeklySubmissions.projectId, filters.projectIds));
  }

  // FLOW-01 FIX: Only APPROVED fichas count toward compliance analytics
  subConditions.push(eq(weeklySubmissions.status, "approved"));

  const submissionsQuery = subConditions.length > 0
    ? db.select().from(weeklySubmissions).where(and(...subConditions))
    : db.select().from(weeklySubmissions);

  const subs = await submissionsQuery;
  if (subs.length === 0) return { total: 0, byStatus: { I: 0, C: 0, NC: 0, NA: 0 }, byWeek: [], bySection: [] };

  const subIds = subs.map((s) => s.id);

  // Get all responses for these submissions
  let allResponses = await db.select().from(measureResponses).where(
    sql`${measureResponses.submissionId} IN (${sql.join(subIds.map(id => sql`${id}`), sql`, `)})`
  );

  // Filter by section if needed
  if (filters?.sectionId) {
    const sectionMeasures = await db.select().from(measures).where(and(eq(measures.sectionId, filters.sectionId), eq(measures.catalogueScope, "weekly")));
    const measureIds = new Set(sectionMeasures.map((m) => m.id));
    allResponses = allResponses.filter((r) => measureIds.has(r.measureId));
  }

  // Count by status
  const byStatus = { I: 0, C: 0, NC: 0, NA: 0 };
  for (const r of allResponses) {
    if (r.status && r.status in byStatus) {
      byStatus[r.status as keyof typeof byStatus]++;
    }
  }

  // Group by week
  const weekMap = new Map<string, { I: number; C: number; NC: number; NA: number; total: number }>();
  for (const sub of subs) {
    const key = `${sub.weekYear}-W${String(sub.weekNumber).padStart(2, "0")}`;
    if (!weekMap.has(key)) weekMap.set(key, { I: 0, C: 0, NC: 0, NA: 0, total: 0 });
  }
  for (const r of allResponses) {
    const sub = subs.find((s) => s.id === r.submissionId);
    if (!sub) continue;
    const key = `${sub.weekYear}-W${String(sub.weekNumber).padStart(2, "0")}`;
    const entry = weekMap.get(key)!;
    if (r.status && r.status in entry) {
      entry[r.status as keyof typeof byStatus]++;
    }
    entry.total++;
  }

  const byWeek = Array.from(weekMap.entries())
    .map(([week, data]) => ({ week, ...data }))
    .sort((a, b) => a.week.localeCompare(b.week));

  // Group by section
  const scopedProjectIds = filters?.projectId
    ? [filters.projectId]
    : filters?.projectIds;
  const allMeasuresList = scopedProjectIds && scopedProjectIds.length > 0
    ? await db.select().from(measures).where(and(inArray(measures.projectId, scopedProjectIds), eq(measures.catalogueScope, "weekly")))
    : await db.select().from(measures).where(eq(measures.catalogueScope, "weekly"));
  const sectionMap = new Map<number, { I: number; C: number; NC: number; NA: number }>();
  for (const r of allResponses) {
    const measure = allMeasuresList.find((m) => m.id === r.measureId);
    if (!measure) continue;
    if (!sectionMap.has(measure.sectionId)) sectionMap.set(measure.sectionId, { I: 0, C: 0, NC: 0, NA: 0 });
    const entry = sectionMap.get(measure.sectionId)!;
    if (r.status && r.status in entry) {
      entry[r.status as keyof typeof byStatus]++;
    }
  }

  const allSections = scopedProjectIds && scopedProjectIds.length > 0
    ? await db.select().from(sections).where(and(inArray(sections.projectId, scopedProjectIds), eq(sections.catalogueScope, "weekly"))).orderBy(sections.orderIndex)
    : await db.select().from(sections).where(eq(sections.catalogueScope, "weekly")).orderBy(sections.orderIndex);
  const bySection = allSections.map((s) => ({
    sectionId: s.id,
    sectionName: s.name,
    ...(sectionMap.get(s.id) || { I: 0, C: 0, NC: 0, NA: 0 }),
  }));

  // Group by company
  const companyMap2 = new Map<number, { I: number; C: number; NC: number; NA: number; total: number }>();
  for (const sub of subs) {
    if (!companyMap2.has(sub.companyId)) companyMap2.set(sub.companyId, { I: 0, C: 0, NC: 0, NA: 0, total: 0 });
  }
  for (const r of allResponses) {
    const sub2 = subs.find((s) => s.id === r.submissionId);
    if (!sub2) continue;
    const entry2 = companyMap2.get(sub2.companyId)!;
    if (r.status && r.status in entry2) { (entry2 as any)[r.status]++; }
    entry2.total++;
  }
  const allCompaniesList = await db.select().from(companies);
  const byCompany = Array.from(companyMap2.entries()).map(([cId, data]) => ({
    companyId: cId,
    companyName: allCompaniesList.find((c) => c.id === cId)?.shortName || "Desconhecida",
    ...data,
  }));

  return { total: allResponses.length, byStatus, byWeek, bySection, byCompany };
}

// ─── Invitations ─────────────────────────────────────────────────────────────

export async function createInvitation(data: InsertInvitation) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(invitations).values(data);
  return result;
}

export async function getInvitationsByStatus(status: "pending" | "accepted" | "expired") {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(invitations).where(eq(invitations.status, status));
}

export async function getAllInvitations() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(invitations).orderBy(sql`${invitations.createdAt} DESC`);
}

export async function getPendingInvitationByEmail(email: string) {
  const db = await getDb();
  if (!db) return null;
  const normalizedEmail = email.toLowerCase().trim();
  const results = await db.select().from(invitations)
    .where(and(eq(invitations.email, normalizedEmail), eq(invitations.status, "pending")));
  return results[0] || null;
}

export async function acceptInvitation(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(invitations).set({ status: "accepted", acceptedAt: new Date() }).where(eq(invitations.id, id));
}

export async function deleteInvitation(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(invitations).where(eq(invitations.id, id));
}
// ─── Generic access requests ───────────────────────────────────────────────
export async function createAccessRequest(data: InsertAccessRequest) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  const result = await database.insert(accessRequests).values(data);
  return Number(result[0].insertId);
}
export async function getAccessRequestsByUser(userId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(accessRequests).where(eq(accessRequests.requestedByUserId, userId)).orderBy(desc(accessRequests.createdAt));
}
export async function getAllGenericAccessRequests() {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(accessRequests).orderBy(desc(accessRequests.createdAt));
}
export async function getGenericAccessRequestById(id: number) {
  const database = await getDb();
  if (!database) return undefined;
  const result = await database.select().from(accessRequests).where(eq(accessRequests.id, id)).limit(1);
  return result[0];
}
export async function decideGenericAccessRequest(id: number, status: "approved" | "rejected", reviewedBy: number, reviewNotes: string | null) {
  const database = await getDb();
  if (!database) return false;
  const result = await database.update(accessRequests)
    .set({ status, reviewedBy, reviewedAt: new Date(), reviewNotes })
    .where(and(eq(accessRequests.id, id), eq(accessRequests.status, "pending")));
  return Number(result[0].affectedRows || 0) > 0;
}
// ─── Projects ───────────────────────────────────────────────────────────────

export type AdminUserType = {
  id: string;
  code: string;
  label: string;
  description: string;
  baseRole: "user" | "admin" | "ee" | "ee_partner" | "raa" | "rap" | "dono_obra" | "observador" | "pm" | "lap" | "client" | "op";
  modules: string[];
  active: boolean;
  system: boolean;
};

const ADMIN_USER_TYPES_SETTING = "admin_user_types";
const ADMIN_USER_TYPE_ROLES: AdminUserType["baseRole"][] = ["user", "admin", "ee", "ee_partner", "raa", "rap", "dono_obra", "observador", "pm", "lap", "client", "op"];
const DEFAULT_ADMIN_USER_TYPES: AdminUserType[] = [
  { id: "admin", code: "admin", label: "Administrador", description: "Gere a plataforma e os dados globais.", baseRole: "admin", modules: ["all"], active: true, system: true },
  { id: "dono_obra", code: "dono_obra", label: "Dono de Obra", description: "Supervisiona os projetos dentro do âmbito atribuído.", baseRole: "dono_obra", modules: ["dashboard", "timeline", "kpi", "residuos"], active: true, system: true },
  { id: "raa", code: "raa", label: "RAA", description: "Revê e acompanha a conformidade ambiental.", baseRole: "raa", modules: ["ficha", "revisao", "timeline"], active: true, system: true },
  { id: "ee", code: "ee", label: "EE", description: "Submete evidência e fichas semanais da sua entidade.", baseRole: "ee", modules: ["ficha", "kpi", "residuos"], active: true, system: true },
  { id: "pm", code: "pm", label: "PM", description: "Acompanha projetos e módulos explicitamente atribuídos.", baseRole: "pm", modules: ["dashboard", "planos", "calendar", "timeline", "ficha", "residuos", "kpi", "documentacao"], active: true, system: true },
  { id: "observador", code: "observador", label: "Observador", description: "Consulta informação sem submeter alterações.", baseRole: "observador", modules: ["dashboard", "historico"], active: true, system: true },
  { id: "lap", code: "lap", label: "LEED AP", description: "Prepara LEED, materiais, reports e evidências nos projetos atribuídos; não aprova certificação.", baseRole: "lap", modules: ["dashboard", "leed", "documentacao"], active: true, system: true },
  { id: "client", code: "client", label: "Cliente", description: "Consulta e exporta dashboard, KPI, resíduos, LEED e documentação do projeto atribuído.", baseRole: "client", modules: ["dashboard", "kpi", "residuos", "leed", "documentacao"], active: true, system: true },
  { id: "op", code: "op", label: "Operation Partner", description: "Acompanha operações, certificações SIN01, KPI, resíduos e documentação no SIN01 atribuído.", baseRole: "op", modules: ["dashboard", "operacao", "kpi", "residuos", "documentacao"], active: true, system: true },
];

function normalizeAdminUserTypes(value: unknown): AdminUserType[] {
  if (!Array.isArray(value)) return DEFAULT_ADMIN_USER_TYPES;
  const seen = new Set<string>();
  const normalized = value.flatMap((item: any) => {
    const code = typeof item?.code === "string" ? item.code.trim().toLowerCase() : "";
    const baseRole = item?.baseRole;
    if (!code || seen.has(code) || !ADMIN_USER_TYPE_ROLES.includes(baseRole)) return [];
    seen.add(code);
    return [{
      id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : code,
      code,
      label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : code,
      description: typeof item.description === "string" ? item.description.trim() : "",
      baseRole,
      modules: Array.isArray(item.modules) ? item.modules.filter((module: unknown): module is string => typeof module === "string").slice(0, 40) : [],
      active: item.active !== false,
      system: item.system === true,
    } satisfies AdminUserType];
  });
  return normalized.length ? normalized : DEFAULT_ADMIN_USER_TYPES;
}

async function readAppSettingValue(key: string): Promise<string | null> {
  const database = await getDb();
  if (!database) return null;
  const result = await database.execute(sql`SELECT value FROM app_settings WHERE \`key\` = ${key} LIMIT 1`);
  return (result as any)?.[0]?.[0]?.value ?? null;
}

export async function getAdminUserTypes() {
  const raw = await readAppSettingValue(ADMIN_USER_TYPES_SETTING);
  if (!raw) return DEFAULT_ADMIN_USER_TYPES;
  try {
    return normalizeAdminUserTypes(JSON.parse(raw));
  } catch {
    return DEFAULT_ADMIN_USER_TYPES;
  }
}

export async function saveAdminUserTypes(types: AdminUserType[]) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  const normalized = normalizeAdminUserTypes(types);
  await database.execute(sql`INSERT INTO app_settings (\`key\`, value) VALUES (${ADMIN_USER_TYPES_SETTING}, ${JSON.stringify(normalized)}) ON DUPLICATE KEY UPDATE value = ${JSON.stringify(normalized)}`);
  return normalized;
}

export async function getAdminDataHealth() {
  const database = await getDb();
  if (!database) return { database: "unavailable" as const };
  const count = async (query: ReturnType<typeof sql>) => {
    const result = await database.execute(query);
    return Number((result as any)?.[0]?.[0]?.count ?? 0);
  };
  const [userCount, projectCount, companyCount, projectUserCount, projectCompanyCount, migrationCount, imageCount, evidenceImageCount, evidenceFileCount] = await Promise.all([
    count(sql`SELECT COUNT(*) AS count FROM users`),
    count(sql`SELECT COUNT(*) AS count FROM projects`),
    count(sql`SELECT COUNT(*) AS count FROM companies`),
    count(sql`SELECT COUNT(*) AS count FROM project_users`),
    count(sql`SELECT COUNT(*) AS count FROM project_companies`),
    count(sql`SELECT COUNT(*) AS count FROM __drizzle_migrations`),
    count(sql`SELECT COUNT(*) AS count FROM app_settings WHERE \`key\` LIKE 'image_%' AND \`key\` NOT LIKE '%\\_position'`),
    count(sql`SELECT COUNT(*) AS count FROM evidence_images`),
    count(sql`SELECT COUNT(*) AS count FROM evidence_files`),
  ]);
  const settingsResult = await database.execute(sql`SELECT \`key\`, value FROM app_settings WHERE \`key\` LIKE 'image_%' AND \`key\` NOT LIKE '%\\_position' ORDER BY \`key\``);
  const imageSettings = ((settingsResult as any)?.[0] ?? []).map((item: any) => ({
    key: String(item.key),
    value: typeof item.value === "string" ? item.value : null,
    durable: typeof item.value === "string" && (item.value.startsWith("https://") || item.value.startsWith("/manus-storage/public/")),
  }));
  return {
    database: "connected" as const,
    counts: { users: userCount, projects: projectCount, companies: companyCount, projectUsers: projectUserCount, projectCompanies: projectCompanyCount, migrationRows: migrationCount, institutionalImages: imageCount, evidenceImages: evidenceImageCount, evidenceFiles: evidenceFileCount },
    imageSettings,
    imageIntegrity: { configured: imageSettings.length, durable: imageSettings.filter((item: { durable: boolean }) => item.durable).length, invalid: imageSettings.filter((item: { durable: boolean }) => !item.durable).length },
    checkedAt: new Date().toISOString(),
  };
}

export async function getAdminBootstrapSnapshot() {
  const [allUsers, allProjects, allCompanies, allProjectUsers, allProjectCompanies, userTypes, health] = await Promise.all([
    getAllUsers(),
    getAllProjects(),
    getAllCompanies(),
    getAllUserProjectAssignments(),
    getAllCompanyProjectAssignments(),
    getAdminUserTypes(),
    getAdminDataHealth(),
  ]);
  return {
    format: "northstart-admin-bootstrap",
    version: 1,
    generatedAt: new Date().toISOString(),
    warning: "Snapshot estrutural. Não contém passwords, hashes, tokens, TOTP, segredos SMTP ou ficheiros privados.",
    users: allUsers.map(user => ({ id: user.id, openId: user.openId, name: user.name, fullName: user.fullName, jobTitle: user.jobTitle, email: user.email, role: user.role, companyId: user.companyId, accountStatus: user.accountStatus })),
    projects: allProjects.map(project => ({ id: project.id, code: project.code, name: project.name, description: project.description, workflowDescription: project.workflowDescription, enabledModules: project.enabledModules, active: project.active })),
    companies: allCompanies.map(company => ({ id: company.id, name: company.name, shortName: company.shortName, companyType: company.companyType, logoUrl: company.logoUrl, active: company.active })),
    projectUsers: allProjectUsers.map(assignment => ({ projectId: assignment.projectId, userId: assignment.userId, accessModules: assignment.accessModules })),
    projectCompanies: allProjectCompanies.map(assignment => ({ projectId: assignment.projectId, companyId: assignment.companyId, startWeek: assignment.startWeek, startYear: assignment.startYear, endWeek: assignment.endWeek, endYear: assignment.endYear, bufferWeeks: assignment.bufferWeeks })),
    userTypes,
    institutionalImages: (health as any)?.imageSettings ?? [],
  };
}

export async function getAllProjects() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projects).orderBy(projects.code);
}

export async function getProjectById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return result[0];
}

export async function createProject(data: InsertProject) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(projects).values(data);
  return { id: result[0].insertId };
}

/**
 * Replica a estrutura aprovada do SIN02 para um novo projeto sem reutilizar
 * chaves, respostas semanais, estados, evidências ou auditoria. Cada âmbito
 * fica independente desde a origem: weekly é o Word de controlo; dcape é a
 * Timeline/Fases regulatória.
 */
export async function cloneProjectEnvironmentalCatalogues(
  sourceProjectId: number,
  targetProjectId: number,
  options: { weekly: boolean; dcape: boolean },
) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  const requestedScopes = ([options.weekly && "weekly", options.dcape && "dcape"].filter(Boolean) as CatalogueScope[]);
  if (requestedScopes.length === 0) return { sections: 0, measures: 0, phases: 0 };

  return database.transaction(async (tx) => {
    const sourceSections = await tx
      .select()
      .from(sections)
      .where(and(eq(sections.projectId, sourceProjectId), inArray(sections.catalogueScope, requestedScopes)))
      .orderBy(sections.catalogueScope, sections.orderIndex, sections.id);
    const sourceMeasures = await tx
      .select()
      .from(measures)
      .where(and(eq(measures.projectId, sourceProjectId), inArray(measures.catalogueScope, requestedScopes)))
      .orderBy(measures.catalogueScope, measures.orderIndex, measures.id);

    const sectionIds = new Map<number, number>();
    for (const section of sourceSections) {
      const result = await tx.insert(sections).values({
        projectId: targetProjectId,
        catalogueScope: section.catalogueScope,
        name: section.name,
        orderIndex: section.orderIndex,
        phase: section.phase,
      });
      sectionIds.set(section.id, Number(result[0].insertId));
    }

    for (const measure of sourceMeasures) {
      const sectionId = sectionIds.get(measure.sectionId);
      if (!sectionId) throw new Error(`Missing cloned section for measure ${measure.id}`);
      await tx.insert(measures).values({
        projectId: targetProjectId,
        catalogueScope: measure.catalogueScope,
        number: measure.number,
        description: measure.description,
        responsible: measure.responsible,
        sectionId,
        orderIndex: measure.orderIndex,
      });
    }

    let phases = 0;
    if (options.dcape) {
      const sourcePhases = await tx
        .select()
        .from(projectPhases)
        .where(and(eq(projectPhases.projectId, sourceProjectId), eq(projectPhases.active, 1)))
        .orderBy(projectPhases.orderIndex, projectPhases.id);
      for (const phase of sourcePhases) {
        await tx.insert(projectPhases).values({
          projectId: targetProjectId,
          phaseKey: phase.phaseKey,
          phaseName: phase.phaseName,
          active: phase.active,
          orderIndex: phase.orderIndex,
          hidden: phase.hidden,
          progress: 0,
          trackingStatus: "nao_iniciado",
        });
      }
      phases = sourcePhases.length;
    }

    return { sections: sourceSections.length, measures: sourceMeasures.length, phases };
  });
}

export async function updateProject(id: number, data: Partial<InsertProject>) {
  const db = await getDb();
  if (!db) return;
  await db.update(projects).set(data).where(eq(projects.id, id));
}

// ─── Project-Company Associations ───────────────────────────────────────────

export async function getProjectCompanies(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectCompanies).where(eq(projectCompanies.projectId, projectId));
}

export async function getProjectsForCompany(companyId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectCompanies).where(eq(projectCompanies.companyId, companyId));
}

export async function addCompanyToProject(projectId: number, companyId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  // Check if already exists
  const existing = await db.select().from(projectCompanies)
    .where(and(eq(projectCompanies.projectId, projectId), eq(projectCompanies.companyId, companyId)))
    .limit(1);
  if (existing.length > 0) return;
  await db.insert(projectCompanies).values({ projectId, companyId });
}

export async function removeCompanyFromProject(projectId: number, companyId: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(projectCompanies).where(and(eq(projectCompanies.projectId, projectId), eq(projectCompanies.companyId, companyId)));
}

// ─── Project-User Associations ──────────────────────────────────────────────

export async function getProjectUsers(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectUsers).where(eq(projectUsers.projectId, projectId));
}

export async function getUserProjects(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectUsers).where(eq(projectUsers.userId, userId));
}

export async function addUserToProject(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const existing = await db.select().from(projectUsers)
    .where(and(eq(projectUsers.projectId, projectId), eq(projectUsers.userId, userId)))
    .limit(1);
  if (existing.length > 0) return;
  await db.insert(projectUsers).values({ projectId, userId });
}

export async function removeUserFromProject(projectId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(projectUsers).where(and(eq(projectUsers.projectId, projectId), eq(projectUsers.userId, userId)));
}

export async function getAllUserProjectAssignments() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectUsers);
}

export async function getAllCompanyProjectAssignments() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectCompanies);
}

export async function setCompanyProjects(companyId: number, projectIds: number[]) {
  const db = await getDb();
  if (!db) return;
  // Remove all existing assignments for this company
  await db.delete(projectCompanies).where(eq(projectCompanies.companyId, companyId));
  // Add new assignments
  if (projectIds.length > 0) {
    await db.insert(projectCompanies).values(projectIds.map(projectId => ({ projectId, companyId })));
  }
}

export async function setUserProjects(userId: number, projectIds: number[]) {
  const db = await getDb();
  if (!db) return;
  await db.transaction(async tx => {
    const currentAssignments = await tx.select().from(projectUsers).where(eq(projectUsers.userId, userId));
    const accessByProject = new Map(currentAssignments.map(assignment => [assignment.projectId, assignment.accessModules]));
    await tx.delete(projectUsers).where(eq(projectUsers.userId, userId));
    if (projectIds.length > 0) {
      await tx.insert(projectUsers).values(projectIds.map(projectId => ({ projectId, userId, accessModules: accessByProject.get(projectId) ?? null })));
    }
  });
}

export async function setUserProjectAccessModules(userId: number, accessByProject: Array<{ projectId: number; accessModules: string | null }>) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  await database.transaction(async tx => {
    for (const item of accessByProject) {
      await tx.update(projectUsers)
        .set({ accessModules: item.accessModules })
        .where(and(eq(projectUsers.userId, userId), eq(projectUsers.projectId, item.projectId)));
    }
  });
}

// ─── EE Partner access profiles ──────────────────────────────────────────────

export async function getPartnerAccessProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(partnerAccessProfiles)
    .where(eq(partnerAccessProfiles.userId, userId))
    .limit(1);
  return result[0];
}

export async function getPartnerAccessProfiles() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(partnerAccessProfiles).orderBy(partnerAccessProfiles.userId);
}

export async function getPartnerCompanyProfile(companyId: number) {
  const database = await getDb();
  if (!database) return undefined;
  return (await database.select().from(partnerCompanyProfiles).where(eq(partnerCompanyProfiles.companyId, companyId)).limit(1))[0];
}

export async function getPartnerCompanyProfiles() {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(partnerCompanyProfiles).orderBy(partnerCompanyProfiles.companyId);
}

export async function upsertPartnerCompanyProfile(data: Omit<InsertPartnerCompanyProfile, "id" | "createdAt" | "updatedAt">) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  await database.insert(partnerCompanyProfiles).values(data).onDuplicateKeyUpdate({ set: {
    parentCompanyId: data.parentCompanyId,
    allowKpi: data.allowKpi,
    allowWaste: data.allowWaste,
    active: data.active,
    configuredBy: data.configuredBy,
  }});
  return getPartnerCompanyProfile(data.companyId);
}

export async function upsertPartnerAccessProfile(data: Omit<InsertPartnerAccessProfile, "id" | "createdAt" | "updatedAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(partnerAccessProfiles).values(data).onDuplicateKeyUpdate({
    set: {
      parentCompanyId: data.parentCompanyId,
      allowKpi: data.allowKpi,
      allowWaste: data.allowWaste,
      active: data.active,
      configuredBy: data.configuredBy,
    },
  });
  return getPartnerAccessProfile(data.userId);
}

export async function getPartnerAllowedProjectIds(userId: number, parentCompanyId: number) {
  const [userAssignments, parentAssignments] = await Promise.all([
    getUserProjects(userId),
    getProjectsForCompany(parentCompanyId),
  ]);
  const parentProjectIds = new Set(parentAssignments.map(item => item.projectId));
  return userAssignments
    .map(item => item.projectId)
    .filter(projectId => parentProjectIds.has(projectId));
}

// ─── EEP requests ───────────────────────────────────────────────────────────

export async function createEepRequest(request: Omit<InsertEepRequest, "id" | "status" | "reviewNotes" | "reviewedBy" | "reviewedAt" | "createdCompanyId" | "createdAt" | "updatedAt">, requestedUsers: Array<Omit<InsertEepRequestUser, "id" | "requestId" | "createdAt">>) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    const result = await tx.insert(eepRequests).values(request);
    const requestId = Number(result[0].insertId);
    await tx.insert(eepRequestUsers).values(requestedUsers.map(user => ({ ...user, requestId })));
    return requestId;
  });
}

export async function getEepRequestById(id: number) {
  const database = await getDb();
  if (!database) return undefined;
  return (await database.select().from(eepRequests).where(eq(eepRequests.id, id)).limit(1))[0];
}

export async function getEepRequestUsers(requestId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(eepRequestUsers).where(eq(eepRequestUsers.requestId, requestId)).orderBy(eepRequestUsers.id);
}

export async function getEepRequests(filters?: { parentCompanyId?: number; requestedByUserId?: number }) {
  const database = await getDb();
  if (!database) return [];
  const conditions = [];
  if (filters?.parentCompanyId) conditions.push(eq(eepRequests.parentCompanyId, filters.parentCompanyId));
  if (filters?.requestedByUserId) conditions.push(eq(eepRequests.requestedByUserId, filters.requestedByUserId));
  const rows = conditions.length
    ? await database.select().from(eepRequests).where(and(...conditions)).orderBy(sql`${eepRequests.createdAt} DESC`)
    : await database.select().from(eepRequests).orderBy(sql`${eepRequests.createdAt} DESC`);
  return Promise.all(rows.map(async request => ({ ...request, requestedUsers: await getEepRequestUsers(request.id) })));
}

export async function approveEepRequest(requestId: number, reviewerId: number, reviewNotes: string | null) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    const [request] = await tx.select().from(eepRequests).where(eq(eepRequests.id, requestId)).limit(1);
    if (!request || request.status !== "pending") return null;
    const requestedUsers = await tx.select().from(eepRequestUsers).where(eq(eepRequestUsers.requestId, requestId));
    const companyResult = await tx.insert(companies).values({ name: request.companyName, shortName: request.shortName, companyType: "ee_partner", active: 1 });
    const companyId = Number(companyResult[0].insertId);
    const projectIds = JSON.parse(request.projectIdsJson) as number[];
    if (projectIds.length > 0) await tx.insert(projectCompanies).values(projectIds.map(projectId => ({ projectId, companyId })));
    await tx.insert(partnerCompanyProfiles).values({
      companyId,
      parentCompanyId: request.parentCompanyId,
      allowKpi: request.allowKpi,
      allowWaste: request.allowWaste,
      active: true,
      configuredBy: reviewerId,
    });
    await tx.insert(invitations).values(requestedUsers.map(user => ({ email: user.email, companyId, role: "ee_partner" as const, invitedBy: reviewerId, status: "pending" as const })));
    await tx.update(eepRequests).set({ status: "approved", reviewedBy: reviewerId, reviewedAt: new Date(), reviewNotes, createdCompanyId: companyId }).where(eq(eepRequests.id, requestId));
    return { companyId, requestedUsers };
  });
}

export async function rejectEepRequest(requestId: number, reviewerId: number, reviewNotes: string) {
  const database = await getDb();
  if (!database) return false;
  const [request] = await database.select().from(eepRequests).where(eq(eepRequests.id, requestId)).limit(1);
  if (!request || request.status !== "pending") return false;
  await database.update(eepRequests).set({ status: "rejected", reviewedBy: reviewerId, reviewedAt: new Date(), reviewNotes }).where(eq(eepRequests.id, requestId));
  return true;
}

// ─── Deletion Logs ────────────────────────────────────────────────────────────
export async function createDeletionLog(data: {
  submissionId: number;
  projectId?: number | null;
  weekNumber: number;
  weekYear: number;
  companyId: number | null;
  companyName: string | null;
  createdBy?: number | null;
  deletedBy: number;
  deletedByName: string | null;
  deletedByEmail: string | null;
  reason?: string;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(deletionLogs).values(data as any);
}

export async function getDeletionLogs() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(deletionLogs).where(sql`${deletionLogs.recoveredAt} IS NULL`).orderBy(sql`${deletionLogs.deletedAt} DESC`);
}

// ─── Project-scoped queries ─────────────────────────────────────────────────

export async function getSubmissionsByProject(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(weeklySubmissions)
    .where(and(eq(weeklySubmissions.projectId, projectId), sql`${weeklySubmissions.status} != 'deleted'`))
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber));
}

export async function getSubmissionsByProjectIds(projectIds: number[], year?: number, companyId?: number) {
  const db = await getDb();
  if (!db || projectIds.length === 0) return [];
  const conditions = [
    inArray(weeklySubmissions.projectId, projectIds),
    sql`${weeklySubmissions.status} != 'deleted'`,
  ];
  if (year !== undefined) conditions.push(eq(weeklySubmissions.weekYear, year));
  if (companyId !== undefined) conditions.push(eq(weeklySubmissions.companyId, companyId));
  return db.select().from(weeklySubmissions)
    .where(and(...conditions))
    .orderBy(desc(weeklySubmissions.weekYear), desc(weeklySubmissions.weekNumber));
}

export async function getHistoricalPdfsByProject(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(historicalPdfs)
    .where(eq(historicalPdfs.projectId, projectId))
    .orderBy(desc(historicalPdfs.weekYear), desc(historicalPdfs.weekNumber));
}

export async function getCompaniesForProject(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const associations = await db.select().from(projectCompanies).where(eq(projectCompanies.projectId, projectId));
  if (associations.length === 0) return [];
  const companyIds = associations.map(a => a.companyId);
  return db.select().from(companies).where(sql`${companies.id} IN (${sql.join(companyIds.map(id => sql`${id}`), sql`, `)})`);
}

// ─── Matrix Data ──────────────────────────────────────────────────────────────

export async function getMatrixData(projectId?: number, year?: number) {
  const db = await getDb();
  if (!db) return { submissions: [], companies: [], weeks: [], projects: {} as Record<number, { code: string; name: string }> };

  let relevantCompanies: typeof companies.$inferSelect[] = [];
  if (projectId) {
    relevantCompanies = await getCompaniesForProject(projectId);
  } else {
    const allCompanies = await db.select().from(companies).where(eq(companies.active, 1));
    relevantCompanies = allCompanies;
  }
  // EEP contribui apenas para KPI/Resíduos; nunca é obrigada a submeter Ficha Semanal.
  relevantCompanies = relevantCompanies.filter(company => company.companyType !== "ee_partner");

  const conditions: any[] = [sql`${weeklySubmissions.status} != 'deleted'`];
  if (projectId) conditions.push(eq(weeklySubmissions.projectId, projectId));
  if (year) conditions.push(eq(weeklySubmissions.weekYear, year));

  const subs = await db.select().from(weeklySubmissions)
    .where(and(...conditions))
    .orderBy(weeklySubmissions.weekYear, weeklySubmissions.weekNumber);

  // Extract unique weeks
  const weekSet = new Set<string>();
  for (const s of subs) {
    weekSet.add(`${s.weekYear}-W${String(s.weekNumber).padStart(2, "0")}`);
  }
  const weeks = Array.from(weekSet).sort();

  // When showing all projects, fetch project info and company-project mappings for grouping
  let projectsMap: Record<number, { code: string; name: string }> = {};
  let companyProjectIds: Map<number, number[]> = new Map();
  if (!projectId) {
    const allProjects = await db.select().from(projects).where(eq(projects.active, 1));
    for (const p of allProjects) {
      projectsMap[p.id] = { code: p.code, name: p.name };
    }
    const allPc = await db.select().from(projectCompanies);
    for (const pc of allPc) {
      if (!companyProjectIds.has(pc.companyId)) companyProjectIds.set(pc.companyId, []);
      companyProjectIds.get(pc.companyId)!.push(pc.projectId);
    }
  }

  return {
    submissions: subs.map(s => ({
      id: s.id,
      companyId: s.companyId,
      projectId: s.projectId,
      weekNumber: s.weekNumber,
      weekYear: s.weekYear,
      status: s.status,
      weekKey: `${s.weekYear}-W${String(s.weekNumber).padStart(2, "0")}`,
    })),
    companies: relevantCompanies.map(c => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      companyType: c.companyType,
      projectIds: companyProjectIds.get(c.id) || [],
    })),
    weeks,
    projects: projectsMap,
  };
}
import { deletionLogs } from "../drizzle/schema";

// ─── Evidence Files ──────────────────────────────────────────────────────────

export async function addEvidenceFile(data: InsertEvidenceFile) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(evidenceFiles).values(data);
  return { id: result[0].insertId };
}

export async function getFilesByResponse(responseId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(evidenceFiles).where(eq(evidenceFiles.responseId, responseId));
}

export async function getFilesBySubmission(submissionId: number) {
  const db = await getDb();
  if (!db) return [];
  const responses = await db.select().from(measureResponses).where(eq(measureResponses.submissionId, submissionId));
  if (responses.length === 0) return [];
  const responseIds = responses.map(r => r.id);
  return db.select().from(evidenceFiles).where(sql`${evidenceFiles.responseId} IN (${sql.join(responseIds.map(id => sql`${id}`), sql`, `)})`);
}

export async function deleteEvidenceFile(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(evidenceFiles).where(eq(evidenceFiles.id, id));
}

export async function getFileById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(evidenceFiles).where(eq(evidenceFiles.id, id)).limit(1);
  return result[0];
}

// ─── Project Workflow ────────────────────────────────────────────────────────

export async function updateProjectWorkflow(projectId: number, workflowDescription: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(projects).set({ workflowDescription }).where(eq(projects.id, projectId));
}

// ─── Monitoring Plans ────────────────────────────────────────────────────────
export async function getMonitoringPlans(projectId?: number) {
  const db = await getDb();
  if (!db) return [];
  let query = db.select().from(monitoringPlans).where(eq(monitoringPlans.active, 1));
  if (projectId) {
    const result = await db.select().from(monitoringPlans).where(
      and(eq(monitoringPlans.active, 1), or(eq(monitoringPlans.projectId, projectId), isNull(monitoringPlans.projectId)))
    );
    return result;
  }
  return await query;
}

export async function createMonitoringPlan(data: Omit<InsertMonitoringPlan, "id" | "createdAt" | "updatedAt">) {
  const db = await getDb();
  if (!db) return;
  const result = await db.insert(monitoringPlans).values(data);
  const id = result[0].insertId;
  if (!data.planNumber) {
    await db.update(monitoringPlans)
      .set({ planNumber: `P-${String(id).padStart(2, "0")}` })
      .where(eq(monitoringPlans.id, id));
  }
  return id;
}

export async function updateMonitoringPlan(id: number, data: Partial<InsertMonitoringPlan>) {
  const db = await getDb();
  if (!db) return;
  await db.update(monitoringPlans).set(data).where(eq(monitoringPlans.id, id));
}

export async function deleteMonitoringPlan(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(monitoringPlans).set({ active: 0 }).where(eq(monitoringPlans.id, id));
}

export async function getMonitoringPlanById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(monitoringPlans).where(eq(monitoringPlans.id, id)).limit(1);
  return result[0];
}

export async function getMonitoringPlanAssignmentById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(monitoringPlanAssignments)
    .where(and(eq(monitoringPlanAssignments.id, id), eq(monitoringPlanAssignments.active, 1)))
    .limit(1);
  return result[0];
}

export async function getMonitoringPlanAssignment(planId: number, projectId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(monitoringPlanAssignments)
    .where(and(
      eq(monitoringPlanAssignments.planId, planId),
      eq(monitoringPlanAssignments.projectId, projectId),
      eq(monitoringPlanAssignments.active, 1),
    ))
    .limit(1);
  return result[0];
}

export async function ensureMonitoringPlanAssignment(planId: number, projectId: number) {
  const existing = await getMonitoringPlanAssignment(planId, projectId);
  if (existing) return existing;

  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(monitoringPlanAssignments).values({
    planId,
    projectId,
    status: "nao_iniciado",
    submissionStatus: "pending",
    active: 1,
  });
  return getMonitoringPlanAssignmentById(result[0].insertId);
}

export async function updateMonitoringPlanAssignment(id: number, data: Partial<InsertMonitoringPlanAssignment>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(monitoringPlanAssignments).set(data).where(eq(monitoringPlanAssignments.id, id));
}

export async function addMonitoringPlanUpdate(data: Omit<InsertMonitoringPlanUpdate, "id" | "createdAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(monitoringPlanUpdates).values(data);
  return result[0].insertId;
}

export async function getMonitoringPlanUpdates(planId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(monitoringPlanUpdates)
    .where(eq(monitoringPlanUpdates.planId, planId))
    .orderBy(desc(monitoringPlanUpdates.createdAt));
}

export async function addMonitoringPlanAttachment(data: Omit<InsertMonitoringPlanAttachment, "id" | "uploadedAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(monitoringPlanAttachments).values(data);
  return result[0].insertId;
}

export async function getMonitoringPlanAttachments(planId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(monitoringPlanAttachments)
    .where(eq(monitoringPlanAttachments.planId, planId))
    .orderBy(desc(monitoringPlanAttachments.uploadedAt));
}

// ─── Biblioteca Documental ───────────────────────────────────────────────────
export async function getDocumentLibraryItemById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(documentLibrary).where(eq(documentLibrary.id, id)).limit(1);
  return result[0];
}

export async function getDocumentLibraryProjectIds(documentId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ projectId: documentLibraryProjects.projectId })
    .from(documentLibraryProjects)
    .where(eq(documentLibraryProjects.documentId, documentId));
  return rows.map(row => row.projectId);
}

export async function documentLibraryAppliesToProject(documentId: number, projectId: number) {
  const db = await getDb();
  if (!db) return false;
  const document = await getDocumentLibraryItemById(documentId);
  if (!document) return false;
  if (document.appliesToAllProjects === 1) return true;
  const matches = await db.select({ id: documentLibraryProjects.id })
    .from(documentLibraryProjects)
    .where(and(
      eq(documentLibraryProjects.documentId, documentId),
      eq(documentLibraryProjects.projectId, projectId),
    ))
    .limit(1);
  return matches.length > 0;
}

export async function listDocumentLibrary(includeUnpublished = false, projectId?: number) {
  const db = await getDb();
  if (!db) return [];
  const scope = projectId
    ? or(
      eq(documentLibrary.appliesToAllProjects, 1),
      sql`EXISTS (SELECT 1 FROM document_library_projects dlp WHERE dlp.documentId = ${documentLibrary.id} AND dlp.projectId = ${projectId})`,
    )
    : undefined;
  const condition = includeUnpublished
    ? scope
    : scope ? and(eq(documentLibrary.status, "published"), scope) : eq(documentLibrary.status, "published");
  const items = condition
    ? await db.select().from(documentLibrary).where(condition).orderBy(desc(documentLibrary.isProjectCentral), documentLibrary.centralOrder, desc(documentLibrary.createdAt)).limit(100)
    : await db.select().from(documentLibrary).orderBy(desc(documentLibrary.isProjectCentral), documentLibrary.centralOrder, desc(documentLibrary.createdAt)).limit(100);
  if (!items.length) return [];
  const ids = items.map(item => item.id);
  const scopes = await db.select({ documentId: documentLibraryProjects.documentId, projectId: documentLibraryProjects.projectId })
    .from(documentLibraryProjects)
    .where(inArray(documentLibraryProjects.documentId, ids));
  const projectIdsByDocument = new Map<number, number[]>();
  for (const item of scopes) {
    projectIdsByDocument.set(item.documentId, [...(projectIdsByDocument.get(item.documentId) || []), item.projectId]);
  }
  return items.map(item => ({ ...item, projectIds: projectIdsByDocument.get(item.id) || [] }));
}

export async function createDocumentLibraryItem(data: Omit<InsertDocumentLibraryItem, "id" | "createdAt" | "updatedAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(documentLibrary).values(data);
  return getDocumentLibraryItemById(result[0].insertId);
}

export async function replaceDocumentLibraryProjects(documentId: number, projectIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(documentLibraryProjects).where(eq(documentLibraryProjects.documentId, documentId));
  const uniqueProjectIds = Array.from(new Set(projectIds.filter(Number.isInteger)));
  if (uniqueProjectIds.length) {
    await db.insert(documentLibraryProjects).values(uniqueProjectIds.map(projectId => ({ documentId, projectId })));
  }
}

export async function updateDocumentLibraryItem(id: number, data: Partial<Pick<InsertDocumentLibraryItem, "topic" | "subtopic" | "title" | "language" | "description" | "status" | "isProjectCentral" | "isMandatoryRead" | "centralOrder" | "appliesToAllProjects" | "fileKey" | "filename" | "mimeType" | "fileSize">>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(documentLibrary).set(data).where(eq(documentLibrary.id, id));
  return getDocumentLibraryItemById(id);
}

export async function deleteDocumentLibraryItem(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(documentLibraryProjects).where(eq(documentLibraryProjects.documentId, id));
  await db.delete(documentLibrary).where(eq(documentLibrary.id, id));
}

export async function getMonitoringPlanOverview(): Promise<any[]>;
export async function getMonitoringPlanOverview(projectIds: number[]): Promise<any[]>;
export async function getMonitoringPlanOverview(projectIds?: number[]) {
  const db = await getDb();
  if (!db) return [];

  const scope = projectIds === undefined
    ? eq(monitoringPlans.active, 1)
    : projectIds.length > 0
      ? and(eq(monitoringPlans.active, 1), inArray(monitoringPlans.projectId, projectIds))
      : eq(monitoringPlans.active, 0);
  const plans = await db.select().from(monitoringPlans).where(scope);
  const planIds = plans.map(item => item.id);
  const updates = planIds.length > 0
    ? await db.select().from(monitoringPlanUpdates)
      .where(sql`${monitoringPlanUpdates.planId} IN (${sql.join(planIds.map(id => sql`${id}`), sql`, `)})`)
      .orderBy(desc(monitoringPlanUpdates.createdAt))
    : [];
  const attachments = planIds.length > 0
    ? await db.select().from(monitoringPlanAttachments)
      .where(sql`${monitoringPlanAttachments.planId} IN (${sql.join(planIds.map(id => sql`${id}`), sql`, `)})`)
      .orderBy(desc(monitoringPlanAttachments.uploadedAt))
    : [];

  const latestUpdateByPlan = new Map<number, typeof updates[number]>();
  for (const update of updates) {
    if (update.planId && !latestUpdateByPlan.has(update.planId)) latestUpdateByPlan.set(update.planId, update);
  }

  return plans.map((plan) => {
    const planAttachments = attachments.filter(item => item.planId === plan.id);
    return {
      ...plan,
      status: plan.trackingStatus,
      latestUpdate: latestUpdateByPlan.get(plan.id) ?? null,
      attachments: planAttachments,
      attachmentCount: planAttachments.length,
    };
  }).sort((a, b) => (a.planNumber || "").localeCompare(b.planNumber || "", "pt", { numeric: true }));
}

export async function getApaReportingCycles() {
  const db = await getDb();
  if (!db) return [];
  const cycles = await db.select().from(apaReportingCycles).orderBy(desc(apaReportingCycles.occurrenceAt));
  if (cycles.length === 0) return [];

  const cycleIds = cycles.map(cycle => cycle.id);
  const links = await db.select().from(apaReportingCyclePlans)
    .where(inArray(apaReportingCyclePlans.cycleId, cycleIds));
  const eventIds = Array.from(new Set(cycles.map(cycle => cycle.calendarEventId)));
  const events = eventIds.length
    ? await db.select().from(calendarEvents).where(inArray(calendarEvents.id, eventIds))
    : [];
  const planIds = Array.from(new Set(links.map(link => link.planId)));
  const plans = planIds.length
    ? await db.select().from(monitoringPlans).where(inArray(monitoringPlans.id, planIds))
    : [];

  const eventsById = new Map(events.map(event => [event.id, event]));
  const plansById = new Map(plans.map(plan => [plan.id, plan]));
  return cycles.map(cycle => ({
    ...cycle,
    calendarEvent: eventsById.get(cycle.calendarEventId) ?? null,
    plans: links
      .filter(link => link.cycleId === cycle.id)
      .map(link => plansById.get(link.planId))
      .filter((plan): plan is typeof plans[number] => Boolean(plan)),
  }));
}

export async function getApaReportingCycleById(id: number) {
  const cycles = await getApaReportingCycles();
  return cycles.find(cycle => cycle.id === id);
}

/** Saves one occurrence of an existing RDCD/annual-report calendar event. */
export async function saveApaReportingCycle(input: {
  id?: number;
  calendarEventId: number;
  occurrenceAt: number;
  projectId: number | null;
  reportType: "rdcd" | "relatorio_anual_dcape" | "outro";
  receivedAt: number | null;
  submissionDueAt: number | null;
  submittedAt: number | null;
  planIds: number[];
  userId: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const uniquePlanIds = Array.from(new Set(input.planIds));

  const result = await db.transaction(async (tx) => {
    let cycleId = input.id;
    const payload: Omit<InsertApaReportingCycle, "id" | "createdAt" | "updatedAt" | "createdBy"> = {
      calendarEventId: input.calendarEventId,
      occurrenceAt: input.occurrenceAt,
      projectId: input.projectId,
      reportType: input.reportType,
      receivedAt: input.receivedAt,
      submissionDueAt: input.submissionDueAt,
      submittedAt: input.submittedAt,
      updatedBy: input.userId,
    };
    if (cycleId) {
      await tx.update(apaReportingCycles).set(payload).where(eq(apaReportingCycles.id, cycleId));
    } else {
      const [created] = await tx.insert(apaReportingCycles).values({ ...payload, createdBy: input.userId }).$returningId();
      cycleId = created.id;
    }
    await tx.delete(apaReportingCyclePlans).where(eq(apaReportingCyclePlans.cycleId, cycleId!));
    if (uniquePlanIds.length > 0) {
      await tx.insert(apaReportingCyclePlans).values(uniquePlanIds.map(planId => ({
        cycleId: cycleId!,
        planId,
        addedBy: input.userId,
      })));
    }
    return cycleId!;
  });
  return result;
}

export async function getApaCyclePlanIds(cycleId: number) {
  const db = await getDb();
  if (!db) return [];
  const links = await db.select({ planId: apaReportingCyclePlans.planId }).from(apaReportingCyclePlans)
    .where(eq(apaReportingCyclePlans.cycleId, cycleId));
  return links.map(link => link.planId);
}

export async function getApaCycleRecipients(cycleId: number) {
  const cycle = await getApaReportingCycleById(cycleId);
  if (!cycle) return [];
  const recipients: Array<{ userId: number | null; email: string | null; name: string }> = [];
  for (const plan of cycle.plans) {
    if (plan.ownerId) recipients.push({ userId: plan.ownerId, email: null, name: plan.ownerName || plan.planNumber || plan.name });
    if (plan.supportEmail) recipients.push({ userId: null, email: plan.supportEmail, name: plan.supportName || plan.supportCompany || plan.supportEmail });
  }
  return recipients;
}

export async function isPlanInApaCycle(planId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.select({ id: apaReportingCyclePlans.id }).from(apaReportingCyclePlans)
    .where(eq(apaReportingCyclePlans.planId, planId)).limit(1);
  return Boolean(result[0]);
}

/** Publishes exactly one calendar deadline for an entire grouped reporting cycle. */
export async function syncApaReportingCycleCalendarEvent(cycleId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const cycle = await getApaReportingCycleById(cycleId);
  if (!cycle) throw new Error("APA reporting cycle not found");
  const sourceKey = `apa_reporting_cycle:${cycle.id}`;
  const existing = await db.select().from(calendarEvents).where(eq(calendarEvents.sourceKey, sourceKey)).limit(1);
  if (!cycle.submissionDueAt) {
    if (existing[0]) await db.update(calendarEvents).set({ active: 0, nextDate: null }).where(eq(calendarEvents.id, existing[0].id));
    return existing[0]?.id ?? null;
  }

  const sourceName = cycle.calendarEvent?.name || "Reporte regulamentar";
  const typeLabel = cycle.reportType === "relatorio_anual_dcape"
    ? "Relatório Anual DCAPE"
    : cycle.reportType === "outro" ? "Reporte APA" : "RDCD";
  const eventData: Partial<InsertCalendarEvent> = {
    projectId: cycle.projectId,
    name: `${typeLabel} — entrega APA`,
    description: `${sourceName}. Ciclo consolidado com ${cycle.plans.length} plano(s); prazo máximo calculado a partir da receção.`,
    periodicity: null,
    firstDate: cycle.submissionDueAt,
    nextDate: cycle.submissionDueAt,
    lastDeliveredDate: cycle.submittedAt,
    category: "apa_reporting",
    status: cycle.submittedAt ? "reported" : "pending",
    ownerId: cycle.calendarEvent?.ownerId ?? null,
    ownerName: cycle.calendarEvent?.ownerName ?? null,
    sourceType: "apa_reporting_cycle",
    sourceId: cycle.id,
    sourceKey,
    entityToDeliver: "APA",
    active: 1,
  };
  if (existing[0]) {
    await db.update(calendarEvents).set(eventData).where(eq(calendarEvents.id, existing[0].id));
    return existing[0].id;
  }
  const created = await db.insert(calendarEvents).values(eventData as InsertCalendarEvent);
  return created[0].insertId;
}

export async function syncMonitoringPlanCalendarEvent(planId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const plan = await getMonitoringPlanById(planId);
  if (!plan) throw new Error("Monitoring plan not found");
  const sourceKey = `monitoring_plan:${plan.id}`;

  const existing = await db.select().from(calendarEvents)
    .where(eq(calendarEvents.sourceKey, sourceKey))
    .limit(1);

  if (!plan.nextReportingDate) {
    if (existing[0]) await db.update(calendarEvents).set({ active: 0, nextDate: null }).where(eq(calendarEvents.id, existing[0].id));
    return existing[0]?.id ?? null;
  }

  const eventData: Partial<InsertCalendarEvent> = {
    projectId: null,
    name: `${plan.planNumber || `P-${String(plan.id).padStart(2, "0")}`} — ${plan.name}`,
    description: "Prazo sincronizado automaticamente a partir do módulo Planos.",
    periodicity: plan.periodicity,
    firstDate: plan.nextReportingDate,
    nextDate: plan.nextReportingDate,
    category: "monitoring_plan",
    status: plan.submissionStatus === "delivered" ? "confirmed" : "pending",
    ownerId: plan.ownerId,
    ownerName: plan.ownerName,
    sourceType: "monitoring_plan",
    sourceId: plan.id,
    sourceKey,
    active: 1,
  };

  if (existing[0]) {
    await db.update(calendarEvents).set(eventData).where(eq(calendarEvents.id, existing[0].id));
    return existing[0].id;
  }

  const result = await db.insert(calendarEvents).values(eventData as InsertCalendarEvent);
  return result[0].insertId;
}

/** Mantém um evento separado para o reporte APA, sem substituir a entrega do plano. */
export async function syncMonitoringPlanApaCalendarEvent(planId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const plan = await getMonitoringPlanById(planId);
  if (!plan) throw new Error("Monitoring plan not found");
  const sourceKey = `monitoring_plan_apa:${plan.id}`;
  const existing = await db.select().from(calendarEvents)
    .where(eq(calendarEvents.sourceKey, sourceKey))
    .limit(1);

  // A plan included in a consolidated RDCD/annual-report cycle contributes to
  // that one deadline. Keeping a separate per-plan event would duplicate the
  // same APA obligation in the global calendar.
  if (await isPlanInApaCycle(planId)) {
    if (existing[0]) await db.update(calendarEvents).set({ active: 0, nextDate: null }).where(eq(calendarEvents.id, existing[0].id));
    return existing[0]?.id ?? null;
  }

  if (!plan.apaSubmissionDueAt) {
    if (existing[0]) await db.update(calendarEvents).set({ active: 0, nextDate: null }).where(eq(calendarEvents.id, existing[0].id));
    return existing[0]?.id ?? null;
  }

  const reportType = plan.apaReportType === "relatorio_anual_dcape"
    ? "Relatório Anual DCAPE"
    : plan.apaReportType === "outro"
      ? "Reporte APA"
      : "RDCD";
  const eventData: Partial<InsertCalendarEvent> = {
    projectId: null,
    name: `${plan.planNumber || `P-${String(plan.id).padStart(2, "0")}`} — ${reportType} para APA`,
    description: `Prazo de envio à APA do reporte associado a ${plan.name}. Limite máximo: três meses após a receção do plano.`,
    periodicity: null,
    firstDate: plan.apaSubmissionDueAt,
    nextDate: plan.apaSubmissionDueAt,
    lastDeliveredDate: plan.apaSubmittedAt,
    category: "apa_reporting",
    status: plan.apaSubmittedAt ? "reported" : "pending",
    ownerId: plan.ownerId,
    ownerName: plan.ownerName,
    sourceType: "monitoring_plan_apa",
    sourceId: plan.id,
    sourceKey,
    entityToDeliver: "APA",
    active: 1,
  };

  if (existing[0]) {
    await db.update(calendarEvents).set(eventData).where(eq(calendarEvents.id, existing[0].id));
    return existing[0].id;
  }
  const result = await db.insert(calendarEvents).values(eventData as InsertCalendarEvent);
  return result[0].insertId;
}

export async function hasCalendarReminderBeenSent(eventId: number, deadlineDate: number, reminderDays: number, recipientEmail: string) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.select({ id: calendarReminderLogs.id }).from(calendarReminderLogs)
    .where(and(
      eq(calendarReminderLogs.eventId, eventId),
      eq(calendarReminderLogs.deadlineDate, deadlineDate),
      eq(calendarReminderLogs.reminderDays, reminderDays),
      eq(calendarReminderLogs.recipientEmail, recipientEmail),
    ))
    .limit(1);
  return result.length > 0;
}

export async function recordCalendarReminder(data: {
  eventId: number;
  deadlineDate: number;
  reminderDays: number;
  recipientUserId?: number | null;
  recipientEmail: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(calendarReminderLogs).values({
    eventId: data.eventId,
    deadlineDate: data.deadlineDate,
    reminderDays: data.reminderDays,
    recipientUserId: data.recipientUserId ?? null,
    recipientEmail: data.recipientEmail,
  });
}

export async function claimCalendarReminder(data: {
  eventId: number;
  deadlineDate: number;
  reminderDays: number;
  recipientUserId?: number | null;
  recipientEmail: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  try {
    await db.insert(calendarReminderLogs).values({
      eventId: data.eventId,
      deadlineDate: data.deadlineDate,
      reminderDays: data.reminderDays,
      recipientUserId: data.recipientUserId ?? null,
      recipientEmail: data.recipientEmail,
    });
    return true;
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY" || error?.cause?.code === "ER_DUP_ENTRY") return false;
    throw error;
  }
}

export async function releaseCalendarReminderClaim(eventId: number, deadlineDate: number, reminderDays: number, recipientEmail: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(calendarReminderLogs).where(and(
    eq(calendarReminderLogs.eventId, eventId),
    eq(calendarReminderLogs.deadlineDate, deadlineDate),
    eq(calendarReminderLogs.reminderDays, reminderDays),
    eq(calendarReminderLogs.recipientEmail, recipientEmail),
  ));
}

// ─── Project Phases ──────────────────────────────────────────────────────────
export async function getProjectPhases(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const phases = await db.select().from(projectPhases)
    .where(and(eq(projectPhases.projectId, projectId), eq(projectPhases.active, 1)))
    .orderBy(projectPhases.orderIndex);
  if (phases.length === 0) return [];
  const phaseIds = phases.map(phase => phase.id);
  const updates = await db.select().from(projectPhaseUpdates)
    .where(sql`${projectPhaseUpdates.phaseId} IN (${sql.join(phaseIds.map(id => sql`${id}`), sql`, `)})`)
    .orderBy(desc(projectPhaseUpdates.createdAt));
  const latestByPhase = new Map<number, typeof updates[number]>();
  for (const update of updates) {
    if (!latestByPhase.has(update.phaseId)) latestByPhase.set(update.phaseId, update);
  }
  return phases.map(phase => ({ ...phase, latestUpdate: latestByPhase.get(phase.id) ?? null }));
}

export async function getAllProjectPhases() {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(projectPhases).where(eq(projectPhases.active, 1)).orderBy(projectPhases.orderIndex);
}

export async function getProjectPhaseById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(projectPhases)
    .where(and(eq(projectPhases.id, id), eq(projectPhases.active, 1)))
    .limit(1);
  return result[0];
}

export async function updateProjectPhaseTracking(id: number, data: Partial<InsertProjectPhase>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(projectPhases).set(data).where(eq(projectPhases.id, id));
}

export async function addProjectPhaseUpdate(data: Omit<InsertProjectPhaseUpdate, "id" | "createdAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(projectPhaseUpdates).values(data);
  return result[0].insertId;
}

export async function getProjectPhaseUpdates(phaseId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(projectPhaseUpdates)
    .where(eq(projectPhaseUpdates.phaseId, phaseId))
    .orderBy(desc(projectPhaseUpdates.createdAt));
}

// ─── Phase Measure Statuses ─────────────────────────────────────────────────
export async function getPhaseMeasureStatuses(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  const statuses = await db.select().from(phaseMeasureStatuses).where(eq(phaseMeasureStatuses.projectId, projectId));
  if (statuses.length === 0) return [];
  const updates = await db.select().from(phaseMeasureUpdates)
    .where(eq(phaseMeasureUpdates.projectId, projectId))
    .orderBy(desc(phaseMeasureUpdates.createdAt));
  const latestByMeasure = new Map<number, typeof updates[number]>();
  for (const update of updates) {
    if (!latestByMeasure.has(update.measureId)) latestByMeasure.set(update.measureId, update);
  }
  return statuses.map(status => ({ ...status, latestUpdate: latestByMeasure.get(status.measureId) ?? null }));
}

export async function getPhaseMeasureStatus(projectId: number, measureId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(phaseMeasureStatuses)
    .where(and(eq(phaseMeasureStatuses.projectId, projectId), eq(phaseMeasureStatuses.measureId, measureId)))
    .limit(1);
  return result[0];
}

export async function upsertPhaseMeasureStatus(data: { measureId: number; projectId: number; status: string; notes: string | null; updatedBy: number; firstDeliveryDate?: number; lastDeliveryDate?: number; nextDeliveryDate?: number }) {
  const db = await getDb();
  if (!db) return;
  // Check if exists
  const existing = await db.select().from(phaseMeasureStatuses)
    .where(and(eq(phaseMeasureStatuses.measureId, data.measureId), eq(phaseMeasureStatuses.projectId, data.projectId)));
  if (existing.length > 0) {
    const updateSet: any = { status: data.status, notes: data.notes, updatedBy: data.updatedBy };
    if (data.firstDeliveryDate !== undefined) updateSet.firstDeliveryDate = data.firstDeliveryDate;
    if (data.lastDeliveryDate !== undefined) updateSet.lastDeliveryDate = data.lastDeliveryDate;
    if (data.nextDeliveryDate !== undefined) updateSet.nextDeliveryDate = data.nextDeliveryDate;
    await db.update(phaseMeasureStatuses)
      .set(updateSet)
      .where(eq(phaseMeasureStatuses.id, existing[0].id));
  } else {
    await db.insert(phaseMeasureStatuses).values(data as any);
  }
}
export async function configurePhaseMeasureTracking(data: {
  measureId: number;
  projectId: number;
  ownerId?: number | null;
  ownerName?: string | null;
  supportName?: string | null;
  supportCompany?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  updatedBy: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const existing = await getPhaseMeasureStatus(data.projectId, data.measureId);
  const changes: any = { updatedBy: data.updatedBy };
  for (const field of ["ownerId", "ownerName", "supportName", "supportCompany", "supportEmail", "supportPhone"] as const) {
    if (data[field] !== undefined) changes[field] = data[field];
  }
  if (existing) {
    await db.update(phaseMeasureStatuses).set(changes)
      .where(eq(phaseMeasureStatuses.id, existing.id));
    return existing.id;
  }
  const result = await db.insert(phaseMeasureStatuses).values({
    measureId: data.measureId,
    projectId: data.projectId,
    status: "pendente",
    notes: null,
    trackingStatus: "nao_iniciado",
    ...changes,
  } as any);
  return result[0].insertId;
}

export async function addPhaseMeasureUpdate(data: Omit<InsertPhaseMeasureUpdate, "id" | "createdAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const existing = await getPhaseMeasureStatus(data.projectId, data.measureId);
  const progressStatus = data.status === "concluido"
    ? "concluido"
    : data.status === "nao_iniciado"
      ? "pendente"
      : "em_curso";
  if (existing) {
    await db.update(phaseMeasureStatuses)
      .set({ trackingStatus: data.status, status: progressStatus, updatedBy: data.createdBy })
      .where(eq(phaseMeasureStatuses.id, existing.id));
  } else {
    await db.insert(phaseMeasureStatuses).values({
      projectId: data.projectId,
      measureId: data.measureId,
      status: progressStatus,
      notes: null,
      trackingStatus: data.status,
      updatedBy: data.createdBy,
    });
  }
  const result = await db.insert(phaseMeasureUpdates).values(data);
  return result[0].insertId;
}

export async function getPhaseMeasureUpdates(projectId: number, measureId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(phaseMeasureUpdates)
    .where(and(eq(phaseMeasureUpdates.projectId, projectId), eq(phaseMeasureUpdates.measureId, measureId)))
    .orderBy(desc(phaseMeasureUpdates.createdAt));
}

/**
 * Read-only feed for the project-transition report.  Fetching the whole project
 * at once prevents the dashboard from issuing one request per DCAPE item while
 * preserving the immutable source records for each individual measure.
 */
export async function getPhaseMeasureUpdatesForProject(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(phaseMeasureUpdates)
    .where(eq(phaseMeasureUpdates.projectId, projectId))
    .orderBy(desc(phaseMeasureUpdates.createdAt));
}
import { phaseMeasureStatuses, InsertPhaseMeasureStatus } from "../drizzle/schema";
import { phaseEvidence, InsertPhaseEvidence } from "../drizzle/schema";

// ─── Calendar Events ─────────────────────────────────────────────────────────
export async function getCalendarEvents(projectId?: number, includeHidden?: boolean) {
  const db = await getDb();
  if (!db) return [];
  if (includeHidden) {
    if (projectId) {
      return db.select().from(calendarEvents).where(or(eq(calendarEvents.projectId, projectId), isNull(calendarEvents.projectId)));
    }
    return db.select().from(calendarEvents);
  }
  if (projectId) {
    return db.select().from(calendarEvents).where(and(
      eq(calendarEvents.active, 1),
      or(eq(calendarEvents.projectId, projectId), isNull(calendarEvents.projectId)),
    ));
  }
  return db.select().from(calendarEvents).where(eq(calendarEvents.active, 1));
}

export async function getCalendarEventById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(calendarEvents).where(eq(calendarEvents.id, id)).limit(1);
  return result[0];
}

export async function createCalendarEvent(data: Omit<InsertCalendarEvent, "id">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(calendarEvents).values(data);
  return result[0].insertId;
}

export async function updateCalendarEvent(id: number, data: Partial<InsertCalendarEvent>) {
  const db = await getDb();
  if (!db) return;
  await db.update(calendarEvents).set(data as any).where(eq(calendarEvents.id, id));
}

export async function deleteCalendarEvent(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(calendarEvents).set({ active: 0 }).where(eq(calendarEvents.id, id));
}

export async function getPhaseEvidence(projectId: number, measureId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (measureId) {
    return await db.select().from(phaseEvidence)
      .where(and(eq(phaseEvidence.projectId, projectId), eq(phaseEvidence.measureId, measureId)))
      .orderBy(desc(phaseEvidence.createdAt));
  }
  return await db.select().from(phaseEvidence)
    .where(eq(phaseEvidence.projectId, projectId))
    .orderBy(desc(phaseEvidence.createdAt));
}

export async function getPhaseEvidenceById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(phaseEvidence).where(eq(phaseEvidence.id, id)).limit(1);
  return result[0];
}

export async function addPhaseEvidence(data: Omit<InsertPhaseEvidence, "id" | "createdAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const [result] = await db.insert(phaseEvidence).values(data as any).$returningId();
  return result;
}

export async function deletePhaseEvidence(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(phaseEvidence).where(eq(phaseEvidence.id, id));
}

export async function updatePhaseEvidenceCategory(id: number, category: string | null) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(phaseEvidence).set({ category }).where(eq(phaseEvidence.id, id));
}

// ─── Waste e-GARs (MIRR) ─────────────────────────────────────────────────────
import { wasteEgars, InsertWasteEgar } from "../drizzle/schema";
import { notificationRecipients } from "../drizzle/schema";

export async function getWasteSubprojects(projectId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(wasteSubprojects)
    .where(and(eq(wasteSubprojects.projectId, projectId), eq(wasteSubprojects.active, true)))
    .orderBy(wasteSubprojects.name);
}

export async function getWasteSubprojectById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(wasteSubprojects).where(eq(wasteSubprojects.id, id)).limit(1);
  return result[0];
}

export async function createWasteSubproject(data: Omit<InsertWasteSubproject, "id" | "createdAt" | "updatedAt">) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const [result] = await db.insert(wasteSubprojects).values(data).$returningId();
  return result;
}

export async function archiveWasteSubproject(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(wasteSubprojects).set({ active: false }).where(eq(wasteSubprojects.id, id));
}

export async function getWasteEgars(projectId: number, year?: number, filters?: { subProjectId?: number; companyId?: number; parentCompanyId?: number; networkCompanyId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [eq(wasteEgars.projectId, projectId)];
  if (year) conditions.push(eq(wasteEgars.year, year));
  if (filters?.subProjectId) conditions.push(eq(wasteEgars.subProjectId, filters.subProjectId));
  if (filters?.companyId) conditions.push(eq(wasteEgars.companyId, filters.companyId));
  if (filters?.parentCompanyId) conditions.push(eq(wasteEgars.parentCompanyId, filters.parentCompanyId));
  if (filters?.networkCompanyId) conditions.push(or(
    eq(wasteEgars.companyId, filters.networkCompanyId),
    eq(wasteEgars.parentCompanyId, filters.networkCompanyId),
  )!);
  return db.select({
    id: wasteEgars.id,
    projectId: wasteEgars.projectId,
    subProjectId: wasteEgars.subProjectId,
    companyId: wasteEgars.companyId,
    parentCompanyId: wasteEgars.parentCompanyId,
    date: wasteEgars.date,
    egarId: wasteEgars.egarId,
    egarLink: wasteEgars.egarLink,
    operator: wasteEgars.operator,
    lerCode: wasteEgars.lerCode,
    designation: wasteEgars.designation,
    quantity: wasteEgars.quantity,
    correctedQuantity: wasteEgars.correctedQuantity,
    treatmentBreakdown: wasteEgars.treatmentBreakdown,
    destination: wasteEgars.destination,
    month: wasteEgars.month,
    year: wasteEgars.year,
    createdBy: wasteEgars.createdBy,
    createdAt: wasteEgars.createdAt,
    updatedAt: wasteEgars.updatedAt,
    subProjectName: wasteSubprojects.name,
    companyName: companies.shortName,
  }).from(wasteEgars)
    .leftJoin(wasteSubprojects, eq(wasteSubprojects.id, wasteEgars.subProjectId))
    .leftJoin(companies, eq(companies.id, wasteEgars.companyId))
    .where(and(...conditions))
    .orderBy(desc(wasteEgars.date));
}

export async function getWasteEgarById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(wasteEgars).where(eq(wasteEgars.id, id)).limit(1);
  return result[0];
}

export async function createWasteEgar(data: Omit<InsertWasteEgar, "id" | "createdAt" | "updatedAt">, actor?: { id: number; name: string }) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  return db.transaction(async tx => {
    const [result] = await tx.insert(wasteEgars).values(data).$returningId();
    if (data.treatmentBreakdown && actor) {
      await tx.insert(auditLog).values({
        userId: actor.id, userName: actor.name,
        action: "waste_treatment_created", entity: "waste_egars", entityId: result.id,
        oldValue: null,
        newValue: JSON.stringify({ projectId: data.projectId, companyId: data.companyId, treatmentBreakdown: data.treatmentBreakdown }),
      });
    }
    return result;
  });
}

export async function deleteWasteEgar(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(wasteEgars).where(eq(wasteEgars.id, id));
}

// ─── Company Active Periods ─────────────────────────────────────────────────
export async function updateCompanyPeriod(projectCompanyId: number, startWeek: number | null, startYear: number | null, endWeek: number | null, endYear: number | null, bufferWeeks: number) {
  const database = await getDb();
  if (!database) return false;
  const [existing] = await database.select({ id: projectCompanies.id }).from(projectCompanies).where(eq(projectCompanies.id, projectCompanyId)).limit(1);
  if (!existing) return false;
  await database.update(projectCompanies).set({ startWeek, startYear, endWeek, endYear, bufferWeeks }).where(eq(projectCompanies.id, projectCompanyId));
  return true;
}

export async function getProjectCompaniesWithPeriods(projectId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select({
    id: projectCompanies.id,
    projectId: projectCompanies.projectId,
    companyId: projectCompanies.companyId,
    companyName: companies.name,
    shortName: companies.shortName,
    companyType: companies.companyType,
    startWeek: projectCompanies.startWeek,
    startYear: projectCompanies.startYear,
    endWeek: projectCompanies.endWeek,
    endYear: projectCompanies.endYear,
    bufferWeeks: projectCompanies.bufferWeeks,
  }).from(projectCompanies).innerJoin(companies, eq(projectCompanies.companyId, companies.id)).where(eq(projectCompanies.projectId, projectId));
}

// ─── Weeks Without Work ─────────────────────────────────────────────────────
export async function getWeeksWithoutWork(projectId: number) {
  const database = await getDb();
  if (!database) return [];
  const rows = await database.execute(
    sql`SELECT * FROM weeks_without_work WHERE projectId = ${projectId} ORDER BY weekYear DESC, weekNumber DESC`
  );
  return rows as any[];
}

export async function addWeekWithoutWork(projectId: number, weekNumber: number, weekYear: number, reason: string | null, createdBy: number) {
  const database = await getDb();
  if (!database) return;
  await database.execute(
    sql`INSERT INTO weeks_without_work (projectId, weekNumber, weekYear, reason, createdBy) VALUES (${projectId}, ${weekNumber}, ${weekYear}, ${reason}, ${createdBy})`
  );
}

export async function removeWeekWithoutWork(id: number) {
  const database = await getDb();
  if (!database) return;
  await database.execute(sql`DELETE FROM weeks_without_work WHERE id = ${id}`);
}

// ─── Audit Log ──────────────────────────────────────────────────────────────
export async function insertAuditLog(userId: number, userName: string | null, action: string, entity: string | null, entityId: number | null, oldValue: string | null, newValue: string | null) {
  const database = await getDb();
  if (!database) return;
  await database.execute(
    sql`INSERT INTO audit_log (userId, userName, action, entity, entityId, oldValue, newValue) VALUES (${userId}, ${userName}, ${action}, ${entity}, ${entityId}, ${oldValue}, ${newValue})`
  );
}

// Notification recipients
export async function getNotificationRecipients(projectId: number, notificationType: string) {
  const database = await getDb();
  if (!database) return [];
  return database.select({
    id: notificationRecipients.id,
    projectId: notificationRecipients.projectId,
    userId: notificationRecipients.userId,
    notificationType: notificationRecipients.notificationType,
    active: notificationRecipients.active,
    userName: users.name,
    userEmail: users.email,
  })
    .from(notificationRecipients)
    .leftJoin(users, eq(notificationRecipients.userId, users.id))
    .where(and(
      eq(notificationRecipients.projectId, projectId),
      or(eq(notificationRecipients.notificationType, notificationType), eq(notificationRecipients.notificationType, "all")),
      eq(notificationRecipients.active, true)
    ));
}

export async function listNotificationRecipientsByProject(projectId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select({
    id: notificationRecipients.id,
    projectId: notificationRecipients.projectId,
    userId: notificationRecipients.userId,
    notificationType: notificationRecipients.notificationType,
    active: notificationRecipients.active,
    userName: users.name,
    userEmail: users.email,
  })
    .from(notificationRecipients)
    .leftJoin(users, eq(notificationRecipients.userId, users.id))
    .where(eq(notificationRecipients.projectId, projectId));
}

export async function addNotificationRecipient(projectId: number, userId: number, notificationType: string) {
  const database = await getDb();
  if (!database) return;
  return database.insert(notificationRecipients).values({ projectId, userId, notificationType } as any).onDuplicateKeyUpdate({ set: { active: true } });
}

export async function removeNotificationRecipient(id: number) {
  const database = await getDb();
  if (!database) return;
  return database.delete(notificationRecipients).where(eq(notificationRecipients.id, id));
}

// ─── Access Requests (for notification bell) ─────────────────────────────────
export async function getAccessRequests() {
  return getInvitationsByStatus("pending");
}

// ─── LEED BD+C ──────────────────────────────────────────────────────────────

export async function getLeedCertifications(projectId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedCertifications)
    .where(eq(leedCertifications.projectId, projectId))
    .orderBy(desc(leedCertifications.updatedAt));
}

export async function getLeedCertificationById(certificationId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(leedCertifications)
    .where(eq(leedCertifications.id, certificationId)).limit(1);
  return rows[0];
}

export async function createLeedCertification(data: typeof leedCertifications.$inferInsert) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  const inserted = await database.insert(leedCertifications).values(data);
  return Number(inserted[0].insertId);
}

export async function getLeedCredits(certificationId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedCredits)
    .where(eq(leedCredits.certificationId, certificationId))
    .orderBy(leedCredits.category, leedCredits.sourceRow);
}

export async function getLeedCreditById(creditId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(leedCredits).where(eq(leedCredits.id, creditId)).limit(1);
  return rows[0];
}

export async function createLeedCredits(rows: Array<typeof leedCredits.$inferInsert>) {
  const database = await getDb();
  if (!database || rows.length === 0) return;
  await database.insert(leedCredits).values(rows);
}

export async function updateLeedCredit(creditId: number, update: Partial<typeof leedCredits.$inferInsert>) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  await database.update(leedCredits).set(update).where(eq(leedCredits.id, creditId));
}

export async function getLeedMaterials(certificationId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedMaterials)
    .where(eq(leedMaterials.certificationId, certificationId))
    .orderBy(leedMaterials.buildingArea, leedMaterials.elementName);
}

export async function getLeedMaterialById(materialId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(leedMaterials).where(eq(leedMaterials.id, materialId)).limit(1);
  return rows[0];
}

export async function createLeedMaterial(data: typeof leedMaterials.$inferInsert, actor: LeedMaterialActor, resolveCurrent?: (certification: typeof leedCertifications.$inferSelect, credits: typeof leedCredits.$inferSelect[]) => Partial<typeof leedMaterials.$inferInsert>) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    const [certification] = await tx.select().from(leedCertifications).where(eq(leedCertifications.id, data.certificationId)).limit(1).for("update");
    if (!certification) throw new Error("Certification not found");
    const currentCredits = await tx.select().from(leedCredits).where(eq(leedCredits.certificationId, certification.id)).for("update");
    const currentData = { ...data, ...(resolveCurrent ? resolveCurrent(certification, currentCredits) : {}) };
    const inserted = await tx.insert(leedMaterials).values(currentData);
    const id = Number(inserted[0].insertId);
    const [material] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, id)).limit(1);
    await tx.insert(leedMaterialEvents).values({ materialId: id, certificationId: data.certificationId, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType: "created", snapshotJson: JSON.stringify({ after: material }) });
    return id;
  });
}

export type LeedLockedReviewSnapshot = { certification: typeof leedCertifications.$inferSelect; version: string; credits: typeof leedCredits.$inferSelect[]; documents: typeof leedMaterialDocuments.$inferSelect[] };
export async function updateLeedMaterial(
  materialId: number,
  update: Partial<typeof leedMaterials.$inferInsert> | ((current: typeof leedMaterials.$inferSelect, review?: LeedLockedReviewSnapshot) => Partial<typeof leedMaterials.$inferInsert>),
  actor: LeedMaterialActor,
  eventType: "updated" | "human_reviewed" = "updated",
  details: Record<string, unknown> = {},
) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    let version: string | undefined;
    let lockedCertification: typeof leedCertifications.$inferSelect | undefined;
    {
      const [ref] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, materialId)).limit(1);
      if (!ref) throw new Error("Material not found");
      const [certification] = await tx.select().from(leedCertifications).where(eq(leedCertifications.id, ref.certificationId)).limit(1).for("update");
      if (!certification) throw new Error("Certification not found");
      version = certification.leedSystem;
      lockedCertification = certification;
    }
    const [before] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, materialId)).limit(1).for("update");
    if (!before) throw new Error("Material not found");
    let review: LeedLockedReviewSnapshot | undefined;
    {
      const credits = await tx.select().from(leedCredits).where(eq(leedCredits.certificationId, before.certificationId)).for("update");
      const documents = await tx.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.materialId, materialId)).for("update");
      review = { certification: lockedCertification!, version: version!, credits, documents };
    }
    const patch = typeof update === "function" ? update(before, review) : update;
    // Identity and certification are immutable; only the authorized row changes.
    const { id: ignoredId, certificationId: ignoredCertification, createdBy: ignoredCreator, createdAt: ignoredCreated, ...safePatch } = patch;
    await tx.update(leedMaterials).set(safePatch).where(eq(leedMaterials.id, materialId));
    const [after] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, materialId)).limit(1);
    await tx.insert(leedMaterialEvents).values({ materialId, certificationId: before.certificationId, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType, snapshotJson: JSON.stringify({ before, after, ...details }) });
    return after;
  });
}

export async function getLeedMaterialHistory(materialId: number, certificationId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedMaterialEvents).where(and(eq(leedMaterialEvents.materialId, materialId), eq(leedMaterialEvents.certificationId, certificationId))).orderBy(desc(leedMaterialEvents.occurredAt), desc(leedMaterialEvents.id));
}

export async function getLeedMaterialDocuments(materialId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedMaterialDocuments)
    .where(eq(leedMaterialDocuments.materialId, materialId))
    .orderBy(desc(leedMaterialDocuments.uploadedAt));
}

export async function getLeedMaterialDocumentById(documentId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.id, documentId)).limit(1);
  return rows[0];
}

export async function createLeedMaterialDocument(data: typeof leedMaterialDocuments.$inferInsert, actor: LeedMaterialActor) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    const [before] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, data.materialId)).limit(1).for("update");
    if (!before) throw new Error("Material not found");
    const inserted = await tx.insert(leedMaterialDocuments).values(data);
    const id = Number(inserted[0].insertId);
    // New evidence needs a new human assessment. The existing human conclusion
    // remains visible and the prior reviewed state is retained in the event.
    await tx.update(leedMaterials).set({ technicalStatus: "under_review" }).where(eq(leedMaterials.id, data.materialId));
    const [after] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, data.materialId)).limit(1);
    const [document] = await tx.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.id, id)).limit(1);
    await tx.insert(leedMaterialEvents).values({ materialId: data.materialId, certificationId: before.certificationId, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType: "document_uploaded", snapshotJson: JSON.stringify({ before, after, document, previousDecisionInvalidated: true }) });
    return id;
  });
}

/** Each attempt is retained in events; failed/queued attempts never erase a
 * previously completed result. AI never updates the material's human decision. */
export async function recordLeedMaterialDocumentAnalysis(
  documentId: number,
  update: Partial<typeof leedMaterialDocuments.$inferInsert>,
  actor: LeedMaterialActor,
  eventType: "analysis_started" | "analysis_completed" | "analysis_failed",
  details: Record<string, unknown> = {},
) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    const [ref] = await tx.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.id, documentId)).limit(1);
    if (!ref) throw new Error("Document not found");
    // Same lock order as upload/update, to avoid deadlocks.
    const [material] = await tx.select().from(leedMaterials).where(eq(leedMaterials.id, ref.materialId)).limit(1).for("update");
    if (!material) throw new Error("Material not found");
    const [beforeDocument] = await tx.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.id, documentId)).limit(1).for("update");
    const { id: ignoredId, materialId: ignoredMaterial, fileKey: ignoredKey, uploadedBy: ignoredUploader, uploadedAt: ignoredUploadTime, ...safeUpdate } = update;
    if (eventType !== "analysis_completed") {
      delete safeUpdate.analysisJson;
      delete safeUpdate.analysedAt;
    }
    // MySQL TEXT is byte-limited. Reject the final server-enriched JSON before
    // writing, preserving old analysis and history if the transaction fails.
    if (safeUpdate.analysisJson && Buffer.byteLength(safeUpdate.analysisJson, "utf8") > 60000) throw new Error("Analysis including context exceeds 60 KB");
    await tx.update(leedMaterialDocuments).set(safeUpdate).where(eq(leedMaterialDocuments.id, documentId));
    const [afterDocument] = await tx.select().from(leedMaterialDocuments).where(eq(leedMaterialDocuments.id, documentId)).limit(1);
    await tx.insert(leedMaterialEvents).values({ materialId: material.id, certificationId: material.certificationId, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType, snapshotJson: JSON.stringify({ material, beforeDocument, afterDocument, ...details }) });
    return afterDocument;
  });
}


export async function seedLeedDeliveryChecklist(certificationId: number, templates: Array<{ id: string; stage: "design" | "construction" | "commissioning"; title: { pt: string; en: string }; evidence: { pt: string; en: string }; responsible: { pt: string; en: string } }>, actor: LeedMaterialActor) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  return database.transaction(async tx => {
    // A certification-level lock serializes all seeds, including different workers.
    const [certification] = await tx.select().from(leedCertifications).where(eq(leedCertifications.id, certificationId)).limit(1).for("update");
    if (!certification) throw new Error("Certification not found");
    const existing = await tx.select().from(leedTasks).where(eq(leedTasks.certificationId, certificationId));
    const prefixes = new Set(existing.map(task => task.title.match(/^\[LEED-CHECK:[^\]]+\]/)?.[0]).filter(Boolean));
    let created = 0;
    for (const item of templates) {
      const prefix = `[LEED-CHECK:${item.id}]`;
      if (prefixes.has(prefix)) continue;
      await tx.insert(leedTasks).values({ certificationId, lifecycleStage: item.stage, title: `${prefix} ${item.title.pt}`.slice(0, 500), description: `PT: ${item.evidence.pt}\n\nEN: ${item.evidence.en}`, cadence: "one_off", responsibleName: item.responsible.pt, createdBy: actor.id, createdByName: actor.name });
      prefixes.add(prefix); created++;
    }
    return { created, existing: existing.length };
  });
}

export async function getLeedTasks(certificationId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(leedTasks)
    .where(eq(leedTasks.certificationId, certificationId))
    .orderBy(leedTasks.lifecycleStage, leedTasks.dueAt, leedTasks.createdAt);
}

export async function getLeedTaskById(taskId: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(leedTasks).where(eq(leedTasks.id, taskId)).limit(1);
  return rows[0];
}

export async function createLeedTask(data: typeof leedTasks.$inferInsert) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  const inserted = await database.insert(leedTasks).values(data);
  return Number(inserted[0].insertId);
}

export async function updateLeedTask(taskId: number, update: Partial<typeof leedTasks.$inferInsert> | ((current: typeof leedTasks.$inferSelect) => Partial<typeof leedTasks.$inferInsert>)) {
  const database = await getDb();
  if (!database) throw new Error("DB not available");
  await database.transaction(async tx => {
    const [current] = await tx.select().from(leedTasks).where(eq(leedTasks.id, taskId)).limit(1).for("update");
    if (!current) throw new Error("Task not found");
    const patch = typeof update === "function" ? update(current) : update;
    await tx.update(leedTasks).set(patch).where(eq(leedTasks.id, taskId));
  });
}

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "./db";
import {
  projects,
  companies,
  evidenceImages,
  evidenceFiles,
  measureResponses,
  measures,
  sections,
  weeklySubmissions,
  monthlyInspectionCatalog as catalog,
  monthlyInspectionReports as reports,
  monthlyInspectionItems as items,
  monthlyInspectionEvidence as evidence,
  monthlyInspectionRevisions as revisions,
} from "../drizzle/schema";
import type {
  MonthlyInspectionReport,
  MonthlyInspectionEvidence,
} from "../drizzle/schema";
import {
  MONTHLY_SOURCE_STATUSES,
  sourceWeekInMonth,
  finalizationProblems,
  compileMonthlySnapshots,
  monthKey,
  monthlyPhotoMime,
} from "../shared/monthly-inspection";
import type {
  MonthlySnapshot,
  MonthlyCandidate,
  MonthlyCompilation,
} from "../shared/monthly-inspection";
import type { z } from "zod";
import type {
  saveMonthlyInput,
  catalogueFields,
} from "../shared/monthly-inspection";

async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível.",
    });
  return db;
}
type Database = Awaited<ReturnType<typeof database>>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Connection = Database | Transaction;
function notFound() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Registo mensal não encontrado.",
  });
}
function conflict(
  message = "A revisão mudou. Atualize o relatório antes de guardar."
) {
  return new TRPCError({ code: "CONFLICT", message });
}
export async function getMonthlyReport(reportId: number) {
  const db = await database();
  const [row] = await db.select().from(reports).where(eq(reports.id, reportId));
  if (!row) throw notFound();
  return row;
}
export async function getMonthlyCatalogue(
  projectId: number,
  connection?: Connection
) {
  const db = connection ?? (await database());
  return db
    .select()
    .from(catalog)
    .where(eq(catalog.projectId, projectId))
    .orderBy(asc(catalog.orderIndex), asc(catalog.id));
}
export async function getMonthlyItems(
  reportId: number,
  connection?: Connection
) {
  const db = connection ?? (await database());
  return db
    .select()
    .from(items)
    .where(eq(items.reportId, reportId))
    .orderBy(asc(items.orderIndexSnapshot), asc(items.id));
}
export async function getMonthlyEvidence(
  reportId: number,
  connection?: Connection
): Promise<MonthlyInspectionEvidence[]> {
  const db = connection ?? (await database());
  const rows = await db
    .select({ evidence })
    .from(evidence)
    .innerJoin(items, eq(items.id, evidence.itemId))
    .where(eq(items.reportId, reportId));
  return rows.map(row => row.evidence);
}
export async function listMonthlyReports(
  projectId: number,
  year?: number,
  finalizedOnly = false
) {
  const db = await database();
  return db
    .select()
    .from(reports)
    .where(
      and(
        eq(reports.projectId, projectId),
        year ? eq(reports.year, year) : undefined,
        finalizedOnly ? eq(reports.status, "finalized") : undefined
      )
    )
    .orderBy(asc(reports.year), asc(reports.month));
}

/** Joining all ownership edges is mandatory: evidence -> response -> weekly
 * submission + weekly measure + weekly section, all belonging to the project.
 * GC source status is provenance, NOT an RAA conformity assessment. */
export async function getMonthlyCandidates(
  report: Pick<MonthlyInspectionReport, "projectId" | "year" | "month">,
  sourceEvidenceId?: number,
  connection?: Connection,
  sourceKind: "image" | "file" = "image"
): Promise<MonthlyCandidate[]> {
  const db = connection ?? (await database());
  const allowedWeekly = await resolvedWeeklyCatalogue(report.projectId, db);
  if (!allowedWeekly.length) return [];
  const allowedIds = allowedWeekly.map(row => row.measure.id);
  async function fromSource(table: typeof evidenceImages | typeof evidenceFiles, kind: "image" | "file") {
    if (sourceEvidenceId && kind !== sourceKind) return [];
  const rows = await db
    .select({
      id: table.id,
      responseId: measureResponses.id,
      measureId: measures.id,
      submissionId: weeklySubmissions.id,
      fileKey: table.fileKey,
      url: table.url,
      filename: table.filename,
      mimeType: table.mimeType,
      weekYear: weeklySubmissions.weekYear,
      weekNumber: weeklySubmissions.weekNumber,
      sourceStatus: weeklySubmissions.status,
      measureNumber: measures.number,
      companyName: companies.name,
    })
    .from(table)
    .innerJoin(
      measureResponses,
      eq(measureResponses.id, table.responseId)
    )
    .innerJoin(
      weeklySubmissions,
      eq(weeklySubmissions.id, measureResponses.submissionId)
    )
    .innerJoin(measures, eq(measures.id, measureResponses.measureId))
    .innerJoin(sections, eq(sections.id, measures.sectionId))
    .innerJoin(companies, eq(companies.id, weeklySubmissions.companyId))
    .where(
      and(
        eq(weeklySubmissions.projectId, report.projectId),
        inArray(measures.id, allowedIds),
        eq(measures.catalogueScope, "weekly"),
        eq(sections.catalogueScope, "weekly"),
        inArray(weeklySubmissions.status, Array.from(MONTHLY_SOURCE_STATUSES)),
        isNull(weeklySubmissions.deletedAt),
        inArray(weeklySubmissions.weekYear, [
          report.year - 1,
          report.year,
          report.year + 1,
        ]),
        sourceEvidenceId ? eq(table.id, sourceEvidenceId) : undefined
      )
    )
    .orderBy(asc(weeklySubmissions.weekNumber), asc(table.id));
    return rows.flatMap(row => {
      const mimeType = monthlyPhotoMime(row.mimeType, row.filename, row.fileKey);
      return sourceWeekInMonth(
        row.weekYear,
        row.weekNumber,
        report.year,
        report.month
      ) &&
      mimeType && isMonthlyStorageKey(row.fileKey)
        ? [{ ...row, mimeType, sourceKind: kind }]
        : [];
    });
  }
  const photos = [...await fromSource(evidenceImages, "image"), ...await fromSource(evidenceFiles, "file")];
  // Keep current uploads and legacy imports without displaying the same
  // original twice when an import recorded it in both tables.
  const unique = new Map<string, MonthlyCandidate>();
  for (const photo of photos) unique.set(`${photo.responseId}:${photo.fileKey}`, photo);
  return Array.from(unique.values()).sort((a, b) => a.weekNumber - b.weekNumber || a.id - b.id);
}
export function isMonthlyStorageKey(key: string) {
  return (
    key.length <= 500 &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) &&
    !key.split("/").some(part => part === "." || part === "..")
  );
}
async function lockedReport(tx: Transaction, reportId: number) {
  const [report] = await tx
    .select()
    .from(reports)
    .where(eq(reports.id, reportId))
    .for("update");
  if (!report) throw notFound();
  return report;
}
function assertDraft(
  report: MonthlyInspectionReport,
  expectedRevision: number
) {
  if (report.revision !== expectedRevision) throw conflict();
  if (report.status !== "draft")
    throw conflict(
      "Relatório finalizado: reabra para editar uma nova revisão."
    );
}
async function touch(tx: Transaction, reportId: number, actorId: number) {
  await tx
    .update(reports)
    .set({ updatedBy: actorId, updatedAt: Date.now() })
    .where(eq(reports.id, reportId));
}
async function addMissingItems(
  tx: Transaction,
  report: MonthlyInspectionReport,
  actorId: number
) {
  const existing = new Set(
    (await getMonthlyItems(report.id, tx)).map(item => item.catalogId)
  );
  const missing = (await getMonthlyCatalogue(report.projectId, tx)).filter(
    row => row.active && !existing.has(row.id)
  );
  if (missing.length)
    await tx
      .insert(items)
      .values(
        missing.map(row => ({
          reportId: report.id,
          catalogId: row.id,
          numberSnapshot: row.number,
          descriptionSnapshot: row.description,
          sectionNameSnapshot: row.sectionName,
          orderIndexSnapshot: row.orderIndex,
          status: "pendente" as const,
          updatedBy: actorId,
          updatedAt: Date.now(),
        }))
      );
  return missing.length;
}
export async function createMonthlyReport(
  input: { projectId: number; year: number; month: number },
  actorId: number
) {
  const db = await database();
  return db.transaction(async tx => {
    await tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .for("update");
    const [existing] = await tx
      .select()
      .from(reports)
      .where(
        and(
          eq(reports.projectId, input.projectId),
          eq(reports.year, input.year),
          eq(reports.month, input.month)
        )
      )
      .for("update");
    if (existing) return existing;
    await importMonthlyWeeklyCatalogueInTransaction(
      tx,
      input.projectId,
      actorId,
      true
    );
    const active = (await getMonthlyCatalogue(input.projectId, tx)).filter(
      row => row.active
    );
    if (!active.length)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "Configure primeiro o catálogo PAAO independente deste projeto.",
      });
    const now = Date.now();
    const result = await tx.insert(reports).values({
      ...input,
      ownerId: actorId,
      createdBy: actorId,
      updatedBy: actorId,
      createdAt: now,
      updatedAt: now,
    });
    const [report] = await tx
      .select()
      .from(reports)
      .where(eq(reports.id, Number(result[0].insertId)));
    if (!report)
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Não foi possível recuperar o relatório mensal criado.",
      });
    await addMissingItems(tx, report, actorId);
    return report;
  });
}
export async function syncMonthlyCatalogue(
  reportId: number,
  expectedRevision: number,
  actorId: number
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, reportId);
    assertDraft(report, expectedRevision);
    const added = await addMissingItems(tx, report, actorId);
    await touch(tx, reportId, actorId);
    return { added };
  });
}
export async function saveMonthlyReport(
  input: z.infer<typeof saveMonthlyInput>,
  actorId: number
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, input.reportId);
    assertDraft(report, input.expectedRevision);
    const scoped = new Set(
      (await getMonthlyItems(report.id, tx)).map(item => item.id)
    );
    if (
      input.items.some(item => !scoped.has(item.itemId)) ||
      new Set(input.items.map(item => item.itemId)).size !== input.items.length
    )
      throw notFound();
    for (const item of input.items)
      await tx
        .update(items)
        .set({
          status: item.status,
          comment: item.comment,
          updatedBy: actorId,
          updatedAt: Date.now(),
        })
        .where(and(eq(items.id, item.itemId), eq(items.reportId, report.id)));
    await tx
      .update(reports)
      .set({
        ...(input.conclusion !== undefined
          ? { conclusion: input.conclusion }
          : {}),
        ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
        ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
        updatedBy: actorId,
        updatedAt: Date.now(),
      })
      .where(eq(reports.id, report.id));
    return { success: true, revision: report.revision };
  });
}
export async function finalizeMonthlyReport(
  reportId: number,
  expectedRevision: number,
  actorId: number
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, reportId);
    assertDraft(report, expectedRevision);
    const reportItems = await getMonthlyItems(reportId, tx);
    const problems = finalizationProblems(reportItems);
    if (problems.length)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: problems.slice(0, 10).join("\n"),
      });
    const finalized = {
      ...report,
      status: "finalized" as const,
      finalizedBy: actorId,
      finalizedAt: Date.now(),
      updatedBy: actorId,
      updatedAt: Date.now(),
    };
    const snapshot: MonthlySnapshot = {
      formatVersion: 1,
      report: finalized,
      items: reportItems,
      evidence: await getMonthlyEvidence(reportId, tx),
    };
    const snapshotJson = JSON.stringify(snapshot);
    if (Buffer.byteLength(snapshotJson) > 12 * 1024 * 1024)
      throw new TRPCError({
        code: "PAYLOAD_TOO_LARGE",
        message: "Relatório excede o limite de snapshot.",
      });
    await tx
      .insert(revisions)
      .values({
        reportId,
        revision: report.revision,
        finalizedBy: actorId,
        finalizedAt: finalized.finalizedAt,
        snapshotJson,
      });
    await tx
      .update(reports)
      .set({
        status: "finalized",
        finalizedBy: actorId,
        finalizedAt: finalized.finalizedAt,
        updatedBy: actorId,
        updatedAt: finalized.updatedAt,
      })
      .where(eq(reports.id, reportId));
    return finalized;
  });
}
export async function reopenMonthlyReport(
  reportId: number,
  expectedRevision: number,
  actorId: number
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, reportId);
    if (report.revision !== expectedRevision || report.status !== "finalized")
      throw conflict();
    await tx
      .update(reports)
      .set({
        status: "draft",
        revision: report.revision + 1,
        finalizedBy: null,
        finalizedAt: null,
        updatedBy: actorId,
        updatedAt: Date.now(),
      })
      .where(eq(reports.id, reportId));
    return { success: true, revision: report.revision + 1 };
  });
}
export async function insertMonthlyEvidence(
  reportId: number,
  expectedRevision: number,
  itemId: number,
  actorId: number,
  ownPhoto?: {
    fileKey: string;
    url: string;
    filename: string;
    mimeType: string;
    fileSize: number;
    caption: string;
  },
  sourceEvidenceId?: number,
  caption = "",
  sourceKind: "image" | "file" = "image"
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, reportId);
    assertDraft(report, expectedRevision);
    const [item] = await tx
      .select()
      .from(items)
      .where(and(eq(items.id, itemId), eq(items.reportId, reportId)));
    if (!item) throw notFound();
    const all = await getMonthlyEvidence(reportId, tx);
    if (all.length >= 500 || all.filter(e => e.itemId === itemId).length >= 30)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Limite: 30 fotos por medida e 500 por relatório.",
      });
    let values: typeof evidence.$inferInsert;
    if (sourceEvidenceId) {
      const [source] = await getMonthlyCandidates(report, sourceEvidenceId, tx, sourceKind);
      if (!source) throw notFound();
      if (
        all.some(e => e.itemId === itemId &&
          (e.fileKey === source.fileKey || (sourceKind === "file" ? e.sourceFileId === source.id : e.sourceEvidenceId === source.id)))
      )
        throw conflict("Fotografia já selecionada nesta medida.");
      values = {
        itemId,
        fileKey: source.fileKey,
        url: `/api/storage/object/${source.fileKey}`,
        filename: source.filename ?? `GC-${source.id}`,
        mimeType: source.mimeType!,
        caption,
        sourceEvidenceId: sourceKind === "image" ? source.id : null,
        sourceFileId: sourceKind === "file" ? source.id : null,
        sourceSubmissionId: source.submissionId,
        sourceResponseId: source.responseId,
        sourceMeasureId: source.measureId,
        sourceStatus: source.sourceStatus,
        sourceWeekYear: source.weekYear,
        sourceWeekNumber: source.weekNumber,
        createdBy: actorId,
        createdAt: Date.now(),
      };
    } else {
      if (
        !ownPhoto ||
        !ownPhoto.fileKey.startsWith(
          `monthly-inspection/${report.projectId}/`
        ) ||
        !isMonthlyStorageKey(ownPhoto.fileKey)
      )
        throw notFound();
      values = {
        ...ownPhoto,
        itemId,
        createdBy: actorId,
        createdAt: Date.now(),
      };
    }
    const result = await tx.insert(evidence).values(values);
    await touch(tx, reportId, actorId);
    return { id: Number(result[0].insertId) };
  });
}
export async function editMonthlyEvidence(
  reportId: number,
  expectedRevision: number,
  evidenceId: number,
  actorId: number,
  caption?: string
) {
  const db = await database();
  return db.transaction(async tx => {
    const report = await lockedReport(tx, reportId);
    assertDraft(report, expectedRevision);
    const scoped = await getMonthlyEvidence(reportId, tx);
    if (!scoped.some(photo => photo.id === evidenceId)) throw notFound();
    if (caption === undefined)
      await tx.delete(evidence).where(eq(evidence.id, evidenceId));
    else
      await tx
        .update(evidence)
        .set({ caption })
        .where(eq(evidence.id, evidenceId));
    await touch(tx, reportId, actorId);
    return { success: true };
  });
}
/** Canonical helper matches weekly measures.list. Empty project catalogues may
 * use shared legacy rows only (both measure and section projectId NULL). */
async function resolvedWeeklyCatalogue(
  projectId: number,
  connection?: Connection
) {
  const db = connection ?? (await database());
  const projectMeasures = await db
    .select()
    .from(measures)
    .where(
      and(
        eq(measures.projectId, projectId),
        eq(measures.catalogueScope, "weekly")
      )
    )
    .orderBy(asc(measures.sectionId), asc(measures.orderIndex));
  const allSections = await db
    .select()
    .from(sections)
    .orderBy(asc(sections.orderIndex));
  const source = projectMeasures.length
    ? projectMeasures
    : await db
        .select()
        .from(measures)
        .where(
          and(eq(measures.catalogueScope, "weekly"), isNull(measures.projectId))
        )
        .orderBy(asc(measures.orderIndex));
  return source
    .map(measure => ({
      measure,
      section: allSections.find(
        section =>
          section.id === measure.sectionId &&
          section.catalogueScope === "weekly" &&
          (projectMeasures.length
            ? section.projectId === projectId
            : section.projectId === null)
      ),
    }))
    .filter(
      (
        row
      ): row is {
        measure: typeof measures.$inferSelect;
        section: typeof sections.$inferSelect;
      } => Boolean(row.section)
    )
    .sort(
      (a, b) =>
        a.section.orderIndex - b.section.orderIndex ||
        a.measure.orderIndex - b.measure.orderIndex
    );
}
async function assertWeeklyMapping(
  tx: Transaction,
  projectId: number,
  linkedId?: number | null
) {
  if (
    linkedId &&
    !(await resolvedWeeklyCatalogue(projectId, tx)).some(
      row => row.measure.id === linkedId
    )
  )
    throw notFound();
}
export async function saveMonthlyCatalogue(
  projectId: number,
  value: z.infer<typeof catalogueFields>,
  actorId: number,
  catalogId?: number
) {
  const db = await database();
  return db.transaction(async tx => {
    await assertWeeklyMapping(tx, projectId, value.linkedWeeklyMeasureId);
    if (catalogId) {
      const [row] = await tx
        .select()
        .from(catalog)
        .where(and(eq(catalog.id, catalogId), eq(catalog.projectId, projectId)))
        .for("update");
      if (!row) throw notFound();
      await tx
        .update(catalog)
        .set({ ...value, updatedBy: actorId, updatedAt: Date.now() })
        .where(eq(catalog.id, catalogId));
      return { id: catalogId };
    }
    const result = await tx
      .insert(catalog)
      .values({
        ...value,
        projectId,
        createdBy: actorId,
        updatedBy: actorId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    return { id: Number(result[0].insertId) };
  });
}
/** Caller holds the project lock; bootstrap shares the caller's transaction. */
async function importMonthlyWeeklyCatalogueInTransaction(
  tx: Transaction,
  projectId: number,
  actorId: number,
  onlyIfEmpty = false
) {
  const catalogue = await getMonthlyCatalogue(projectId, tx);
  if (onlyIfEmpty && catalogue.length)
    return { imported: 0, skipped: catalogue.length };
  const weekly = await resolvedWeeklyCatalogue(projectId, tx);
  if (!weekly.length)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Catálogo semanal GC indisponível neste projeto.",
    });
  const existing = new Set(catalogue.map(row => row.linkedWeeklyMeasureId));
  const missing = weekly.filter(row => !existing.has(row.measure.id));
  if (missing.length)
    await tx.insert(catalog).values(
      missing.map(({ measure, section }, order) => ({
        projectId,
        number: measure.number,
        description: measure.description,
        sectionName: section.name,
        linkedWeeklyMeasureId: measure.id,
        orderIndex: order + catalogue.length,
        createdBy: actorId,
        updatedBy: actorId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }))
    );
  return { imported: missing.length, skipped: weekly.length - missing.length };
}
export async function importMonthlyWeeklyCatalogue(
  projectId: number,
  actorId: number,
  onlyIfEmpty = false
) {
  const db = await database();
  return db.transaction(async tx => {
    await tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .for("update");
    return importMonthlyWeeklyCatalogueInTransaction(
      tx,
      projectId,
      actorId,
      onlyIfEmpty
    );
  });
}
export async function ensureMonthlyWeeklyCatalogue(
  projectId: number,
  actorId: number
) {
  return importMonthlyWeeklyCatalogue(projectId, actorId, true);
}
export async function getMonthlySnapshot(
  reportId: number,
  revision: number,
  connection?: Connection
): Promise<MonthlySnapshot> {
  const db = connection ?? (await database());
  const [row] = await db
    .select()
    .from(revisions)
    .where(
      and(eq(revisions.reportId, reportId), eq(revisions.revision, revision))
    );
  if (!row)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Snapshot finalizado inexistente; nenhuma ficha antiga será convertida automaticamente.",
    });
  const snapshot = JSON.parse(row.snapshotJson) as MonthlySnapshot;
  if (
    snapshot.formatVersion !== 1 ||
    snapshot.report.id !== reportId ||
    snapshot.report.revision !== revision ||
    snapshot.report.status !== "finalized"
  )
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Snapshot mensal inválido.",
    });
  return snapshot;
}
export async function listMonthlyRevisions(reportId: number) {
  const db = await database();
  return db
    .select({
      revision: revisions.revision,
      finalizedBy: revisions.finalizedBy,
      finalizedAt: revisions.finalizedAt,
    })
    .from(revisions)
    .where(eq(revisions.reportId, reportId))
    .orderBy(asc(revisions.revision));
}
export async function compileMonthlyReports(
  project: MonthlyCompilation["project"],
  input: { startMonth: string; endMonth: string; reportIds?: number[] }
) {
  const db = await database();
  return db.transaction(async tx => {
    const all = await tx
      .select()
      .from(reports)
      .where(eq(reports.projectId, project.id));
    if (
      input.reportIds?.some(
        id =>
          !all.some(
            r =>
              r.id === id &&
              monthKey(r.year, r.month) >= input.startMonth &&
              monthKey(r.year, r.month) <= input.endMonth
          )
      )
    )
      throw notFound();
    const selected = all.filter(
      r =>
        r.status === "finalized" &&
        monthKey(r.year, r.month) >= input.startMonth &&
        monthKey(r.year, r.month) <= input.endMonth &&
        (!input.reportIds || input.reportIds.includes(r.id))
    );
    const snapshots: MonthlySnapshot[] = [];
    for (const report of selected)
      snapshots.push(await getMonthlySnapshot(report.id, report.revision, tx));
    return compileMonthlySnapshots(
      project,
      { startMonth: input.startMonth, endMonth: input.endMonth },
      snapshots
    );
  });
}

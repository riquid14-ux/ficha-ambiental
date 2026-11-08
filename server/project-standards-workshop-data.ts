import { TRPCError } from "@trpc/server";
import { eq, and, desc } from "drizzle-orm";
import {
  projects,
  projectStandardsMatrices,
  auditLog,
} from "../drizzle/schema";
import { getDb } from "./db";
import { defaultMatrixConfig } from "../shared/project-standards-matrix";
import {
  WORKSHOP_KEY,
  WORKSHOP_SEED,
  workshopDataSchema,
  workshopRowsSchema,
  workshopOrigin,
  type WorkshopData,
  type WorkshopRow,
} from "../shared/project-standards-workshop";

export function readWorkshop(configJson?: string): WorkshopData {
  if (!configJson) return { version: 1, rows: [], origin: null, draft: null };
  try {
    const value = JSON.parse(configJson)[WORKSHOP_KEY];
    if (!value) return { version: 1, rows: [], origin: null, draft: null };
    const parsed = workshopDataSchema.parse(value);
    if (parsed.rows.length) workshopRowsSchema.parse(parsed.rows);
    return parsed;
  } catch {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        "Workshop guardado inválido; contacte Admin / Invalid saved workshop; contact Admin",
    });
  }
}
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable",
    });
  return db;
}
export async function loadWorkshop(projectId: number) {
  const db = await database();
  const [project] = await db
    .select({ code: projects.code })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw new TRPCError({ code: "NOT_FOUND" });
  const [saved] = await db
    .select()
    .from(projectStandardsMatrices)
    .where(eq(projectStandardsMatrices.projectId, projectId));
  const data = readWorkshop(saved?.configJson);
  return {
    ...data,
    rows: data.rows.length ? data.rows : structuredClone(WORKSHOP_SEED),
    origin: data.origin || workshopOrigin(project.code),
    projectCode: project.code,
    revision: saved?.revision ?? 0,
    persisted: data.rows.length > 0,
    updatedAt: saved?.updatedAt ?? null,
  };
}
type AuditEvent = { action: string; before: unknown; after: unknown };
export async function changeWorkshop(
  projectId: number,
  expectedRevision: number,
  actorId: number,
  change: (
    data: WorkshopData,
    projectCode: string
  ) => { data: WorkshopData; events: AuditEvent[] }
) {
  const db = await database();
  return db.transaction(async tx => {
    // Lock the project first: protects initial insert and serialises both matrix variants.
    const [project] = await tx
      .select({ id: projects.id, code: projects.code })
      .from(projects)
      .where(eq(projects.id, projectId))
      .for("update");
    if (!project) throw new TRPCError({ code: "NOT_FOUND" });
    const [saved] = await tx
      .select()
      .from(projectStandardsMatrices)
      .where(eq(projectStandardsMatrices.projectId, projectId))
      .for("update");
    if ((saved?.revision ?? 0) !== expectedRevision)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "A matriz mudou. Atualize e reveja / Matrix changed. Refresh and review",
      });
    const result = change(readWorkshop(saved?.configJson), project.code);
    workshopDataSchema.parse(result.data);
    const rawConfig = saved
      ? JSON.parse(saved.configJson)
      : defaultMatrixConfig(project.code);
    const configJson = JSON.stringify({
      ...rawConfig,
      [WORKSHOP_KEY]: result.data,
    });
    if (Buffer.byteLength(configJson) > 2 * 1024 * 1024)
      throw new TRPCError({
        code: "PAYLOAD_TOO_LARGE",
        message: "Workshop excede 2 MB / Workshop exceeds 2 MB",
      });
    const values = {
      configJson,
      revision: expectedRevision + 1,
      updatedBy: actorId,
      updatedAt: Date.now(),
    };
    if (saved)
      await tx
        .update(projectStandardsMatrices)
        .set(values)
        .where(eq(projectStandardsMatrices.projectId, projectId));
    else
      await tx
        .insert(projectStandardsMatrices)
        .values({ projectId, ...values, cellsJson: "{}" });
    for (const event of result.events)
      await tx
        .insert(auditLog)
        .values({
          userId: actorId,
          action: event.action,
          entity: "project_standards_workshop",
          entityId: projectId,
          oldValue: JSON.stringify(event.before),
          newValue: JSON.stringify(event.after),
        });
    return { revision: values.revision };
  });
}
export function rowAudit(
  before: WorkshopRow | null,
  after: WorkshopRow | null,
  revision: number
): AuditEvent {
  return {
    action: "workshop_attribute_updated",
    before: {
      attributeId: before?.id ?? after?.id,
      gapStatus: before?.gapStatus ?? null,
      row: before,
      revision,
    },
    after: {
      attributeId: after?.id ?? before?.id,
      gapStatus: after?.gapStatus ?? null,
      row: after,
      revision: revision + 1,
    },
  };
}
export async function workshopHistory(projectId: number) {
  const db = await database();
  const entries = await db
    .select()
    .from(auditLog)
    .where(
      and(
        eq(auditLog.entity, "project_standards_workshop"),
        eq(auditLog.entityId, projectId)
      )
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(200);
  return entries.map(entry => ({
    id: entry.id,
    userId: entry.userId,
    action: entry.action,
    createdAt: entry.createdAt,
    oldValue: entry.oldValue,
    newValue: entry.newValue,
  }));
}

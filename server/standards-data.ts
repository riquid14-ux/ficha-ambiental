import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import {
  projects,
  standardsAssessments,
  standardsEvidence,
} from "../drizzle/schema";
import { getDb, insertAuditLog } from "./db";
import {
  validateAssessment,
  requirementIsVerified,
} from "../shared/standards-progress";
import { getStandard } from "../shared/standards-catalog";
import type {
  AssessmentInput,
  StandardAssessment,
  StandardEvidence,
  StandardRequirement,
} from "../shared/standards-types";

export type EvidenceInput = Omit<
  StandardEvidence,
  "id" | "createdBy" | "updatedAt"
> & { id?: number };
type Actor = {
  id: number;
  name?: string | null;
  email?: string | null;
  fullName?: string | null;
};
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable.",
    });
  return db;
}
function actorName(actor: Actor) {
  return actor.fullName || actor.name || actor.email || null;
}
function metadata(
  row: StandardAssessment | StandardEvidence | null
): string | null {
  if (!row) return null;
  // Fixed metadata fields only; never document text, PDF bytes or model prompts.
  if ("standardId" in row) {
    const {
      id,
      projectId,
      standardId,
      requirementId,
      status,
      checkedEvidenceJson,
      evidenceIdsJson,
      notes,
      gap,
      responsible,
      dueAt,
      justification,
      reviewedBy,
      reviewedAt,
    } = row;
    return JSON.stringify({
      id,
      projectId,
      standardId,
      requirementId,
      status,
      checkedEvidenceJson,
      evidenceIdsJson,
      notes,
      gap,
      responsible,
      dueAt,
      justification,
      reviewedBy,
      reviewedAt,
    });
  }
  const {
    id,
    projectId,
    title,
    familyKey,
    sourceUrl,
    sourceSystem,
    version,
    owner,
    validUntil,
    createdBy,
  } = row;
  return JSON.stringify({
    id,
    projectId,
    title,
    familyKey,
    sourceUrl,
    sourceSystem,
    version,
    owner,
    validUntil,
    createdBy,
  });
}
function linkedIds(value: string | null): number[] | null {
  try {
    const ids: unknown = JSON.parse(value || "[]");
    return Array.isArray(ids) && ids.every(id => Number.isInteger(id) && id > 0)
      ? ids
      : null;
  } catch {
    return null;
  }
}

/** Authorization is performed by the router before calling any persistence helper. */
export async function loadStandardsWorkspace(projectIds: number[]) {
  if (!projectIds.length)
    return { projects: [], assessments: [], evidence: [] };
  const db = await database();
  const [projectRows, assessmentRows, evidenceRows] = await Promise.all([
    db
      .select({ id: projects.id, code: projects.code, name: projects.name })
      .from(projects)
      .where(inArray(projects.id, projectIds)),
    db
      .select()
      .from(standardsAssessments)
      .where(inArray(standardsAssessments.projectId, projectIds)),
    db
      .select()
      .from(standardsEvidence)
      .where(inArray(standardsEvidence.projectId, projectIds)),
  ]);
  const allowed = new Set(projectIds);
  const evidence = evidenceRows.filter(row => allowed.has(row.projectId));
  // Expiry is evaluated at read time, without writing during a read-only aggregate.
  const assessments = assessmentRows
    .filter(row => allowed.has(row.projectId))
    .map(row => {
      const requirement = getStandard(row.standardId)?.requirements.find(
        req => req.id === row.requirementId
      );
      if (
        row.status === "verified" &&
        (!requirement || !requirementIsVerified(requirement, row, evidence))
      ) {
        return {
          ...row,
          status: "under_review" as const,
          reviewedBy: null,
          reviewedAt: null,
        };
      }
      return row;
    });
  return {
    projects: projectRows.filter(row => allowed.has(row.id)),
    assessments,
    evidence,
  };
}

export async function persistStandardsAssessment(
  actor: Actor,
  requirement: StandardRequirement,
  input: AssessmentInput
): Promise<void> {
  const db = await database();
  await db.transaction(async tx => {
    // A common parent-row lock prevents concurrent approval/evidence-edit races,
    // including the first assessment insert where no assessment row exists yet.
    const locked = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .for("update");
    if (!locked.length)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Projeto não encontrado / Project not found.",
      });
    const evidence = await tx
      .select()
      .from(standardsEvidence)
      .where(eq(standardsEvidence.projectId, input.projectId));
    const invalid = validateAssessment(requirement, input, evidence);
    if (invalid) throw new TRPCError({ code: "BAD_REQUEST", message: invalid });
    const key = and(
      eq(standardsAssessments.projectId, input.projectId),
      eq(standardsAssessments.standardId, input.standardId),
      eq(standardsAssessments.requirementId, input.requirementId)
    );
    const [previous] = await tx
      .select()
      .from(standardsAssessments)
      .where(key)
      .limit(1);
    const { checkedEvidence, evidenceIds, ...fields } = input;
    const next = {
      ...fields,
      checkedEvidenceJson: JSON.stringify(checkedEvidence),
      evidenceIdsJson: JSON.stringify(evidenceIds),
      reviewedBy: input.status === "verified" ? actor.id : null,
      reviewedAt: input.status === "verified" ? Date.now() : null,
      updatedAt: new Date(),
    };
    await tx
      .insert(standardsAssessments)
      .values(next)
      .onDuplicateKeyUpdate({ set: next });
    const [saved] = await tx
      .select()
      .from(standardsAssessments)
      .where(key)
      .limit(1);
    if (!saved) throw new Error("Assessment write could not be confirmed");
    // The app audit helper uses its own connection. Await it before commit: an
    // audit failure aborts the business write instead of returning false success.
    await insertAuditLog(
      actor.id,
      actorName(actor),
      "standards_assessment_saved",
      "standards_assessments",
      saved.id,
      metadata(previous || null),
      metadata(saved)
    );
  });
}

export async function persistStandardsEvidence(
  actor: Actor,
  input: EvidenceInput
): Promise<number> {
  const db = await database();
  return db.transaction(async tx => {
    const locked = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .for("update");
    if (!locked.length)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Projeto não encontrado / Project not found.",
      });
    const { id, ...fields } = input;
    const key = id
      ? and(
          eq(standardsEvidence.projectId, input.projectId),
          eq(standardsEvidence.id, id)
        )
      : undefined;
    const previous = key
      ? (await tx.select().from(standardsEvidence).where(key).limit(1))[0]
      : undefined;
    if (id && !previous)
      throw new TRPCError({
        code: "NOT_FOUND",
        message:
          "Referência não encontrada neste projeto / Reference not found in this project.",
      });
    let savedId = id;
    if (key && id) {
      await tx
        .update(standardsEvidence)
        .set({ ...fields, updatedAt: new Date() })
        .where(key);
    } else {
      const inserted = await tx
        .insert(standardsEvidence)
        .values({ ...fields, createdBy: actor.id })
        .$returningId();
      savedId = inserted[0]?.id;
    }
    if (!savedId) throw new Error("Evidence write could not be confirmed");
    const [saved] = await tx
      .select()
      .from(standardsEvidence)
      .where(
        and(
          eq(standardsEvidence.projectId, input.projectId),
          eq(standardsEvidence.id, savedId)
        )
      )
      .limit(1);
    if (!saved) throw new Error("Evidence write could not be confirmed");
    await insertAuditLog(
      actor.id,
      actorName(actor),
      previous ? "standards_evidence_updated" : "standards_evidence_created",
      "standards_evidence",
      savedId,
      metadata(previous || null),
      metadata(saved)
    );
    if (previous) {
      const verified = await tx
        .select()
        .from(standardsAssessments)
        .where(
          and(
            eq(standardsAssessments.projectId, input.projectId),
            eq(standardsAssessments.status, "verified")
          )
        );
      for (const assessment of verified) {
        const ids = linkedIds(assessment.evidenceIdsJson);
        // Corrupt reference metadata is unsafe and must also lose approval.
        if (ids && !ids.includes(savedId)) continue;
        const next = {
          ...assessment,
          status: "under_review" as const,
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: new Date(),
        };
        await tx
          .update(standardsAssessments)
          .set({
            status: next.status,
            reviewedBy: null,
            reviewedAt: null,
            updatedAt: next.updatedAt,
          })
          .where(
            and(
              eq(standardsAssessments.projectId, input.projectId),
              eq(standardsAssessments.id, assessment.id)
            )
          );
        await insertAuditLog(
          actor.id,
          actorName(actor),
          "standards_assessment_evidence_invalidated",
          "standards_assessments",
          assessment.id,
          metadata(assessment),
          metadata(next)
        );
      }
    }
    return savedId;
  });
}

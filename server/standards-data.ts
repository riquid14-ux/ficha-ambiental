import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import {
  standardsAssessments,
  standardsEvidence,
  standardsScopes,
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

const CORPORATE_SCOPE = "corporate";
export type EvidenceInput = Omit<
  StandardEvidence,
  "id" | "createdBy" | "updatedAt" | "scopeKey"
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
function isCorporate(row: { projectId: number | null; scopeKey?: string }) {
  return row.projectId === null && row.scopeKey === CORPORATE_SCOPE;
}
function corporateWhere(
  table: typeof standardsAssessments | typeof standardsEvidence
) {
  return and(eq(table.scopeKey, CORPORATE_SCOPE), isNull(table.projectId));
}
function assertCorporateInput(input: { projectId: number | null }) {
  if (
    input.projectId !== null ||
    Object.prototype.hasOwnProperty.call(input, "scopeKey")
  )
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "As avaliações ISO exigem âmbito corporativo sem projeto ou substituição de âmbito / ISO assessments require corporate scope without a project or scope override.",
    });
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
      scopeKey,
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
      scopeKey,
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
    scopeKey,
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
    scopeKey,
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

/** Authorization is performed by the router; legacy project rows stay isolated. */
export async function loadStandardsWorkspace() {
  const db = await database();
  const [assessmentRows, evidenceRows] = await Promise.all([
    db
      .select()
      .from(standardsAssessments)
      .where(corporateWhere(standardsAssessments)),
    db
      .select()
      .from(standardsEvidence)
      .where(corporateWhere(standardsEvidence)),
  ]);
  // Defence in depth against a future query accidentally losing either predicate.
  const evidence = evidenceRows.filter(isCorporate);
  // Expiry is evaluated at read time, without writing during a read-only workspace.
  const assessments = assessmentRows.filter(isCorporate).map(row => {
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
  return { projects: [], assessments, evidence };
}

export async function persistStandardsAssessment(
  actor: Actor,
  requirement: StandardRequirement,
  input: AssessmentInput
): Promise<void> {
  assertCorporateInput(input);
  const db = await database();
  await db.transaction(async tx => {
    // The shared corporate parent lock serializes approval and evidence edits,
    // including a first assessment insert where no assessment row exists yet.
    const locked = await tx
      .select({ scopeKey: standardsScopes.scopeKey })
      .from(standardsScopes)
      .where(eq(standardsScopes.scopeKey, CORPORATE_SCOPE))
      .for("update");
    if (!locked.some(row => row.scopeKey === CORPORATE_SCOPE))
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message:
          "Âmbito ISO corporativo indisponível / Corporate ISO scope unavailable.",
      });
    const evidence = (
      await tx
        .select()
        .from(standardsEvidence)
        .where(corporateWhere(standardsEvidence))
    ).filter(isCorporate);
    const invalid = validateAssessment(requirement, input, evidence);
    if (invalid) throw new TRPCError({ code: "BAD_REQUEST", message: invalid });
    const key = and(
      corporateWhere(standardsAssessments),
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
      projectId: null,
      scopeKey: CORPORATE_SCOPE,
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
    if (!saved || !isCorporate(saved))
      throw new Error("Assessment write could not be confirmed");
    // Audit failure aborts the business write instead of returning false success.
    await insertAuditLog(
      actor.id,
      actorName(actor),
      "standards_assessment_saved",
      "standards_assessments",
      saved.id,
      metadata(previous && isCorporate(previous) ? previous : null),
      metadata(saved)
    );
  });
}

export async function persistStandardsEvidence(
  actor: Actor,
  input: EvidenceInput
): Promise<number> {
  assertCorporateInput(input);
  const db = await database();
  return db.transaction(async tx => {
    const locked = await tx
      .select({ scopeKey: standardsScopes.scopeKey })
      .from(standardsScopes)
      .where(eq(standardsScopes.scopeKey, CORPORATE_SCOPE))
      .for("update");
    if (!locked.some(row => row.scopeKey === CORPORATE_SCOPE))
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message:
          "Âmbito ISO corporativo indisponível / Corporate ISO scope unavailable.",
      });
    const { id, ...inputFields } = input;
    const fields = {
      ...inputFields,
      projectId: null,
      scopeKey: CORPORATE_SCOPE,
    };
    const key = id
      ? and(corporateWhere(standardsEvidence), eq(standardsEvidence.id, id))
      : undefined;
    const previous = key
      ? (await tx.select().from(standardsEvidence).where(key).limit(1))[0]
      : undefined;
    if (id && (!previous || !isCorporate(previous)))
      throw new TRPCError({
        code: "NOT_FOUND",
        message:
          "Referência não encontrada no âmbito corporativo / Reference not found in corporate scope.",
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
          corporateWhere(standardsEvidence),
          eq(standardsEvidence.id, savedId)
        )
      )
      .limit(1);
    if (!saved || !isCorporate(saved))
      throw new Error("Evidence write could not be confirmed");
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
      const verified = (
        await tx
          .select()
          .from(standardsAssessments)
          .where(
            and(
              corporateWhere(standardsAssessments),
              eq(standardsAssessments.status, "verified")
            )
          )
      ).filter(isCorporate);
      for (const assessment of verified) {
        const ids = linkedIds(assessment.evidenceIdsJson);
        // Corrupt reference metadata is unsafe and must also lose approval.
        if (ids && !ids.includes(savedId)) continue;
        const next = {
          ...assessment,
          projectId: null,
          scopeKey: CORPORATE_SCOPE,
          status: "under_review" as const,
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: new Date(),
        };
        await tx
          .update(standardsAssessments)
          .set({
            projectId: null,
            scopeKey: CORPORATE_SCOPE,
            status: next.status,
            reviewedBy: null,
            reviewedAt: null,
            updatedAt: next.updatedAt,
          })
          .where(
            and(
              corporateWhere(standardsAssessments),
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

import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { auditLog, evidenceFiles, measureResponses, weeklySubmissions } from "../drizzle/schema";
import { getDb } from "./db";
import { assertWeeklyEvidenceEditable } from "./evidence-policy";

export type WeeklyEvidenceInsertion = {
  submissionId: number;
  measureId: number;
  expectedProjectId: number | null;
  expectedCompanyId: number;
  actor: { id: number; name: string; role: string };
  reason?: string;
  file: { fileKey: string; url: string; filename: string; mimeType: string; fileSize: number };
};

/**
 * Locks the submission after storage upload. A submitted/reviewed row can never
 * be associated on the strength of the stale initial authorization alone.
 * Uses the current schema only; no pending soft-delete column is queried.
 */
export async function insertWeeklyEvidenceFileSafely(input: WeeklyEvidenceInsertion) {
  const database = await getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível guardar a evidência com auditoria." });
  return database.transaction(async tx => {
    const [submission] = await tx.select().from(weeklySubmissions)
      .where(eq(weeklySubmissions.id, input.submissionId)).limit(1).for("update");
    if (!submission) throw new TRPCError({ code: "NOT_FOUND" });
    if (submission.projectId !== input.expectedProjectId || submission.companyId !== input.expectedCompanyId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "O âmbito da ficha mudou. Recarregue a página." });
    }
    assertWeeklyEvidenceEditable(input.actor.role, submission.status, input.reason);

    const [existing] = await tx.select().from(measureResponses).where(and(
      eq(measureResponses.submissionId, input.submissionId),
      eq(measureResponses.measureId, input.measureId),
    )).limit(1);
    let responseId = existing?.id;
    if (!responseId) {
      const inserted = await tx.insert(measureResponses).values({
        submissionId: input.submissionId,
        measureId: input.measureId,
        status: null,
        observations: null,
      });
      responseId = inserted[0].insertId;
    }
    // Existing C/NC/status/observations are never updated by an attachment.
    const result = await tx.insert(evidenceFiles).values({ responseId, ...input.file });
    const id = result[0].insertId;
    await tx.insert(auditLog).values({
      userId: input.actor.id,
      userName: input.actor.name,
      action: "evidence_file_added",
      entity: "evidence_files",
      entityId: id,
      oldValue: null,
      newValue: JSON.stringify({
        submissionId: input.submissionId,
        responseId,
        measureId: input.measureId,
        projectId: submission.projectId,
        companyId: submission.companyId,
        fileKey: input.file.fileKey,
        status: submission.status,
        reason: input.reason?.trim() || null,
      }),
    });
    return { id, responseId };
  });
}

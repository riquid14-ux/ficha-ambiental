import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { auditLog, leedCredits, leedMaterials, leedMaterialDocuments, leedMaterialEvents, type LeedMaterial, type LeedMaterialDocument, type LeedCredit } from "../drizzle/schema";
import { getDb } from "./db";
import { leedElementRequirementCertifications } from "./leed-element-requirements-data";
import { materialAnalysisContext } from "../shared/leed-as-built";
import type { ElementRequirementCertification } from "../shared/leed-element-requirements";
import { buildLeedExpectedChecks, type LeedDocumentAnalysis } from "./leed-material-analysis";

/** Actual page verification occurs before this transaction; immutable key plus full
 * read snapshots are checked under locks before completion is recorded. */
export async function saveLeedManualAnalysis(document: LeedMaterialDocument, material: LeedMaterial, certification: ElementRequirementCertification, credits: LeedCredit[], review: LeedDocumentAnalysis, actor: { id: number; name: string | null }) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const json = JSON.stringify(review);
  if (Buffer.byteLength(json) > 60000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Análise com contexto superior a 60 KB / Analysis including context exceeds 60 KB." });
  return db.transaction(async tx => {
    const [currentCertification] = await tx.select().from(leedElementRequirementCertifications).where(and(eq(leedElementRequirementCertifications.id, certification.id), eq(leedElementRequirementCertifications.projectId, certification.projectId))).limit(1).for("update");
    const [current] = await tx.select().from(leedMaterials).where(and(eq(leedMaterials.id, material.id), eq(leedMaterials.certificationId, certification.id))).limit(1).for("update");
    const currentCredits = await tx.select().from(leedCredits).where(eq(leedCredits.certificationId, certification.id)).for("update");
    const [currentDocument] = await tx.select().from(leedMaterialDocuments).where(and(eq(leedMaterialDocuments.id, document.id), eq(leedMaterialDocuments.materialId, material.id))).limit(1).for("update");
    const snapshot = (value: unknown) => JSON.stringify(value);
    if (!currentCertification || !current || !currentDocument || snapshot(current) !== snapshot(material) || snapshot(currentDocument) !== snapshot(document) || snapshot(materialAnalysisContext(current, currentCertification.leedSystem, currentCredits, currentCertification)) !== snapshot(review.context)) throw new TRPCError({ code: "CONFLICT", message: "Produto, PDF ou requisitos mudaram; volte a citar / Product, PDF or requirements changed; cite again." });
    const ids: number[] = JSON.parse(current.creditIdsJson);
    buildLeedExpectedChecks(currentCredits.filter(c => ids.includes(c.id)), [], "pt", current, currentCertification);
    const patch = { analysisStatus: "completed" as const, analysisJson: json, analysedAt: new Date() };
    await tx.update(leedMaterialDocuments).set(patch).where(eq(leedMaterialDocuments.id, document.id));
    await tx.insert(leedMaterialEvents).values({ materialId: material.id, certificationId: certification.id, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType: "analysis_completed", snapshotJson: JSON.stringify({ material: current, beforeDocument: currentDocument, afterDocument: { ...currentDocument, ...patch }, review, analysisSource: "manual_cited", humanReviewRequired: true }) });
    await tx.insert(auditLog).values({ userId: actor.id, userName: actor.name, action: "leed_material_document_manual_analysed", entity: "leed_material_documents", entityId: document.id, oldValue: JSON.stringify({ analysisStatus: currentDocument.analysisStatus, analysedAt: currentDocument.analysedAt }), newValue: JSON.stringify({ materialId: material.id, certificationId: certification.id, version: certification.leedSystem, analysisSource: "manual_cited", humanReviewRequired: true, checks: review.checks.map(c => ({ checkId: c.checkId, status: c.status, source: c.source, citations: c.citations })) }) });
    // Never update material conformity: only reviewMaterial may record human decisions.
    return review;
  });
}

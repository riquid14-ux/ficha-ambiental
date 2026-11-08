import { and, eq } from "drizzle-orm";
import { int, mediumtext, mysqlTable, varchar } from "drizzle-orm/mysql-core";
import { TRPCError } from "@trpc/server";
import { auditLog, leedCredits, leedMaterials, leedMaterialEvents } from "../drizzle/schema";
import { getDb } from "./db";
import { attachConfirmedElementRequirements, confirmedElementRequirementSchema, confirmedRequirementsForElement, leedElementRequirementCatalogSchema, readLeedElementRequirementCatalog, type ConfirmedElementRequirement, type ElementRequirementCertification, type LeedElementRequirementCatalog } from "../shared/leed-element-requirements";
import { readLeedMaterialMetadata } from "../shared/leed-material-record";
import type { LeedBuildingArea } from "../shared/leed-material-library";

/** Partial mapping of the existing table. Main adds ONLY this nullable MEDIUMTEXT column. */
export const leedElementRequirementCertifications = mysqlTable("leed_certifications", {
  id: int("id").primaryKey(), projectId: int("projectId").notNull(),
  leedSystem: varchar("leedSystem", { length: 120 }).notNull(),
  elementRequirementsJson: mediumtext("elementRequirementsJson"),
});
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Base de dados indisponível / Database unavailable." });
  return db;
}
export async function readLeedElementRequirementCertification(certificationId: number): Promise<ElementRequirementCertification | undefined> {
  const db = await database();
  const [row] = await db.select().from(leedElementRequirementCertifications).where(eq(leedElementRequirementCertifications.id, certificationId)).limit(1);
  return row;
}
export type ElementRequirementSave = {
  projectId: number; certificationId: number; version: string; expectedRevision: number;
  area: LeedBuildingArea; elementId: string; requirementId: string;
  requirement?: Omit<ConfirmedElementRequirement, "confirmedBy" | "confirmedByName" | "confirmedAt">;
};
export function applyLeedElementRequirementChange(current: LeedElementRequirementCatalog, certification: ElementRequirementCertification, input: ElementRequirementSave, actor: { id: number; name: string | null }, credits: { id: number; certificationId: number; creditType?: string }[]) {
  if (certification.id !== input.certificationId || certification.projectId !== input.projectId) throw new TRPCError({ code: "NOT_FOUND" });
  if (certification.leedSystem !== input.version || current.revision !== input.expectedRevision) throw new TRPCError({ code: "CONFLICT", message: "A versão ou o catálogo mudou; atualize / Version or catalogue changed; refresh." });
  const match = (r: ConfirmedElementRequirement) => r.area === input.area && r.elementId === input.elementId && r.id === input.requirementId;
  const before = current.requirements.find(match) ?? null;
  if (!input.requirement && !before) throw new TRPCError({ code: "NOT_FOUND" });
  const after = input.requirement ? confirmedElementRequirementSchema.parse({ ...input.requirement, confirmedBy: actor.id, confirmedByName: actor.name, confirmedAt: Date.now() }) : null;
  if (after && (after.id !== input.requirementId || after.area !== input.area || after.elementId !== input.elementId || after.certificationId !== certification.id || after.projectId !== certification.projectId || after.version !== certification.leedSystem || !credits.some(c => c.id === after.creditId && c.certificationId === certification.id && c.creditType !== "project_information")))
    throw new TRPCError({ code: "BAD_REQUEST", message: "Requisito/crédito fora da certificação atual / Requirement/credit outside current certification." });
  const catalog = leedElementRequirementCatalogSchema.parse({ schemaVersion: 1, revision: current.revision + 1, requirements: [...current.requirements.filter(r => !match(r)), ...(after ? [after] : [])] });
  return { catalog, before, after };
}
/** Certification -> materials lock order matches human reviews. Audit failure rolls back everything. */
export async function saveLeedElementRequirement(input: ElementRequirementSave, actor: { id: number; name: string | null }) {
  const db = await database();
  return db.transaction(async tx => {
    const [certification] = await tx.select().from(leedElementRequirementCertifications).where(and(eq(leedElementRequirementCertifications.id, input.certificationId), eq(leedElementRequirementCertifications.projectId, input.projectId))).limit(1).for("update");
    if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
    const credits = await tx.select().from(leedCredits).where(eq(leedCredits.certificationId, certification.id)).for("update");
    const change = applyLeedElementRequirementChange(readLeedElementRequirementCatalog(certification.elementRequirementsJson), certification, input, actor, credits);
    const json = JSON.stringify(change.catalog);
    if (Buffer.byteLength(json) > 2 * 1024 * 1024) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Catálogo superior a 2 MB / Catalogue exceeds 2 MB." });
    await tx.update(leedElementRequirementCertifications).set({ elementRequirementsJson: json }).where(eq(leedElementRequirementCertifications.id, certification.id));
    const updatedCertification = { ...certification, elementRequirementsJson: json };
    // EVERY catalogue-backed dossier is invalidated, even when a different element changed.
    const materials = await tx.select().from(leedMaterials).where(eq(leedMaterials.certificationId, certification.id)).for("update");
    for (const material of materials) {
      const metadata = readLeedMaterialMetadata(material.metadataJson);
      if (!metadata?.elementRequirementsContext) continue;
      const context = metadata.elementRequirementsContext;
      const next = attachConfirmedElementRequirements(metadata, context.area, context.elementId, updatedCertification, credits);
      const creditIds = Array.from(new Set(next.elementRequirementsContext.confirmations.map(r => r.creditId)));
      const patch = { metadataJson: JSON.stringify(next), creditIdsJson: JSON.stringify(creditIds), requirementsSnapshot: JSON.stringify(credits.filter(c => creditIds.includes(c.id)).map(c => ({ creditId: c.id, itemCode: c.itemCode, title: c.title, requirements: c.requirements?.trim() || "", deliverables: c.deliverables?.trim() || "", updatedAt: c.updatedAt }))), technicalStatus: "evidence_pending" as const, assessorConclusion: null, assessorConfidence: null };
      if (Buffer.byteLength(patch.metadataJson) > 60000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Metadados superiores a 60 KB / Metadata exceeds 60 KB." });
      await tx.update(leedMaterials).set(patch).where(eq(leedMaterials.id, material.id));
      await tx.insert(leedMaterialEvents).values({ materialId: material.id, certificationId: certification.id, actorId: actor.id, actorName: actor.name, occurredAt: Date.now(), eventType: "updated", snapshotJson: JSON.stringify({ before: material, after: { ...material, ...patch }, reason: "element_requirement_catalog_changed", catalogRevision: change.catalog.revision, previousDecisionInvalidated: true }) });
    }
    const auditContext = { projectId: certification.projectId, certificationId: certification.id, version: certification.leedSystem, area: input.area, elementId: input.elementId, catalogRevision: change.catalog.revision };
    await tx.insert(auditLog).values({ userId: actor.id, userName: actor.name, action: change.after ? "leed_element_requirement_confirmed" : "leed_element_requirement_removed", entity: "leed_certifications", entityId: certification.id, oldValue: JSON.stringify({ ...auditContext, requirement: change.before }), newValue: JSON.stringify({ ...auditContext, requirement: change.after, humanReviewRequired: true }) });
    return { revision: change.catalog.revision, confirmed: confirmedRequirementsForElement(updatedCertification, input.area, input.elementId, credits), humanReviewRequired: true as const };
  });
}

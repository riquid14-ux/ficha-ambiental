import { z } from "zod";
import { asBuiltRequirementSchema, type AsBuiltRequirement } from "./leed-as-built";
import { LEED_MATERIAL_LIBRARY, type LeedBuildingArea } from "./leed-material-library";
import seed from "./leed-element-requirements.seed.json";

export const leedElementAreaSchema = z.enum(["estrutura", "fachada", "cobertura", "salas_servidores", "eletrico", "arrefecimento", "geradores", "agua", "conectividade", "exterior"]);
const id = z.number().int().positive().max(2147483647);
export const confirmedElementRequirementSchema = asBuiltRequirementSchema.safeExtend({
  area: leedElementAreaSchema,
  elementId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  projectId: id,
  certificationId: id,
  version: z.string().min(1).max(120),
  creditId: id,
  creditOption: z.string().trim().min(1).max(500),
  confirmed: z.literal(true),
  confirmedBy: id,
  confirmedByName: z.string().max(255).nullable(),
  confirmedAt: z.number().int().positive(),
  seedId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/).optional(),
});
export type ConfirmedElementRequirement = z.infer<typeof confirmedElementRequirementSchema>;
export const leedElementRequirementCatalogSchema = z.strictObject({
  schemaVersion: z.literal(1),
  revision: z.number().int().nonnegative(),
  requirements: z.array(confirmedElementRequirementSchema).max(1000),
}).refine(catalog => new Set(catalog.requirements.map(r => `${r.area}:${r.elementId}:${r.id}`)).size === catalog.requirements.length, "IDs duplicados no catálogo / Duplicate catalogue IDs.")
  .refine(catalog => catalog.requirements.every(r => catalog.requirements.filter(other => other.area === r.area && other.elementId === r.elementId).length <= 20), "Máximo de 20 requisitos por elemento / Maximum 20 requirements per element.");
export type LeedElementRequirementCatalog = z.infer<typeof leedElementRequirementCatalogSchema>;
export type ElementRequirementCertification = { id: number; projectId: number; leedSystem: string; elementRequirementsJson?: string | null };
export type ElementRequirementCredit = { id: number; certificationId: number; creditType?: string };
export const elementRequirementsContextSchema = z.strictObject({
  projectId: id, certificationId: id, version: z.string().min(1).max(120),
  area: leedElementAreaSchema, elementId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  catalogRevision: z.number().int().nonnegative(),
  confirmations: z.array(confirmedElementRequirementSchema).max(20),
});
export type ElementRequirementsContext = z.infer<typeof elementRequirementsContextSchema>;
export function readLeedElementRequirementCatalog(value?: string | null): LeedElementRequirementCatalog {
  if (!value) return { schemaVersion: 1, revision: 0, requirements: [] };
  // Corrupt persistence fails closed; never silently substitute seed or empty data.
  return leedElementRequirementCatalogSchema.parse(JSON.parse(value));
}
export function assertLeedElement(area: LeedBuildingArea, elementId: string) {
  if (!LEED_MATERIAL_LIBRARY.some(element => element.area === area && element.id === elementId))
    throw new Error("Elemento não pertence à área / Element does not belong to area.");
}
export function confirmedRequirementsForElement(certification: ElementRequirementCertification, area: LeedBuildingArea, elementId: string, credits: ElementRequirementCredit[]): ConfirmedElementRequirement[] {
  assertLeedElement(area, elementId);
  const catalog = readLeedElementRequirementCatalog(certification.elementRequirementsJson);
  return catalog.requirements.filter(r => r.confirmed === true && r.certificationId === certification.id && r.projectId === certification.projectId && r.version === certification.leedSystem && r.area === area && r.elementId === elementId && credits.some(c => c.id === r.creditId && c.certificationId === certification.id && c.creditType !== "project_information"));
}
export type LeedRequirementSuggestion = {
  id: string; requirement: { pt: string; en: string }; creditRef: string;
  operator: "documentary" | "min" | "max" | "equal"; value: number | null; unit: string;
  source: string; revision: string; note: { pt: string; en: string };
  mustConfirm: true; confirmed: false; assumedVersion: string;
};
export function leedRequirementSuggestions(area: LeedBuildingArea, elementId: string): LeedRequirementSuggestion[] {
  assertLeedElement(area, elementId);
  const areas = seed.areas as unknown as Record<string, { elements: Record<string, LeedRequirementSuggestion[]> }>;
  return (areas[area]?.elements[elementId] || []).map(value => ({ ...value, mustConfirm: true as const, confirmed: false as const, assumedVersion: seed._meta.leedVersionAssumed }));
}
export function asBuiltFromConfirmed(requirement: ConfirmedElementRequirement): AsBuiltRequirement {
  const { id, requirement: text, source, revision, operator, value, unit } = requirement;
  return asBuiltRequirementSchema.parse({ id, requirement: text, source, revision, operator, value, unit });
}
/** Caller must have checked RBAC. These snapshots are server-owned facts, not grants. */
export function attachConfirmedElementRequirements<T extends Record<string, unknown>>(metadata: T | null | undefined, area: LeedBuildingArea, elementId: string, certification: ElementRequirementCertification, credits: ElementRequirementCredit[]) {
  const confirmed = confirmedRequirementsForElement(certification, area, elementId, credits);
  const catalog = readLeedElementRequirementCatalog(certification.elementRequirementsJson);
  return { ...metadata, procurementCategoryId: elementId,
    asBuiltRequirements: confirmed.map(asBuiltFromConfirmed),
    elementRequirementsContext: elementRequirementsContextSchema.parse({ projectId: certification.projectId, certificationId: certification.id, version: certification.leedSystem, area, elementId, catalogRevision: catalog.revision, confirmations: confirmed }),
  };
}
/** Reject forged, cross-project/version or obsolete copied requirements before any comparison. */
export function confirmedMaterialRequirements(material: { certificationId?: number; buildingArea?: string; metadataJson?: string | null }, certification: ElementRequirementCertification, credits: ElementRequirementCredit[]): ConfirmedElementRequirement[] {
  const metadata = JSON.parse(material.metadataJson || "null");
  const context = elementRequirementsContextSchema.parse(metadata?.elementRequirementsContext);
  if (material.certificationId !== certification.id || material.buildingArea !== context.area || metadata.procurementCategoryId !== context.elementId || context.projectId !== certification.projectId || context.certificationId !== certification.id || context.version !== certification.leedSystem || context.catalogRevision !== readLeedElementRequirementCatalog(certification.elementRequirementsJson).revision)
    throw new Error("Requisitos copiados desatualizados / Copied requirements are stale.");
  const confirmed = confirmedRequirementsForElement(certification, context.area, context.elementId, credits);
  // Compare exact server snapshots, including human actor, credit option and source revision.
  const sort = (items: ConfirmedElementRequirement[]) => [...items].sort((a, b) => a.id.localeCompare(b.id));
  if (JSON.stringify(sort(context.confirmations)) !== JSON.stringify(sort(confirmed)) || JSON.stringify(metadata.asBuiltRequirements) !== JSON.stringify(confirmed.map(asBuiltFromConfirmed)))
    throw new Error("Requisitos copiados não correspondem ao catálogo / Copied requirements differ from catalogue.");
  return confirmed;
}

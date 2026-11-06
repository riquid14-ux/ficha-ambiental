import { z } from "zod";

export const asBuiltRequirementSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  requirement: z.string().trim().min(3).max(1500),
  source: z.string().trim().min(3).max(1000),
  revision: z.string().trim().min(1).max(120),
  operator: z.enum(["documentary", "min", "max", "equal"]),
  value: z.number().finite().min(-1e12).max(1e12).nullable(),
  unit: z.string().trim().max(100),
}).refine(r => r.operator === "documentary" ? r.value === null : r.value !== null && !!r.unit,
  "Um limite numérico exige valor e unidade; um requisito documental não tem valor / A numeric limit needs a value and unit; documentary requirements have no numeric value.");
export type AsBuiltRequirement = z.infer<typeof asBuiltRequirementSchema>;

export type MaterialAnalysisContext = { version: string; materialKey: string; requirementsKey: string };
/** Private snapshots of the declared review scope, not authorization tokens or file bytes. */
function stable(value: any): any {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value ?? null;
}
export function materialAnalysisContext(material: any, version: string, credits?: any[]): MaterialAnalysisContext {
  const keys = ["id", "certificationId", "buildingArea", "elementName", "materialFamily", "productName", "manufacturer", "supplier", "recordStatus", "quantity", "quantityUnit", "sourceSystem", "sourceReferenceUrl"];
  let metadata: any = null;
  try { metadata = JSON.parse(material.metadataJson || "null"); } catch { metadata = "invalid"; }
  const materialKey = JSON.stringify(stable({ ...Object.fromEntries(keys.map(key => [key, material[key] ?? null])), metadata }));
  let requirements: any[] = [];
  if (credits) {
    let ids: number[] = [];
    try { ids = JSON.parse(material.creditIdsJson || "[]"); } catch { /* Invalid identity cannot match. */ }
    requirements = credits.filter(c => Array.isArray(ids) && ids.includes(c.id));
  } else {
    try { requirements = JSON.parse(material.requirementsSnapshot || "[]"); } catch { requirements = []; }
  }
  const requirementsKey = JSON.stringify(stable(requirements.map(c => ({ creditId: c.creditId ?? c.id, itemCode: c.itemCode ?? null, title: c.title ?? null, requirements: c.requirements?.trim() || "", deliverables: c.deliverables?.trim() || "" })).sort((a,b) => a.creditId - b.creditId)));
  return { version, materialKey, requirementsKey };
}
export function isMaterialAnalysisCurrent(analysis: any, material: any, version: string, credits?: any[]): boolean {
  const current = materialAnalysisContext(material, version, credits);
  return !!analysis?.context && analysis.version === version && analysis.context.version === version && analysis.context.materialKey === current.materialKey && analysis.context.requirementsKey === current.requirementsKey;
}
export function normalizedMaterialUnit(unit: string): string {
  // Only spelling normalization. Never convert modules, quantities, strengths or reference baselines.
  return unit.trim().replace(/³/g, "3").replace(/²/g, "2").replace(/\s+/g, "").replace(/^l\//, "L/").replace(/^g\/l$/, "g/L");
}
export function compareAsBuiltValue(requirement: AsBuiltRequirement, value: number | null | undefined, unit: string | null | undefined): "supports" | "does_not_support" | "insufficient" {
  if (requirement.operator === "documentary" || value == null || !Number.isFinite(value) || !unit || !requirement.unit || requirement.value == null || normalizedMaterialUnit(unit) !== normalizedMaterialUnit(requirement.unit)) return "insufficient";
  const pass = requirement.operator === "min" ? value >= requirement.value : requirement.operator === "max" ? value <= requirement.value : value === requirement.value;
  return pass ? "supports" : "does_not_support";
}
export function numericValueHasCitation(value: number, unit: string, citations: { quote: string }[]): boolean {
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const number = escaped(String(value)).replace("\\.", "[.,]");
  const expression = new RegExp(`(^|[^\\d.,-])${number}\\s*${escaped(normalizedMaterialUnit(unit))}(?=$|[^\\p{L}\\p{N}])`, "u");
  return citations.some(c => expression.test(c.quote.replace(/³/g, "3").replace(/²/g, "2").replace(/\s*\/\s*/g, "/")));
}

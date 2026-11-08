import { z } from "zod";

export const asBuiltRequirementSchema = z
  .strictObject({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
    requirement: z.string().trim().min(3).max(1500),
    source: z.string().trim().min(3).max(1000),
    revision: z.string().trim().min(1).max(120),
    operator: z.enum(["documentary", "min", "max", "equal"]),
    value: z.number().finite().min(-1e12).max(1e12).nullable(),
    unit: z.string().trim().max(100),
  })
  .refine(
    r =>
      r.operator === "documentary"
        ? r.value === null
        : r.value !== null && !!r.unit,
    "Um limite numérico exige valor e unidade; um requisito documental não tem valor / A numeric limit needs a value and unit; documentary requirements have no numeric value."
  );
export type AsBuiltRequirement = z.infer<typeof asBuiltRequirementSchema>;

export type MaterialAnalysisContext = {
  version: string;
  materialKey: string;
  requirementsKey: string;
};
/** Private snapshots of the declared review scope, not authorization tokens or file bytes. */
function stable(value: any): any {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, stable(value[key])])
    );
  return value ?? null;
}
export function materialAnalysisContext(
  material: any,
  version: string,
  credits?: any[],
  certification?: {
    id: number;
    projectId: number;
    leedSystem: string;
    elementRequirementsJson?: string | null;
  }
): MaterialAnalysisContext {
  const keys = [
    "id",
    "certificationId",
    "buildingArea",
    "elementName",
    "materialFamily",
    "productName",
    "manufacturer",
    "supplier",
    "recordStatus",
    "quantity",
    "quantityUnit",
    "sourceSystem",
    "sourceReferenceUrl",
  ];
  let metadata: any = null;
  try {
    metadata =
      material.metadataJson === undefined
        ? (material.metadata ?? null)
        : JSON.parse(material.metadataJson || "null");
  } catch {
    metadata = "invalid";
  }
  // Includes metadata.assembly in full: stable preserves layer order and every
  // declared layer field. Any assembly edit invalidates old analysis/decision
  // contexts; records without an assembly keep their historical context shape.
  const materialKey = JSON.stringify(
    stable({
      ...Object.fromEntries(keys.map(key => [key, material[key] ?? null])),
      metadata,
    })
  );
  let requirements: any[] = [];
  if (credits) {
    let ids: number[] = [];
    try {
      ids = JSON.parse(material.creditIdsJson || "[]");
    } catch {
      /* Invalid identity cannot match. */
    }
    requirements = credits.filter(
      c => Array.isArray(ids) && ids.includes(c.id)
    );
  } else {
    try {
      requirements = JSON.parse(material.requirementsSnapshot || "[]");
    } catch {
      requirements = [];
    }
  }
  const linked = requirements
    .map(c => ({
      creditId: c.creditId ?? c.id,
      itemCode: c.itemCode ?? null,
      title: c.title ?? null,
      requirements: c.requirements?.trim() || "",
      deliverables: c.deliverables?.trim() || "",
    }))
    .sort((a, b) => a.creditId - b.creditId);
  // Historical material-only specifications keep their existing context shape.
  // Catalogue-backed ones additionally bind the CURRENT whole catalogue, not just copies.
  const scope = metadata?.elementRequirementsContext
    ? {
        linked,
        catalog: certification
          ? {
              id: certification.id,
              projectId: certification.projectId,
              version: certification.leedSystem,
              revision: (() => {
                try {
                  return JSON.parse(
                    certification.elementRequirementsJson || '{"revision":0}'
                  ).revision;
                } catch {
                  return "invalid";
                }
              })(),
            }
          : "missing_current_catalog",
      }
    : linked;
  const requirementsKey = JSON.stringify(stable(scope));
  return { version, materialKey, requirementsKey };
}
export function isMaterialAnalysisCurrent(
  analysis: any,
  material: any,
  version: string,
  credits?: any[],
  certification?: {
    id: number;
    projectId: number;
    leedSystem: string;
    elementRequirementsJson?: string | null;
  }
): boolean {
  let metadata: any;
  try {
    metadata = JSON.parse(material.metadataJson || "null");
  } catch {
    return false;
  }
  if (metadata?.elementRequirementsContext) {
    const context = metadata.elementRequirementsContext;
    let catalog: any;
    try {
      catalog = JSON.parse(
        certification?.elementRequirementsJson ||
          '{"revision":0,"requirements":[]}'
      );
    } catch {
      return false;
    }
    if (
      !certification ||
      certification.id !== material.certificationId ||
      context.certificationId !== certification.id ||
      context.projectId !== certification.projectId ||
      context.version !== certification.leedSystem ||
      version !== certification.leedSystem ||
      context.catalogRevision !== catalog.revision
    )
      return false;
  }
  const current = materialAnalysisContext(
    material,
    version,
    credits,
    certification
  );
  return (
    !!analysis?.context &&
    analysis.version === version &&
    analysis.context.version === version &&
    analysis.context.materialKey === current.materialKey &&
    analysis.context.requirementsKey === current.requirementsKey
  );
}
export function normalizedMaterialUnit(unit: string): string {
  // Only spelling normalization. SI prefix/case (e.g. MPa vs mPa) remains significant.
  return unit
    .trim()
    .replace(/³/g, "3")
    .replace(/²/g, "2")
    .replace(/\s+/g, "")
    .replace(/^l\//, "L/")
    .replace(/^g\/l$/, "g/L");
}
export function compareAsBuiltValue(
  requirement: AsBuiltRequirement,
  value: number | null | undefined,
  unit: string | null | undefined
): "supports" | "does_not_support" | "insufficient" {
  if (
    requirement.operator === "documentary" ||
    value == null ||
    !Number.isFinite(value) ||
    !unit ||
    !requirement.unit ||
    requirement.value == null ||
    !Number.isFinite(requirement.value) ||
    normalizedMaterialUnit(unit) !== normalizedMaterialUnit(requirement.unit)
  )
    return "insufficient";
  const pass =
    requirement.operator === "min"
      ? value >= requirement.value
      : requirement.operator === "max"
        ? value <= requirement.value
        : value === requirement.value;
  return pass ? "supports" : "does_not_support";
}
export function numericValueHasCitation(
  value: number,
  unit: string,
  citations: { quote: string }[]
): boolean {
  if (!Number.isFinite(value) || !unit.trim()) return false;
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normalized = normalizedMaterialUnit(unit);
  let spelling = escaped(normalized);
  if (normalized === "g/L") spelling = "g/[lL]";
  else if (normalized.startsWith("L/"))
    spelling = `[lL]${escaped(normalized.slice(1))}`;
  const number = "(-?\\d+(?:[.,]\\d+)?)";
  const following = new RegExp(
    `(^|[^\\p{L}\\p{N}.,+−-])${number}\\s*${spelling}(?=$|[^\\p{L}\\p{N}/])`,
    "gu"
  );
  // SRI is often a property label preceding its dimensionless number ("SRI 85").
  const preceding =
    normalized === "SRI"
      ? new RegExp(
          `(^|[^\\p{L}\\p{N}])SRI\\s*[:=]?\\s*${number}(?=$|[^\\p{L}\\p{N}.,])`,
          "gu"
        )
      : null;
  return citations.some(c => {
    const quote = c.quote
      .replace(/³/g, "3")
      .replace(/²/g, "2")
      .replace(/\s*\/\s*/g, "/");
    for (const expression of [following, preceding]) {
      if (!expression) continue;
      expression.lastIndex = 0;
      for (const match of Array.from(quote.matchAll(expression)))
        if (Number(match[2].replace(",", ".")) === value) return true;
    }
    return false;
  });
}

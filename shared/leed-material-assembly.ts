import { z } from "zod";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";

/** Application storage limit, not a LEED requirement or performance threshold. */
export const LEED_MATERIAL_ASSEMBLY_MAX_LAYERS = 20;
export const LEED_MATERIAL_ASSEMBLY_ROLES = [
  "cladding",
  "insulation",
  "membrane",
  "frame",
  "glazing",
  "fixing",
  "other",
] as const;
export type LeedMaterialAssemblyRole =
  (typeof LEED_MATERIAL_ASSEMBLY_ROLES)[number];

const shortText = z.string().trim().max(255);
/** A user-supplied document/revision/page reference, never a fetched URL or verified citation. */
const documentaryReference = z
  .string()
  .trim()
  .max(1000)
  .refine(
    value =>
      !/(?:[a-z][a-z0-9+.-]*:\/\/|\b(?:https?:|mailto:|data:|javascript:)|\bwww\.)/i.test(
        value
      ),
    "Indique a referência do documento, não um URL / Enter a document reference, not a URL."
  );

/** No library label is substituted for the identity of the actual supplied product. */
export const leedMaterialAssemblyLayerSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  role: z.enum(LEED_MATERIAL_ASSEMBLY_ROLES),
  categoryId: z
    .string()
    .refine(
      id => LEED_MATERIAL_LIBRARY.some(category => category.id === id),
      "Categoria desconhecida / Unknown category."
    ),
  thicknessMM: z.number().finite().positive().optional(),
  weightKgM2: z.number().finite().positive().optional(),
  productName: z.string().trim().max(500).optional(),
  manufacturer: shortText.optional(),
  productReference: shortText.optional(),
  finish: shortText.optional(),
  location: shortText.optional(),
  notes: z.string().trim().max(2000).optional(),
  evidenceReference: documentaryReference.optional(),
});
export type LeedMaterialAssemblyLayer = z.infer<
  typeof leedMaterialAssemblyLayerSchema
>;

/**
 * Ordered exterior → interior. Frames/fixings may be associated components rather
 * than continuous strata; role/location/notes describe that distinction.
 * These are declarations only, not evidence, limits, compliance or EPD eligibility.
 * No density/unit conversion, mass total, U-value or combined performance is inferred.
 */
export const leedMaterialAssemblySchema = z.strictObject({
  layers: z
    .array(leedMaterialAssemblyLayerSchema)
    .min(1)
    .max(LEED_MATERIAL_ASSEMBLY_MAX_LAYERS)
    .refine(
      layers => new Set(layers.map(layer => layer.id)).size === layers.length,
      "IDs de camadas duplicados / Duplicate layer IDs."
    ),
  notes: z.string().trim().max(2000).optional(),
});
export type LeedMaterialAssembly = z.infer<typeof leedMaterialAssemblySchema>;

/** Empty assemblies are omitted from the existing metadata JSON, not saved as new records. */
export function moveLeedMaterialAssemblyLayer(
  layers: LeedMaterialAssemblyLayer[],
  index: number,
  direction: -1 | 1
): LeedMaterialAssemblyLayer[] {
  const target = index + direction;
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= layers.length ||
    target < 0 ||
    target >= layers.length
  )
    return layers;
  const next = [...layers];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

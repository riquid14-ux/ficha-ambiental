import { z } from "zod";
import { asBuiltRequirementSchema } from "./leed-as-built";
import { leedUsedQuantitiesSchema } from "./leed-material-procurement";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";
import { elementRequirementsContextSchema } from "./leed-element-requirements";
import { leedMaterialAssemblySchema } from "./leed-material-assembly";

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => {
    const date = new Date(`${value}T00:00:00Z`);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Indique uma data válida / Enter a valid date.");
const shortText = z.string().trim().max(255);
export const leedMaterialHttpsUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine(
    value => new URL(value).protocol === "https:",
    "A referência deve usar HTTPS / Use HTTPS."
  );

/** User-declared facts only: no unit conversion, inferred EPD or carbon totals. */
export const leedMaterialMetadataSchema = z
  .strictObject({
    procurementCategoryId: z
      .string()
      .refine(
        id => LEED_MATERIAL_LIBRARY.some(category => category.id === id),
        "Categoria desconhecida / Unknown category."
      )
      .optional(),
    assembly: leedMaterialAssemblySchema.optional(),
    usedQuantities: leedUsedQuantitiesSchema.optional(),
    usedConfirmed: z.boolean().optional(),
    installationDate: dateOnly.optional(),
    location: shortText.optional(),
    batchReference: shortText.optional(),
    productGrade: shortText.optional(),
    epdNumber: shortText.optional(),
    epdValidUntil: dateOnly.optional(),
    declaredUnit: z.string().trim().min(1).max(100).optional(),
    gwpA1A3: z.number().finite().min(-1e12).max(1e12).optional(),
    gwpIndicator: z.enum(["GWP-total", "GWP-fossil"]).optional(),
    vocContentGL: z.number().finite().min(0).max(1e6).optional(),
    vocCategory: shortText.optional(),
    vocStandard: shortText.optional(),
    emissionsTestReference: z.string().trim().max(1000).optional(),
    epdSourceUrl: leedMaterialHttpsUrlSchema.optional(),
    serviceLifeYears: z.number().finite().positive().max(1000).optional(),
    verificationNote: z.string().trim().max(4000).optional(),
    reference: z.string().trim().max(1000).optional(),
    module: z.literal("A1-A3").optional(),
    source: z.string().trim().max(1000).optional(),
    installationReference: z.string().trim().max(1000).optional(),
    installationResponsible: shortText.optional(),
    identityConfirmed: z.boolean().optional(),
    documentRevision: z.string().trim().max(120).optional(),
    asBuiltRequirements: z
      .array(asBuiltRequirementSchema)
      .max(20)
      .refine(
        items => new Set(items.map(item => item.id)).size === items.length,
        "IDs de requisitos duplicados / Duplicate requirement IDs."
      )
      .optional(),
    elementRequirementsContext: elementRequirementsContextSchema.optional(),
  })
  .refine(
    value => value.gwpA1A3 === undefined || !!value.declaredUnit,
    "GWP A1–A3 (kgCO2e) exige a unidade declarada / GWP A1–A3 (kgCO2e) needs its declared unit."
  );
export type LeedMaterialMetadata = z.infer<typeof leedMaterialMetadataSchema>;

export const leedMaterialFieldsSchema = z.strictObject({
  buildingArea: z.string().trim().min(2).max(120),
  elementName: z.string().trim().min(2).max(255),
  materialFamily: z.string().trim().max(255).nullable().optional(),
  productName: z.string().trim().max(500).nullable().optional(),
  manufacturer: shortText.nullable().optional(),
  supplier: shortText.nullable().optional(),
  recordStatus: z.enum(["installed", "proposed", "to_verify"]),
  quantity: z
    .union([z.string().trim().max(100), z.number().finite().min(0).max(1e12)])
    .nullable()
    .optional(),
  quantityUnit: z.string().trim().max(40).nullable().optional(),
  sourceSystem: z.string().trim().max(80).nullable().optional(),
  sourceReferenceUrl: leedMaterialHttpsUrlSchema.nullable().optional(),
  creditIds: z
    .array(z.number().int().positive())
    .max(20)
    .refine(
      ids => new Set(ids).size === ids.length,
      "Créditos duplicados / Duplicate credits."
    )
    .optional(),
  metadata: leedMaterialMetadataSchema.nullable().optional(),
});
export const createLeedMaterialInputSchema = leedMaterialFieldsSchema.extend({
  certificationId: z.number().int().positive(),
  recordStatus: z
    .enum(["installed", "proposed", "to_verify"])
    .default("to_verify"),
  creditIds: leedMaterialFieldsSchema.shape.creditIds.default([]),
});
export const updateLeedMaterialInputSchema = leedMaterialFieldsSchema
  .partial()
  .extend({
    materialId: z.number().int().positive(),
  })
  .refine(
    value => Object.keys(value).some(key => key !== "materialId"),
    "Indique uma alteração / Supply a change."
  );
export type UpdateLeedMaterialInput = z.infer<
  typeof updateLeedMaterialInputSchema
>;

export const LEED_MATERIAL_EVENT_TYPES = [
  "created",
  "updated",
  "document_uploaded",
  "analysis_started",
  "analysis_completed",
  "analysis_failed",
  "human_reviewed",
] as const;
export type LeedMaterialEventType = (typeof LEED_MATERIAL_EVENT_TYPES)[number];
export type LeedMaterialActor = { id: number; name: string | null };
export const leedMaterialCheckStatusSchema = z.enum([
  "supports",
  "does_not_support",
  "insufficient",
  "not_applicable",
]);
export const leedMaterialCheckSchema = z.strictObject({
  checkId: z.string().min(1).max(160),
  creditId: z.number().int().positive().nullable(),
  requirement: z.string().min(1).max(2500),
  status: leedMaterialCheckStatusSchema,
  rationale: z.string().min(1).max(1800),
  citations: z
    .array(
      z.strictObject({
        page: z.number().int().positive().max(150),
        quote: z.string().min(1).max(1200),
      })
    )
    .max(5),
  gaps: z.array(z.string().min(1).max(1000)).max(12),
  extractedValue: z
    .number()
    .finite()
    .min(-1e12)
    .max(1e12)
    .nullable()
    .optional(),
  extractedUnit: z.string().max(100).nullable().optional(),
  source: z.string().max(1200).optional(),
  comparison: z.string().max(1500).optional(),
});
export type LeedMaterialCheck = z.infer<typeof leedMaterialCheckSchema>;

export function readLeedMaterialMetadata(
  value: string | null | undefined
): LeedMaterialMetadata | null {
  try {
    return value ? leedMaterialMetadataSchema.parse(JSON.parse(value)) : null;
  } catch {
    return null;
  }
}

import { z } from "zod";

export const WASTE_TREATMENT_KEYS = [
  "recycling",
  "landfillDisposal",
  "incineration",
  "other",
] as const;
export type WasteTreatmentKey = (typeof WASTE_TREATMENT_KEYS)[number];
export const INCINERATION_CONTEXTS = [
  "unknown",
  "energy_recovery",
  "disposal",
  "mixed",
] as const;
const percentage = z.number().finite().min(0).max(100).nullable();
const EPSILON = 1e-9;

/** Percentages refer to the effective final mass of ONE database e-GAR record.
 * Null is unknown, not measured zero. No operation/destination is consulted.
 * Incineration is separate from landfill/disposal to prevent double counting.
 */
export const wasteTreatmentInputSchema = z
  .strictObject({
    recycling: percentage,
    landfillDisposal: percentage,
    incineration: percentage,
    other: percentage,
    complete: z.boolean(),
    incinerationContext: z.enum(INCINERATION_CONTEXTS),
    evidenceReference: z.string().trim().min(1).max(500).nullable(),
  })
  .superRefine((value, ctx) => {
    const sum = WASTE_TREATMENT_KEYS.reduce(
      (total, key) => total + (value[key] ?? 0),
      0
    );
    if (sum > 100 + EPSILON) {
      ctx.addIssue({
        code: "custom",
        message: "A soma não pode exceder 100% / Total cannot exceed 100%.",
      });
    }
    if (
      value.complete &&
      (WASTE_TREATMENT_KEYS.some(key => value[key] === null) ||
        Math.abs(sum - 100) > EPSILON)
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Uma repartição completa exige valores explícitos (incluindo zeros) e soma de 100% / A complete breakdown needs explicit values (including zeros) totalling 100%.",
      });
    }
    if (
      (value.incineration === null || value.incineration === 0) &&
      value.incinerationContext !== "unknown"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["incinerationContext"],
        message:
          "Indique contexto apenas para incineração positiva / Context requires a positive incineration share.",
      });
    }
  });
export type WasteTreatmentInput = z.infer<typeof wasteTreatmentInputSchema>;
export const EMPTY_WASTE_TREATMENT: WasteTreatmentInput = {
  recycling: null,
  landfillDisposal: null,
  incineration: null,
  other: null,
  complete: false,
  incinerationContext: "unknown",
  evidenceReference: null,
};
export const wasteTreatmentStoredSchema = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().positive(),
  updatedBy: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  values: wasteTreatmentInputSchema,
});
export type WasteTreatmentStored = z.infer<typeof wasteTreatmentStoredSchema>;
export function buildWasteTreatmentStored(
  values: WasteTreatmentInput,
  userId: number,
  revision = 1,
  now = Date.now()
): WasteTreatmentStored {
  return wasteTreatmentStoredSchema.parse({
    version: 1,
    revision,
    updatedBy: userId,
    updatedAt: now,
    values,
  });
}
export function readWasteTreatment(
  value: unknown
): WasteTreatmentStored | null {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const parsed = wasteTreatmentStoredSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
export function wasteTreatmentSum(values: WasteTreatmentInput): number {
  return WASTE_TREATMENT_KEYS.reduce((sum, key) => sum + (values[key] ?? 0), 0);
}
export function hasWasteTreatmentValues(values: WasteTreatmentInput): boolean {
  return WASTE_TREATMENT_KEYS.some(key => values[key] !== null);
}
/** Blank input remains unknown; reject exponents, units, Infinity and malformed decimals. */
export function parseWastePercentage(text: string): number | null | "invalid" {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) return "invalid";
  const number = Number(trimmed.replace(",", "."));
  return Number.isFinite(number) && number >= 0 && number <= 100
    ? number
    : "invalid";
}

export type WasteTreatmentActor = {
  id: number;
  role: string;
  companyId?: number | null;
};
export type WasteTreatmentRecordScope = {
  projectId: number;
  companyId?: number | null;
  parentCompanyId?: number | null;
  createdBy?: number | null;
};
/** Invoke the existing project/module check first. EE can READ its partner network,
 * but can WRITE only its own company/author records within that network.
 */
export function canReadWasteTreatmentRecord(
  user: WasteTreatmentActor,
  record: WasteTreatmentRecordScope
): boolean {
  if (user.role === "ee_partner")
    return !!user.companyId && record.companyId === user.companyId;
  if (user.role === "ee")
    return (
      !!user.companyId &&
      (record.companyId === user.companyId ||
        record.parentCompanyId === user.companyId)
    );
  return true;
}
export function canWriteWasteTreatmentRecord(
  user: WasteTreatmentActor,
  record: WasteTreatmentRecordScope
): boolean {
  if (!canReadWasteTreatmentRecord(user, record)) return false;
  if (user.role === "admin" || user.role === "dono_obra") return true;
  if (user.role !== "ee" && user.role !== "ee_partner") return false;
  return (
    record.createdBy === user.id ||
    (!!user.companyId && record.companyId === user.companyId)
  );
}

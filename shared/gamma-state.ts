import { z } from "zod";

export const GAMMA_MAX_RECORDS = 5000;
export const GAMMA_MAX_STRING_LENGTH = 4000;
export const GAMMA_MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
export const GAMMA_FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
export const gammaIdentifierSchema = z.string().min(1).max(160).regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/)
  .refine(key => !GAMMA_FORBIDDEN_KEYS.has(key), "Chave reservada.");
export const gammaValueSchema = z.union([
  z.string().max(GAMMA_MAX_STRING_LENGTH),
  z.number().finite().min(-1e12).max(1e12),
  z.null(),
]);
export const gammaValuesSchema = z.record(gammaIdentifierSchema, gammaValueSchema);
export type GammaValue = z.infer<typeof gammaValueSchema>;
export type GammaValues = Record<string, GammaValue>;

export const gammaRecordSchema = z.strictObject({
  id: gammaIdentifierSchema,
  values: gammaValuesSchema,
  provenance: z.strictObject({ sheet: z.string().min(1).max(160), row: z.number().int().positive().max(1048576) }).optional(),
  archivedAt: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
});
export type GammaStoredRecord = z.infer<typeof gammaRecordSchema>;
export const gammaDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sections: z.record(gammaIdentifierSchema, z.array(gammaRecordSchema).max(GAMMA_MAX_RECORDS)),
});
export type GammaDocument = z.infer<typeof gammaDocumentSchema>;

/** UTC timestamps are milliseconds since epoch; null means source has not been persisted. */
export interface GammaEditionMetadata {
  id: number;
  name: string;
  revision: number;
  updatedAt: number | null;
  updatedBy: number | null;
  appliedAt: number | null;
  persisted: boolean;
  canEdit: boolean;
  canConfigure: boolean;
}

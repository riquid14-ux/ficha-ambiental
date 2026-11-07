import { TRPCError } from "@trpc/server";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { appSettings, auditLog, standardsScopes } from "../drizzle/schema";
import { STANDARD_CATALOG, getStandard } from "../shared/standards-catalog";
import { getDb } from "./db";
import type { CorporateStandardRecommendation } from "./standards-corporate-types";

export const CORPORATE_RECOMMENDATION_PREFIX =
  "standards:corporate:recommendation:";
const keyFor = (id: string) => `${CORPORATE_RECOMMENDATION_PREFIX}${id}`;
const recommendationValue = z.strictObject({ recommended: z.boolean() });
export const corporateRecommendationInputSchema = z.strictObject({
  standardId: z
    .string()
    .min(1)
    .max(80)
    .refine(id => Boolean(getStandard(id)), {
      message: "Norma inválida / Invalid standard.",
    }),
  recommended: z.boolean(),
});
async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable.",
    });
  return db;
}

/** Read-only, bounded to catalogue keys; no default recommendations are invented. */
export async function loadCorporateRecommendations(): Promise<
  CorporateStandardRecommendation[]
> {
  const db = await database();
  const rows = await db
    .select()
    .from(appSettings)
    .where(
      inArray(
        appSettings.key,
        STANDARD_CATALOG.map(standard => keyFor(standard.id))
      )
    );
  return rows.flatMap(row => {
    const standard = STANDARD_CATALOG.find(item => keyFor(item.id) === row.key);
    if (!standard) return [];
    try {
      const result = recommendationValue.safeParse(
        JSON.parse(row.value ?? "null")
      );
      return result.success
        ? [{ standardId: standard.id, ...result.data }]
        : [];
    } catch {
      return [];
    }
  });
}

/** Independent per-standard upsert: never writes a plan, assessment, document or source. */
export async function persistCorporateRecommendation(
  actor: {
    id: number;
    role: string;
    name?: string | null;
    fullName?: string | null;
    email?: string | null;
  },
  supplied: CorporateStandardRecommendation
): Promise<CorporateStandardRecommendation> {
  if (actor.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Só administradores podem recomendar normas / Only administrators may recommend standards.",
    });
  const parsed = corporateRecommendationInputSchema.safeParse(supplied);
  if (!parsed.success)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: parsed.error.issues[0]?.message,
    });
  const input = parsed.data;
  const db = await database();
  return db.transaction(async tx => {
    const scopes = await tx
      .select({ scopeKey: standardsScopes.scopeKey })
      .from(standardsScopes)
      .where(eq(standardsScopes.scopeKey, "corporate"))
      .for("update");
    if (!scopes.some(row => row.scopeKey === "corporate"))
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message:
          "Âmbito ISO corporativo indisponível / Corporate ISO scope unavailable.",
      });
    const key = keyFor(input.standardId);
    const [previous] = await tx
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    let before: CorporateStandardRecommendation | null = null;
    try {
      const parsedPrevious = recommendationValue.safeParse(
        JSON.parse(previous?.value ?? "null")
      );
      if (previous?.key === key && parsedPrevious.success)
        before = { standardId: input.standardId, ...parsedPrevious.data };
    } catch {
      /* Malformed legacy metadata is never copied into the audit. */
    }
    const value = JSON.stringify({ recommended: input.recommended });
    await tx
      .insert(appSettings)
      .values({ key, value, updatedAt: new Date() })
      .onDuplicateKeyUpdate({ set: { value, updatedAt: new Date() } });
    const [saved] = await tx
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    if (saved?.key !== key || saved.value !== value)
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message:
          "Não foi possível confirmar a recomendação / Could not confirm the recommendation.",
      });
    // Use tx directly: the generic audit helper opens its own DB connection.
    // A failed audit insert must roll back the recommendation, not claim success.
    await tx.insert(auditLog).values({
      userId: actor.id,
      userName: actor.fullName || actor.name || actor.email || null,
      action: "standards_recommendation_saved",
      entity: "standards_corporate_recommendation",
      entityId: saved.id,
      oldValue: before
        ? JSON.stringify({ scopeKey: "corporate", ...before })
        : null,
      newValue: JSON.stringify({ scopeKey: "corporate", ...input }),
    });
    return input;
  });
}

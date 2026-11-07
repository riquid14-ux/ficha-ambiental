import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { wasteEgars, auditLog } from "../drizzle/schema";
import { partnerAllowedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import {
  buildWasteTreatmentStored,
  canWriteWasteTreatmentRecord,
  readWasteTreatment,
  wasteTreatmentInputSchema,
} from "../shared/waste-treatment";

const id = z.number().int().positive().max(2147483647);
export const setWasteTreatmentInputSchema = z.strictObject({
  projectId: id,
  id,
  expectedRevision: z.number().int().min(0),
  values: wasteTreatmentInputSchema,
});
export interface WasteTreatmentAccess {
  assertPartnerProjectModuleAccess: (
    user: any,
    projectId: number,
    module: "waste"
  ) => Promise<unknown>;
}

/** Spread these procedures inside the EXISTING wasteEgars router after the
 * additive nullable JSON migration and schema/select integration are applied.
 * No global settings API, treatment inference, external service or permission change.
 */
export function createWasteTreatmentProcedures(access: WasteTreatmentAccess) {
  return {
    treatmentCapability: partnerAllowedProcedure
      .input(z.strictObject({ projectId: id }))
      .query(async ({ ctx, input }) => {
        await access.assertPartnerProjectModuleAccess(
          ctx.user,
          input.projectId,
          "waste"
        );
        const database = await getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        // No data returned; this fails closed if the additive migration is missing.
        await database.execute(
          sql`SELECT treatmentBreakdown FROM waste_egars LIMIT 0`
        );
        return { available: true as const };
      }),
    setTreatmentBreakdown: partnerAllowedProcedure
      .input(setWasteTreatmentInputSchema)
      .mutation(async ({ ctx, input }) => {
        await access.assertPartnerProjectModuleAccess(
          ctx.user,
          input.projectId,
          "waste"
        );
        const database = await getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        return database.transaction(async tx => {
          const [record] = await tx
            .select()
            .from(wasteEgars)
            .where(eq(wasteEgars.id, input.id))
            .limit(1)
            .for("update");
          if (!record || record.projectId !== input.projectId) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message:
                "Registo indisponível neste âmbito / Record unavailable in this scope.",
            });
          }
          if (!canWriteWasteTreatmentRecord(ctx.user, record)) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message:
                "Só pode atualizar a repartição dos registos da sua entidade / You can only update your entity's records.",
            });
          }
          // Read column as unknown: persisted JSON must still pass our versioned contract.
          // The optional projection keeps this module type-checkable before parent integration.
          const raw = (
            record as typeof record & { treatmentBreakdown?: unknown }
          ).treatmentBreakdown;
          const previous = readWasteTreatment(raw);
          if (raw !== null && raw !== undefined && !previous) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "Repartição guardada inválida; requer revisão / Invalid stored breakdown requires review.",
            });
          }
          if ((previous?.revision ?? 0) !== input.expectedRevision) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "O registo foi alterado. Atualize antes de guardar / Record changed. Refresh before saving.",
            });
          }
          const next = buildWasteTreatmentStored(
            input.values,
            ctx.user.id,
            (previous?.revision ?? 0) + 1
          );
          // Parameterised SQL uses the additive column without modifying shared db.ts.
          await tx.execute(
            sql`UPDATE waste_egars SET treatmentBreakdown = ${JSON.stringify(next)}, updatedAt = CURRENT_TIMESTAMP WHERE id = ${record.id} AND projectId = ${record.projectId}`
          );
          await tx.insert(auditLog).values({
            userId: ctx.user.id,
            userName:
              ctx.user.fullName || ctx.user.name || `Utilizador ${ctx.user.id}`,
            action: "waste_treatment_updated",
            entity: "waste_egars",
            entityId: record.id,
            oldValue: JSON.stringify({
              projectId: record.projectId,
              companyId: record.companyId,
              treatmentBreakdown: previous,
            }),
            newValue: JSON.stringify({
              projectId: record.projectId,
              companyId: record.companyId,
              treatmentBreakdown: next,
            }),
          });
          return { success: true as const, treatmentBreakdown: next };
        });
      }),
  };
}

/** Type-only client contract; appRouter must spread the procedures into wasteEgars. */
export function createWasteTreatmentContractRouter(
  access: WasteTreatmentAccess
) {
  return router({ wasteEgars: router(createWasteTreatmentProcedures(access)) });
}
export type WasteTreatmentRouter = ReturnType<
  typeof createWasteTreatmentContractRouter
>;

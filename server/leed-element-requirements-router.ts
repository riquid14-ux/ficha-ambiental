import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { asBuiltRequirementSchema } from "../shared/leed-as-built";
import { assertLeedElement, confirmedRequirementsForElement, leedElementAreaSchema, leedRequirementSuggestions, readLeedElementRequirementCatalog } from "../shared/leed-element-requirements";
import { readLeedElementRequirementCertification, saveLeedElementRequirement } from "./leed-element-requirements-data";
import { assertCurrentProcurementLinks } from "./leed-procurement-policy";
import { buildLeedExpectedChecks, buildLeedManualDocumentAnalysis, extractLeedPdf, manualLeedMaterialAnalysisInputSchema, readLeedStoredPdf, withLeedAnalysisGuard } from "./leed-material-analysis";
import { saveLeedManualAnalysis } from "./leed-manual-material-analysis-data";

export type LeedElementRequirementsAccess = {
  assertProjectFeatureAccess(user: NonNullable<TrpcContext["user"]>, projectId: number): Promise<unknown>;
  getUserDisplayName(user: NonNullable<TrpcContext["user"]>): string;
};
const id = z.number().int().positive().max(2147483647);
const scope = z.strictObject({ projectId: id, certificationId: id, area: leedElementAreaSchema, elementId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/) });
const writeScope = scope.extend({ version: z.string().min(1).max(120), expectedRevision: z.number().int().nonnegative() });
const protectedLeed = protectedProcedure.use(({ ctx, next }) => {
  if (!["admin", "dono_obra", "pm"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN" });
  return next({ ctx });
});
export function createLeedElementRequirementsProcedures(access: LeedElementRequirementsAccess) {
  async function authorised(user: NonNullable<TrpcContext["user"]>, input: z.infer<typeof scope>) {
    await access.assertProjectFeatureAccess(user, input.projectId);
    const certification = await readLeedElementRequirementCertification(input.certificationId);
    if (!certification || certification.projectId !== input.projectId) throw new TRPCError({ code: "NOT_FOUND" });
    try { assertLeedElement(input.area, input.elementId); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "Elemento não pertence à área / Element does not belong to area." }); }
    const credits = await db.getLeedCredits(certification.id);
    return { certification, credits };
  }
  return {
    requirementsForElement: protectedLeed.input(scope).query(async ({ ctx, input }) => {
      const { certification, credits } = await authorised(ctx.user, input);
      return confirmedRequirementsForElement(certification, input.area, input.elementId, credits);
    }),
    elementRequirementsWorkspace: protectedLeed.input(scope).query(async ({ ctx, input }) => {
      const { certification, credits } = await authorised(ctx.user, input);
      return { revision: readLeedElementRequirementCatalog(certification.elementRequirementsJson).revision, version: certification.leedSystem, confirmed: confirmedRequirementsForElement(certification, input.area, input.elementId, credits), suggestions: leedRequirementSuggestions(input.area, input.elementId), humanReviewRequired: true as const };
    }),
    confirmElementRequirement: protectedLeed.input(writeScope.extend({ confirmed: z.literal(true), creditId: id, creditOption: z.string().trim().min(1).max(500), requirement: asBuiltRequirementSchema, seedId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/).optional() })).mutation(async ({ ctx, input }) => {
      await authorised(ctx.user, input);
      if (input.seedId && !leedRequirementSuggestions(input.area, input.elementId).some(r => r.id === input.seedId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Sugestão desconhecida / Unknown suggestion." });
      return saveLeedElementRequirement({ ...input, requirementId: input.requirement.id, requirement: { ...input.requirement, projectId: input.projectId, certificationId: input.certificationId, version: input.version, area: input.area, elementId: input.elementId, creditId: input.creditId, creditOption: input.creditOption, confirmed: true, ...(input.seedId ? { seedId: input.seedId } : {}) } }, { id: ctx.user.id, name: access.getUserDisplayName(ctx.user) });
    }),
    removeElementRequirement: protectedLeed.input(writeScope.extend({ requirementId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/) })).mutation(async ({ ctx, input }) => {
      await authorised(ctx.user, input);
      return saveLeedElementRequirement(input, { id: ctx.user.id, name: access.getUserDisplayName(ctx.user) });
    }),
    manualMaterialDocumentAnalysis: protectedLeed.input(manualLeedMaterialAnalysisInputSchema).mutation(async ({ ctx, input }) => {
      const document = await db.getLeedMaterialDocumentById(input.documentId);
      if (!document) throw new TRPCError({ code: "NOT_FOUND" });
      const material = await db.getLeedMaterialById(document.materialId);
      if (!material) throw new TRPCError({ code: "NOT_FOUND" });
      const certification = await readLeedElementRequirementCertification(material.certificationId);
      if (!certification) throw new TRPCError({ code: "NOT_FOUND" });
      await access.assertProjectFeatureAccess(ctx.user, certification.projectId);
      if (document.mimeType !== "application/pdf" || !document.fileKey.startsWith(`leed/materials/${certification.projectId}/${material.id}/`)) throw new TRPCError({ code: "FORBIDDEN" });
      const credits = await db.getLeedCredits(certification.id);
      assertCurrentProcurementLinks(material, certification.leedSystem, credits);
      const actor = { id: ctx.user.id, name: access.getUserDisplayName(ctx.user) };
      return withLeedAnalysisGuard(actor.id, document.id, async () => {
        const ids = z.array(id).max(20).parse(JSON.parse(material.creditIdsJson));
        const linked = credits.filter(c => ids.includes(c.id));
        const expected = buildLeedExpectedChecks(linked, [], input.language, material, certification);
        const pdf = await extractLeedPdf(await readLeedStoredPdf(document.fileKey));
        let review;
        try { review = buildLeedManualDocumentAnalysis(input, expected, pdf, material, credits, certification); }
        catch (error) { if (error instanceof TRPCError) throw error; throw new TRPCError({ code: "BAD_REQUEST", message: "Citação inválida no PDF indicado / Invalid citation in the specified PDF." }); }
        await saveLeedManualAnalysis(document, material, certification, credits, review, actor);
        return { review };
      });
    }),
  };
}
export function createLeedElementRequirementsRouter(access: LeedElementRequirementsAccess) {
  return router(createLeedElementRequirementsProcedures(access));
}

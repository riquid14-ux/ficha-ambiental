import { isIP } from "node:net";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { STANDARD_CATALOG, getStandard } from "../shared/standards-catalog";
import {
  STANDARD_FAMILIES,
  STANDARD_STATUSES,
} from "../shared/standards-types";
import type { CorporateStandardsWorkspace } from "./standards-corporate-types";
import {
  loadCorporateRecommendations,
  persistCorporateRecommendation,
  corporateRecommendationInputSchema,
} from "./standards-corporate-data";
import {
  loadStandardsWorkspace,
  persistStandardsAssessment,
  persistStandardsEvidence,
  persistStandardsJointAssessments,
} from "./standards-data";
import {
  loadStandardsPlans,
  persistStandardsPlan,
  standardPlanInputSchema,
} from "./standards-plan-data";
import {
  analyseStandardsDocument,
  analyseJointStandardsDocument,
  extractStandardsPdf,
  MAX_PDF_BYTES,
} from "./standards-analysis";

export type StandardsAccess = {
  /** Legacy factory argument only. Corporate ISO access never uses project grants. */
  assertProjectAccess: (user: any, id: number) => Promise<any>;
  getAccessibleProjectIds: (user: any) => Promise<number[]>;
};
const projectId = z.number().int().positive().max(2147483647);
const timestamp = z
  .number()
  .int()
  .nonnegative()
  .max(Date.UTC(2100, 0, 1))
  .nullable();
const metadata = z.string().trim().max(2000).nullable();
const assessmentInput = z.strictObject({
  projectId: z.null(),
  standardId: z.string().min(1).max(80),
  requirementId: z.string().min(1).max(120),
  status: z.enum(STANDARD_STATUSES),
  checkedEvidence: z.array(z.number().int().nonnegative()).max(100),
  evidenceIds: z.array(projectId).max(100),
  notes: metadata,
  gap: metadata,
  responsible: z.string().trim().max(255).nullable(),
  dueAt: timestamp,
  justification: metadata,
});
const evidenceInput = z.strictObject({
  id: projectId.optional(),
  projectId: z.null(),
  title: z.string().trim().min(3).max(255),
  familyKey: z.enum(STANDARD_FAMILIES),
  sourceUrl: z.string().trim().min(1).max(2048),
  sourceSystem: z.string().trim().min(1).max(120),
  version: z.string().trim().max(120).nullable(),
  owner: z.string().trim().max(255).nullable(),
  validUntil: timestamp,
});
const readRoles = new Set(["admin", "dono_obra", "pm", "raa"]);
const corporateRoles = new Set(["admin", "dono_obra"]);
const readProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!readRoles.has(ctx.user.role))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sem acesso às Normas / Standards access forbidden.",
    });
  return next({ ctx });
});
const writeProcedure = readProcedure.use(({ ctx, next }) => {
  if (!corporateRoles.has(ctx.user.role))
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Sem acesso às avaliações ISO corporativas / Corporate ISO access forbidden.",
    });
  return next({ ctx });
});

const planProcedure = readProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Só administradores podem definir metas ISO / Only administrators may set ISO goals.",
    });
  return next({ ctx });
});

/** Syntactic boundary only: no DNS lookup, URL fetching, storage or proxying. */
export function validateStandardsSourceUrl(sourceUrl: string): string {
  const invalid = () =>
    new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Use uma referência HTTPS externa, sem credenciais ou endereços privados / Use an external HTTPS reference without credentials or private addresses.",
    });
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw invalid();
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    /[\x00-\x20\\]/.test(sourceUrl)
  )
    throw invalid();
  const host = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.startsWith("localhost.") ||
    /\.(?:localhost|local|localdomain|internal|lan|home|test|invalid)$/.test(
      host
    )
  )
    throw invalid();
  const ip = isIP(host);
  if (!ip && !host.includes(".")) throw invalid();
  if (ip === 4) {
    const [a, b] = host.split(".").map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19))
    )
      throw invalid();
  }
  if (
    ip === 6 &&
    (host === "::" ||
      host === "::1" ||
      /^(?:fc|fd|fe[89ab]|fec|fed|fee|fef|ff)/.test(host) ||
      host.startsWith("::ffff:") ||
      host.startsWith("::") ||
      host.startsWith("64:ff9b:"))
  )
    throw invalid();
  return url.href;
}

const buckets = new Map<string, { count: number; until: number }>();
function consume(userId: number, scope: "analyse" | "pdf") {
  const now = Date.now();
  for (const [key, value] of Array.from(buckets))
    if (value.until <= now) buckets.delete(key);
  const key = `${userId}:${scope}`;
  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= 10000)
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: "Tente mais tarde / Please retry later.",
      });
    bucket = { count: 0, until: now + 10 * 60 * 1000 };
    buckets.set(key, bucket);
  }
  if (bucket.count >= (scope === "analyse" ? 6 : 10))
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "Limite por utilizador atingido. Aguarde 10 minutos / User limit reached; wait 10 minutes.",
    });
  bucket.count++;
}
function checkpoint(standardId: string, requirementId: string) {
  const standard = getStandard(standardId);
  const requirement = standard?.requirements.find(
    item => item.id === requirementId
  );
  if (!standard || !requirement)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Norma ou checkpoint inválido / Invalid standard or checkpoint.",
    });
  return { standard, requirement };
}

export function createStandardsRouter(_legacyAccess?: StandardsAccess) {
  return router({
    workspace: readProcedure
      .input(z.strictObject({ projectId: projectId.optional() }))
      .query(async ({ ctx, input }): Promise<CorporateStandardsWorkspace> => {
        if (input.projectId !== undefined)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "As avaliações ISO são corporativas, não por projeto / ISO assessments are corporate, not project-specific.",
          });
        const canRead = corporateRoles.has(ctx.user.role);
        // PM/RAA retain the public catalogue for their separately authorized
        // project regulatory register, never confidential corporate ISO metadata.
        const [data, plans, recommendations] = canRead
          ? await Promise.all([
              loadStandardsWorkspace(),
              loadStandardsPlans(),
              loadCorporateRecommendations(),
            ])
          : [{ assessments: [], evidence: [] }, [], []];
        const isCorporate = (row: {
          projectId: number | null;
          scopeKey?: string;
        }) => row.projectId === null && row.scopeKey === "corporate";
        return {
          scope: "corporate",
          canRead,
          catalog: STANDARD_CATALOG,
          projects: [],
          assessments: data.assessments.filter(isCorporate),
          evidence: data.evidence.filter(isCorporate),
          plans: plans.filter(row => row.scopeKey === "corporate"),
          recommendations,
          canPlan: ctx.user.role === "admin",
          canWrite: canRead,
        };
      }),
    saveRecommendation: planProcedure
      .input(corporateRecommendationInputSchema)
      .mutation(async ({ ctx, input }) => ({
        success: true as const,
        recommendation: await persistCorporateRecommendation(ctx.user, input),
      })),
    savePlan: planProcedure
      .input(standardPlanInputSchema)
      .mutation(async ({ ctx, input }) => {
        const plan = await persistStandardsPlan(ctx.user, input);
        return { success: true, plan } as const;
      }),
    saveAssessment: writeProcedure
      .input(assessmentInput)
      .mutation(async ({ ctx, input }) => {
        const { requirement } = checkpoint(
          input.standardId,
          input.requirementId
        );
        await persistStandardsAssessment(ctx.user, requirement, input);
        return { success: true } as const;
      }),
    saveJointAssessments: writeProcedure
      .input(
        z.strictObject({
          projectId: z.null(),
          assessments: z
            .array(assessmentInput.extend({ humanConfirmed: z.boolean() }))
            .min(2)
            .max(8),
          humanConfirmed: z.boolean(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await persistStandardsJointAssessments(ctx.user, input);
        return { success: true, count: input.assessments.length } as const;
      }),
    saveEvidence: writeProcedure
      .input(evidenceInput)
      .mutation(async ({ ctx, input }) => {
        const sourceUrl = validateStandardsSourceUrl(input.sourceUrl);
        const id = await persistStandardsEvidence(ctx.user, {
          ...input,
          sourceUrl,
        });
        return { id };
      }),
    analyse: writeProcedure
      .input(
        z.strictObject({
          projectId: z.null(),
          standardId: z.string().min(1).max(80),
          requirementId: z.string().min(1).max(120),
          text: z.string().min(1).max(45000),
          language: z.enum(["pt", "en"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { standard, requirement } = checkpoint(
          input.standardId,
          input.requirementId
        );
        consume(ctx.user.id, "analyse");
        return analyseStandardsDocument(
          standard,
          requirement,
          input.text,
          input.language,
          { id: ctx.user.id }
        );
      }),
    analyseJoint: writeProcedure
      .input(
        z.strictObject({
          projectId: z.null(),
          targets: z
            .array(
              z.strictObject({
                standardId: z.string().min(1).max(80),
                requirementId: z.string().min(1).max(120),
              })
            )
            .min(1)
            .max(2)
            .refine(
              targets =>
                new Set(targets.map(target => target.standardId)).size ===
                targets.length,
              {
                message:
                  "Selecione ISO distintas / Select distinct ISO standards.",
              }
            ),
          text: z.string().min(1).max(45000),
          language: z.enum(["pt", "en"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const targets = input.targets.map(target =>
          checkpoint(target.standardId, target.requirementId)
        );
        consume(ctx.user.id, "analyse");
        return analyseJointStandardsDocument(
          targets,
          input.text,
          input.language,
          { id: ctx.user.id }
        );
      }),
    extractPdf: writeProcedure
      .input(
        z.strictObject({
          projectId: z.null(),
          data: z
            .string()
            .min(1)
            .max(Math.ceil(MAX_PDF_BYTES / 3) * 4 + 28),
          filename: z.string().trim().min(1).max(255),
        })
      )
      .mutation(async ({ ctx, input }) => {
        consume(ctx.user.id, "pdf");
        return extractStandardsPdf(input.data, input.filename);
      }),
  });
}

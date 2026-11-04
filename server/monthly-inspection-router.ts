import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import type { User } from "../drizzle/schema";
import * as data from "./monthly-inspection-data";
import { getUserById, insertAuditLog } from "./db";
import { storageGet, storagePut } from "./storage";
import { sanitizeFile } from "./file-sanitizer";
import {
  photoDimensions,
  exportMonthlyCompilation,
  exportMonthlySnapshot,
} from "./monthly-inspection-export";
import {
  monthlyId,
  monthlyPeriod,
  monthlyReportInput,
  monthlyWriteInput,
  monthlyCompileInput,
  catalogueFields,
  saveMonthlyInput,
  uploadMonthlyInput,
  MONTHLY_PHOTO_MAX_BYTES,
  monthlySummary,
  canEditMonthly,
  canReadMonthly,
} from "../shared/monthly-inspection";
import type { MonthlySnapshot } from "../shared/monthly-inspection";

export interface MonthlyInspectionAccess {
  assertProjectAccess: (user: User, projectId: number) => Promise<any>;
  assertProjectModuleAccess: (
    user: User,
    projectId: number,
    module: "ficha"
  ) => Promise<any>;
  /** Optional reuse of the existing non-exported routers.ts audit helper. */
  logFileUpload?: (
    userId: number,
    filename: string,
    mimeType: string,
    safe: boolean,
    threats: string[],
    context: string
  ) => Promise<void>;
}
export function decodeMonthlyPhoto(base64: string, mimeType: string) {
  if (
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      base64
    )
  )
    throw new TRPCError({ code: "BAD_REQUEST", message: "Base64 inválido." });
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > MONTHLY_PHOTO_MAX_BYTES)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "JPEG/PNG até 5 MB.",
    });
  try {
    const size = photoDimensions(bytes, mimeType);
    if (
      !size.width ||
      !size.height ||
      size.width > 20000 ||
      size.height > 20000 ||
      size.width * size.height > 100000000
    )
      throw new Error("Dimensions");
  } catch {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "O conteúdo não corresponde a uma fotografia JPEG/PNG válida.",
    });
  }
  return bytes;
}
export function monthlySafeFilename(filename: string, mimeType: string) {
  const stem =
    filename
      .replace(/.*[\\/]/, "")
      .replace(/\.[^.]+$/, "")
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9_-]/g, "_")
      .slice(0, 100) || "photo";
  return `${stem}.${mimeType === "image/png" ? "png" : "jpg"}`;
}
export function createMonthlyInspectionRouter(access: MonthlyInspectionAccess) {
  const base = protectedProcedure.use(({ ctx, next }) => {
    if (!canReadMonthly(ctx.user.role))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Acesso reservado à fiscalização RAA, Admin, DO e PM.",
      });
    return next({ ctx });
  });
  const editor = base.use(({ ctx, next }) => {
    if (!canEditMonthly(ctx.user.role))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Apenas RAA e Admin podem editar a fiscalização mensal.",
      });
    return next({ ctx });
  });
  const admin = editor.use(({ ctx, next }) => {
    if (ctx.user.role !== "admin")
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Gestão do catálogo reservada ao Admin.",
      });
    return next({ ctx });
  });
  async function projectAccess(user: User, projectId: number) {
    const project = await access.assertProjectAccess(user, projectId);
    await access.assertProjectModuleAccess(user, projectId, "ficha");
    if (String(project.code).trim().toUpperCase() === "SIN01")
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "SIN01 é apenas operação; sem fiscalização mensal PAAO.",
      });
    if (typeof project.enabledModules === "string") {
      let enabled: unknown;
      try {
        enabled = JSON.parse(project.enabledModules);
      } catch {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Configuração de módulos inválida.",
        });
      }
      if (!Array.isArray(enabled) || !enabled.includes("ficha"))
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "O projeto não tem o módulo ficha.",
        });
    }
    return project;
  }
  async function reportAccess(user: User, reportId: number, editable = false) {
    const report = await data.getMonthlyReport(reportId);
    const project = await projectAccess(user, report.projectId);
    if (!canEditMonthly(user.role) && report.status !== "finalized")
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "DO e PM só consultam relatórios finalizados.",
      });
    if (editable && report.status !== "draft")
      throw new TRPCError({
        code: "CONFLICT",
        message: "Reabra o relatório antes de editar.",
      });
    return { report, project };
  }
  async function ownedUrl<T extends { fileKey: string; url: string }>(
    photo: T
  ): Promise<T> {
    return { ...photo, url: (await storageGet(photo.fileKey)).url };
  }
  async function logFileUpload(
    userId: number,
    filename: string,
    mimeType: string,
    safe: boolean,
    threats: string[],
    context: string
  ) {
    if (access.logFileUpload)
      return access.logFileUpload(
        userId,
        filename,
        mimeType,
        safe,
        threats,
        context
      ); // Same audit action/entity as the existing helper; avoid importing main router.
    try {
      await insertAuditLog(
        userId,
        null,
        safe ? "file_upload" : "file_upload_blocked",
        "file",
        null,
        null,
        JSON.stringify({
          filename,
          mimeType,
          context,
          safe,
          threats,
          timestamp: new Date().toISOString(),
        })
      );
    } catch (error) {
      console.error("[Monthly inspection] upload audit failed", error);
    }
  }
  return router({
    list: base
      .input(
        z.object({
          projectId: monthlyId,
          year: z.number().int().min(2000).max(2100).optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        await projectAccess(ctx.user, input.projectId);
        const reports = await data.listMonthlyReports(
          input.projectId,
          input.year,
          !canEditMonthly(ctx.user.role)
        );
        return Promise.all(
          reports.map(async report => ({
            ...report,
            summary: monthlySummary(await data.getMonthlyItems(report.id)),
          }))
        );
      }),
    catalogue: base
      .input(z.object({ projectId: monthlyId }))
      .query(async ({ ctx, input }) => {
        await projectAccess(ctx.user, input.projectId);
        if (!canEditMonthly(ctx.user.role))
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "DO/PM consultam o catálogo apenas nas fichas finalizadas.",
          });
        return data.getMonthlyCatalogue(input.projectId);
      }),
    ensureCatalogue: editor
      .input(z.object({ projectId: monthlyId }))
      .mutation(async ({ ctx, input }) => {
        await projectAccess(ctx.user, input.projectId);
        return data.ensureMonthlyWeeklyCatalogue(input.projectId, ctx.user.id);
      }),
    create: editor.input(monthlyPeriod).mutation(async ({ ctx, input }) => {
      await projectAccess(ctx.user, input.projectId);
      return data.createMonthlyReport(input, ctx.user.id);
    }),
    workspace: base.input(monthlyReportInput).query(async ({ ctx, input }) => {
      const { report } = await reportAccess(ctx.user, input.reportId);
      const canEdit =
        canEditMonthly(ctx.user.role) && report.status === "draft";
      const snapshot =
        report.status === "finalized"
          ? await data.getMonthlySnapshot(report.id, report.revision)
          : null;
      const reportItems =
        snapshot?.items ?? (await data.getMonthlyItems(report.id));
      const photos =
        snapshot?.evidence ?? (await data.getMonthlyEvidence(report.id));
      return {
        report: snapshot?.report ?? report,
        items: reportItems,
        catalogue: canEditMonthly(ctx.user.role)
          ? await data.getMonthlyCatalogue(report.projectId)
          : [],
        evidence: await Promise.all(photos.map(ownedUrl)),
        candidates: canEdit
          ? await Promise.all(
              (await data.getMonthlyCandidates(report)).map(ownedUrl)
            )
          : [],
        canEdit,
      };
    }),
    save: editor.input(saveMonthlyInput).mutation(async ({ ctx, input }) => {
      const { report } = await reportAccess(ctx.user, input.reportId, true);
      if (input.ownerId) {
        const owner = await getUserById(input.ownerId);
        if (!owner || !canEditMonthly(owner.role))
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Responsável deve ser RAA ou Admin com acesso ao projeto.",
          });
        await projectAccess(owner, report.projectId);
      }
      return data.saveMonthlyReport(input, ctx.user.id);
    }),
    syncCatalogue: editor
      .input(monthlyWriteInput)
      .mutation(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId, true);
        return data.syncMonthlyCatalogue(
          input.reportId,
          input.expectedRevision,
          ctx.user.id
        );
      }),
    finalize: editor
      .input(monthlyWriteInput)
      .mutation(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId, true);
        return data.finalizeMonthlyReport(
          input.reportId,
          input.expectedRevision,
          ctx.user.id
        );
      }),
    reopen: editor.input(monthlyWriteInput).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId);
      return data.reopenMonthlyReport(
        input.reportId,
        input.expectedRevision,
        ctx.user.id
      );
    }),
    uploadPhoto: editor
      .input(uploadMonthlyInput)
      .mutation(async ({ ctx, input }) => {
        const { report } = await reportAccess(ctx.user, input.reportId, true);
        const scoped = await data.getMonthlyItems(report.id);
        if (!scoped.some(item => item.id === input.itemId))
          throw new TRPCError({ code: "NOT_FOUND" });
        if (report.revision !== input.expectedRevision)
          throw new TRPCError({ code: "CONFLICT" });
        let buffer: Buffer;
        try {
          buffer = decodeMonthlyPhoto(input.base64, input.mimeType);
        } catch (error) {
          await logFileUpload(
            ctx.user.id,
            input.filename,
            input.mimeType,
            false,
            ["Invalid image/size"],
            "monthly-inspection"
          );
          throw error;
        }
        const sanitization = await sanitizeFile(
          buffer,
          input.mimeType,
          input.filename
        );
        await logFileUpload(
          ctx.user.id,
          input.filename,
          input.mimeType,
          sanitization.safe,
          sanitization.threats,
          "monthly-inspection"
        );
        if (!sanitization.safe)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Fotografia bloqueada pelo saneamento.",
          });
        const filename = monthlySafeFilename(input.filename, input.mimeType);
        const stored = await storagePut(
          `monthly-inspection/${report.projectId}/${report.id}/${randomUUID()}-${filename}`,
          buffer,
          input.mimeType
        );
        return data.insertMonthlyEvidence(
          report.id,
          input.expectedRevision,
          input.itemId,
          ctx.user.id,
          {
            fileKey: stored.key,
            url: stored.url,
            filename:
              input.filename
                .replace(/.*[\\/]/, "")
                .replace(/[\x00-\x1f]/g, "")
                .slice(0, 255) || filename,
            mimeType: input.mimeType,
            fileSize: buffer.length,
            caption: input.caption,
          }
        );
      }),
    selectGcPhoto: editor
      .input(
        monthlyWriteInput.extend({
          itemId: monthlyId,
          sourceEvidenceId: monthlyId,
          sourceKind: z.enum(["image", "file"]).default("image"),
          caption: z.string().max(2000).default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId, true);
        return data.insertMonthlyEvidence(
          input.reportId,
          input.expectedRevision,
          input.itemId,
          ctx.user.id,
          undefined,
          input.sourceEvidenceId,
          input.caption,
          input.sourceKind
        );
      }),
    updatePhoto: editor
      .input(
        monthlyWriteInput.extend({
          evidenceId: monthlyId,
          caption: z.string().max(2000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId, true);
        return data.editMonthlyEvidence(
          input.reportId,
          input.expectedRevision,
          input.evidenceId,
          ctx.user.id,
          input.caption
        );
      }),
    removePhoto: editor
      .input(monthlyWriteInput.extend({ evidenceId: monthlyId }))
      .mutation(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId, true);
        return data.editMonthlyEvidence(
          input.reportId,
          input.expectedRevision,
          input.evidenceId,
          ctx.user.id
        );
      }),
    catalogueSave: admin
      .input(
        catalogueFields.extend({
          projectId: monthlyId,
          catalogId: monthlyId.optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await projectAccess(ctx.user, input.projectId);
        const { projectId, catalogId, ...value } = input;
        return data.saveMonthlyCatalogue(
          projectId,
          value,
          ctx.user.id,
          catalogId
        );
      }),
    importWeeklyCatalogue: admin
      .input(z.object({ projectId: monthlyId, confirmed: z.literal(true) }))
      .mutation(async ({ ctx, input }) => {
        await projectAccess(ctx.user, input.projectId);
        return data.importMonthlyWeeklyCatalogue(input.projectId, ctx.user.id);
      }),
    revisions: base.input(monthlyReportInput).query(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId);
      return data.listMonthlyRevisions(input.reportId);
    }),
    revision: base
      .input(
        monthlyReportInput.extend({ revision: z.number().int().positive() })
      )
      .query(async ({ ctx, input }) => {
        await reportAccess(ctx.user, input.reportId);
        const snapshot = await data.getMonthlySnapshot(
          input.reportId,
          input.revision
        );
        return {
          ...snapshot,
          evidence: await Promise.all(snapshot.evidence.map(ownedUrl)),
        };
      }),
    compile: base.input(monthlyCompileInput).query(async ({ ctx, input }) => {
      const project = await projectAccess(ctx.user, input.projectId);
      const compilation = await data.compileMonthlyReports(project, input);
      for (const measure of compilation.measures)
        measure.evidence = await Promise.all(measure.evidence.map(ownedUrl));
      return compilation;
    }),
    exportWord: base
      .input(
        monthlyReportInput.extend({
          language: z.enum(["pt", "en"]).default("pt"),
          revision: z.number().int().positive().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { project, report } = await reportAccess(
          ctx.user,
          input.reportId
        );
        let snapshot: MonthlySnapshot;
        if (input.revision || report.status === "finalized")
          snapshot = await data.getMonthlySnapshot(
            report.id,
            input.revision ?? report.revision
          );
        else
          snapshot = {
            formatVersion: 1,
            report,
            items: await data.getMonthlyItems(report.id),
            evidence: await data.getMonthlyEvidence(report.id),
          };
        return exportMonthlySnapshot(project, snapshot, input.language);
      }),
    exportCompilation: base
      .input(
        z
          .object({
            projectId: monthlyId,
            startMonth: z.string(),
            endMonth: z.string(),
            reportIds: z.array(monthlyId).optional(),
            language: z.enum(["pt", "en"]).default("pt"),
          })
          .superRefine((input, ctx) => {
            const parsed = monthlyCompileInput.safeParse(input);
            if (!parsed.success)
              for (const issue of parsed.error.issues)
                ctx.addIssue({
                  code: "custom",
                  message: issue.message,
                  path: issue.path,
                });
          })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await projectAccess(ctx.user, input.projectId);
        return exportMonthlyCompilation(
          await data.compileMonthlyReports(project, input),
          input.language
        );
      }),
  });
}
export type MonthlyInspectionRouter = ReturnType<
  typeof createMonthlyInspectionRouter
>;

/** Type-only bridge until parent registers monthlyInspection in appRouter. */
function monthlyInspectionRootForTypes(access: MonthlyInspectionAccess) {
  return router({ monthlyInspection: createMonthlyInspectionRouter(access) });
}
export type MonthlyInspectionRootRouter = ReturnType<
  typeof monthlyInspectionRootForTypes
>;

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import type { User } from "../drizzle/schema";
import * as data from "./leed-site-reports-data";
import { getUserById } from "./db";
import { storagePut } from "./storage";
import { sanitizeFile } from "./file-sanitizer";
import { saveSiteReportInput, siteReportTypeSchema, siteReportCadenceSchema } from "../shared/leed-site-reports";
import { getSiteReportTemplate } from "../shared/leed-site-reports-templates";

export interface LeedSiteReportsAccess {
  assertProjectAccess: (user: User, projectId: number) => Promise<any>;
  assertProjectModuleAccess: (user: User, projectId: number, module: "ficha") => Promise<any>;
  logFileUpload?: (userId: number, filename: string, mimeType: string, safe: boolean, threats: string[], context: string) => Promise<void>;
}
const id = z.number().int().positive();
const timestamp = z.number().int().min(data.MIN_REPORT_DATE).max(data.MAX_REPORT_DATE);
const reportInput = z.object({ reportId: id }).strict();
const writeInput = reportInput.extend({ expectedRevision: id });
const companyInput = z.object({ projectId: id, companyId: id.optional() }).strict();
const photoMetadata = { caption: z.string().max(2000).optional(), location: z.string().trim().max(1000).optional(), takenAt: timestamp.nullable().optional() };
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export function siteReportSafeFilename(filename: string, mimeType: string) {
  const stem = filename.replace(/.*[\\/]/, "").replace(/\.[^.]+$/, "").normalize("NFKD").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100) || "photo";
  return `${stem}.${mimeType === "image/png" ? "png" : "jpg"}`;
}
/** Decode and actually parse the image before uploading; MIME labels alone are
 * not sufficient. Re-encoding strips metadata, appended content and polyglots. */
export async function prepareSiteReportUpload(base64: string, mimeType: "image/jpeg" | "image/png") {
  if (base64.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64))
    throw new TRPCError({ code: "BAD_REQUEST", message: "Base64 inválido ou fotografia superior a 5 MB." });
  const buffer = Buffer.from(base64, "base64");
  if (!buffer.length || buffer.length > MAX_PHOTO_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Fotografias JPEG/PNG até 5 MB." });
  try {
    const image = sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" });
    const metadata = await image.metadata();
    if (metadata.format !== (mimeType === "image/png" ? "png" : "jpeg") || !metadata.width || !metadata.height || metadata.width > 12000 || metadata.height > 12000 || (metadata.pages ?? 1) !== 1) throw new Error("Image format/dimensions");
    const safeBytes = await (mimeType === "image/png" ? image.png() : image.jpeg({ quality: 92 })).toBuffer();
    if (safeBytes.length > MAX_PHOTO_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Fotografia saneada superior a 5 MB." });
    return safeBytes;
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo não é uma fotografia JPEG/PNG válida." });
  }
}
export function createLeedSiteReportsRouter(access: LeedSiteReportsAccess) {
  const base = protectedProcedure.use(({ ctx, next }) => {
    if (!data.canReadSiteReports(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Sem acesso aos relatórios de obra LEED." });
    return next({ ctx });
  });
  const author = base.use(({ ctx, next }) => {
    if (!["admin", "ee"].includes(ctx.user.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas a EE da empresa e Admin podem editar." });
    return next({ ctx });
  });
  async function projectAccess(user: User, projectId: number) {
    const project = await access.assertProjectAccess(user, projectId);
    await access.assertProjectModuleAccess(user, projectId, "ficha");
    if (project.active === 0 || String(project.code).trim().toUpperCase() === "SIN01") throw new TRPCError({ code: "FORBIDDEN", message: "Projeto sem relatórios de obra." });
    if (typeof project.enabledModules === "string") {
      try {
        const enabled: unknown = JSON.parse(project.enabledModules);
        if (!Array.isArray(enabled) || !enabled.includes("ficha")) throw new Error("No ficha");
      } catch { throw new TRPCError({ code: "FORBIDDEN", message: "Módulo ficha não disponível." }); }
    }
    return project;
  }
  async function scopedCompany(user: User, projectId: number, companyId?: number) {
    const scopedId = user.role === "ee" ? user.companyId : companyId;
    if (!scopedId || (user.role === "ee" && companyId !== undefined && companyId !== user.companyId)) throw new TRPCError({ code: "FORBIDDEN", message: "Escolha a empresa EE autorizada." });
    const [company] = await data.getSiteReportCompanies(projectId, scopedId);
    if (!company) throw new TRPCError({ code: "FORBIDDEN", message: "A empresa EE não está ativa neste projeto." });
    return company;
  }
  async function reportAccess(user: User, reportId: number, editable = false) {
    const report = await data.getSiteReport(reportId);
    const project = await projectAccess(user, report.projectId);
    if (user.role === "ee" && report.companyId !== user.companyId) throw new TRPCError({ code: "FORBIDDEN" });
    const [company] = await data.getSiteReportCompanies(report.projectId, report.companyId);
    if (!company) throw new TRPCError({ code: "FORBIDDEN", message: "Empresa EE não ativa no projeto." });
    if (editable && !data.canWriteSiteReports(user, report.companyId)) throw new TRPCError({ code: "FORBIDDEN" });
    if (editable && report.status !== "draft") throw new TRPCError({ code: "CONFLICT", message: "Relatório finalizado não pode ser alterado." });
    return { report, project, company };
  }
  return router({
    list: base.input(companyInput).query(async ({ ctx, input }) => {
      await projectAccess(ctx.user, input.projectId);
      if (ctx.user.role === "ee" && (!ctx.user.companyId || (input.companyId && input.companyId !== ctx.user.companyId))) throw new TRPCError({ code: "FORBIDDEN" });
      const companyId = ctx.user.role === "ee" ? ctx.user.companyId! : input.companyId;
      const companies = await data.getSiteReportCompanies(input.projectId, companyId);
      if (companyId && !companies.length) throw new TRPCError({ code: "FORBIDDEN" });
      const allowed = new Set(companies.map(company => company.id));
      const rows = await data.listSiteReports(input.projectId, companyId, Array.from(allowed));
      // Defense in depth: aggregate photos and parse content only AFTER filtering
      // by the active companies already authorized for this request.
      const authorizedReports = rows.reports.filter(report => allowed.has(report.companyId));
      return { reports: await data.enrichSiteReportList(authorizedReports), companies,
        settings: rows.settings.filter(setting => allowed.has(setting.companyId)).map(setting => ({ ...setting, nextDueAt: setting.dueAt })),
        // Every listed EE company is already active and assigned to this
        // project; its active EE users inherit that project access. Admins
        // already have project access. No N+1 user/assignment lookup is needed.
        responsibles: ["admin", "ee"].includes(ctx.user.role) ? await data.getSiteReportResponsibles(companies.map(company => company.id), ctx.user.role === "admin") : [],
        canCreate: ["admin", "ee"].includes(ctx.user.role) && companies.length > 0, canManage: ctx.user.role === "admin" };
    }),
    get: base.input(reportInput).query(async ({ ctx, input }) => {
      const { report, project, company } = await reportAccess(ctx.user, input.reportId);
      const [photos, leedSystem, mapping] = await Promise.all([data.getSiteReportPhotos(report.id), data.getSiteReportLeedSystem(report.projectId), data.getSiteReportMappingDiagnostics(report)]);
      return { report, content: data.reportContent(report), photos: photos.map(photo => ({ ...photo, caption: photo.caption ?? "", location: photo.location ?? "", url: `/api/storage/object/${photo.fileKey}` })),
        template: getSiteReportTemplate(report.type), canEdit: data.canWriteSiteReports(ctx.user, report.companyId) && report.status === "draft",
        projectName: project.name, companyName: company.name, leedSystem, mapping };
    }),
    create: author.input(companyInput.extend({ type: siteReportTypeSchema, cadence: siteReportCadenceSchema, periodStart: timestamp, periodEnd: timestamp, copyFromId: id.optional() })).mutation(async ({ ctx, input }) => {
      await projectAccess(ctx.user, input.projectId);
      const company = await scopedCompany(ctx.user, input.projectId, input.companyId);
      return data.createSiteReport({ ...input, companyId: company.id }, ctx.user);
    }),
    save: author.input(saveSiteReportInput).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.saveSiteReport(input, ctx.user);
    }),
    candidates: author.input(reportInput).query(async ({ ctx, input }) => {
      const { report } = await reportAccess(ctx.user, input.reportId, true);
      return data.getSiteReportCandidates(report);
    }),
    preload: author.input(writeInput).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.preloadSiteReport(input, ctx.user);
    }),
    addPhoto: author.input(writeInput.extend({ itemNumber: id, sourceId: id, sourceKind: z.enum(["image", "file"]), ...photoMetadata })).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.addSiteReportPhoto(input, ctx.user);
    }),
    uploadPhoto: author.input(writeInput.extend({ itemNumber: id, data: z.string().max(Math.ceil(MAX_PHOTO_BYTES / 3) * 4), filename: z.string().min(1).max(255), mimeType: z.enum(["image/jpeg", "image/png"]), ...photoMetadata })).mutation(async ({ ctx, input }) => {
      const { report } = await reportAccess(ctx.user, input.reportId, true);
      if (report.revision !== input.expectedRevision) throw new TRPCError({ code: "CONFLICT" });
      if (!data.siteReportItems(report.type).some(item => item.number === input.itemNumber)) throw new TRPCError({ code: "NOT_FOUND" });
      data.assertSiteReportPhotoLimits(await data.getSiteReportPhotos(report.id), [input]);
      let buffer: Buffer;
      try { buffer = await prepareSiteReportUpload(input.data, input.mimeType); }
      catch (error) {
        await access.logFileUpload?.(ctx.user.id, input.filename, input.mimeType, false, ["Invalid photograph/size"], "leed-site-report");
        throw error;
      }
      const sanitized = await sanitizeFile(buffer, input.mimeType, input.filename);
      await access.logFileUpload?.(ctx.user.id, input.filename, input.mimeType, sanitized.safe, sanitized.threats, "leed-site-report");
      if (!sanitized.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "Fotografia bloqueada pelo saneamento." });
      const filename = siteReportSafeFilename(input.filename, input.mimeType);
      const stored = await storagePut(`leed-reports/${report.projectId}/${report.id}/${randomUUID()}-${filename}`, buffer, input.mimeType);
      // Re-check revision under the report lock; an unreferenced object remains
      // inaccessible when another author won the race while bytes were uploaded.
      return data.insertOwnSiteReportPhoto(input, { fileKey: stored.key, filename, mimeType: input.mimeType }, ctx.user);
    }),
    updatePhoto: author.input(writeInput.extend({ photoId: id, caption: z.string().max(2000), location: z.string().trim().max(1000), takenAt: timestamp.nullable() })).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.editSiteReportPhoto(input, ctx.user, { caption: input.caption, location: input.location, takenAt: input.takenAt });
    }),
    removePhoto: author.input(writeInput.extend({ photoId: id })).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.editSiteReportPhoto(input, ctx.user);
    }),
    finalize: author.input(writeInput).mutation(async ({ ctx, input }) => {
      await reportAccess(ctx.user, input.reportId, true);
      return data.finalizeSiteReport(input, ctx.user);
    }),
    configureSchedule: author.input(companyInput.extend({ type: siteReportTypeSchema, cadence: siteReportCadenceSchema, nextDueAt: timestamp.nullable(), responsibleId: id.nullable() })).mutation(async ({ ctx, input }) => {
      await projectAccess(ctx.user, input.projectId);
      const company = await scopedCompany(ctx.user, input.projectId, input.companyId);
      if (input.responsibleId !== null) {
        const responsible = await getUserById(input.responsibleId);
        if (!responsible || responsible.accountStatus !== "active" || !data.canWriteSiteReports(responsible, company.id) || (ctx.user.role === "ee" && responsible.role !== "ee")) throw new TRPCError({ code: "BAD_REQUEST", message: "Responsável não autorizado para esta empresa." });
        await projectAccess(responsible, input.projectId);
      }
      return data.saveSiteReportSettings({ projectId: input.projectId, companyId: company.id, type: input.type, cadence: input.cadence, startAt: null, dueAt: input.nextDueAt, responsibleId: input.responsibleId }, ctx.user);
    }),
    exportWord: base.input(reportInput.extend({ language: z.enum(["pt", "en"]).default("pt") })).mutation(async ({ ctx, input }) => {
      const { report, project, company } = await reportAccess(ctx.user, input.reportId);
      const [photos, leedSystem] = await Promise.all([data.getSiteReportPhotos(report.id), data.getSiteReportLeedSystem(report.projectId)]);
      const { buildLeedSiteReportWord } = await import("./leed-site-reports-export");
      const buffer = await buildLeedSiteReportWord({ report: { ...report, reportNumber: String(report.reportNumber) }, content: data.reportContent(report),
        photos: photos.map(photo => ({ ...photo, caption: photo.caption ?? "", location: photo.location ?? "" })), projectName: project.name,
        companyName: company.name, leedSystem: leedSystem ?? "", language: input.language });
      return { filename: `LEED-${report.type.toUpperCase()}-${report.reportNumber}-${new Date(report.periodStart).toISOString().slice(0, 10)}.docx`, data: buffer.toString("base64") };
    }),
  });
}
export type LeedSiteReportsRouter = ReturnType<typeof createLeedSiteReportsRouter>;

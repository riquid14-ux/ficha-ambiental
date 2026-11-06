import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { User } from "../drizzle/schema";
import { protectedProcedure, router } from "./_core/trpc";
import * as data from "./sin01-certifications-data";
import { sanitizeFile } from "./file-sanitizer";
import { storagePut } from "./storage";

export interface Sin01CertificationsAccess {
  assertProjectAccess: (user: User, projectId: number) => Promise<any>;
  assertProjectModuleAccess: (user: User, projectId: number, module: "operacao") => Promise<any>;
  assertDocumentView: (user: User, projectId: number) => Promise<any>;
  assertDocumentManage: (user: User, projectId: number) => Promise<any>;
  logFileUpload?: (userId: number, filename: string, mimeType: string, safe: boolean, threats: string[], context: string) => Promise<void>;
}
export const SIN01_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_BASE64 = Math.ceil(SIN01_MAX_UPLOAD_BYTES / 3) * 4;
const mimeSchema = z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
type EvidenceMime = z.infer<typeof mimeSchema>;
const uploadSchema = data.sin01WriteScopeSchema.extend({ title: z.string().trim().min(1).max(300), filename: z.string().trim().min(1).max(255).regex(/^[^\\/\r\n\0]+$/), mimeType: mimeSchema, fileBase64: z.string().min(4).max(MAX_BASE64) });
export function sin01EvidenceFilename(filename: string, mimeType: EvidenceMime) {
  const stem = filename.replace(/.*[\\/]/, "").replace(/\.[^.]+$/, "").normalize("NFKD").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100) || "evidence";
  const extension = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mimeType];
  return `${stem}.${extension}`;
}
/** Parse bytes, never trust the MIME label; images are re-encoded to strip payloads. */
export async function prepareSin01EvidenceUpload(base64: string, mimeType: EvidenceMime): Promise<Buffer> {
  if (base64.length > MAX_BASE64) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Evidências até 5 MB." });
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) throw new TRPCError({ code: "BAD_REQUEST", message: "Base64 inválido." });
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > SIN01_MAX_UPLOAD_BYTES || bytes.toString("base64") !== base64) throw new TRPCError({ code: "BAD_REQUEST", message: "Conteúdo inválido ou superior a 5 MB." });
  if (mimeType === "application/pdf") {
    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-" || !/%%EOF\s*$/.test(bytes.subarray(-1024).toString("latin1"))) throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo não é um PDF válido." });
    // Decode escaped PDF names before the scanner; block active/encrypted containers.
    const normalized = bytes.toString("latin1").replace(/#([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    if (/\/(?:Encrypt|JS|JavaScript|Launch|EmbeddedFile|RichMedia|XFA|SubmitForm|ImportData)\b/i.test(normalized)) throw new TRPCError({ code: "BAD_REQUEST", message: "PDF protegido ou com conteúdo ativo não permitido." });
    let parser: import("pdf-parse").PDFParse | undefined;
    try {
      const { PDFParse } = await import("pdf-parse");
      parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false, disableAutoFetch: true, disableStream: true, stopAtErrors: true });
      const info = await parser.getInfo();
      if (!info.total || info.total > 150) throw new Error("pages");
    } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "PDF inválido; limite de 150 páginas." }); }
    finally { await parser?.destroy().catch(() => undefined); }
    return bytes;
  }
  try {
    const expected = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[mimeType];
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" });
    const metadata = await image.metadata();
    if (metadata.format !== expected || !metadata.width || !metadata.height || metadata.width > 12000 || metadata.height > 12000 || (metadata.pages ?? 1) !== 1) throw new Error("format");
    const clean = await (mimeType === "image/png" ? image.png() : mimeType === "image/webp" ? image.webp({ quality: 92 }) : image.jpeg({ quality: 92 })).toBuffer();
    if (clean.length > SIN01_MAX_UPLOAD_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Evidência saneada superior a 5 MB." });
    return clean;
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({ code: "BAD_REQUEST", message: "O conteúdo não é uma imagem JPEG/PNG/WebP válida." });
  }
}
export function createSin01CertificationsRouter(access: Sin01CertificationsAccess) {
  const base = protectedProcedure.use(({ ctx, next }) => { data.assertSin01Actor(ctx.user); return next({ ctx }); });
  async function projectAccess(user: User, projectId: number) {
    const project = await access.assertProjectAccess(user, projectId);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projeto não encontrado." });
    if (project.id !== projectId || project.code !== "SIN01" || project.active !== 1) throw new TRPCError({ code: "FORBIDDEN", message: "Certificações apenas para o projeto SIN01 ativo." });
    await access.assertProjectModuleAccess(user, projectId, "operacao");
    await access.assertDocumentView(user, projectId);
    return project;
  }
  async function canEdit(user: User, projectId: number) {
    if (["admin", "dono_obra"].includes(user.role)) return true;
    if (user.role !== "pm") return false;
    try { await access.assertDocumentManage(user, projectId); return true; }
    catch (error) { if (error instanceof TRPCError && error.code === "FORBIDDEN") return false; throw error; }
  }
  async function writeAccess(user: User, projectId: number) {
    await projectAccess(user, projectId);
    data.assertSin01Actor(user, true, user.role === "pm");
    await access.assertDocumentManage(user, projectId);
  }
  return router({
    workspace: base.input(data.sin01ScopeSchema).query(async ({ ctx, input }) => {
      await projectAccess(ctx.user, input.projectId);
      return data.readSin01Workspace(input, await canEdit(ctx.user, input.projectId));
    }),
    save: base.input(data.sin01SaveSchema).mutation(async ({ ctx, input }) => {
      await writeAccess(ctx.user, input.projectId);
      return data.saveSin01Workspace(input, ctx.user, ctx.user.role === "pm");
    }),
    uploadEvidence: base.input(uploadSchema).mutation(async ({ ctx, input }) => {
      await writeAccess(ctx.user, input.projectId);
      const before = await data.readSin01Workspace({ projectId: input.projectId, year: input.year }, true);
      data.assertSin01Revision(before.revision, input.expectedRevision);
      if (before.state.evidence.length >= 200) throw new TRPCError({ code: "BAD_REQUEST", message: "Limite de 200 evidências por ano." });
      let buffer: Buffer;
      try { buffer = await prepareSin01EvidenceUpload(input.fileBase64, input.mimeType); }
      catch (error) {
        await access.logFileUpload?.(ctx.user.id, input.filename, input.mimeType, false, ["Invalid evidence content/size"], "sin01-certifications");
        throw error;
      }
      const sanitized = await sanitizeFile(buffer, input.mimeType, input.filename);
      await access.logFileUpload?.(ctx.user.id, input.filename, input.mimeType, sanitized.safe, sanitized.threats, "sin01-certifications");
      if (!sanitized.safe) throw new TRPCError({ code: "BAD_REQUEST", message: "Evidência bloqueada pela verificação de segurança." });
      const filename = sin01EvidenceFilename(input.filename, input.mimeType);
      const stored = await storagePut(`sin01-certifications/${input.projectId}/${input.year}/${randomUUID()}-${filename}`, buffer, input.mimeType);
      // Authorization is rechecked after upload, and revision again under the DB lock.
      // Losing races leave only an unreferenced, non-public object.
      await writeAccess(ctx.user, input.projectId);
      return data.attachSin01Evidence({ projectId: input.projectId, year: input.year, expectedRevision: input.expectedRevision }, { id: randomUUID(), title: input.title, fileKey: stored.key, filename, mimeType: input.mimeType, createdAt: Date.now(), createdBy: ctx.user.id }, ctx.user, ctx.user.role === "pm");
    }),
  });
}
export type Sin01CertificationsRouter = ReturnType<typeof createSin01CertificationsRouter>;

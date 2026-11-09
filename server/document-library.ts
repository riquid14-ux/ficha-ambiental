import type { Express } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import * as db from "./db";
import { authenticateLocalRequest } from "./auth/session";
import { storageFetchObject } from "./storage";
import { canReadPrivateResources, hasConfiguredModule } from "./private-resource-access";

export const DOCUMENT_LIBRARY_READER_ROLES = new Set(["admin", "dono_obra", "pm", "raa", "ee"]);
export function canReadDocumentLibrary(user: { role?: string } | null | undefined) {
  return Boolean(user?.role && DOCUMENT_LIBRARY_READER_ROLES.has(user.role));
}

async function userCanAccessProject(user: { id: number; role: string; companyId?: number | null }, projectId: number) {
  const project = await db.getProjectById(projectId);
  if (!project || project.active === 0) return false;
  if (user.role === "admin" || user.role === "dono_obra") return true;
  const userProjects = await db.getUserProjects(user.id);
  if (user.role === "pm") return userProjects.some(item => item.projectId === projectId && hasConfiguredModule(item.accessModules, "documentacao"));
  if (user.role === "ee" && !user.companyId) return false;
  const companyProjects = user.companyId ? await db.getProjectsForCompany(user.companyId) : [];
  return userProjects.some(item => item.projectId === projectId) || companyProjects.some(item => item.projectId === projectId);
}

function safeDownloadName(filename: string) {
  return filename.replace(/[\\/\r\n"]/g, "_").slice(0, 180) || "documento.pdf";
}

/** Provider-neutral private streaming. Account, role and scope are rechecked before bytes. */
export function registerDocumentLibraryRoutes(app: Express) {
  app.get("/api/documentos/:id/pdf", async (req, res) => {
    const documentId = Number(req.params.id);
    if (!Number.isSafeInteger(documentId) || documentId < 1) { res.status(404).send("Documento não encontrado."); return; }
    let user;
    try { user = await authenticateLocalRequest(req); }
    catch { res.status(401).send("Autenticação necessária."); return; }
    if (!canReadPrivateResources(user) || !canReadDocumentLibrary(user)) {
      res.status(403).send("Sem autorização para consultar documentação."); return;
    }
    const projectId = Number(req.query.projectId);
    if (!Number.isSafeInteger(projectId) || projectId < 1) { res.status(400).send("Seleccione um projeto válido para consultar o documento."); return; }
    try {
      if (!await userCanAccessProject(user, projectId)) { res.status(403).send("Sem acesso ao projeto seleccionado."); return; }
      const document = await db.getDocumentLibraryItemById(documentId);
      if (!document || (document.status !== "published" && user.role !== "admin") || !await db.documentLibraryAppliesToProject(documentId, projectId)) {
        res.status(404).send("Documento não encontrado."); return;
      }
      const controller = new AbortController();
      const abort = () => { if (!res.writableFinished) controller.abort(); };
      res.once("close", abort);
      try {
        const upstream = await storageFetchObject(document.fileKey, { signal: controller.signal });
        if (!upstream.ok || !upstream.body) { res.status(502).send("Não foi possível obter o documento."); return; }
        res.status(200);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="${safeDownloadName(document.filename)}"`);
        res.setHeader("Cache-Control", "private, no-store, max-age=0");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        await pipeline(Readable.fromWeb(upstream.body as never), res);
      } finally { res.off("close", abort); }
    } catch {
      console.error("[DocumentLibrary] Falha ao servir documento privado.");
      if (!res.headersSent) res.status(502).send("Não foi possível obter o documento.");
      else if (!res.destroyed) res.destroy();
    }
  });
}

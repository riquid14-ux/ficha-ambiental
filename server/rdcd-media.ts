import type { Express } from "express";
import { Readable } from "node:stream";
import { authenticateLocalRequest } from "./auth/session";
import { storageFetchObject } from "./storage";
import { canReadPrivateResources } from "./private-resource-access";
import * as db from "./db";

const DEFAULT_RDCD_LOGO_KEYS = new Set([
  "start-campus-rdcd_d271a631.png",
  "gleeds-rdcd_56c50b11.png",
  "quadrante-rdcd_c9e7bf7d.jpg",
]);

function typeForKey(key: string) {
  return key.endsWith(".png") ? "image/png" : "image/jpeg";
}

/**
 * Streams only the identity marks available to a report editor. It avoids
 * browser-to-cloud-storage redirects during client-side Word generation while
 * preserving per-project access for an uploaded custom mark.
 */
export function registerRdcdMediaRoutes(app: Express) {
  app.get("/api/rdcd/media/logo", async (req, res) => {
    const projectId = Number(req.query.projectId);
    const rawKey =
      typeof req.query.key === "string"
        ? req.query.key.replace(/^\/manus-storage\//, "")
        : "";
    if (
      !Number.isSafeInteger(projectId) ||
      projectId < 1 ||
      !rawKey ||
      rawKey.length > 500 ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(rawKey)
    ) {
      res.status(400).send("Referência de logótipo inválida.");
      return;
    }

    try {
      const user = await authenticateLocalRequest(req);
      if (!canReadPrivateResources(user) || (user.role !== "admin" && user.role !== "dono_obra")) {
        res.status(403).send("Sem acesso às marcas do RDCD.");
        return;
      }
      const project = await db.getProjectById(projectId);
      if (!project) {
        res.status(404).send("Projeto não encontrado.");
        return;
      }
      const customForProject = new RegExp(
        `^rdcd-branding/${projectId}/[A-Za-z0-9._-]+$`
      ).test(rawKey);
      if (!DEFAULT_RDCD_LOGO_KEYS.has(rawKey) && !customForProject) {
        res.status(404).send("Logótipo não encontrado.");
        return;
      }
      const upstream = await storageFetchObject(rawKey);
      if (!upstream.ok || !upstream.body) {
        res.status(502).send("Não foi possível obter o logótipo.");
        return;
      }
      res.status(200);
      res.setHeader("Content-Type", typeForKey(rawKey));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      Readable.fromWeb(upstream.body as never).pipe(res);
    } catch (error) {
      console.error("[RDCD] Failed to stream report logo");
      if (!res.headersSent) res.status(403).send("Sem acesso ao logótipo.");
    }
  });

  /**
   * Editorial figures are stored privately per project. The browser receives a
   * same-origin stream only after the same role gate used by RDCD drafts.
   */
  app.get("/api/rdcd/media/asset", async (req, res) => {
    const projectId = Number(req.query.projectId);
    const rawKey =
      typeof req.query.key === "string"
        ? req.query.key.replace(/^\/manus-storage\//, "")
        : "";
    if (
      !Number.isSafeInteger(projectId) ||
      projectId < 1 ||
      !rawKey ||
      rawKey.length > 500 ||
      !/^rdcd-assets\/\d+\/[A-Za-z0-9._-]+$/.test(rawKey)
    ) {
      res.status(400).send("Referência de figura inválida.");
      return;
    }
    if (!rawKey.startsWith(`rdcd-assets/${projectId}/`)) {
      res.status(404).send("Figura não encontrada.");
      return;
    }

    try {
      const user = await authenticateLocalRequest(req);
      if (!canReadPrivateResources(user) || (user.role !== "admin" && user.role !== "dono_obra")) {
        res.status(403).send("Sem acesso às figuras do RDCD.");
        return;
      }
      const project = await db.getProjectById(projectId);
      if (!project) {
        res.status(404).send("Projeto não encontrado.");
        return;
      }
      const upstream = await storageFetchObject(rawKey);
      if (!upstream.ok || !upstream.body) {
        res.status(502).send("Não foi possível obter a figura.");
        return;
      }
      res.status(200);
      res.setHeader("Content-Type", typeForKey(rawKey));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      Readable.fromWeb(upstream.body as never).pipe(res);
    } catch (error) {
      console.error("[RDCD] Failed to stream editorial figure");
      if (!res.headersSent) res.status(403).send("Sem acesso à figura.");
    }
  });
}

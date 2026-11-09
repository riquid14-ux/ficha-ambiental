import type { Express, Request, Response } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { authenticateLocalRequest } from "../auth/session";
import { normalizeKey, storageFetchObject } from "../storage";
import { authorizeStorageRead, isPublicBrandingKey, isSafeStorageKey } from "../storage-authorization";

function extractKey(value: unknown): string | null {
  const key = Array.isArray(value) ? value.join("/") : value;
  if (typeof key !== "string" || !isSafeStorageKey(key)) return null;
  try { return normalizeKey(key); } catch { return null; }
}

async function streamObject(req: Request, res: Response) {
  const key = extractKey(req.params.key);
  if (!key) {
    res.status(404).send("Recurso não encontrado.");
    return;
  }

  try {
    if (!isPublicBrandingKey(key)) {
      let user;
      try {
        user = await authenticateLocalRequest(req);
      } catch {
        res.status(401).send("Autenticação necessária.");
        return;
      }
      if (!user || !await authorizeStorageRead(user, key)) {
        res.status(404).send("Recurso não encontrado.");
        return;
      }
    }

    const controller = new AbortController();
    const abort = () => { if (!res.writableFinished) controller.abort(); };
    res.once("close", abort);
    try {
      const upstream = await storageFetchObject(key, { signal: controller.signal });
      if (!upstream.ok || !upstream.body) {
        res.status(502).send("Não foi possível obter o ficheiro.");
        return;
      }
      res.status(200);
      res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
      const length = upstream.headers.get("content-length");
      if (length) res.setHeader("Content-Length", length);
      res.setHeader("Cache-Control", isPublicBrandingKey(key) ? "public, max-age=86400" : "private, no-store, max-age=0");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      await pipeline(Readable.fromWeb(upstream.body as never), res);
    } finally { res.off("close", abort); }
  } catch (error) {
    // Do not log local absolute paths, object names or upstream signed URLs.
    console.error("[StorageProxy] Falha ao servir objeto");
    if (!res.headersSent) {
      res.status(error instanceof Error && error.name === "StorageObjectNotFoundError" ? 404 : 502).send("Não foi possível obter o ficheiro.");
    } else if (!res.destroyed) { res.destroy(); }
  }
}

/** Both existing aliases use the same authorization; no static filesystem mount. */
export function registerStorageProxy(app: Express) {
  // Express 4 requires a named regexp parameter; /*key is not a named wildcard in v4.
  app.get(new RegExp("^/api/storage/object/(?<key>.*)$"), streamObject);
  app.get(new RegExp("^/manus-storage/(?<key>.*)$"), streamObject);
}

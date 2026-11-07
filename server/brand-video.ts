import type { Express } from "express";
import { Readable } from "node:stream";
import { NORTHSTART_WELCOME_FILM_KEY } from "../shared/northstart-film";
import { storageGetSignedUrl } from "./storage";

const MAX_FILM_BYTES = 80 * 1024 * 1024;

/** Exactly one byte range; malformed or oversized numeric ranges never reach storage. */
export function isValidBrandVideoRange(value: string): boolean {
  const match = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(value);
  if (!match || (!match[1] && !match[2])) return false;
  const start = match[1] ? Number(match[1]) : null;
  const end = match[2] ? Number(match[2]) : null;
  if (start !== null && (!Number.isSafeInteger(start) || start < 0)) return false;
  if (end !== null && (!Number.isSafeInteger(end) || end < 0)) return false;
  if (start === null) return end !== null && end > 0;
  return end === null || end >= start;
}

/** Public decorative film only. Never broaden this route to evidence/document keys. */
export function registerBrandVideoRoutes(app: Express) {
  app.get("/api/brand/video", async (req, res) => {
    if (req.query.key !== NORTHSTART_WELCOME_FILM_KEY) {
      res.status(404).send("Vídeo institucional não encontrado.");
      return;
    }
    const range = req.headers.range;
    if (range !== undefined && !isValidBrandVideoRange(range)) {
      res.status(416).send("Intervalo de vídeo inválido.");
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    const onClose = () => controller.abort();
    res.once("close", onClose);
    try {
      const signedUrl = await storageGetSignedUrl(NORTHSTART_WELCOME_FILM_KEY);
      const upstream = await fetch(signedUrl, {
        signal: controller.signal,
        headers: range ? { Range: range } : undefined,
      });
      if (upstream.status === 416) {
        await upstream.body?.cancel();
        res.status(416).end();
        return;
      }
      const contentType = (upstream.headers.get("content-type") || "")
        .split(";")[0].trim().toLowerCase();
      const lengthText = upstream.headers.get("content-length");
      const length = lengthText ? Number(lengthText) : null;
      if (!upstream.ok || !upstream.body || contentType !== "video/mp4" ||
          (length !== null && (!Number.isSafeInteger(length) || length < 0 || length > MAX_FILM_BYTES))) {
        await upstream.body?.cancel();
        res.status(502).send("Vídeo institucional indisponível.");
        return;
      }
      const contentRange = upstream.headers.get("content-range");
      if (upstream.status === 206 && (!contentRange || !/^bytes \d+-\d+\/\d+$/.test(contentRange))) {
        await upstream.body.cancel();
        res.status(502).send("Intervalo de vídeo indisponível.");
        return;
      }

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      if (length !== null) res.setHeader("Content-Length", String(length));
      if (upstream.status === 206 && contentRange) res.setHeader("Content-Range", contentRange);
      if (req.method === "HEAD") {
        await upstream.body.cancel();
        res.end();
        return;
      }
      const stream = Readable.fromWeb(upstream.body as never);
      let received = 0;
      stream.on("data", (chunk: Buffer) => {
        received += chunk.length;
        if (received > MAX_FILM_BYTES) {
          controller.abort();
          stream.destroy();
          res.destroy();
        }
      });
      stream.once("error", () => {
        if (!res.headersSent) res.status(502).end();
        else res.destroy();
      });
      // Streaming completes asynchronously; cleanup runs on finish/close, not on setup.
      res.once("finish", () => {
        clearTimeout(timeout);
        res.off("close", onClose);
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent && !res.destroyed) res.status(502).send("Vídeo institucional indisponível.");
    } finally {
      if (res.writableEnded || res.destroyed) {
        clearTimeout(timeout);
        res.off("close", onClose);
      } else {
        res.once("close", () => clearTimeout(timeout));
      }
    }
  });
}

import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { parse as parseCookie } from "cookie";
import net from "net";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveProductionStatic } from "./production-static";
import { registerUploadRoutes } from "../upload";
import { registerPdfRoutes } from "../pdf";
import { registerApiDocs } from "../api-docs";
import { weeklyReminderHandler } from "../scheduled-reminders";
import { deadlineReminderHandler } from "../scheduled-reminders";
import { registerAutodeskRoutes } from "../autodesk";
import { registerHealthRoutes } from "../health";
import { registerDocumentLibraryRoutes } from "../document-library";
import { registerOperationMediaRoutes } from "../operation-media";
import { registerRdcdMediaRoutes } from "../rdcd-media";
import { registerBmsIngestRoutes } from "../bms-ingest";
import { registerBrandMediaRoutes } from "../brand-media";
import { assertProductionRuntime } from "../runtime-config";
import { assertDistributedRateLimitReady } from "../auth-rate-limit";
import { initializeOutboundProxy, shutdownOutboundProxy } from "../outbound-proxy";
import { closeDatabasePool } from "../db";
import { createGracefulShutdown } from "../runtime-shutdown";
import { warnEmailConfigurationAtStartup } from "../email";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

function isAllowedAutodeskOrigin(origin: string) {
  try {
    const hostname = new URL(origin).hostname.toLowerCase();
    return ["autodesk.com", "autodesk.io"].some(domain => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  initializeOutboundProxy();
  assertProductionRuntime();
  await assertDistributedRateLimitReady();
  await warnEmailConfigurationAtStartup();
  const app = express();
  const cspScriptSources = process.env.NODE_ENV === "production" ? ["'self'"] : ["'self'", "'unsafe-inline'"];
  // A aplicação corre atrás de um único reverse proxy (Nginx/hosting gerido).
  // Permite ao rate limiter usar com segurança o endereço real do cliente.
  app.set("trust proxy", 1);
  const server = createServer(app);
  app.use((req, _res, next) => { req.cookies = parseCookie(req.headers.cookie || ""); next(); });

  // ─── Security Headers ───────────────────────────────────────────────────
  app.use(helmet({
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    originAgentCluster: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        scriptSrc: cspScriptSources,
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com"],
        frameAncestors: ["'self'", "https://*.autodesk.com", "https://*.autodesk.io", "https://acc.autodesk.com", "https://construction.autodesk.com"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false, // Required for ACC iframe
    xFrameOptions: false, // frame-ancestors CSP limita o embedding a ACC
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }, // Required for YouTube embeds (no-referrer blocks them)
  }));

  // ─── Rate Limiting on Auth Endpoints ────────────────────────────────────
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // max 10 attempts per 15 min per IP
    message: { error: "Demasiadas tentativas. Tente novamente em 15 minutos." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const documentReadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    message: { error: "Demasiadas consultas a documentos. Tente novamente mais tarde." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const documentWriteLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: "Demasiadas operações de documentação. Tente novamente mais tarde." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const bmsIngestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    message: { error: "Limite de receção BMS atingido. O gateway deve voltar a tentar com o mesmo eventId." },
    standardHeaders: true,
    legacyHeaders: false,
  });
  // Apply rate limiting to auth-related tRPC mutations
  app.use("/api/trpc/auth.login", authLimiter);
  app.use("/api/trpc/auth.register", authLimiter);
  app.use("/api/trpc/auth.verify2FA", authLimiter);
  app.use("/api/trpc/auth.forgotPassword", authLimiter);
  app.use("/api/trpc/auth.resetPasswordWithToken", authLimiter);
  app.use("/api/trpc/documentLibrary.create", documentWriteLimiter);
  app.use("/api/trpc/documentLibrary.update", documentWriteLimiter);
  app.use("/api/trpc/documentLibrary.delete", documentWriteLimiter);
  app.use("/api/documentos", documentReadLimiter);
  app.use("/api/integrations/bms/v1/readings", bmsIngestLimiter);

  // Configure body parser with larger size limit for file uploads
  app.use(express.json({
    limit: "50mb",
    verify: (req, _res, buffer) => {
      const request = req as express.Request & { rawBody?: Buffer };
      if (request.originalUrl?.split("?")[0] === "/api/integrations/bms/v1/readings") {
        request.rawBody = Buffer.from(buffer);
      }
    },
  }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // ─── ACC Iframe Support: Allow embedding in Autodesk Construction Cloud ───
  app.use((req, res, next) => {
    // Required for cookies in cross-origin iframes
    if (req.headers.origin && isAllowedAutodeskOrigin(req.headers.origin)) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }
    next();
  });

  registerStorageProxy(app);
  // OAuth externo é opcional. A autenticação local por email continua disponível
  // em qualquer instalação Start Campus, sem um fornecedor de hosting.
  if (process.env.ENABLE_EXTERNAL_OAUTH === "true" && process.env.OAUTH_SERVER_URL && process.env.VITE_APP_ID) {
    const { registerOAuthRoutes } = await import("./oauth");
    registerOAuthRoutes(app);
  }
  registerUploadRoutes(app);
  registerPdfRoutes(app);
  registerApiDocs(app);
  registerAutodeskRoutes(app);
  registerHealthRoutes(app);
  registerDocumentLibraryRoutes(app);
  registerOperationMediaRoutes(app);
  registerRdcdMediaRoutes(app);
  registerBrandMediaRoutes(app);
  registerBmsIngestRoutes(app);
  // Chamadas autenticadas pelo Manager interno; timers locais não são necessários.
  app.post("/api/scheduled/weekly-reminder", weeklyReminderHandler);
  app.post("/api/scheduled/deadline-reminder", deadlineReminderHandler);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    serveProductionStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  if (!Number.isSafeInteger(preferredPort) || preferredPort < 1 || preferredPort > 65535) throw new Error("Invalid listening port");
  const port = process.env.NODE_ENV === "production" ? preferredPort : await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
  const shutdown = createGracefulShutdown(server, async () => { await closeDatabasePool(); await shutdownOutboundProxy(); });
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  server.once("error", () => { console.error("[Startup] Listening failed."); process.exit(1); });
}

startServer().catch(() => { console.error("[Startup] Configuration or initialization failed."); process.exit(1); });

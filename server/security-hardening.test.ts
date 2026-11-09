import { describe, expect, it, beforeEach, afterAll, vi } from "vitest";
import type { Request } from "express";
import type { TrpcContext } from "./_core/context";
import fs from "node:fs";
import path from "node:path";
import { requiresTwoFactorEnrollment } from "@shared/two-factor-policy";
import { createMfaPendingToken, MFA_PENDING_COOKIE, verifyMfaPendingRequest } from "./_core/mfa";
import { deriveLocalSessionKey } from "./auth/session-key";
import { ENV } from "./_core/env";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { isAllowedMutationOrigin } from "./mutation-origin";
import {
  assertAuthenticationAttemptAllowed,
  recordAuthenticationFailure,
  resetAuthenticationRateLimitsForTest,
} from "./auth-rate-limit";
import { isPublicBrandingKey, isSafeStorageKey } from "./storage-authorization";

// Set fixtures before ENV is imported. Never load dotenv or existing credentials.
vi.hoisted(() => {
  vi.stubEnv("JWT_SECRET", "north-start-unit-test-only-not-a-real-secret-2026");
  vi.stubEnv("VITE_APP_ID", "north-start-security-fixture");
  vi.stubEnv("APP_BASE_URL", "https://north-start.example.test/app");
  vi.stubEnv("STAND_RUNTIME_MODE", "managed");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("VALKEY_URL", "");
});

function requestWithCookies(cookie = "") {
  return {
    headers: { cookie },
    ip: "203.0.113.10",
    socket: { remoteAddress: "203.0.113.10" },
  } as unknown as Request;
}

function httpContext(headers: Record<string, string> = {}, authenticated = true): TrpcContext {
  const requestHeaders = { host: "north-start.example.test", ...headers };
  return {
    req: {
      ...requestWithCookies(),
      protocol: "https",
      headers: requestHeaders,
      get: (name: string) => requestHeaders[name.toLowerCase() as keyof typeof requestHeaders],
    } as unknown as Request,
    res: {} as TrpcContext["res"],
    user: authenticated ? {
      id: 41,
      openId: "synthetic-security-user",
      name: "Utilizador sintético",
      fullName: "Utilizador sintético",
      email: "security-fixture@example.test",
      loginMethod: "local",
      role: "user",
      companyId: null,
      jobTitle: null,
      passwordHash: null,
      mustChangePassword: 0,
      totpSecret: null,
      totpEnabled: 1,
      twoFactorGraceUntil: null,
      accountStatus: "active",
      sessionVersion: 0,
      passwordResetToken: null,
      passwordResetExpiry: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      lastSignedIn: new Date("2026-01-01T00:00:00.000Z"),
    } : null,
  };
}

function mutationProbe(ctx: TrpcContext) {
  const publicWrite = vi.fn(() => "public-write");
  const protectedWrite = vi.fn(() => "protected-write");
  const probeRouter = router({
    publicWrite: publicProcedure.mutation(publicWrite),
    protectedWrite: protectedProcedure.mutation(protectedWrite),
    read: publicProcedure.query(() => "read-only"),
  });
  return { caller: probeRouter.createCaller(ctx), publicWrite, protectedWrite };
}

const projectRoot = path.resolve(__dirname, "..");
const readSource = (relativePath: string) => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

const originInput = {
  protocol: "https",
  host: "north-start.example.test",
  publicBaseUrl: "https://north-start.example.test/app",
  corporate: false,
};

describe("endurecimento de segurança", () => {
  beforeEach(async () => {
    await resetAuthenticationRateLimitsForTest();
    ENV.runtimeMode = "managed";
    ENV.publicBaseUrl = originInput.publicBaseUrl;
  });

  afterAll(async () => {
    await resetAuthenticationRateLimitsForTest();
    ENV.runtimeMode = "managed";
    ENV.publicBaseUrl = originInput.publicBaseUrl;
    vi.unstubAllEnvs();
  });

  it("exige 2FA também na camada de servidor depois do período de inscrição", () => {
    const now = Date.UTC(2026, 8, 25);
    expect(requiresTwoFactorEnrollment({ totpEnabled: false, createdAt: new Date(now - 31 * 86400000) }, now)).toBe(true);
    expect(requiresTwoFactorEnrollment({ totpEnabled: true, createdAt: new Date(now - 90 * 86400000) }, now)).toBe(false);
  });

  it("mantém a recusa de segredos de sessão ausentes ou demasiado curtos", () => {
    expect(() => deriveLocalSessionKey("")).toThrow(/JWT_SECRET.*16 caracteres/);
    expect(() => deriveLocalSessionKey("short-fixture")).toThrow(/JWT_SECRET.*16 caracteres/);
    expect(deriveLocalSessionKey(ENV.cookieSecret)).toHaveLength(32);
  });

  it("vincula o desafio MFA ao utilizador que acabou de validar a palavra-passe", async () => {
    const token = await createMfaPendingToken(41);
    const req = requestWithCookies(`${MFA_PENDING_COOKIE}=${token}`);
    await expect(verifyMfaPendingRequest(req, 41)).resolves.toBe(true);
    await expect(verifyMfaPendingRequest(req, 42)).resolves.toBe(false);
    await expect(verifyMfaPendingRequest(requestWithCookies(), 41)).resolves.toBe(false);
    await expect(verifyMfaPendingRequest(requestWithCookies(`${MFA_PENDING_COOKIE}=invalid-fixture`), 41)).resolves.toBe(false);
    const parts = token.split(".");
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    parts[1] = Buffer.from(JSON.stringify({ ...payload, userId: 42 })).toString("base64url");
    await expect(verifyMfaPendingRequest(requestWithCookies(`${MFA_PENDING_COOKIE}=${parts.join(".")}`), 42)).resolves.toBe(false);
  });

  it("rejeita nomes de ficheiro perigosos e só liberta ativos públicos conhecidos", () => {
    expect(isSafeStorageKey("evidence/10/photo.png")).toBe(true);
    expect(isSafeStorageKey("../secreto.pdf")).toBe(false);
    expect(isSafeStorageKey("evidence/%2e%2e/secreto.pdf")).toBe(false);
    expect(isPublicBrandingKey("sc-aerial-1_176e4635.jpg")).toBe(true);
    expect(isPublicBrandingKey("evidence/10/photo.png")).toBe(false);
  });

  it("limita repetidas tentativas de autenticação por origem", async () => {
    const req = requestWithCookies();
    for (let attempt = 0; attempt < 8; attempt += 1) await recordAuthenticationFailure(req, "password:security-fixture@example.test");
    await expect(assertAuthenticationAttemptAllowed(req, "password:security-fixture@example.test")).rejects.toThrow(/Demasiadas tentativas/);
  });

  it("desativa a rota legada de upload sem validação de âmbito", () => {
    const source = readSource("server/upload.ts");
    expect(source).toContain("res.status(410)");
    expect(source).not.toContain("storagePut(");
    expect(source).not.toContain("addEvidenceImage(");
  });

  it("impõe troca da palavra-passe temporária antes de chamadas protegidas", () => {
    const source = readSource("server/_core/trpc.ts");
    const loginSource = readSource("client/src/pages/Login.tsx");
    const routerSource = readSource("server/routers.ts");
    const userSchema = readSource("drizzle/schema.ts");
    const passwordDefaultMigration = readSource(
      "drizzle/0066_user_password_defaults.sql"
    );
    expect(source).toContain("Altere a palavra-passe temporária antes de aceder à plataforma.");
    expect(source).toContain("auth.changePassword");
    expect(source).toContain("ctx.user.mustChangePassword");
    expect(loginSource).toContain("!user.mustChangePassword && viewMode === \"login\"");
    expect(routerSource).toContain("mustChangePassword = 1 WHERE id = ${input.userId}");
    expect(userSchema).toContain('mustChangePassword: int("mustChangePassword").default(0)');
    expect(passwordDefaultMigration).toContain("MODIFY COLUMN `mustChangePassword` int DEFAULT 0");
  });

  it("restringe mutações públicas e autenticadas à origem servida", async () => {
    const probe = mutationProbe(httpContext({ origin: "https://north-start.example.test" }));
    await expect(probe.caller.publicWrite()).resolves.toBe("public-write");
    await expect(probe.caller.protectedWrite()).resolves.toBe("protected-write");
    expect(probe.publicWrite).toHaveBeenCalledOnce();
    expect(probe.protectedWrite).toHaveBeenCalledOnce();
  });

  it.each([
    {},
    { origin: "null" },
    { origin: "https://attacker.example.test" },
    { origin: "https://attacker.example.test", referer: "https://north-start.example.test/login" },
    { referer: "invalid-fixture" },
    { referer: "https://fixture:fixture@north-start.example.test/login" },
    { referer: "https://attacker.example.test/login" },
    { origin: "https://attacker.example.test", "x-forwarded-host": "attacker.example.test", "x-forwarded-proto": "https" },
  ])("recusa mutações HTTP sem origem autorizada: %j", async headers => {
    const probe = mutationProbe(httpContext(headers));
    for (const write of [probe.caller.publicWrite, probe.caller.protectedWrite]) {
      await expect(write()).rejects.toMatchObject({ code: "FORBIDDEN", message: "Origem de pedido não autorizada." });
    }
    expect(probe.publicWrite).not.toHaveBeenCalled();
    expect(probe.protectedWrite).not.toHaveBeenCalled();
  });

  it("aceita Referer same-origin apenas quando Origin está ausente", async () => {
    const probe = mutationProbe(httpContext({ referer: "https://north-start.example.test/login?fixture=1" }));
    await expect(probe.caller.publicWrite()).resolves.toBe("public-write");
    await expect(probe.caller.protectedWrite()).resolves.toBe("protected-write");
  });

  it("não confunde autorização da origem com autenticação do utilizador", async () => {
    const probe = mutationProbe(httpContext({ origin: "https://north-start.example.test" }, false));
    await expect(probe.caller.publicWrite()).resolves.toBe("public-write");
    await expect(probe.caller.protectedWrite()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(probe.protectedWrite).not.toHaveBeenCalled();
  });

  it("não permite que uma origem válida contorne os guards de palavra-passe e 2FA", async () => {
    for (const guard of ["password", "two-factor"] as const) {
      const ctx = httpContext({ origin: "https://north-start.example.test" });
      if (guard === "password") ctx.user!.mustChangePassword = 1;
      else ctx.user!.totpEnabled = 0;
      const probe = mutationProbe(ctx);
      await expect(probe.caller.protectedWrite()).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: guard === "password"
          ? "Altere a palavra-passe temporária antes de aceder à plataforma."
          : "A autenticação de dois fatores tem de ser configurada antes de continuar.",
      });
      expect(probe.protectedWrite).not.toHaveBeenCalled();
    }
  });

  it("não exige Origin para consultas sem escrita", async () => {
    await expect(mutationProbe(httpContext()).caller.read()).resolves.toBe("read-only");
  });

  it("usa apenas a origem corporativa configurada e ignora Host manipulável", async () => {
    ENV.runtimeMode = "corporate";
    const allowed = mutationProbe(httpContext({ origin: "https://north-start.example.test", host: "internal.example.test" }));
    await expect(allowed.caller.protectedWrite()).resolves.toBe("protected-write");
    for (const headers of [
      { origin: "https://attacker.example.test", host: "attacker.example.test" },
      { origin: "https://ambientfich.co", host: "ambientfich.co" },
    ]) {
      const probe = mutationProbe(httpContext(headers));
      await expect(probe.caller.publicWrite()).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(probe.caller.protectedWrite()).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(probe.publicWrite).not.toHaveBeenCalled();
      expect(probe.protectedWrite).not.toHaveBeenCalled();
    }
  });

  it("valida origem direta, base publicada e aliases geridos exatos", () => {
    expect(isAllowedMutationOrigin({ ...originInput, origin: "https://north-start.example.test" })).toBe(true);
    expect(isAllowedMutationOrigin({ ...originInput, host: "internal.example.test", corporate: true, origin: "https://north-start.example.test" })).toBe(true);
    expect(isAllowedMutationOrigin({ ...originInput, origin: "https://ambientfich.co" })).toBe(true);
    expect(isAllowedMutationOrigin({ ...originInput, corporate: true, origin: "https://ambientfich.co" })).toBe(false);
  });

  it.each([
    "https://north-start.example.test.attacker.test",
    "http://north-start.example.test",
    "https://north-start.example.test:8443",
    "https://fixture:fixture@north-start.example.test",
    "https://north-start.example.test/path",
    "https://north-start.example.test?fixture=1",
    "https://north-start.example.test#fixture",
    "https://attacker.manus.space",
    "null",
    "https://attacker.example.test, https://north-start.example.test",
  ])("rejeita Origin enganadora ou malformada: %s", origin => {
    expect(isAllowedMutationOrigin({ ...originInput, origin })).toBe(false);
  });

  it("não concede origem a partir de base publicada inválida ou com credenciais", () => {
    for (const publicBaseUrl of ["invalid-fixture", "https://fixture:fixture@attacker.example.test"]) {
      expect(isAllowedMutationOrigin({ ...originInput, corporate: true, publicBaseUrl, origin: "https://attacker.example.test" })).toBe(false);
    }
  });

  it("verifica o projeto de cada ficha antes da exportação PDF", () => {
    const source = readSource("server/pdf.ts");
    expect(source).toContain("canReadSubmissionPdf");
    expect(source).toContain('canExportProjectPdf(user, submission.projectId, "ficha")');
    expect(source).toContain("authenticateLocalRequest(req)");
    expect(source).toContain("Sem permissão para uma ou mais fichas selecionadas");
  });

  it("mantém medidas e secções analíticas dentro do âmbito autorizado", () => {
    const source = readSource("server/db.ts");
    expect(source).toContain("scopedProjectIds");
    expect(source).toContain("inArray(measures.projectId, scopedProjectIds)");
    expect(source).toContain("inArray(sections.projectId, scopedProjectIds)");
  });

  it("guarda tokens de recuperação apenas como hash", () => {
    const source = readSource("server/routers.ts");
    expect(source).toContain('crypto.createHash("sha256").update(token).digest("hex")');
    expect(source).toContain("crypto.timingSafeEqual");
  });
});

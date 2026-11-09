import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

vi.mock("./_core/env", () => ({ ENV: {
  cookieSecret: "security10-synthetic-boundary-key-never-production-012345",
  runtimeMode: "managed", publicBaseUrl: "https://north-start.example.invalid",
  valkeyUrl: "", sessionIssuer: "security10", schedulerToken: "security10-synthetic-scheduler-00000000000000000000000",
} }));
import { assertAuthenticationAttemptAllowed, recordAuthenticationFailure, resetAuthenticationRateLimitsForTest } from "./auth-rate-limit";
import { isAuthorizedSchedulerRequest } from "./scheduled-auth";
import { validAccessInvitationToken } from "./access-invitation-token";
import { sanitizeFile, sanitizePdf } from "./file-sanitizer";
import { isSafeStorageKey } from "./storage-authorization";
import { authenticateLocalRequest, createLocalSessionToken } from "./auth/session";
import * as db from "./db";
import { COOKIE_NAME } from "../shared/const";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { createHash } from "node:crypto";

const run = promisify(execFile);
const servers: Server[] = [];
afterEach(async () => {
  await resetAuthenticationRateLimitsForTest();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
  vi.restoreAllMocks();
});

describe("10-security: fronteiras de confiança reproduzidas localmente", () => {
  it("F06: req.ip validado mantém bloqueio quando prefixo XFF muda", async () => {
    const app = express(); app.set("trust proxy", 1);
    app.get("/probe", async (req, res) => {
      try {
        await assertAuthenticationAttemptAllowed(req, "synthetic-scope");
        await recordAuthenticationFailure(req, "synthetic-scope");
        res.json({ ip: req.ip, allowed: true });
      } catch { res.status(429).json({ ip: req.ip, allowed: false }); }
    });
    const server = createServer(app); servers.push(server);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as any).port}/probe`;
    const probe = async (prefix: string) => (await run("curl", ["--noproxy", "*", "--max-time", "5", "-sS", "-i", url, "-H", `X-Forwarded-For: ${prefix}, 192.0.2.20`])).stdout;
    for (let i = 0; i < 8; i++) expect(await probe("198.51.100.10")).toContain("HTTP/1.1 200");
    const blocked = await probe("198.51.100.10");
    expect(blocked).toContain("HTTP/1.1 429");
    const bypass = await probe("198.51.100.11");
    expect(bypass).toContain("HTTP/1.1 429");
    expect(bypass).toContain('"ip":"192.0.2.20"');
    console.log("F06 curl loopback: 8 falhas + XFF[prefixo A]=429; prefixo B=429; req.ip manteve 192.0.2.20. Pré-condição: proxy preserva XFF cliente.");
  });

  it("controlo scheduler: falta, formato errado e segredo errado falham fechado", () => {
    for (const authorization of [undefined, "Basic synthetic", "Bearer invalid", "Bearer "]) {
      expect(isAuthorizedSchedulerRequest({ headers: { authorization } } as any)).toBe(false);
    }
    expect(isAuthorizedSchedulerRequest({ headers: { authorization: "Bearer security10-synthetic-scheduler-00000000000000000000000" } } as any)).toBe(true);
  });

  it("controlo convite: token hash, validade e estado são obrigatórios; não imprimir token", () => {
    const token = "a".repeat(64);
    const invite = { accessRequestId: 1, status: "pending", tokenHash: createHash("sha256").update(token).digest("hex"), tokenExpiresAt: Date.now() + 60000 };
    expect(validAccessInvitationToken(invite, token)).toBe(true);
    expect(validAccessInvitationToken({ ...invite, status: "accepted" }, token)).toBe(false);
    expect(validAccessInvitationToken({ ...invite, tokenExpiresAt: 1 }, token)).toBe(false);
    expect(validAccessInvitationToken(invite, "b".repeat(64))).toBe(false);
  });

  it("controlo sessão: claims não elevam role; sessionVersion e estado ativo reavaliados na DB", async () => {
    const user = { id: 990010, openId: "security10", name: "synthetic", email: "session@example.invalid", role: "ee", sessionVersion: 0, accountStatus: "active" } as any;
    const token = await createLocalSessionToken(user);
    const identity = vi.spyOn(db, "getUserById").mockResolvedValue(user);
    const request = { headers: { cookie: `${COOKIE_NAME}=${token}` } } as any;
    expect((await authenticateLocalRequest(request)).role).toBe("ee");
    identity.mockResolvedValue({ ...user, sessionVersion: 1 });
    await expect(authenticateLocalRequest(request)).rejects.toThrow("Sessão revogada");
    identity.mockResolvedValue({ ...user, accountStatus: "rejected" });
    await expect(authenticateLocalRequest(request)).rejects.toThrow("Conta sem acesso ativo");
  });

  it("F04: PDF JavaScript com nome escapado é recusado", () => {
    const pdf = Buffer.from("%PDF-1.7\n1 0 obj<</Type/Catalog/OpenAction 2 0 R>>endobj\n2 0 obj<</S/Java#53cript/J#53(alert\\(1\\))>>endobj\n%%EOF");
    expect(sanitizePdf(pdf).safe).toBe(false);
    console.log("F04 filtro recusa nome PDF escapado /Java#53cript; não foi aberto/renderizado e não se alega execução de JavaScript");
  });

  it("F04: ZIP Word inválido é recusado fail-closed", async () => {
    expect((await sanitizeFile(Buffer.from("PK\u0003\u0004INVALID_SYNTHETIC_ZIP"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "synthetic.docx")).safe).toBe(false);
  });

  it("controlo injection/path: chave inválida não alcança DB; chave válida é parâmetro SQL", async () => {
    const execute = vi.fn().mockResolvedValue([[], []]);
    vi.spyOn(db, "getDb").mockResolvedValue({ execute } as any);
    const { authorizeStorageRead } = await import("./storage-authorization");
    for (const key of ["../private.pdf", "/etc/passwd", "a/../private.pdf", "a\\private.pdf", "a%2f..%2fprivate.pdf", "a' OR 1=1--"]) {
      expect(isSafeStorageKey(key)).toBe(false);
      expect(await authorizeStorageRead({ role: "admin", id: 1 } as any, key)).toBe(false);
    }
    expect(execute).not.toHaveBeenCalled();
    await authorizeStorageRead({ role: "admin", id: 1 } as any, "files/77/synthetic.pdf");
    const query = new MySqlDialect().sqlToQuery(execute.mock.calls[0][0]);
    expect(query.sql).not.toContain("files/77/synthetic.pdf");
    expect(query.params).toContain("files/77/synthetic.pdf");
  });
});

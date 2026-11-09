import fs from "fs";
import path from "path";
import { Writable } from "node:stream";
import express, { type Express, type Request, type Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../drizzle/schema";

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  authorize: vi.fn(),
  fetchObject: vi.fn(),
}));

// No session/DB initialization or real object reads. Keep the real key validators
// and public-asset policy; private authorization denies by default.
vi.mock("./auth/session", () => ({ authenticateLocalRequest: mocks.authenticate }));
vi.mock("./db", () => ({}));
vi.mock("./standards-training-data", () => ({}));
vi.mock("./sin01-certifications-data", () => ({}));
vi.mock("./storage", async importOriginal => ({
  ...await importOriginal<typeof import("./storage")>(),
  storageFetchObject: mocks.fetchObject,
}));
vi.mock("./storage-authorization", async importOriginal => ({
  ...await importOriginal<typeof import("./storage-authorization")>(),
  authorizeStorageRead: mocks.authorize,
}));

import { registerStorageProxy } from "./_core/storageProxy";

const projectRoot = path.resolve(import.meta.dirname, "..");
const aliases = ["/manus-storage/", "/api/storage/object/"];
const publicKey = "branding/synthetic-routing.txt";
const privateKey = "synthetic-project/2147483001/evidence.txt";
const bytes = Buffer.from("North Start — fixture sintética de routing", "utf-8");
const syntheticUser: User = {
  id: 2147483001,
  openId: "synthetic-routing-user",
  name: "Utilizador sintético",
  email: "routing@example.invalid",
  loginMethod: "local",
  role: "pm",
  companyId: null,
  accountStatus: "active",
  mustChangePassword: 0,
  fullName: "Utilizador sintético",
  jobTitle: "Fixture de routing",
  passwordHash: null,
  totpSecret: null,
  totpEnabled: 1,
  twoFactorGraceUntil: null,
  sessionVersion: 0,
  passwordResetToken: null,
  passwordResetExpiry: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  lastSignedIn: new Date("2026-01-01T00:00:00Z"),
};

/** Exercise the installed Express router entirely in memory: no listen/fetch. */
async function requestStorage(url: string) {
  const router = express.Router();
  registerStorageProxy(router as unknown as Express);
  const headers = new Map<string, string>();
  const chunks: Buffer[] = [];
  let status = 200;
  const response = Object.assign(new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  }), {
    status(code: number) { status = code; return response; },
    setHeader(name: string, value: string) { headers.set(name.toLowerCase(), value); },
    send(body: string) { response.end(body); return response; },
  });
  const request = { method: "GET", url, headers: {} } as Request;
  await new Promise<void>((resolve, reject) => {
    response.once("finish", resolve);
    response.once("error", reject);
    router.handle(request, response as unknown as Response, (error?: unknown) => {
      if (error) reject(error);
      else response.status(404).send("Rota não encontrada.");
    });
  });
  return { status, headers, body: Buffer.concat(chunks) };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticate.mockRejectedValue(new Error("Sessão sintética ausente"));
  mocks.authorize.mockResolvedValue(false);
  mocks.fetchObject.mockImplementation(async () => new globalThis.Response(bytes, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Length": String(bytes.length),
    },
  }));
});

describe("compatibilidade das rotas de armazenamento e SPA com Express", () => {
  it("regista ambos os aliases com RegExp nomeada e o mesmo handler", () => {
    const get = vi.fn();
    registerStorageProxy({ get } as unknown as Express);
    expect(get).toHaveBeenCalledTimes(2);
    const routes = get.mock.calls;
    for (const alias of aliases) {
      const registration = routes.find(([route]) => route instanceof RegExp && route.test(alias + publicKey));
      expect(registration).toBeDefined();
      const route = registration![0] as RegExp;
      expect(route.exec(alias + publicKey)?.groups?.key).toBe(publicKey);
      expect(route.test("/outro-prefixo" + alias + publicKey)).toBe(false);
    }
    expect(routes[0][1]).toBe(routes[1][1]);
    const storageProxy = fs.readFileSync(path.join(projectRoot, "server/_core/storageProxy.ts"), "utf-8");
    expect(storageProxy).toContain("Array.isArray(value)");
    expect(storageProxy).toContain("await pipeline(Readable.fromWeb(upstream.body as never), res)");
    expect(storageProxy).not.toContain('app.get("/manus-storage/*key"');
    expect(storageProxy).not.toContain('app.get("/api/storage/object/*key"');
  });

  describe.each(aliases)("alias %s", alias => {
    it("extrai a chave aninhada e transmite bytes same-origin sem redirect", async () => {
      const result = await requestStorage(alias + publicKey + "?download=1");
      expect(result.status).toBe(200);
      expect(result.body).toEqual(bytes);
      expect(result.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(result.headers.get("content-length")).toBe(String(bytes.length));
      expect(result.headers.get("cache-control")).toBe("public, max-age=86400");
      expect(result.headers.get("x-content-type-options")).toBe("nosniff");
      expect(result.headers.get("cross-origin-resource-policy")).toBe("same-origin");
      expect(result.headers.has("location")).toBe(false);
      expect(mocks.fetchObject).toHaveBeenCalledOnce();
      expect(mocks.fetchObject).toHaveBeenCalledWith(publicKey, { signal: expect.any(AbortSignal) });
      expect(mocks.authenticate).not.toHaveBeenCalled();
      expect(mocks.authorize).not.toHaveBeenCalled();
    });

    it("descodifica o separador válido sem alterar a chave do objeto", async () => {
      const result = await requestStorage(alias + "branding%2Fsynthetic-routing.txt");
      expect(result.status).toBe(200);
      expect(mocks.fetchObject).toHaveBeenCalledOnce();
      expect(mocks.fetchObject).toHaveBeenCalledWith(publicKey, { signal: expect.any(AbortSignal) });
    });

    it.each([
      "", "../outside.txt", "branding/../outside.txt", "branding/./synthetic-routing.txt",
      "branding/%2e%2e/outside.txt", "branding%2F..%2Foutside.txt", "branding/%252e%252e/outside.txt",
      "/branding/synthetic-routing.txt", "branding//synthetic-routing.txt", "branding/synthetic-routing.txt/",
      "branding%5C..%5Coutside.txt", "branding/%00outside.txt", "a".repeat(501),
    ])("rejeita chave insegura %j antes da sessão, autorização e armazenamento", async key => {
      const result = await requestStorage(alias + key);
      expect(result.status).toBe(404);
      expect(result.body.toString()).toBe("Recurso não encontrado.");
      expect(mocks.authenticate).not.toHaveBeenCalled();
      expect(mocks.authorize).not.toHaveBeenCalled();
      expect(mocks.fetchObject).not.toHaveBeenCalled();
    });

    it("recusa um objeto privado sem sessão", async () => {
      const result = await requestStorage(alias + privateKey);
      expect(result.status).toBe(401);
      expect(result.body.toString()).toBe("Autenticação necessária.");
      expect(mocks.authenticate).toHaveBeenCalledOnce();
      expect(mocks.authorize).not.toHaveBeenCalled();
      expect(mocks.fetchObject).not.toHaveBeenCalled();
    });

    it("oculta objeto privado quando a sessão não devolve utilizador", async () => {
      mocks.authenticate.mockResolvedValue(null);
      const result = await requestStorage(alias + privateKey);
      expect(result.status).toBe(404);
      expect(mocks.authorize).not.toHaveBeenCalled();
      expect(mocks.fetchObject).not.toHaveBeenCalled();
    });

    it("recusa um objeto privado sem grant, mesmo com sessão válida", async () => {
      mocks.authenticate.mockResolvedValue(syntheticUser);
      const result = await requestStorage(alias + privateKey);
      expect(result.status).toBe(404);
      expect(result.body.toString()).toBe("Recurso não encontrado.");
      expect(mocks.authorize).toHaveBeenCalledOnce();
      expect(mocks.authorize).toHaveBeenCalledWith(syntheticUser, privateKey);
      expect(mocks.fetchObject).not.toHaveBeenCalled();
    });

    it("só transmite o objeto privado após o grant exato e sem cache pública", async () => {
      mocks.authenticate.mockResolvedValue(syntheticUser);
      mocks.authorize.mockImplementation(async (user, key) => user === syntheticUser && key === privateKey);
      const result = await requestStorage(alias + privateKey);
      expect(result.status).toBe(200);
      expect(result.body).toEqual(bytes);
      expect(result.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      expect(result.headers.get("cross-origin-resource-policy")).toBe("same-origin");
      expect(mocks.authorize).toHaveBeenCalledOnce();
      expect(mocks.authorize).toHaveBeenCalledWith(syntheticUser, privateKey);
      expect(mocks.fetchObject).toHaveBeenCalledOnce();
      expect(mocks.fetchObject).toHaveBeenCalledWith(privateKey, { signal: expect.any(AbortSignal) });
      expect(mocks.authorize.mock.invocationCallOrder[0]).toBeLessThan(mocks.fetchObject.mock.invocationCallOrder[0]);
    });
  });

  it("serve fotografia institucional através de uma rota de mesma origem", () => {
    const server = fs.readFileSync(path.join(projectRoot, "server/_core/index.ts"), "utf-8");
    const brandMedia = fs.readFileSync(path.join(projectRoot, "server/brand-media.ts"), "utf-8");
    expect(server).toContain("registerBrandMediaRoutes(app)");
    expect(server).toContain("registerStorageProxy(app)");
    expect(brandMedia).toContain('app.get("/api/brand/media"');
    expect(brandMedia).toContain("Readable.fromWeb(upstream.body as never).pipe(res)");
    expect(brandMedia).toContain('res.setHeader("Cross-Origin-Resource-Policy", "same-origin")');
  });

  it("usa fallbacks compatíveis com Express 5 em desenvolvimento e produção", () => {
    const vite = fs.readFileSync(path.join(projectRoot, "server/_core/vite.ts"), "utf-8");
    expect(vite.match(/app\.use\("\/\{\*splat\}"/g)).toHaveLength(2);
    expect(vite).not.toContain('app.use("*"');
  });
});

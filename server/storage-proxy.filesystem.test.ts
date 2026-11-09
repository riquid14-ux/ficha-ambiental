import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { User } from "../drizzle/schema";

const mocks = vi.hoisted(() => ({ user: vi.fn(), execute: vi.fn(), project: vi.fn(), assignments: vi.fn(), companyProjects: vi.fn() }));
vi.mock("./db", () => ({ getUserById: mocks.user, getDb: async () => ({ execute: mocks.execute }), getProjectById: mocks.project, getUserProjects: mocks.assignments, getProjectsForCompany: mocks.companyProjects }));
let root: string;
let server: Server;
let url: string;
let token: string;
let storage: typeof import("./storage");
const key = "leed/materials/11/5/synthetic.pdf";
const fixture = { id: 91, openId: "synthetic-storage-drill", name: "Synthetic fixture", email: null, role: "pm", companyId: 2, accountStatus: "active", sessionVersion: 0, mustChangePassword: 0, totpEnabled: 1, createdAt: new Date("2026-01-01T00:00:00Z") } as User;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "pga-storage-http-"));
  vi.stubEnv("STORAGE_ROOT", root); vi.stubEnv("STORAGE_PROVIDER", "filesystem");
  vi.stubEnv("JWT_SECRET", "synthetic-local-http-drill-secret-more-than-32-characters");
  vi.resetModules(); vi.resetAllMocks();
  mocks.user.mockResolvedValue(fixture); mocks.execute.mockResolvedValue([[{ projectId: 11 }], []]);
  mocks.project.mockResolvedValue({ id: 11, code: "SIN02" }); mocks.assignments.mockResolvedValue([{ projectId: 11, accessModules: '["documentacao"]' }]); mocks.companyProjects.mockResolvedValue([]);
  storage = await import("./storage");
  await storage.storagePut(key, "synthetic-local-pdf", "application/pdf", { unique: false });
  const { createLocalSessionToken } = await import("./auth/session");
  token = await createLocalSessionToken(fixture);
  const { registerStorageProxy } = await import("./_core/storageProxy");
  const app = express(); registerStorageProxy(app);
  server = await new Promise<Server>(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  const address = server.address(); if (!address || typeof address === "string") throw new Error("No local port");
  url = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => { server?.closeAllConnections(); if (server) await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllEnvs(); await fs.rm(root, { recursive: true, force: true }); });
const request = (objectKey = key, authorized = true, prefix = "/api/storage/object/") => fetch(`${url}${prefix}${objectKey}`, { headers: authorized ? { Authorization: `Bearer ${token}` } : {} });

describe("HTTP autorizado local com FS real", () => {
  it("usa JWT real e grants documentais existentes para stream sem caminhos locais", async () => {
    const response = await request(); expect(response.status).toBe(200);
    expect(await response.text()).toBe("synthetic-local-pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(mocks.user).toHaveBeenCalledWith(91);
  });
  it("401 sem sessão, 401 token inválido e nenhuma consulta/gravação", async () => {
    expect((await request(key, false)).status).toBe(401);
    expect((await fetch(`${url}/api/storage/object/${key}`, { headers: { Authorization: "Bearer invalid" } })).status).toBe(401);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("404 para projeto/módulo negado e chave sem referência exata", async () => {
    mocks.assignments.mockResolvedValue([{ projectId: 12, accessModules: '["documentacao"]' }]);
    expect((await request()).status).toBe(404);
    mocks.assignments.mockResolvedValue([{ projectId: 11, accessModules: '["timeline"]' }]);
    expect((await request()).status).toBe(404);
    mocks.execute.mockResolvedValue([[], []]); expect((await request()).status).toBe(404);
  });
  it("alias legado aplica a mesma autenticação e autorização", async () => {
    expect((await request(key, false, "/manus-storage/")).status).toBe(401);
    const response = await request(key, true, "/manus-storage/");
    expect(response.status).toBe(200); expect(await response.text()).toBe("synthetic-local-pdf");
  });
  it("permite apenas branding público previsto e não escapa por symlink", async () => {
    await storage.storagePut("branding/fixture.png", "synthetic-brand", "image/png", { unique: false });
    const response = await request("branding/fixture.png", false); expect(response.status).toBe(200);
    expect(await response.text()).toBe("synthetic-brand"); expect(response.headers.get("cache-control")).toMatch(/^public/);
    await fs.symlink("/etc/passwd", path.join(root, "branding/escape.png"));
    const denied = await request("branding/escape.png", false); expect(denied.status).toBe(502);
    const body = await denied.text(); expect(body).not.toContain("/etc/passwd"); expect(body).not.toContain(root);
  });
  it("404 quando ficheiro autorizado não existe e traversal é recusado", async () => {
    await storage.storageDelete(key); expect((await request()).status).toBe(404);
    expect((await request("leed/%2e%2e%2fetc/passwd")).status).toBe(404);
    expect((await request("leed//bad.pdf")).status).toBe(404);
  });
  it("revogação de sessão no servidor bloqueia a descarga", async () => {
    mocks.user.mockResolvedValue({ ...fixture, sessionVersion: 1 }); expect((await request()).status).toBe(401);
  });
});

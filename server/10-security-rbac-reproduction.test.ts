import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { MySqlDialect } from "drizzle-orm/mysql-core";

vi.mock("./_core/env", () => ({ ENV: {
  cookieSecret: "security10-synthetic-key-never-production-0123456789",
  runtimeMode: "corporate", publicBaseUrl: "https://north-start.example.invalid",
  valkeyUrl: "", sessionIssuer: "security10", schedulerToken: "",
} }));

import { appRouter } from "./routers";
import * as db from "./db";
import * as session from "./auth/session";
import * as storage from "./storage";
import * as weeklyEvidence from "./weekly-evidence-data";
import { registerDocumentLibraryRoutes } from "./document-library";
import { authorizeStorageRead } from "./storage-authorization";
import { registerPdfRoutes } from "./pdf";
import type { TrpcContext } from "./_core/context";

const run = promisify(execFile);
const servers: Server[] = [];
const user = (role = "pm", extra: Record<string, unknown> = {}) => ({
  id: 990010, openId: "security10-synthetic", email: "security10@example.invalid",
  name: "SECURITY_SYNTHETIC", role, companyId: 101, accountStatus: "active",
  sessionVersion: 0, createdAt: new Date(), updatedAt: new Date(),
  lastSignedIn: new Date(), totpEnabled: 0, mustChangePassword: 0, ...extra,
} as any);
function caller(identity = user()) {
  return appRouter.createCaller({ user: identity, req: { headers: {}, protocol: "https" }, res: {} } as TrpcContext);
}
function capture(register: (app: any) => void, path: string) {
  let route: any;
  register({ get: (registered: string, handler: any) => { if (registered === path) route = handler; } });
  return route;
}
function response() {
  const res: any = { headersSent: false, status: vi.fn(), send: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
  for (const method of ["status", "send", "json"]) res[method].mockReturnValue(res);
  return res;
}
async function listen(app: express.Express) {
  const server = createServer(app); servers.push(server);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as any).port}`;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(db, "getDb").mockResolvedValue(null);
  const projects = [
    { id: 11, code: "SIN02", active: 1, enabledModules: '["ficha","timeline"]' },
    { id: 12, code: "SIN03", active: 1, enabledModules: '["ficha","timeline"]' },
  ];
  vi.spyOn(db, "getAllProjects").mockResolvedValue(projects as any);
  vi.spyOn(db, "getProjectById").mockImplementation(async id => projects.find(project => project.id === id) as any);
  vi.spyOn(db, "getUserProjects").mockResolvedValue([{ projectId: 11, accessModules: '["documentacao","ficha","timeline"]' }] as any);
  vi.spyOn(db, "getProjectsForCompany").mockResolvedValue([{ projectId: 11 }] as any);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
  vi.restoreAllMocks();
});

describe("10-security: regressões de segurança após fixes", () => {
  it.each([
    ["password temporária", { mustChangePassword: 1 }],
    ["2FA fora do prazo", { createdAt: new Date("2020-01-01"), totpEnabled: 0 }],
  ])("F01: tRPC bloqueia %s e rota PDF documental recusa antes de ler bytes via curl local", async (_name, extra) => {
    const identity = user("pm", extra as any);
    await expect(caller(identity).documentLibrary.list({ projectId: 11 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    vi.spyOn(session, "authenticateLocalRequest").mockResolvedValue(identity);
    vi.spyOn(db, "getDocumentLibraryItemById").mockResolvedValue({ id: 1, status: "published", fileKey: "document-library/synthetic.pdf", filename: "synthetic.pdf" } as any);
    vi.spyOn(db, "documentLibraryAppliesToProject").mockResolvedValue(true);
    const object = vi.spyOn(storage, "storageFetchObject").mockResolvedValue(new Response("SECURITY_SYNTHETIC_DOCUMENT", { headers: { "content-type": "application/pdf" } }));
    const app = express(); registerDocumentLibraryRoutes(app);
    const base = await listen(app);
    const { stdout } = await run("curl", ["--noproxy", "*", "--max-time", "5", "-sS", "-i", `${base}/api/documentos/1/pdf?projectId=11`]);
    expect(stdout).toContain("HTTP/1.1 403");
    expect(stdout).not.toContain("SECURITY_SYNTHETIC_DOCUMENT");
    expect(object).not.toHaveBeenCalled();
    console.log(`F01 ${_name}: tRPC=FORBIDDEN; curl rota privada=403; bytes exclusivamente sintéticos`);
  });

  it("F01: storage semanal recusa sessão que exige troca de password/2FA e projeto sem módulo ficha", async () => {
    const identity = user("ee", { mustChangePassword: 1, createdAt: new Date("2020-01-01") });
    vi.spyOn(db, "getProjectById").mockResolvedValue({ id: 11, code: "SIN02", enabledModules: '["kpi"]' } as any);
    vi.spyOn(db, "getDb").mockResolvedValue({ execute: vi.fn().mockResolvedValue([[{ projectId: 11, companyId: 101 }], []]) } as any);
    await expect(caller(identity).files.getBySubmission({ submissionId: 77 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await authorizeStorageRead(identity, "files/77/synthetic.pdf")).toBe(false);
  });

  it("F01: documento publicado com scope e conta válida serve bytes privados provider-neutral", async () => {
    vi.spyOn(session, "authenticateLocalRequest").mockResolvedValue(user("pm"));
    vi.spyOn(db, "getDocumentLibraryItemById").mockResolvedValue({ id: 1, status: "published", fileKey: "document-library/synthetic.pdf", filename: "synthetic.pdf" } as any);
    vi.spyOn(db, "documentLibraryAppliesToProject").mockResolvedValue(true);
    const object = vi.spyOn(storage, "storageFetchObject").mockResolvedValue(new Response("SECURITY_SYNTHETIC_DOCUMENT"));
    const app = express(); registerDocumentLibraryRoutes(app); const base = await listen(app);
    const { stdout } = await run("curl", ["--noproxy", "*", "--max-time", "5", "-sS", "-i", `${base}/api/documentos/1/pdf?projectId=11`]);
    expect(stdout).toContain("HTTP/1.1 200"); expect(stdout).toContain("SECURITY_SYNTHETIC_DOCUMENT");
    expect(stdout).toContain("Cache-Control: private, no-store");
    expect(object).toHaveBeenCalledWith("document-library/synthetic.pdf", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("F01: storage exige módulo ficha também numa conta válida", async () => {
    vi.spyOn(db, "getDb").mockResolvedValue({ execute: vi.fn().mockResolvedValue([[{ projectId: 11, companyId: 101 }], []]) } as any);
    expect(await authorizeStorageRead(user("ee"), "files/77/synthetic.pdf")).toBe(true);
    vi.spyOn(db, "getProjectById").mockResolvedValue({ id: 11, code: "SIN02", enabledModules: '["kpi"]' } as any);
    expect(await authorizeStorageRead(user("ee"), "files/77/synthetic.pdf")).toBe(false);
    expect(await authorizeStorageRead(user("ee", { companyId: null }), "files/77/synthetic.pdf")).toBe(false);
  });

  it("F02: RAA atribuído ao projeto 11 não recebe metadados do projeto 12", async () => {
    const row = { id: 9, projectId: 12, companyId: 999, filename: "PRIVATE_SYNTHETIC.pdf", url: "/api/storage/object/historical/private.pdf", fileKey: "historical/private.pdf" };
    const history = vi.spyOn(db, "getHistoricalPdfs").mockResolvedValue([row] as any);
    expect(await caller(user("raa")).historical.list()).toEqual([]);
    expect(history).toHaveBeenCalledWith(undefined);
    expect(db.getUserProjects).toHaveBeenCalledWith(990010);
  });

  it("F02: conta base sem atribuição não recebe dados de outra empresa", async () => {
    const company = { id: 999, name: "PRIVATE_SYNTHETIC_COMPANY", companyType: "ee", contactEmail: "private@example.invalid" };
    vi.spyOn(db, "getCompanyById").mockResolvedValue(company as any);
    await expect(caller(user("user", { companyId: null })).companies.getById({ id: 999 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.getCompanyById).not.toHaveBeenCalled();
    expect(db.getUserProjects).not.toHaveBeenCalled();
  });

  it("F02: histórico visível apenas no projeto atribuído e empresa base só vê própria empresa", async () => {
    const own = { id: 9, projectId: 11, companyId: 101, fileKey: "historical/synthetic.pdf" };
    vi.spyOn(db, "getHistoricalPdfs").mockResolvedValue([own, { ...own, id: 10, projectId: 12 }, { ...own, id: 11, projectId: null }] as any);
    expect(await caller(user("raa")).historical.list()).toEqual([own]);
    vi.spyOn(db, "getCompanyById").mockResolvedValue({ id: 101, name: "SYNTHETIC_OWN" } as any);
    expect(await caller(user("user")).companies.getById({ id: 101 })).toMatchObject({ id: 101 });
    vi.spyOn(db, "getCompaniesForProject").mockResolvedValue([{ id: 101 }] as any);
    await expect(caller(user("pm")).companies.getById({ id: 999 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it.each(["admin", "raa", "ee"])("F02: desativar ficha no projeto elimina o histórico visível para %s", async role => {
    const own = { id: 9, projectId: 11, companyId: 101, fileKey: "historical/synthetic.pdf" };
    const project = { id: 11, code: "SIN02", active: 1, enabledModules: '["ficha","timeline"]' };
    const projects = vi.mocked(db.getAllProjects).mockResolvedValue([project] as any);
    const byId = vi.mocked(db.getProjectById).mockResolvedValue(project as any);
    const history = vi.spyOn(db, "getHistoricalPdfs").mockResolvedValue([own] as any);
    const api = caller(user(role));

    expect(await api.historical.list()).toEqual([own]);

    const withoutFicha = { ...project, enabledModules: '["timeline"]' };
    projects.mockResolvedValue([withoutFicha] as any);
    byId.mockResolvedValue(withoutFicha as any);

    expect(await api.historical.list()).toEqual([]);
    expect(projects).toHaveBeenCalled();
    expect(history).toHaveBeenCalledWith(role === "ee" ? 101 : undefined);
  });

  it("F03: PM sem módulo ficha não alcança consulta do export por medida", async () => {
    const identity = user("pm", { companyId: null });
    vi.spyOn(session, "authenticateLocalRequest").mockResolvedValue(identity);
    vi.spyOn(db, "getUserProjects").mockResolvedValue([{ projectId: 11, accessModules: '["kpi"]' }] as any);
    vi.spyOn(db, "getProjectMeasures").mockResolvedValue([{ id: 4, responsible: "EE", sectionId: 1 }] as any);
    vi.spyOn(db, "getProjectSections").mockResolvedValue([]);
    let query: any;
    const chain: any = { from: () => chain, where: (condition: any) => { query = condition; return chain; }, orderBy: async () => [] };
    vi.spyOn(db, "getDb").mockResolvedValue({ select: () => chain } as any);
    const res = response();
    await capture(registerPdfRoutes, "/api/pdf/measure")({ query: { projectId: "11", measureIds: "4", startDate: "2026-01-01", endDate: "2026-12-31" } }, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(query).toBeUndefined();
    console.log("F03 PM[kpi] /api/pdf/measure: FORBIDDEN antes da consulta DB");
  });

  it("F04: upload recusa bytes HTML declarados image/png antes do storage", async () => {
    vi.spyOn(db, "getSubmissionById").mockResolvedValue({ id: 77, projectId: 11, companyId: 101, status: "draft" } as any);
    vi.spyOn(db, "getMeasureById").mockResolvedValue({ id: 4, responsible: "EE" } as any);
    const put = vi.spyOn(storage, "storagePut").mockResolvedValue({ key: "files/77/synthetic.png", url: "/api/storage/object/files/77/synthetic.png" });
    const insert = vi.spyOn(weeklyEvidence, "insertWeeklyEvidenceFileSafely").mockResolvedValue({ id: 1, responseId: 1 });
    const bytes = Buffer.from("<!doctype html><script>/* inert synthetic marker */</script>");
    await expect(caller(user("ee")).files.upload({ submissionId: 77, measureId: 4, filename: "synthetic.png", mimeType: "image/png", data: bytes.toString("base64") })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(put).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("F05: mutation cookie exige Origin/Referer seguro, incluindo ausência de ambos", async () => {
    vi.spyOn(db, "updateProjectWorkflow").mockResolvedValue(undefined);
    const app = express(); app.use(express.json());
    app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext: ({ req, res }) => ({ req, res, user: user("admin") }) }));
    const base = await listen(app);
    const args = ["--noproxy", "*", "--max-time", "5", "-sS", "-i", "-X", "POST", `${base}/api/trpc/workflow.update`, "-H", "Content-Type: application/json", "-H", "Cookie: synthetic=only", "--data", JSON.stringify({ json: { projectId: 11, workflowDescription: "SECURITY_SYNTHETIC" } })];
    const missing = await run("curl", [...args, "-H", "Referer: https://attacker.example.invalid/"]);
    expect(missing.stdout).toContain("HTTP/1.1 403");
    const hostile = await run("curl", [...args, "-H", "Origin: https://attacker.example.invalid"]);
    expect(hostile.stdout).toContain("HTTP/1.1 403");
    const absent = await run("curl", args);
    expect(absent.stdout).toContain("HTTP/1.1 403");
    expect(db.updateProjectWorkflow).not.toHaveBeenCalled();
    const safe = await run("curl", [...args, "-H", "Origin: https://north-start.example.invalid"]);
    expect(safe.stdout).toContain("HTTP/1.1 200");
    const referer = await run("curl", [...args, "-H", "Referer: https://north-start.example.invalid/page"]);
    expect(referer.stdout).toContain("HTTP/1.1 200");
    expect(db.updateProjectWorkflow).toHaveBeenCalledTimes(2);
    console.log("F05 curl local: absent/hostile=403; Origin/Referer canónico=200");
  });

  it.each(["dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "user"])("controlo RBAC: %s não pode promover utilizadores", async role => {
    await expect(caller(user(role)).users.updateRole({ userId: 1, role: "admin" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

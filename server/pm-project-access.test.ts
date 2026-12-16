import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { appRouter } from "./routers";
import * as db from "./db";
import type { TrpcContext } from "./_core/context";

const root = process.cwd();
const read = (file: string) => readFileSync(resolve(root, file), "utf8");

function callerFor(role = "pm") {
  return appRouter.createCaller({
    user: {
      id: 8101, openId: `synthetic-${role}`, name: "Perfil sintético", email: `${role}@example.invalid`,
      role, companyId: 88, loginMethod: "password", accountStatus: "active", totpEnabled: 1,
      createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-01T00:00:00Z"), lastSignedIn: new Date("2026-01-01T00:00:00Z"),
    },
    req: { protocol: "https", headers: {} }, res: { clearCookie: () => undefined },
  } as unknown as TrpcContext);
}

describe("PM — acesso por projeto e módulo", () => {
  const schema = read("drizzle/schema.ts");
  const database = read("server/db.ts");
  const router = read("server/routers.ts");
  const pdf = read("server/pdf.ts");
  const documents = read("server/document-library.ts");
  const admin = read("client/src/pages/AdminPanel.tsx");

  it("persiste módulos opcionais junto da atribuição utilizador-projeto", () => {
    expect(schema).toContain('accessModules: varchar("accessModules", { length: 1000 })');
    expect(database).toContain("setUserProjectAccessModules");
    expect(database).toContain("accessModules: accessByProject.get(projectId) ?? null");
  });

  it("só permite ao administrador configurar módulos de PM nos seus projetos atribuídos", () => {
    expect(router).toContain("setPmAccessModules: projectAdminProcedure");
    expect(router).toContain('!user || user.role !== "pm"');
    expect(router).toContain("O PM só pode receber permissões nos projectos que lhe estão atribuídos.");
    expect(router).toContain("pm_project_access_configured");
  });

  it("aplica a restrição fora do menu, incluindo KPI, resíduos, documentação e relatórios", () => {
    expect(router).toContain("assertPmModuleAccess");
    expect(router).toContain('module === "waste" ? "residuos" : "kpi"');
    expect(router).toContain('assertProjectFeatureAccess(ctx.user, projectId, "documentacao")');
    expect(pdf).toContain('canExportProjectPdf(user, projectId, "planos")');
    expect(pdf).toContain('canExportProjectPdf(user, projectId, "timeline")');
    expect(documents).toContain('item.projectId === projectId && hasConfiguredModule(item.accessModules, "documentacao")');
    expect(documents.indexOf("await userCanAccessProject(user, projectId)")).toBeLessThan(documents.indexOf("await storageFetchObject(document.fileKey"));
    expect(documents).toContain("canReadPrivateResources(user)");
  });

  it("expõe a configuração na Administração sem conceder aprovação de fichas ao PM", () => {
    expect(admin).toContain('candidate.role === "pm"');
    expect(admin).toContain("PM — Gestão de Projeto");
    expect(admin).toContain("Configurar acesso do PM");
    expect(admin).toContain("não são atribuídas ao PM");
  });
});

describe("PM e LEED — contratos reais recusam acesso indevido antes dos dados", () => {
  const projectId = 2;
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(db, "getProjectById").mockResolvedValue({ id: projectId, code: "SIN02", active: 1, enabledModules: null } as any);
    vi.spyOn(db, "getUserProjects").mockResolvedValue([{ projectId, accessModules: '["documentacao"]' }] as any);
    vi.spyOn(db, "getProjectsForCompany").mockResolvedValue([]);
    vi.spyOn(db, "getLeedCertifications").mockResolvedValue([]);
    vi.spyOn(db, "listDocumentLibrary").mockResolvedValue([]);
    vi.spyOn(db, "getDb").mockResolvedValue(null);
  });

  it("permite LEED ao PM com projeto atribuído e módulo documental", async () => {
    await expect(callerFor().leed.workspace({ projectId })).resolves.toMatchObject({ certifications: [], certification: null });
    expect(db.getLeedCertifications).toHaveBeenCalledWith(projectId);
  });

  it.each(["ee", "raa", "rap", "observador", "user", "ee_partner"])(
    "recusa LEED ao perfil %s antes da consulta do dossiê",
    async role => {
      await expect(callerFor(role).leed.workspace({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(db.getLeedCertifications).not.toHaveBeenCalled();
      expect(db.getDb).not.toHaveBeenCalled();
    },
  );

  it("recusa LEED e documentos ao PM de outro projeto", async () => {
    vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId: 3, accessModules: '["documentacao"]' }] as any);
    await expect(callerFor().leed.workspace({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(callerFor().documentLibrary.list({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getLeedCertifications).not.toHaveBeenCalled();
    expect(db.listDocumentLibrary).not.toHaveBeenCalled();
  });

  it.each(['[]', '["dashboard"]'])("recusa LEED e documentos ao PM sem o módulo documental (%s)", async accessModules => {
    vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId, accessModules }] as any);
    await expect(callerFor().leed.workspace({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(callerFor().documentLibrary.list({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getLeedCertifications).not.toHaveBeenCalled();
    expect(db.listDocumentLibrary).not.toHaveBeenCalled();
  });

  it("recusa KPI ao PM com apenas autorização documental", async () => {
    await expect(callerFor().kpi.matrix({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getDb).not.toHaveBeenCalled();
  });

  it.each(['{broken', '["invented"]', '"documentacao"', '{}', '[123]'].flatMap(accessModules =>
    ["leed", "documentLibrary", "kpi"].map(endpoint => ({ accessModules, endpoint })),
  ))(
    "recusa ACL PM inválida em $endpoint ($accessModules) antes de consultar dados",
    async ({ accessModules, endpoint }) => {
      vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId, accessModules }] as any);
      const caller = callerFor();
      const request = endpoint === "leed" ? caller.leed.workspace({ projectId })
        : endpoint === "documentLibrary" ? caller.documentLibrary.list({ projectId })
        : caller.kpi.matrix({ projectId });
      await expect(request).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(db.getLeedCertifications).not.toHaveBeenCalled();
      expect(db.listDocumentLibrary).not.toHaveBeenCalled();
      expect(db.getDb).not.toHaveBeenCalled();
    },
  );
});

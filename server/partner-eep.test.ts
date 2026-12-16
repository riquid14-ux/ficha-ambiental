import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

const root = resolve(import.meta.dirname, "..");
const schemaSource = readFileSync(resolve(root, "drizzle/schema.ts"), "utf8");
const migrationSource = readFileSync(resolve(root, "drizzle/0028_massive_pretty_boy.sql"), "utf8");
const routerSource = readFileSync(resolve(root, "server/routers.ts"), "utf8");
const trpcSource = readFileSync(resolve(root, "server/_core/trpc.ts"), "utf8");
const dbSource = readFileSync(resolve(root, "server/db.ts"), "utf8");
const layoutSource = readFileSync(resolve(root, "client/src/components/AppLayout.tsx"), "utf8");
const navigationSource = readFileSync(resolve(root, "shared/project-navigation.ts"), "utf8");
const adminSource = readFileSync(resolve(root, "client/src/pages/AdminPanel.tsx"), "utf8");
const kpiSource = readFileSync(resolve(root, "client/src/pages/KPI.tsx"), "utf8");
const wasteSource = readFileSync(resolve(root, "client/src/pages/MIRR.tsx"), "utf8");
const welcomeSource = readFileSync(resolve(root, "client/src/pages/Welcome.tsx"), "utf8");

function partnerContext(role: "admin" | "dono_obra" | "pm" | "ee_partner" | "observador" = "ee_partner") {
  return {
    user: {
      id: 780,
      openId: `test-${role}`,
      email: `${role}@example.invalid`,
      name: "Utilizador de teste",
      loginMethod: "password",
      role,
      companyId: 88,
      accountStatus: "active",
      totpEnabled: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} },
    res: { clearCookie: () => undefined },
  } as unknown as TrpcContext;
}

describe("EEP — Entidade Executante Parceira — modelo e isolamento", () => {
  it("acrescenta o role e a configuração hierárquica sem migração destrutiva", () => {
    expect(schemaSource).toContain('"ee_partner"');
    expect(schemaSource).toContain('mysqlTable("partner_access_profiles"');
    for (const field of ["parentCompanyId", "allowKpi", "allowWaste", "active"]) expect(schemaSource).toContain(`${field}:`);
    expect(migrationSource).not.toMatch(/\b(DROP|TRUNCATE|DELETE|RENAME)\b/i);
  });

  it("bloqueia o parceiro por defeito nas rotas protegidas", async () => {
    expect(trpcSource).toContain('if (ctx.user.role === "ee_partner")');
    await expect(appRouter.createCaller(partnerContext()).audit.list({ limit: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("permite apenas KPI/Resíduos autorizados e serviços universais pelo procedimento explícito", () => {
    expect(routerSource).toContain("partnerAllowedProcedure");
    expect(routerSource).toContain("assertPartnerProjectModuleAccess");
    expect(navigationSource).toContain('partnerAccess?.allowWaste && isProjectRouteEnabled(enabledModules, "/residuos", isOperationOnly)');
    expect(navigationSource).toContain('partnerAccess?.allowKpi && isProjectRouteEnabled(enabledModules, "/kpi", isOperationOnly)');
    expect(layoutSource).toContain("<NotificationBell />");
    expect(layoutSource).toContain("trpc.notifications.pending.useQuery");
    expect(layoutSource).toContain("trpc.accessRequests.markRead.useMutation");
    expect(routerSource).toContain("pending: partnerAllowedProcedure.query");
    expect(routerSource).toContain("db.getAccessRequestsByUser(user.id)");
    expect(layoutSource).toContain("void logout().finally");
    expect(layoutSource).toContain('window.location.href = "/login"');
    expect(welcomeSource).toContain('trpc.partners.myAccess.useQuery(undefined, { enabled: userRole === "ee_partner" })');
    expect(welcomeSource).toContain("getVisibleNavigationPaths({");
    expect(welcomeSource).toContain("catalogue.filter(feature => visiblePaths.includes(feature.path))");
    const paths = getVisibleNavigationPaths({ role: "ee_partner", isAllProjects: false, isOperationOnly: false, partnerAccess: { allowKpi: true, allowWaste: false } });
    expect(paths).toEqual(["/kpi", "/standards-training", "/pedidos-acesso"]);
    for (const path of ["/leed", "/documentacao", "/standards", "/ficha", "/planos", "/dashboard", "/residuos"]) expect(paths).not.toContain(path);
  });

  it("valida a EE principal e limita projectos à intersecção autorizada", () => {
    const block = routerSource.slice(routerSource.indexOf("partners: router"), routerSource.indexOf("dashboard: router"));
    expect(block).toContain("A empresa principal deve ser uma EE");
    expect(block).toContain("parentProjectIds.has(projectId)");
    expect(block).toContain("db.setUserProjects(input.userId, input.projectIds)");
    expect(adminSource).toContain("Os projectos disponíveis são sempre limitados aos projectos da EE principal");
  });
});

describe("EEP — Entidade Executante Parceira — KPI e Resíduos", () => {
  it("guarda KPI parciais por empresa contributora sem sobrepor a EE ou outros parceiros", () => {
    expect(schemaSource).toContain('mysqlTable("kpi_submissions"');
    expect(schemaSource).toContain('mysqlEnum("sourceType", ["ee", "ee_partner"])');
    expect(schemaSource).toContain("kpi_submissions_contribution_unique");
    expect(routerSource).toContain('contribution.sourceType === "ee_partner"');
    expect(routerSource).toContain('sourceType = ${contribution.sourceType}');
    expect(kpiSource).toContain("Submeter contributo parcial");
  });

  it("permite à EE principal ler a consolidação dos seus parceiros e mantém o parceiro isolado", () => {
    expect(dbSource).toContain("getPartnerAllowedProjectIds");
    expect(dbSource).toContain("filters?.networkCompanyId");
    expect(dbSource).toContain("eq(wasteEgars.parentCompanyId, filters.networkCompanyId)");
    expect(routerSource).toContain("getActivePartnerProfile");
    expect(kpiSource).toContain("A EE");
    expect(kpiSource).toContain("matriz consolidada");
    expect(kpiSource).toContain("<KpiReportingMatrix");
    expect(kpiSource).toContain("rows={matrixData}");
    expect(kpiSource).toContain("matrixQuery.isLoading");
    expect(kpiSource).toContain("editableCompaniesQuery.isLoading");
    expect(kpiSource).toContain("error={matrixQuery.isError}");
    const matrixSource = readFileSync(resolve(root, "client/src/components/kpi-decision/KpiDecisionDashboard.tsx"), "utf8");
    expect(matrixSource).toContain('role="status"');
    expect(matrixSource).toContain('t("A carregar a matriz…")');
  });

  it("torna subprojectos de Resíduos persistentes e elimina o falso localStorage", () => {
    expect(schemaSource).toContain('mysqlTable("waste_subprojects"');
    expect(schemaSource).toContain("waste_subprojects_project_name_unique");
    expect(wasteSource).toContain("wasteEgars.subprojects.useQuery");
    expect(wasteSource).toContain("wasteEgars.createSubproject.useMutation");
    expect(wasteSource).not.toContain("mirr-subprojects-");
    expect(wasteSource).not.toContain("setSubProjects");
  });

  it("identifica subprojecto e entidade contributora na tabela e exportação", () => {
    expect(wasteSource).toContain("e.subProjectName");
    expect(wasteSource).toContain("e.companyName");
    expect(wasteSource).toContain("Entidade contributora");
    expect(routerSource).toContain("subProjectId: input.subProjectId ?? null");
  });
});

describe("EEP — guards reais de módulos, âmbito e pedidos universais", () => {
  const projectId = 2;
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(db, "getPartnerAccessProfile").mockResolvedValue({ active: 1, parentCompanyId: 77, allowKpi: 1, allowWaste: 1 } as any);
    vi.spyOn(db, "getPartnerAllowedProjectIds").mockResolvedValue([projectId]);
    vi.spyOn(db, "getUserProjects").mockResolvedValue([{ projectId }] as any);
    vi.spyOn(db, "getProjectsForCompany").mockResolvedValue([]);
    vi.spyOn(db, "getDb").mockResolvedValue(null);
    vi.spyOn(db, "createAccessRequest").mockResolvedValue(9991);
    vi.spyOn(db, "getAllSubmissions").mockResolvedValue([{ id: 1, projectId: 99, companyId: 99, createdBy: 99, status: "rejected" }] as any);
    vi.spyOn(db, "getAccessRequestsByUser").mockResolvedValue([]);
  });

  it.each([
    { active: 0, allowKpi: 1, allowWaste: 1 },
    { active: 1, allowKpi: 0, allowWaste: 1 },
  ])("recusa KPI ao parceiro inativo ou sem autorização ($active/$allowKpi)", async profile => {
    vi.mocked(db.getPartnerAccessProfile).mockResolvedValue({ ...profile, parentCompanyId: 77 } as any);
    await expect(appRouter.createCaller(partnerContext()).kpi.matrix({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getDb).not.toHaveBeenCalled();
  });

  it("recusa KPI fora da intersecção de projetos autorizada pela EE principal", async () => {
    await expect(appRouter.createCaller(partnerContext()).kpi.matrix({ projectId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getDb).not.toHaveBeenCalled();
  });

  it("recusa Resíduos ao parceiro sem autorização do módulo", async () => {
    vi.mocked(db.getPartnerAccessProfile).mockResolvedValue({ active: 1, parentCompanyId: 77, allowKpi: 1, allowWaste: 0 } as any);
    await expect(appRouter.createCaller(partnerContext()).wasteEgars.subprojects({ projectId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getDb).not.toHaveBeenCalled();
  });

  it("mostra apenas decisões próprias sem notificações de fichas de outra empresa", async () => {
    vi.mocked(db.getAccessRequestsByUser).mockResolvedValue([
      { id: 91, status: "approved", emailStatus: "not_sent", notificationReadAt: null },
      { id: 92, status: "rejected", emailStatus: "not_sent", notificationReadAt: null },
      { id: 93, status: "pending", emailStatus: "not_sent", notificationReadAt: null },
      { id: 94, status: "approved", emailStatus: "sent", notificationReadAt: 1 },
    ] as any);
    const result = await appRouter.createCaller(partnerContext()).notifications.pending();
    expect(db.getAccessRequestsByUser).toHaveBeenCalledWith(780);
    expect(result).toMatchObject({ totalCount: 2, items: [
      { requestId: 91, path: "/pedidos-acesso", type: "access", label: "Pedido aceite — email por enviar" },
      { requestId: 92, path: "/pedidos-acesso", type: "rejected", label: "Pedido de acesso rejeitado" },
    ] });
    expect(result.items.some(item => item.path === "/ficha" || item.type === "review" || item.type === "draft")).toBe(false);
  });

  it("não converte pedidos universais em concessão automática nem aceitação fora do âmbito EEP", async () => {
    const caller = appRouter.createCaller(partnerContext());
    await expect(caller.accessRequests.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.accessRequests.create({
      requestType: "colleague", requestedName: "Pessoa Sintética", requestedEmail: "fixture@example.invalid", requestedRole: "ee_partner",
      projectIds: [3], reason: "Pedido inteiramente sintético para validar isolamento EEP.",
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.createAccessRequest).not.toHaveBeenCalled();
  });
});

describe("Remoção do módulo de mapas", () => {
  it("não deixa rota, menu, procedimentos, modelos nem ficheiros cartográficos na aplicação activa", () => {
    const appSource = readFileSync(resolve(root, "client/src/App.tsx"), "utf8");
    const modulesSource = readFileSync(resolve(root, "client/src/lib/project-modules.ts"), "utf8");
    expect(appSource).not.toContain('path="/mapa"');
    expect(layoutSource).not.toContain('label: "Mapa"');
    expect(routerSource).not.toContain("projectMap: router");
    expect(Object.keys((appRouter as any)._def.procedures)).not.toContain("projectMap.list");
    expect(schemaSource).not.toContain('mysqlTable("project_map_settings"');
    expect(modulesSource).not.toContain('"map"');
    for (const file of [
      "client/src/pages/ProjectMap.tsx",
      "client/src/components/ProjectMapCanvas.tsx",
      "client/src/components/Map.tsx",
      "client/src/lib/project-map-geometry.ts",
      "shared/project-map.ts",
      "server/photogrammetry.ts",
      "server/photogrammetry-worker.ts",
    ]) expect(existsSync(resolve(root, file))).toBe(false);
  });
});

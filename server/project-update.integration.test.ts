import { beforeAll, afterAll, describe, expect, it } from "vitest";
import mysql from "mysql2/promise";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { CONSTRUCTION_PROJECT_MODULES, OPERATION_PROJECT_MODULES, getEnabledProjectModules } from "../shared/project-modules";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

const isolated = process.env.NORTHSTART_TEST_DB === "1" && /127\.0\.0\.1:33307\/northstart_app_test/.test(process.env.DATABASE_URL || "");
const suite = isolated ? describe : describe.skip;
const codes = ["SIN01", "SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07", "ACP", "LMAT1", "LMAT2", "NEST", "SUB400", "CUSTOM"];
let connection: mysql.Connection;
const ids = new Map<string, number>();
const roleIds: Record<string, number> = {};
function caller(role = "admin") {
  return appRouter.createCaller({ user: { id: roleIds[role], openId: `test-${role}`, name: role, email: `${role}@example.invalid`, role, companyId: 901, accountStatus: "active", totpEnabled: 1, mustChangePassword: 0, createdAt: new Date(), updatedAt: new Date() }, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext);
}
suite("Drill real MariaDB — todos os projetos e atualizações", () => {
  beforeAll(async () => {
    connection = await mysql.createConnection(process.env.DATABASE_URL!);
    await connection.execute("INSERT INTO companies (id,name,shortName,companyType) VALUES (901,'EE teste','EE','ee')");
    for (const role of ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "lap", "client", "op", "user"]) {
      const [r] = await connection.execute<mysql.ResultSetHeader>("INSERT INTO users (openId,email,name,role,companyId,accountStatus,totpEnabled) VALUES (?,?,?,?,901,'active',1)", [`test-${role}`, `${role}@example.invalid`, role, role]);
      roleIds[role] = r.insertId;
    }
    for (const code of codes) {
      const created = await caller().projects.create({ code, name: `Projeto ${code}` });
      ids.set(code, Number(created.id));
    }
  }, 30000);
  afterAll(async () => { await connection?.end(); });
  it.each(codes)("%s: criar, listar, cartão, navegação e getById usam os mesmos módulos", async code => {
    const id = ids.get(code)!;
    const list = await caller().projects.list();
    const project = list.find(p => p.id === id)!;
    expect(project).toBeTruthy();
    expect(project.enabledModules).toEqual((await caller().projects.getById({ id })).enabledModules);
    expect(getEnabledProjectModules(project)).toEqual(code === "SIN01" ? OPERATION_PROJECT_MODULES : CONSTRUCTION_PROJECT_MODULES);
    const routes = getVisibleNavigationPaths({ role: "admin", isAllProjects: false, isOperationOnly: code === "SIN01", enabledModules: project.enabledModules });
    expect(routes.includes("/leed")).toBe(code !== "SIN01");
    expect(routes.includes("/previsoes-kpi")).toBe(code !== "SIN01");
    expect(routes).toContain("/standards");
    expect(routes).toContain("/documentacao");
    if (code === "SIN01") await expect(caller().leed.workspace({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    else await expect(caller().leed.workspace({ projectId: id })).resolves.toMatchObject({ certification: null });
  });
  it.each(codes.filter(code => code !== "SIN01"))("%s: desativar e reativar LEED não é ignorado pela lateral nem pela API", async code => {
    const id = ids.get(code)!;
    await caller().projects.update({ id, enabledModules: ["dashboard", "kpi", "documentacao"] });
    const project = await caller().projects.getById({ id });
    expect(JSON.parse(project.enabledModules!)).toEqual(["dashboard", "kpi", "documentacao"]);
    const routes = getVisibleNavigationPaths({ role: "admin", isAllProjects: false, isOperationOnly: false, enabledModules: project.enabledModules });
    expect(routes).not.toContain("/leed"); expect(routes).not.toContain("/standards"); expect(routes).not.toContain("/previsoes-kpi");
    await expect(caller().leed.workspace({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().projectStandards.workspace({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller().kpiForecast.workspace({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller().projects.update({ id, enabledModules: CONSTRUCTION_PROJECT_MODULES });
    await expect(caller().leed.workspace({ projectId: id })).resolves.toMatchObject({ certification: null });
  });
  it.each(["pm", "ee", "raa", "rap", "observador", "lap", "client", "op", "user"])("%s: não obtém acesso automático a qualquer projeto criado", async role => {
    expect(await caller(role).projects.list()).toEqual([]);
    for (const id of Array.from(ids.values())) await expect(caller(role).projects.getById({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("Dono de Obra conserva portefólio mas não altera configuração/associações", async () => {
    expect((await caller("dono_obra").projects.list()).length).toBe(codes.length);
    await expect(caller("dono_obra").projects.create({ code: "DO-FORBIDDEN", name: "Não criar" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("dono_obra").projects.setUserProjects({ userId: roleIds.ee, projectIds: [ids.get("SIN02")!] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("PM atribuído só a SIN02/documentação não herda empresa nem lê catálogos/Forecast", async () => {
    await caller().projects.setUserProjects({ userId: roleIds.pm, projectIds: [ids.get("SIN02")!] });
    await caller().projects.setPmAccessModules({ userId: roleIds.pm, accessByProject: [{ projectId: ids.get("SIN02")!, modules: ["documentacao"] }] });
    await connection.execute("INSERT INTO project_companies (projectId,companyId) VALUES (?,901)", [ids.get("SIN03")!]);
    expect((await caller("pm").projects.list()).map(p => p.code)).toEqual(["SIN02"]);
    await expect(caller("pm").sections.list({ projectId: ids.get("SIN02")!, catalogueScope: "weekly" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("pm").kpiForecast.workspace({ projectId: ids.get("SIN02")! })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("pm").analytics.overview()).resolves.toBeDefined();
    await caller().projects.setPmAccessModules({ userId: roleIds.pm, accessByProject: [{ projectId: ids.get("SIN02")!, modules: [] }] });
    await expect(caller("pm").leed.workspace({ projectId: ids.get("SIN02")! })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("operações: grava exatamente os módulos escolhidos e recusa fichas/LEED de obra", async () => {
    const id = ids.get("SIN01")!;
    await caller().projects.update({ id, enabledModules: ["dashboard", "operacao"] });
    expect(JSON.parse((await caller().projects.getById({ id })).enabledModules!)).toEqual(["dashboard", "operacao"]);
    await expect(caller().projects.update({ id, enabledModules: ["operacao", "leed"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().sections.list({ projectId: id, catalogueScope: "weekly" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("recusa módulos desconhecidos e projetos inexistentes sem gravar dados", async () => {
    await expect(caller().projects.create({ code: "BAD", name: "Bad", enabledModules: ["invented" as any] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().projects.update({ id: 999999, enabledModules: ["leed"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("EE/RAP/utilizador: matriz e atrasos não revelam outra empresa nem as suas semanas", async () => {
    const id = ids.get("SIN02")!;
    await connection.execute("INSERT INTO companies (id,name,shortName,companyType) VALUES (902,'Outra EE','OUTRA','ee')");
    await connection.execute("INSERT INTO project_companies (projectId,companyId) VALUES (?,901),(?,902)", [id, id]);
    await connection.execute("INSERT INTO weekly_submissions (projectId,companyId,weekNumber,weekYear,weekStartDate,weekEndDate,status) VALUES (?,901,1,2026,'2026-01-01','2026-01-07','submitted'),(?,902,2,2026,'2026-01-08','2026-01-14','submitted')", [id, id]);
    for (const role of ["ee", "rap", "user"]) {
      const matrix = await caller(role).matrix.getData({ projectId: id, year: 2026 });
      expect(matrix.companies.map(c => c.id)).toEqual([901]);
      expect(matrix.submissions.map(s => s.companyId)).toEqual([901]);
      expect(matrix.weeks).toEqual(["2026-W01"]);
      const overdue = await caller(role).overdue.check({ projectId: id });
      expect(JSON.stringify(overdue)).not.toContain('"companyId":902');
    }
    expect((await caller().matrix.getData({ projectId: id })).companies.map(c => c.id).sort()).toEqual([901, 902]);
  });
  it("histórico pessoal respeita revogação do módulo ficha e PM lê a ficha com ACL válida", async () => {
    const id = ids.get("SIN02")!;
    expect((await caller("ee").submissions.mySubmissions()).every(s => s.projectId === id)).toBe(true);
    expect((await caller("ee").submissions.mySubmissions()).length).toBe(1);
    await caller().projects.setPmAccessModules({ userId: roleIds.pm, accessByProject: [{ projectId: id, modules: ["ficha"] }] });
    const rows = await caller().submissions.listAll({ companyId: 901 });
    await expect(caller("pm").submissions.getById({ id: rows[0].id })).resolves.toMatchObject({ companyId: 901 });
    await caller().projects.update({ id, enabledModules: ["dashboard", "kpi"] });
    expect(await caller("ee").submissions.mySubmissions()).toEqual([]);
    await expect(caller("ee").matrix.getData({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller().projects.update({ id, enabledModules: CONSTRUCTION_PROJECT_MODULES });
  });
  it("RAP consulta apenas KPI próprios, incluindo acesso direto a uma submissão", async () => {
    const id = ids.get("SIN02")!;
    const [own] = await connection.execute<mysql.ResultSetHeader>("INSERT INTO kpi_submissions (projectId,companyId,weekNumber,weekYear,status) VALUES (?,901,1,2026,'submitted')", [id]);
    const [other] = await connection.execute<mysql.ResultSetHeader>("INSERT INTO kpi_submissions (projectId,companyId,weekNumber,weekYear,status) VALUES (?,902,1,2026,'submitted')", [id]);
    expect((await caller("rap").kpi.matrix({ projectId: id })).map((s: any) => Number(s.companyId))).toEqual([901]);
    await expect(caller("rap").kpi.values({ submissionId: other.insertId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("rap").kpi.values({ submissionId: own.insertId })).resolves.toEqual([]);
  });
  it("resíduos e dashboard de parceiros não contornam módulos desligados", async () => {
    const id = ids.get("SIN02")!;
    await caller().projects.update({ id, enabledModules: ["dashboard"] });
    await expect(caller().wasteEgars.createSubproject({ projectId: id, name: "Bloqueado" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("ee").partnerDashboard.entities({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("ee").partnerDashboard.kpiMatrix({ projectId: id, year: 2026 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("ee").partnerDashboard.wasteMap({ projectId: id, year: 2026 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller().projects.update({ id, enabledModules: CONSTRUCTION_PROJECT_MODULES });
  });
  it("desativação do projeto revoga lista e URL/API direta sem apagar dados", async () => {
    const id = ids.get("SIN02")!;
    await caller().projects.update({ id, active: 0 });
    expect((await caller("ee").projects.list()).some(p => p.id === id)).toBe(false);
    await expect(caller("ee").projects.getById({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await caller("ee").submissions.mySubmissions()).toEqual([]);
    await caller().projects.update({ id, active: 1 });
    expect((await caller("ee").submissions.mySubmissions()).length).toBe(1);
  });
  it("EEP: perfil e atribuição não contornam módulos desligados nem a interseção da EE principal", async () => {
    const id = ids.get("SIN02")!;
    await connection.execute("INSERT INTO partner_access_profiles (userId,parentCompanyId,allowKpi,allowWaste,active,configuredBy) VALUES (?,901,1,1,1,?)", [roleIds.ee_partner, roleIds.admin]);
    await caller().projects.setUserProjects({ userId: roleIds.ee_partner, projectIds: [id, ids.get("CUSTOM")!] });
    const projects = await caller("ee_partner").projects.list();
    expect(projects.map(p => p.code)).toEqual(["SIN02"]);
    await expect(caller("ee_partner").kpi.matrix({ projectId: ids.get("CUSTOM")! })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller().projects.update({ id, enabledModules: ["dashboard"] });
    await expect(caller("ee_partner").kpi.matrix({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("ee_partner").wasteEgars.list({ projectId: id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller().projects.update({ id, enabledModules: CONSTRUCTION_PROJECT_MODULES });
    await expect(caller("ee_partner").kpi.matrix({ projectId: id })).resolves.toBeDefined();
  });
});

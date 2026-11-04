import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { User } from "../drizzle/schema";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), project: vi.fn(), assignments: vi.fn(), companyProjects: vi.fn(), current: [] as any[], history: [] as any[] }));
vi.mock("./db", () => ({ getDb: async () => ({ execute: mocks.execute }), getProjectById: mocks.project, getUserProjects: mocks.assignments, getProjectsForCompany: mocks.companyProjects }));
import { authorizeStorageRead } from "./storage-authorization";
const key = "monthly-inspection/11/5/uuid_fachada.jpg";
const user = (role: string) => ({ id: 9, companyId: 2, role } as User);
const dialect = new MySqlDialect();
beforeEach(() => {
  vi.resetAllMocks(); mocks.current = [{ projectId: 11, status: "draft" }]; mocks.history = [];
  mocks.execute.mockImplementation(async query => {
    const text = dialect.sqlToQuery(query).sql;
    return [text.includes("monthly_inspection_revisions") ? mocks.history : text.includes("monthly_inspection_evidence") ? mocks.current : [], []];
  });
  mocks.project.mockResolvedValue({ id: 11, code: "SIN02", enabledModules: '["ficha"]' });
  mocks.assignments.mockResolvedValue([{ projectId: 11, accessModules: '["ficha"]' }]);
  mocks.companyProjects.mockResolvedValue([{ projectId: 11 }]);
});
describe("evidências mensais privadas", () => {
  it("permite RAA e Admin no rascunho, mas não DO ou PM", async () => {
    expect(await authorizeStorageRead(user("raa"), key)).toBe(true);
    expect(await authorizeStorageRead(user("admin"), key)).toBe(true);
    expect(await authorizeStorageRead(user("dono_obra"), key)).toBe(false);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
  });
  it("permite consultar evidências finalizadas com atribuição e módulo", async () => {
    mocks.current = [{ projectId: 11, status: "finalized" }];
    expect(await authorizeStorageRead(user("pm"), key)).toBe(true);
    mocks.assignments.mockResolvedValue([{ projectId: 12, accessModules: '["ficha"]' }]);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
    mocks.assignments.mockResolvedValue([{ projectId: 11, accessModules: '["kpi"]' }]);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
  });
  it("não expõe fotografias mensais a GC, EEP ou observador", async () => {
    for (const role of ["ee", "ee_partner", "observador", "user", "rap"])
      expect(await authorizeStorageRead(user(role), key)).toBe(false);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("não autoriza uma chave adivinhada pelo prefixo", async () => {
    mocks.current = []; mocks.history = [];
    expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
    expect(await authorizeStorageRead(user("admin"), "monthly-inspection/11/5/../private.jpg")).toBe(false);
  });
  it("preserva acesso a uma fotografia presente apenas numa revisão antiga", async () => {
    mocks.current = []; mocks.history = [{ projectId: 11, status: "finalized" }];
    expect(await authorizeStorageRead(user("pm"), key)).toBe(true);
    const queries = mocks.execute.mock.calls.map(([query]) => dialect.sqlToQuery(query));
    const history = queries.find(query => query.sql.includes("monthly_inspection_revisions"))!;
    expect(history.sql).toContain("JSON_CONTAINS");
    expect(history.sql).not.toContain("JSON_SEARCH");
    expect(history.params).toContain(key);
  });
  it("bloqueia fiscalização em SIN01 e projetos sem fichas", async () => {
    mocks.project.mockResolvedValue({ id: 11, code: "SIN01", enabledModules: null });
    expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
    mocks.project.mockResolvedValue({ id: 11, code: "ACP", enabledModules: '["kpi"]' });
    expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
  });
  it("não varre o histórico quando a fotografia atual já é autorizada", async () => {
    expect(await authorizeStorageRead(user("raa"), key)).toBe(true);
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });
});

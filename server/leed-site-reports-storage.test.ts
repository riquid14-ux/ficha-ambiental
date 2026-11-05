import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { User } from "../drizzle/schema";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), project: vi.fn(), assignments: vi.fn(), companyProjects: vi.fn(), rows: [] as any[], weekly: [] as any[] }));
vi.mock("./db", () => ({ getDb: async () => ({ execute: mocks.execute }), getProjectById: mocks.project, getUserProjects: mocks.assignments, getProjectsForCompany: mocks.companyProjects }));
import { authorizeStorageRead } from "./storage-authorization";
const key = "leed-reports/12/51/uuid_pit.jpg";
const user = (role: string, companyId = 2) => ({ id: 9, role, companyId } as User);
const dialect = new MySqlDialect();
beforeEach(() => {
  vi.resetAllMocks(); mocks.rows = [{ projectId: 12, companyId: 2 }]; mocks.weekly = [];
  mocks.execute.mockImplementation(async query => {
    const text = dialect.sqlToQuery(query).sql;
    return [text.includes("leed_site_report_photos") ? mocks.rows : text.includes("evidence_images") ? mocks.weekly : [], []];
  });
  mocks.project.mockResolvedValue({ id: 12, code: "SIN02", active: 1, enabledModules: '["ficha"]' });
  mocks.assignments.mockResolvedValue([{ projectId: 12, accessModules: '["ficha"]' }]);
  mocks.companyProjects.mockResolvedValue([{ projectId: 12 }]);
});
describe("private EE site-report photos", () => {
  it("permits own EE and authorized readers but forbids another EE company", async () => {
    for (const role of ["admin", "ee", "raa", "pm", "dono_obra"]) expect(await authorizeStorageRead(user(role), key)).toBe(true);
    expect(await authorizeStorageRead(user("ee", 3), key)).toBe(false);
  });
  it("EEP and other roles cannot use even an exact key", async () => {
    for (const role of ["ee_partner", "rap", "user", "observador"]) expect(await authorizeStorageRead(user(role), key)).toBe(false);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("does not grant from project/report numbers in a guessed object key", async () => {
    mocks.rows = []; expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
    expect(await authorizeStorageRead(user("admin"), "leed-reports/12/51/../secret.jpg")).toBe(false);
  });
  it("enforces active EE project association through SQL, exact key, and ficha permission", async () => {
    expect(await authorizeStorageRead(user("ee"), key)).toBe(true);
    const query = dialect.sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.sql).toContain("company.companyType = 'ee'"); expect(query.sql).toContain("company.active = 1");
    expect(query.sql).toContain("project_companies assignment"); expect(query.params).toEqual([key]);
    mocks.assignments.mockResolvedValue([{ projectId: 12, accessModules: '["kpi"]' }]);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
  });
  it("forbids unassigned users, inactive projects, SIN01 and disabled ficha module", async () => {
    mocks.assignments.mockResolvedValue([]); mocks.companyProjects.mockResolvedValue([]);
    expect(await authorizeStorageRead(user("ee"), key)).toBe(false);
    for (const project of [{ id: 12, code: "SIN01", active: 1, enabledModules: '["ficha"]' }, { id: 12, code: "SIN02", active: 0, enabledModules: '["ficha"]' }, { id: 12, code: "SIN02", active: 1, enabledModules: '["kpi"]' }]) {
      mocks.project.mockResolvedValue(project); expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
    }
  });
  it("preserves report reader access to selected photos duplicated in legacy source tables", async () => {
    mocks.weekly = [{ projectId: 12, companyId: 2 }, { projectId: 12, companyId: 2 }];
    expect(await authorizeStorageRead(user("pm"), "evidence/weekly/pit.jpg")).toBe(true);
    mocks.rows = []; expect(await authorizeStorageRead(user("pm"), "evidence/weekly/pit.jpg")).toBe(false);
  });
  it("does not change the LEED scorecard/material file authorization", async () => {
    expect(await authorizeStorageRead(user("ee"), "leed/12/material.jpg")).toBe(false);
    expect(await authorizeStorageRead(user("raa"), "leed/12/material.jpg")).toBe(false);
  });
});

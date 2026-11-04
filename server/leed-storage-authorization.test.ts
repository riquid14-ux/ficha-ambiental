import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), project: vi.fn(), assignments: vi.fn(), companyProjects: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => ({ execute: mocks.execute }), getProjectById: mocks.project, getUserProjects: mocks.assignments, getProjectsForCompany: mocks.companyProjects }));
import { authorizeStorageRead } from "./storage-authorization";
import type { User } from "../drizzle/schema";
const user = (role: string) => ({ id: 9, companyId: 2, role } as User);
const key = "leed/materials/11/5/supplier.pdf";
beforeEach(() => { vi.resetAllMocks(); mocks.execute.mockResolvedValue([[{projectId:11}],[]]); mocks.project.mockResolvedValue({id:11,code:"SIN02"}); mocks.assignments.mockResolvedValue([{projectId:11,accessModules:'["documentacao"]'}]); mocks.companyProjects.mockResolvedValue([{projectId:11}]); });
describe("LEED private exact-key access", () => {
  it("permite administração e dono de obra apenas quando a chave tem registo", async () => {
    expect(await authorizeStorageRead(user("admin"), key)).toBe(true);
    expect(await authorizeStorageRead(user("dono_obra"), key)).toBe(true);
    mocks.execute.mockResolvedValue([[],[]]);
    expect(await authorizeStorageRead(user("admin"), key)).toBe(false);
  });
  it("permite PM atribuído com módulo documental", async () => {
    expect(await authorizeStorageRead(user("pm"), key)).toBe(true);
    mocks.assignments.mockResolvedValue([{projectId:11,accessModules:'["timeline"]'}]);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
  });
  it("não dá a PM o alcance da empresa nem de outro projeto", async () => {
    mocks.assignments.mockResolvedValue([{projectId:12,accessModules:null}]);
    expect(await authorizeStorageRead(user("pm"), key)).toBe(false);
  });
  it("não expõe LEED a EE, EEP, RAA ou observador", async () => {
    for (const role of ["ee","ee_partner","raa","observador"]) expect(await authorizeStorageRead(user(role),key)).toBe(false);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("nega traversal, ambiguidade e projeto ausente", async () => {
    expect(await authorizeStorageRead(user("admin"), "leed/../supplier.pdf")).toBe(false);
    mocks.execute.mockResolvedValue([[{projectId:11},{projectId:12}],[]]);
    expect(await authorizeStorageRead(user("admin"),key)).toBe(false);
    mocks.execute.mockResolvedValue([[{projectId:11}],[]]); mocks.project.mockResolvedValue(null);
    expect(await authorizeStorageRead(user("admin"),key)).toBe(false);
  });
  it("aplica as mesmas regras ao CSV original", async () => {
    expect(await authorizeStorageRead(user("pm"),"leed/scorecards/11/original.csv")).toBe(true);
  });
});

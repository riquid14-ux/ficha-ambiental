import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import type { Project, ProjectCompany, ProjectPhase, ProjectUser } from "../drizzle/schema";
import * as db from "./db";

// Keep the real router and its guards; only persistence is replaced.
vi.mock("./db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./db")>()),
  getAllProjects: vi.fn(),
  getProjectById: vi.fn(),
  getProjectPhases: vi.fn(),
  getUserProjects: vi.fn(),
  getProjectsForCompany: vi.fn(),
  getDraftCountForCompany: vi.fn(),
  getSubmissionForWeek: vi.fn(),
  createWeeklySubmission: vi.fn(),
}));

const fixtureDate = new Date("2026-01-01T00:00:00Z");
const projects: Project[] = [
  { id: 991101, code: "ACP", name: "Projeto ACP sintético", description: null,
    workflowDescription: null, enabledModules: '["dashboard","kpi"]', active: 1,
    createdAt: fixtureDate, updatedAt: fixtureDate },
  { id: 991102, code: "LMAT1", name: "Projeto LMAT1 sintético", description: null,
    workflowDescription: null, enabledModules: '["timeline","ficha","kpi"]', active: 1,
    createdAt: fixtureDate, updatedAt: fixtureDate },
];
const [acp, lmat1] = projects;
const phase: ProjectPhase = {
  id: 991201, projectId: lmat1.id, phaseKey: "fixture", phaseName: "Fase sintética",
  active: 1, orderIndex: 0, startDate: null, endDate: null, hidden: 0, progress: 0,
  ownerId: null, ownerName: null, supportName: null, supportCompany: null,
  supportEmail: null, supportPhone: null, trackingStatus: "nao_iniciado", createdAt: fixtureDate,
};
const admin = {
  id: 23190001, openId: "project-module-test-admin", email: "module-test@example.invalid",
  name: "Admin de teste", loginMethod: "password", role: "admin", companyId: 991301,
  fullName: null, jobTitle: null, passwordHash: null, mustChangePassword: 0,
  totpSecret: null, totpEnabled: 1, twoFactorGraceUntil: null, accountStatus: "active",
  sessionVersion: 0, passwordResetToken: null, passwordResetExpiry: null,
  createdAt: fixtureDate, updatedAt: fixtureDate, lastSignedIn: fixtureDate,
} satisfies NonNullable<TrpcContext["user"]>;

function caller(role: NonNullable<TrpcContext["user"]>["role"] = "admin") {
  return appRouter.createCaller({ user: { ...admin, role },
    req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext);
}
function pmAssignment(accessModules: string): ProjectUser {
  return { id: 991401, projectId: lmat1.id, userId: admin.id, accessModules, createdAt: fixtureDate };
}
const companyAssignment: ProjectCompany = {
  id: 991501, projectId: lmat1.id, companyId: admin.companyId,
  startWeek: null, startYear: null, endWeek: null, endYear: null, bufferWeeks: 4, createdAt: fixtureDate,
};
const weeklyInput = {
  weekNumber: 1, weekYear: 2026, weekStartDate: "2026-01-05", weekEndDate: "2026-01-11",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getAllProjects).mockResolvedValue(projects);
  vi.mocked(db.getProjectById).mockImplementation(async id => projects.find(project => project.id === id));
  vi.mocked(db.getProjectPhases).mockImplementation(async id => id === lmat1.id ? [phase] : []);
  vi.mocked(db.getUserProjects).mockResolvedValue([]);
  vi.mocked(db.getProjectsForCompany).mockResolvedValue([]);
});

function expectNoSubmissionPersistence() {
  expect(db.getDraftCountForCompany).not.toHaveBeenCalled();
  expect(db.getSubmissionForWeek).not.toHaveBeenCalled();
  expect(db.createWeeklySubmission).not.toHaveBeenCalled();
}

describe("Módulos activos por projecto", () => {
  it("bloqueia Timeline e Ficha em ACP, mas mantém LMAT1 disponível", async () => {
    expect(await caller().projects.list()).toEqual(projects);
    await expect(caller().projectPhases.list({ projectId: acp.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
    await expect(caller().submissions.createOrGet({ ...weeklyInput, projectId: acp.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
    expectNoSubmissionPersistence();
    await expect(caller().projectPhases.list({ projectId: lmat1.id })).resolves.toEqual([phase]);
    expect(db.getProjectPhases).toHaveBeenCalledOnce();
    expect(db.getProjectPhases).toHaveBeenCalledWith(lmat1.id);
  });

  it("recusa projeto inexistente antes de consultar fases ou criar fichas", async () => {
    await expect(caller().projectPhases.list({ projectId: 999999 }))
      .rejects.toMatchObject({ code: "NOT_FOUND", message: "Projecto não encontrado." });
    await expect(caller().submissions.createOrGet({ ...weeklyInput, projectId: 999999 }))
      .rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
    expectNoSubmissionPersistence();
  });

  it("recusa Timeline e Ficha fora do âmbito atribuído à EE", async () => {
    await expect(caller("ee").projectPhases.list({ projectId: lmat1.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
    await expect(caller("ee").submissions.createOrGet({ ...weeklyInput, projectId: lmat1.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
    expectNoSubmissionPersistence();
  });

  it("não herda para o PM a atribuição da empresa", async () => {
    vi.mocked(db.getProjectsForCompany).mockResolvedValue([companyAssignment]);
    await expect(caller("pm").projectPhases.list({ projectId: lmat1.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este projecto não está atribuído ao PM." });
    expect(db.getProjectsForCompany).not.toHaveBeenCalled();
    expect(db.getProjectPhases).not.toHaveBeenCalled();
  });

  it("recusa Timeline ao PM atribuído apenas a KPI", async () => {
    vi.mocked(db.getUserProjects).mockResolvedValue([pmAssignment('["kpi"]')]);
    await expect(caller("pm").projectPhases.list({ projectId: lmat1.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está autorizado para o PM no projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
  });

  it("permite Timeline ao PM explicitamente atribuído e autorizado", async () => {
    vi.mocked(db.getUserProjects).mockResolvedValue([pmAssignment('["timeline"]')]);
    await expect(caller("pm").projectPhases.list({ projectId: lmat1.id })).resolves.toEqual([phase]);
    expect(db.getProjectPhases).toHaveBeenCalledOnce();
    expect(db.getProjectPhases).toHaveBeenCalledWith(lmat1.id);
  });

  it("mantém o bloqueio ACP mesmo quando a ACL do PM autoriza Timeline", async () => {
    vi.mocked(db.getUserProjects).mockResolvedValue([{ ...pmAssignment('["timeline"]'), projectId: acp.id }]);
    await expect(caller("pm").projectPhases.list({ projectId: acp.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
  });

  it("não reabre Timeline quando a configuração do projeto contém a chave legada map", async () => {
    vi.mocked(db.getProjectById).mockResolvedValue({ ...acp, enabledModules: '["kpi","map"]' });
    await expect(caller().projectPhases.list({ projectId: acp.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está activo no projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
  });

  it("não eleva a ACL do PM quando contém uma chave desconhecida", async () => {
    vi.mocked(db.getUserProjects).mockResolvedValue([pmAssignment('["kpi","fixture-unknown"]')]);
    await expect(caller("pm").projectPhases.list({ projectId: lmat1.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Este módulo não está autorizado para o PM no projecto seleccionado." });
    expect(db.getProjectPhases).not.toHaveBeenCalled();
  });
});

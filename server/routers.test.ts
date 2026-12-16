import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { COOKIE_NAME } from "../shared/const";
import { MFA_PENDING_COOKIE } from "./_core/mfa";
import type { TrpcContext } from "./_core/context";
import type { Company, Measure, Project, ProjectUser, Section } from "../drizzle/schema";
import * as db from "./db";
import { sendInvitationEmail } from "./email";

// No real DB or email calls. Authorization, input schemas and projection stay real.
vi.mock("./db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./db")>()),
  incrementUserSessionVersion: vi.fn(),
  getProjectById: vi.fn(), getUserProjects: vi.fn(), getProjectsForCompany: vi.fn(),
  getProjectSections: vi.fn(), getProjectMeasures: vi.fn(), getMeasuresBySection: vi.fn(),
  getAllCompanies: vi.fn(), getPartnerCompanyProfiles: vi.fn(), getCompanyById: vi.fn(),
  updateCompany: vi.fn(), createCompany: vi.fn(), insertAuditLog: vi.fn(), getAllUsers: vi.fn(),
  getDraftCountForCompany: vi.fn(), getSubmissionForWeek: vi.fn(), createWeeklySubmission: vi.fn(),
  getPendingInvitationByEmail: vi.fn(), createInvitation: vi.fn(), getAllInvitations: vi.fn(), deleteInvitation: vi.fn(),
}));
vi.mock("./email", () => ({
  sendFichaSubmittedNotification: vi.fn().mockResolvedValue(true),
  sendFichaReviewedNotification: vi.fn().mockResolvedValue(true),
  sendInvitationEmail: vi.fn().mockResolvedValue(true),
}));

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;
type CookieCall = { name: string; options: Record<string, unknown> };
const fixtureDate = new Date("2026-01-01T00:00:00Z");
const project: Project = {
  id: 991101, code: "FIXTURE", name: "Projeto sintético", description: null,
  workflowDescription: null, enabledModules: '["timeline","ficha","kpi"]', active: 1,
  createdAt: fixtureDate, updatedAt: fixtureDate,
};
const company: Company = {
  id: 991201, name: "Entidade sintética", shortName: "FIXTURE", companyType: "ee",
  active: 1, logoUrl: null, createdAt: fixtureDate, updatedAt: fixtureDate,
};
// These are synthetic inventories, not assertions about records in a live DB.
const weeklySections: Section[] = Array.from({ length: 14 }, (_, index) => ({
  id: 992000 + index, projectId: project.id, catalogueScope: "weekly",
  name: `Secção sintética ${index + 1}`, orderIndex: index, phase: "fixture",
}));
const dcapeSections: Section[] = [{ ...weeklySections[0], id: 993001,
  catalogueScope: "dcape", name: "Secção regulatória sintética" }];
const weeklyMeasures: Measure[] = Array.from({ length: 156 }, (_, index) => ({
  id: 994000 + index, projectId: project.id, catalogueScope: "weekly", number: `FIX-${index + 1}`,
  description: `Medida sintética ${index + 1}`, responsible: "DO",
  sectionId: weeklySections[index % weeklySections.length].id, orderIndex: index,
}));
const dcapeMeasures: Measure[] = [{ ...weeklyMeasures[0], id: 995001,
  catalogueScope: "dcape", sectionId: dcapeSections[0].id, description: "Medida regulatória sintética" }];

function createContext(role: AuthenticatedUser["role"], companyId: number | null = company.id) {
  const clearedCookies: CookieCall[] = [];
  const user: AuthenticatedUser = {
    id: 996001, openId: `fixture-${role}`, email: `${role}@example.invalid`, name: "Utilizador sintético",
    loginMethod: "manus", role, companyId, fullName: null, jobTitle: null,
    passwordHash: null, mustChangePassword: 0, totpSecret: null, totpEnabled: 1,
    twoFactorGraceUntil: null, accountStatus: "active", sessionVersion: 0,
    passwordResetToken: null, passwordResetExpiry: null,
    createdAt: fixtureDate, updatedAt: fixtureDate, lastSignedIn: fixtureDate,
  };
  const ctx: TrpcContext = {
    user, req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: (name: string, options: Record<string, unknown>) => {
      clearedCookies.push({ name, options });
    } } as TrpcContext["res"],
  };
  return { ctx, clearedCookies };
}
function createAdminContext() { return createContext("admin", null); }
function createUserContext(companyId: number | null = company.id) { return createContext("user", companyId); }
function createUnauthContext(): { ctx: TrpcContext } {
  return { ctx: { user: null, req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"] } };
}
const weeklyInput = {
  projectId: project.id, weekNumber: 31, weekYear: 2026,
  weekStartDate: "2026-07-27", weekEndDate: "2026-08-02",
};
const invitationInput = { inviteeName: "Pessoa Convidada", email: "invite@example.invalid", companyId: company.id, role: "ee" as const };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getProjectById).mockImplementation(async id => id === project.id ? project : undefined);
  vi.mocked(db.getUserProjects).mockResolvedValue([]);
  vi.mocked(db.getProjectsForCompany).mockResolvedValue([]);
  vi.mocked(db.getProjectSections).mockImplementation(async (id, scope = "weekly") =>
    id === project.id ? (scope === "weekly" ? weeklySections : dcapeSections) : []);
  vi.mocked(db.getProjectMeasures).mockImplementation(async (id, scope = "weekly") =>
    id === project.id ? (scope === "weekly" ? weeklyMeasures : dcapeMeasures) : []);
  vi.mocked(db.getAllCompanies).mockResolvedValue([company, { ...company, id: 991202, shortName: "OTHER" }]);
  vi.mocked(db.getPartnerCompanyProfiles).mockResolvedValue([]);
  vi.mocked(db.getCompanyById).mockImplementation(async id => id === company.id ? company : undefined);
  vi.mocked(db.getPendingInvitationByEmail).mockResolvedValue(null);
  vi.mocked(db.createInvitation).mockResolvedValue([{ insertId: 997001, affectedRows: 1 } as any, []]);
  vi.mocked(db.insertAuditLog).mockResolvedValue(undefined);
  vi.mocked(sendInvitationEmail).mockResolvedValue(true);
});

describe("auth.logout", () => {
  it("clears the session cookie and reports success", async () => {
    const { ctx, clearedCookies } = createAdminContext();
    const result = await appRouter.createCaller(ctx).auth.logout();
    expect(result).toEqual({ success: true });
    expect(db.incrementUserSessionVersion).toHaveBeenCalledOnce();
    expect(db.incrementUserSessionVersion).toHaveBeenCalledWith(ctx.user!.id);
    expect(clearedCookies).toHaveLength(2);
    expect(clearedCookies.map(cookie => cookie.name)).toEqual([COOKIE_NAME, MFA_PENDING_COOKIE]);
    for (const cookie of clearedCookies) {
      expect(cookie.options).toMatchObject({ maxAge: -1, httpOnly: true, secure: true, path: "/" });
    }
  });
});

describe("auth.me", () => {
  it("returns null for unauthenticated user", async () => {
    expect(await appRouter.createCaller(createUnauthContext().ctx).auth.me()).toBeNull();
  });
  it("returns user data for authenticated user without internal credential fields", async () => {
    const { ctx } = createAdminContext();
    const result = await appRouter.createCaller(ctx).auth.me();
    expect(result).toMatchObject({ id: ctx.user!.id, role: "admin", email: "admin@example.invalid", totpEnabled: true });
    // auth.me preserves a legacy availability flag, never a password hash.
    expect(result?.passwordHash).toBe(false);
    for (const key of ["totpSecret", "passwordResetToken", "passwordResetExpiry", "lastTotpStep"]) {
      expect(result).not.toHaveProperty(key);
    }
  });
});

describe("sections.list", () => {
  it("returns sections for the requested authorized project", async () => {
    const result = await appRouter.createCaller(createAdminContext().ctx).sections.list({ projectId: project.id });
    expect(result).toEqual(weeklySections);
    expect(result).toHaveLength(14);
    expect(result.every(section => section.catalogueScope === "weekly" && section.projectId === project.id)).toBe(true);
    expect(db.getProjectSections).toHaveBeenCalledOnce();
    expect(db.getProjectSections).toHaveBeenCalledWith(project.id, "weekly");
  });
  it("keeps the explicit DCAPE inventory separate from weekly", async () => {
    const result = await appRouter.createCaller(createAdminContext().ctx).sections.list({ projectId: project.id, catalogueScope: "dcape" });
    expect(result).toEqual(dcapeSections);
    expect(result.some(section => weeklySections.some(weekly => weekly.id === section.id))).toBe(false);
    expect(db.getProjectSections).toHaveBeenCalledOnce();
    expect(db.getProjectSections).toHaveBeenCalledWith(project.id, "dcape");
  });
  it("rejects an unassigned project before reading its sections", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).sections.list({ projectId: project.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
    expect(db.getProjectSections).not.toHaveBeenCalled();
  });
  it("rejects a nonexistent project even for admin", async () => {
    await expect(appRouter.createCaller(createAdminContext().ctx).sections.list({ projectId: 999999 }))
      .rejects.toMatchObject({ code: "NOT_FOUND", message: "Projecto não encontrado." });
    expect(db.getProjectSections).not.toHaveBeenCalled();
  });
});

describe("measures.list", () => {
  it("returns measures for the requested authorized project", async () => {
    const result = await appRouter.createCaller(createAdminContext().ctx).measures.list({ projectId: project.id });
    expect(result).toEqual(weeklyMeasures);
    expect(result).toHaveLength(156);
    expect(result.every(measure => measure.catalogueScope === "weekly" && measure.projectId === project.id)).toBe(true);
    expect(db.getProjectMeasures).toHaveBeenCalledOnce();
    expect(db.getProjectMeasures).toHaveBeenCalledWith(project.id, "weekly");
  });
  it("keeps the explicit DCAPE inventory separate from weekly", async () => {
    const result = await appRouter.createCaller(createAdminContext().ctx).measures.list({ projectId: project.id, catalogueScope: "dcape" });
    expect(result).toEqual(dcapeMeasures);
    expect(result.some(measure => weeklyMeasures.some(weekly => weekly.id === measure.id))).toBe(false);
    expect(db.getProjectMeasures).toHaveBeenCalledOnce();
    expect(db.getProjectMeasures).toHaveBeenCalledWith(project.id, "dcape");
  });
  it("rejects an unassigned project before reading its measures", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).measures.list({ projectId: project.id }))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Sem acesso ao projecto seleccionado." });
    expect(db.getProjectMeasures).not.toHaveBeenCalled();
  });
  it("rejects a section from the wrong catalogue scope before reading its measures", async () => {
    await expect(appRouter.createCaller(createAdminContext().ctx).measures.bySection({
      projectId: project.id, sectionId: dcapeSections[0].id, catalogueScope: "weekly",
    })).rejects.toMatchObject({ code: "NOT_FOUND", message: "Secção não encontrada neste projeto." });
    expect(db.getMeasuresBySection).not.toHaveBeenCalled();
  });
});

describe("companies.list", () => {
  it("returns only the company visible to a regular authenticated user", async () => {
    const result = await appRouter.createCaller(createUserContext().ctx).companies.list();
    expect(result).toEqual([{ ...company, parentCompanyId: null, parentCompanyName: null, allowKpi: false, allowWaste: false }]);
  });
});

describe("companies.update — tipo de entidade", () => {
  it("rejeita em runtime a alteração de uma empresa PM para outro tipo", async () => {
    vi.mocked(db.getCompanyById).mockResolvedValue({ ...company, companyType: "pm" });
    await expect(appRouter.createCaller(createAdminContext().ctx).companies.update({ id: company.id, companyType: "ee" }))
      .rejects.toMatchObject({ code: "BAD_REQUEST", message: "O tipo de empresa não pode ser alterado. Crie a empresa com o tipo correcto." });
    expect(db.updateCompany).not.toHaveBeenCalled();
    expect(db.insertAuditLog).not.toHaveBeenCalled();
  });
});

describe("submissions - access control", () => {
  it("rejects submission creation for user without company", async () => {
    const { ctx } = createContext("ee", null);
    const assignment: ProjectUser = { id: 998001, userId: ctx.user!.id,
      projectId: project.id, accessModules: null, createdAt: fixtureDate };
    vi.mocked(db.getUserProjects).mockResolvedValue([assignment]);
    await expect(appRouter.createCaller(ctx).submissions.createOrGet(weeklyInput))
      .rejects.toMatchObject({ code: "BAD_REQUEST", message: "Utilizador não está associado a nenhuma empresa." });
    expect(db.getDraftCountForCompany).not.toHaveBeenCalled();
    expect(db.createWeeklySubmission).not.toHaveBeenCalled();
  });
  it("rejects a regular user without submission privileges even with a valid input", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).submissions.createOrGet(weeklyInput))
      .rejects.toMatchObject({ code: "FORBIDDEN", message: "Sem permissão para criar fichas." });
    expect(db.getProjectById).not.toHaveBeenCalled();
    expect(db.createWeeklySubmission).not.toHaveBeenCalled();
  });
});

describe("admin procedures - access control", () => {
  it("rejects non-admin from creating companies", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).companies.create({
      name: "Empresa sintética", shortName: "FIX", projectIds: [project.id],
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.createCompany).not.toHaveBeenCalled();
    expect(db.insertAuditLog).not.toHaveBeenCalled();
  });
  it("rejects non-admin from listing users", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).users.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getAllUsers).not.toHaveBeenCalled();
  });
  it("rejects unauthenticated from accessing sections", async () => {
    await expect(appRouter.createCaller(createUnauthContext().ctx).sections.list({ projectId: project.id }))
      .rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(db.getProjectById).not.toHaveBeenCalled();
    expect(db.getProjectSections).not.toHaveBeenCalled();
  });
});

describe("invitations - access control", () => {
  it("rejects non-admin from creating invitations", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).invitations.create(invitationInput))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.createInvitation).not.toHaveBeenCalled();
    expect(sendInvitationEmail).not.toHaveBeenCalled();
  });
  it("rejects non-admin from listing invitations", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).invitations.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getAllInvitations).not.toHaveBeenCalled();
  });
  it("rejects non-admin from deleting invitations", async () => {
    await expect(appRouter.createCaller(createUserContext().ctx).invitations.delete({ id: 997001 }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.deleteInvitation).not.toHaveBeenCalled();
    expect(db.insertAuditLog).not.toHaveBeenCalled();
  });
  it("allows admin to create invitation and normalizes email through mocked persistence only", async () => {
    const { ctx } = createAdminContext();
    const result = await appRouter.createCaller(ctx).invitations.create({ ...invitationInput, email: "Invite@Example.INVALID" });
    expect(result).toEqual({ success: true, emailSent: true });
    expect(db.getPendingInvitationByEmail).toHaveBeenCalledOnce();
    expect(db.getPendingInvitationByEmail).toHaveBeenCalledWith(invitationInput.email);
    expect(db.createInvitation).toHaveBeenCalledOnce();
    expect(db.createInvitation).toHaveBeenCalledWith({ ...invitationInput, invitedBy: ctx.user!.id });
    expect(db.insertAuditLog).toHaveBeenCalledOnce();
    expect(sendInvitationEmail).toHaveBeenCalledOnce();
    expect(sendInvitationEmail).toHaveBeenCalledWith(invitationInput.email, invitationInput.inviteeName,
      company.shortName, "Entidade Executante", ctx.user!.name);
  });
  it("rejects an invalid email instead of passing input-validation errors as authorized creation", async () => {
    await expect(appRouter.createCaller(createAdminContext().ctx).invitations.create({ ...invitationInput, email: "not-an-email" }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.createInvitation).not.toHaveBeenCalled();
    expect(sendInvitationEmail).not.toHaveBeenCalled();
  });
  it("rejects an invitation without the invitee name", async () => {
    await expect(appRouter.createCaller(createAdminContext().ctx).invitations.create({ ...invitationInput, inviteeName: " " }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.createInvitation).not.toHaveBeenCalled();
    expect(sendInvitationEmail).not.toHaveBeenCalled();
  });
});

import { describe, it, expect } from "vitest";
import fs from "fs";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

const routerCode = fs.readFileSync(`${process.cwd()}/server/routers.ts`, "utf-8");
const layoutCode = fs.readFileSync(`${process.cwd()}/client/src/components/AppLayout.tsx`, "utf-8");
const weeklyFormCode = fs.readFileSync(`${process.cwd()}/client/src/pages/WeeklyForm.tsx`, "utf-8");
const reviewCode = fs.readFileSync(`${process.cwd()}/client/src/pages/ReviewPage.tsx`, "utf-8");
const historyCode = fs.readFileSync(`${process.cwd()}/client/src/pages/SubmissionHistory.tsx`, "utf-8");
const rdcdCode = fs.readFileSync(`${process.cwd()}/client/src/pages/RDCD.tsx`, "utf-8");
const dashboardCode = fs.readFileSync(`${process.cwd()}/client/src/pages/Dashboard.tsx`, "utf-8");
const projectContextCode = fs.readFileSync(`${process.cwd()}/client/src/contexts/ProjectContext.tsx`, "utf-8");
const projectInput = { isAllProjects: false, isOperationOnly: false, enabledModules: null };
const universalPaths = ["/standards-training", "/pedidos-acesso"];

describe("Roles Drill Tests", () => {

  describe("Role Definitions", () => {
    it("should include the EEP role in the permission model", () => {
      expect(routerCode).toContain('"user"');
      expect(routerCode).toContain('"admin"');
      expect(routerCode).toContain('"ee"');
      expect(routerCode).toContain('"raa"');
      expect(routerCode).toContain('"rap"');
      expect(routerCode).toContain('"dono_obra"');
      expect(routerCode).toContain('"observador"');
      expect(routerCode).toContain('"pm"');
      expect(routerCode).toContain('"ee_partner"');
    });
  });

  describe("Sidebar Visibility", () => {
    it("should restrict EE to the modules visible in its menu", () => {
      expect(getVisibleNavigationPaths({ role: "ee", ...projectInput })).toEqual([
        "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/dashboard-parceiros", "/pedidos-eep", ...universalPaths,
      ]);
      expect(getVisibleNavigationPaths({ role: "ee", ...projectInput })).toContain("/leed");
    });

    it("should keep Planos out of individual RAA project navigation", () => {
      expect(getVisibleNavigationPaths({ role: "raa", ...projectInput })).toEqual([
        "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/standards", "/relatorio-mensal", ...universalPaths,
      ]);
      expect(getVisibleNavigationPaths({ role: "raa", ...projectInput })).not.toContain("/planos");
      expect(getVisibleNavigationPaths({ role: "raa", ...projectInput })).toContain("/leed");
    });

    it("should restrict RAP project modules to Ficha and KPI, without Resíduos", () => {
      expect(getVisibleNavigationPaths({ role: "rap", ...projectInput })).toEqual([
        "/welcome", "/ficha", "/kpi", ...universalPaths,
      ]);
      expect(getVisibleNavigationPaths({ role: "rap", ...projectInput })).not.toContain("/residuos");
    });

    it("should give Observador read-only project modules plus universal services", () => {
      expect(getVisibleNavigationPaths({ role: "observador", ...projectInput })).toEqual([
        "/welcome", "/dashboard", "/ficha", ...universalPaths,
      ]);
    });

    it("should give Admin individual-project access without the universal Planos", () => {
      expect(getVisibleNavigationPaths({ role: "admin", ...projectInput })).toEqual([
        "/welcome", "/dashboard", "/calendario", "/timeline", "/ficha", "/residuos", "/kpi", "/previsoes-kpi", "/documentacao", "/leed", "/standards", "/relatorio-mensal", "/painel-controle", ...universalPaths,
      ]);
      expect(getVisibleNavigationPaths({ role: "admin", ...projectInput })).not.toContain("/planos");
    });

    it("should give PM operational modules only inside assigned projects", () => {
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput })).toContain("/dashboard");
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput })).toContain("/calendario");
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput })).toContain("/timeline");
      expect(projectContextCode).not.toMatch(/canSeeAllProjects[^;]*pm/);
    });
  });

  describe("All Projects Visibility", () => {
    it("should only allow Admin and DO to see Todos os Projetos", () => {
      expect(getVisibleNavigationPaths({ role: "admin", ...projectInput, isAllProjects: true })).toContain("/rdcd");
      expect(getVisibleNavigationPaths({ role: "dono_obra", ...projectInput, isAllProjects: true })).toContain("/rdcd");
      expect(getVisibleNavigationPaths({ role: "admin", ...projectInput, isAllProjects: true })).toContain("/planos");
      expect(getVisibleNavigationPaths({ role: "dono_obra", ...projectInput, isAllProjects: true })).toContain("/planos");
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput, isAllProjects: true })).toEqual(universalPaths);
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput, isAllProjects: true })).not.toContain("/rdcd");
      expect(getVisibleNavigationPaths({ role: "pm", ...projectInput, isAllProjects: true })).not.toContain("/planos");
      expect(projectContextCode).toContain('sessionReady && (user.role === "admin" || user.role === "dono_obra")');
      expect(projectContextCode).not.toMatch(/canSeeAllProjects[^;]*pm/);
    });

    it("should block EE, RAP, RAA from seeing all-projects view", () => {
      for (const role of ["ee", "rap", "raa"]) {
        expect(getVisibleNavigationPaths({ role, ...projectInput, isAllProjects: true })).toEqual(universalPaths);
        expect(getVisibleNavigationPaths({ role, ...projectInput, isAllProjects: true })).not.toContain("/rdcd");
        expect(getVisibleNavigationPaths({ role, ...projectInput, isAllProjects: true })).not.toContain("/planos");
      }
    });

    it("should expose Pedidos EEP and Dashboard Parceiros only to EE", () => {
      expect(getVisibleNavigationPaths({ role: "ee", ...projectInput })).toEqual(expect.arrayContaining(["/pedidos-eep", "/dashboard-parceiros"]));
      expect(getVisibleNavigationPaths({ role: "raa", ...projectInput })).not.toEqual(expect.arrayContaining(["/pedidos-eep", "/dashboard-parceiros"]));
    });
  });

  describe("SIN01/NEST Restriction", () => {
    it("should define OPERATION_ONLY_PROJECT_CODES with SIN01", () => {
      expect(layoutCode).toContain('OPERATION_ONLY_PROJECT_CODES = ["SIN01"]');
    });
  });

  describe("Ficha Semanal Permissions", () => {
    it("should make Observador read-only", () => {
      expect(weeklyFormCode).toContain('role === "observador"');
    });

    it("should allow Admin and DO to submit any ficha", () => {
      expect(weeklyFormCode).toContain('role === "admin"');
      expect(weeklyFormCode).toContain('role === "dono_obra"');
    });

    it("separa o preenchimento semanal das obrigações DCAPE no servidor", () => {
      expect(routerCode).toContain('getMeasureById(measureId, submission.projectId, "weekly")');
      expect(routerCode).toContain("assertWeeklyMeasureWriteAccess");
      expect(routerCode).toContain('eq(schema.measures.catalogueScope, "weekly")');
      expect(routerCode).not.toContain("Auto-fill NA for measures not relevant");
      expect(routerCode).not.toContain("Aprovado via ficha #");
    });

    it("usa apresentação própria da ficha nas superfícies semanais e no RDCD", () => {
      for (const page of [weeklyFormCode, reviewCode, historyCode, rdcdCode]) {
        expect(page).toContain("localizeWeeklyControlDescription");
      }
      expect(weeklyFormCode).toContain("localizeWeeklyControlSectionName");
      expect(reviewCode).toContain("localizeWeeklyControlSectionName");
      expect(historyCode).toContain("localizeWeeklyControlSectionName");
    });
  });

  describe("Review Permissions", () => {
    it("should allow RAA, Admin, DO to review", () => {
      expect(reviewCode).toContain('role === "raa"');
      expect(reviewCode).toContain('role === "admin"');
      expect(reviewCode).toContain('role === "dono_obra"');
    });

    it("should allow Observador to see reviews but not act", () => {
      expect(reviewCode).toContain('role === "observador"');
    });

    it("should prevent self-approval in backend", () => {
      expect(routerCode).toContain("createdBy === ctx.user.id || sub.submittedBy === ctx.user.id");
      expect(routerCode).toContain("Não pode aprovar uma ficha que criou ou submeteu");
    });
  });

  describe("Admin-Only Operations", () => {
    it("should restrict user deletion to admin", () => {
      expect(routerCode).toContain('targetUser.role === "admin"');
      expect(routerCode).toContain("Nao e possivel eliminar um administrador");
    });

    it("should restrict company deletion to admin", () => {
      expect(routerCode).toContain("adminProcedure");
    });

    it("should restrict KPI settings to admin", () => {
      expect(fs.readFileSync(`${process.cwd()}/client/src/pages/KPI.tsx`, "utf-8")).toContain('role === "admin"');
    });

    it("should restrict Administração page and management mutations to Admin", () => {
      expect(layoutCode).toContain("canAdmin");
      expect(layoutCode).not.toContain("canAdminOrDO");
      expect(routerCode).toContain("function assertAdminOnly");
      expect(routerCode).toContain('"company_updated"');
      expect(routerCode).toContain('"user_role_updated"');
      expect(routerCode).toContain('"invitation_created"');
    });

    it("cria novos projetos com cópias independentes dos dois catálogos", () => {
      expect(routerCode).toContain('project.code === "SIN02"');
      expect(routerCode).toContain("cloneProjectEnvironmentalCatalogues");
      expect(routerCode).toContain('weekly: !isOperationProject && resolvedModules.includes("ficha")');
      expect(routerCode).toContain('dcape: !isOperationProject && resolvedModules.includes("timeline")');
    });
  });

  describe("Data Isolation", () => {
    it("should filter submissions by company for EE/RAP", () => {
      expect(routerCode).toMatch(/companyId|company_id/);
    });

    it("should have project scoping in queries", () => {
      expect(routerCode).toMatch(/projectId|project_id/);
    });
  });
});

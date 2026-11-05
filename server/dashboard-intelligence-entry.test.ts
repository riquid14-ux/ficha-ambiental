import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";
const page = readFileSync(new URL("../client/src/pages/Dashboard.tsx", import.meta.url), "utf8");
const legacy = readFileSync(new URL("../client/src/pages/DashboardLegacy.tsx", import.meta.url), "utf8");

describe("dashboard intelligence entry", () => {
  it("queries a stable project/year/month scope and never stores private analytics in browser storage", () => {
    expect(page).toContain("trpc.dashboardIntelligence.workspace.useQuery");
    expect(page).toContain("projectId: projectId ?? null");
    expect(page).toContain("[projectId, year, month, cursor]");
    expect(page).not.toMatch(/localStorage|Math\.random|\bfetch\(/);
  });
  it("does not enable the new query for a profile without Dashboard or while the project is unknown", () => {
    expect(page).toContain('const allowed = paths.includes("/dashboard")');
    expect(page).toContain("!projectsLoading");
    expect(page).toContain("(isAllProjects || !!activeProject)");
    for (const role of ["ee", "ee_partner", "raa", "rap", "user"]) {
      expect(getVisibleNavigationPaths({ role, isAllProjects: false, isOperationOnly: false })).not.toContain("/dashboard");
    }
  });
  it("checks destination permissions before changing the project or opening a module", () => {
    const guard = page.indexOf("if (!destinationPaths.includes(root)) return;");
    expect(guard).toBeGreaterThan(0);
    expect(page.indexOf("setActiveProjectId(id)", guard)).toBeGreaterThan(guard);
    expect(page).toContain("pmAccessModules: project.pmAccessModules");
    expect(getVisibleNavigationPaths({ role: "pm", isAllProjects: false, isOperationOnly: false, pmAccessModules: '["dashboard"]' })).not.toContain("/kpi");
  });
  it("keeps the institutional photograph and does not touch NEST infrastructure geometry", () => {
    expect(page).toContain('useBrandImage("dashboard")');
    expect(page).toContain("image={image.url}");
    expect(page).toContain("imagePosition={image.position}");
    expect(page).not.toMatch(/InfrastructureDashboard|aspectRatio|polygon/);
  });
  it("loads the old analysis only on demand, keeps exports, and prevents a nested sidebar", () => {
    expect(page).toContain('lazy(() => import("./DashboardLegacy"))');
    expect(page).toContain("{details && (");
    expect(page).toContain("<DetailedAnalysis embedded initialYear={year}");
    expect(legacy).toContain("const Frame = embedded ? Fragment : AppLayout");
    expect(legacy).toContain("handlePortfolioStatusReport");
    expect(legacy).toContain("handleTransitionReport");
  });
  it("resets the previous project/page analysis on scope changes and keeps refresh reversible", () => {
    expect(page).toContain("setCursor(undefined)");
    expect(page).toContain("setDetails(false)");
    expect(page).toContain("[projectId, year, month]");
    expect(page).toContain("workspace.refetch()");
    expect(page).not.toMatch(/\.useMutation\(|\.mutateAsync\(/);
  });
});

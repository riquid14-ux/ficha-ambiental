import { describe, expect, it } from "vitest";
import { AMAZON_BUILDING_REFERENCE as reference } from "../shared/building-material-reference";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

describe("building reference boundaries", () => {
  it("identifies Amazon, dated sources and no Orange substitution", () => {
    expect(reference.publisher).toBe("Amazon Sustainability Exchange");
    expect(reference.published).toBe("2025-09");
    expect(reference.checkedAt).toBe("2026-11-04");
    expect(reference.boundary.pt).toContain("não requisitos da Orange");
    expect(new Set(reference.checks.map(check => check.id)).size).toBe(
      reference.checks.length
    );
  });
  it("keeps regional and scope limits alongside the evidence requests", () => {
    for (const check of reference.checks) {
      expect(new URL(check.sourceUrl).hostname).toBe(
        "sustainabilityexchange.amazon.com"
      );
      expect(check.evidence.length).toBeGreaterThan(0);
      expect(check.boundary.pt.length).toBeGreaterThan(30);
      expect(check.boundary.en.length).toBeGreaterThan(30);
    }
    expect(
      reference.checks.find(c => c.id === "steel-near-zero")?.boundary.en
    ).toContain("Scope 1+2+3");
    expect(
      reference.checks.find(c => c.id === "concrete-baseline")?.boundary.en
    ).toContain("no universal");
  });
});

describe("published training separate from confidential ISO", () => {
  it.each(["ee", "ee_partner", "user", "rap", "observador"])(
    "allows %s training, never corporate ISO",
    role => {
      const paths = getVisibleNavigationPaths({
        role,
        isAllProjects: false,
        isOperationOnly: false,
      });
      expect(paths).toContain("/standards-training");
      expect(paths).not.toContain("/standards");
    }
  );
  it("allows restricted PM induction without enabling documentary modules", () => {
    const paths = getVisibleNavigationPaths({
      role: "pm",
      isAllProjects: false,
      isOperationOnly: false,
      pmAccessModules: '["dashboard"]',
    });
    expect(paths).toContain("/standards-training");
    expect(paths).not.toContain("/standards");
    expect(paths).not.toContain("/documentacao");
  });
  it("does not add training to an unknown identity role", () => {
    expect(
      getVisibleNavigationPaths({
        role: "unknown",
        isAllProjects: true,
        isOperationOnly: false,
      })
    ).not.toContain("/standards-training");
  });
});

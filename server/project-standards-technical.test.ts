import { describe, expect, it } from "vitest";
import {
  TECHNICAL_MATRIX_ELEMENTS,
  TECHNICAL_MATRIX_ROWS,
  technicalMatrixChecks,
} from "../shared/project-standards-technical";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  MATRIX_AREAS,
} from "../shared/project-standards-matrix";
import { matrixGuidance } from "../shared/project-standards-guidance";
const standards = {
  id: "standards",
  kind: "standard" as const,
  label: "Standards técnicos",
};
const directives = {
  id: "directives",
  kind: "directive" as const,
  label: "Diretivas",
};
describe("source-backed technical matrix catalogue", () => {
  it.each([
    "concrete",
    "rebar",
    "structural-steel",
    "facade-panels",
    "interior-lighting",
    "bms",
    "handwash-faucet",
  ])("maps specific technical checks and documents for %s", id => {
    const checks = technicalMatrixChecks(id, standards, "pt");
    expect(checks.length).toBeGreaterThan(0);
    expect(
      checks.every(
        check =>
          check.reference && check.documents.length && check.sources.length
      )
    ).toBe(true);
    expect(checks.every(check => check.title && check.detail)).toBe(true);
  });
  it("retains bilingual text and accessible source URLs for every technical check", () => {
    expect(TECHNICAL_MATRIX_ELEMENTS.length).toBeGreaterThan(15);
    for (const element of TECHNICAL_MATRIX_ELEMENTS) {
      expect(Object.keys(MATRIX_AREAS)).toContain(element.area);
      expect(element.label.pt).toBeTruthy();
      expect(element.label.en).toBeTruthy();
      expect(new Set(element.checks.map(check => check.id)).size).toBe(
        element.checks.length
      );
      for (const check of element.checks) {
        expect(["standard", "directive"]).toContain(check.kind);
        expect(
          check.title.pt && check.title.en && check.detail.pt && check.detail.en
        ).toBeTruthy();
        for (const source of check.sources) {
          const url = new URL(source.url);
          expect(url.protocol).toBe("https:");
          expect(url.username || url.password).toBe("");
        }
      }
    }
  });
  it("does not apply a technical standard checklist to a client or unrelated standard", () => {
    expect(
      technicalMatrixChecks(
        "concrete",
        { id: "nscale", kind: "client", label: "NSCALE" },
        "pt"
      )
    ).toEqual([]);
    expect(
      technicalMatrixChecks(
        "concrete",
        { id: "other", kind: "standard", label: "Unmapped reference XYZ" },
        "pt"
      )
    ).toEqual([]);
    expect(
      technicalMatrixChecks("concrete", directives, "pt").every(check =>
        check.id.startsWith("technical:")
      )
    ).toBe(true);
  });
  it("adds structural and other new technical elements without unsafe product template ids", () => {
    expect(TECHNICAL_MATRIX_ROWS.length).toBeGreaterThan(0);
    const defaults = defaultMatrixConfig("SIN02");
    for (const row of TECHNICAL_MATRIX_ROWS) {
      expect(row.id).toMatch(/^tech-/);
      expect(defaults.rows.some(candidate => candidate.id === row.id)).toBe(
        true
      );
    }
  });
  it("technical guidance gives different structural and BMS actions and no automatic review", () => {
    const config = defaultMatrixConfig("SIN02");
    const concrete = matrixGuidance(
      config.rows.find(row => row.id === "concrete")!,
      standards,
      emptyMatrixCell(),
      "SIN02",
      null,
      "pt"
    );
    const bms = matrixGuidance(
      config.rows.find(row => row.id === "bms")!,
      standards,
      emptyMatrixCell(),
      "SIN02",
      null,
      "pt"
    );
    expect(concrete.checks[0].detail).not.toBe(bms.checks[0].detail);
    expect(concrete.scope).toContain("não é uma especificação aprovada");
    expect(concrete).not.toHaveProperty("humanReviewed");
  });
  it("NSCALE requires its original specification and never inherits Orange numeric limits", () => {
    const row = defaultMatrixConfig("SIN02").rows.find(
      row => row.id === "concrete"
    )!;
    const result = matrixGuidance(
      row,
      { id: "nscale", kind: "client", label: "NSCALE" },
      emptyMatrixCell(),
      "SIN02",
      null,
      "pt"
    );
    expect(result.checks).toEqual([]);
    expect(result.scope).toContain("Não são reutilizados requisitos Orange");
    expect(
      result.documents.some(document =>
        document.includes("Caderno de requisitos NSCALE")
      )
    ).toBe(true);
  });
});

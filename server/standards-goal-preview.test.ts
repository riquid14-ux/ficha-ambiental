import { describe, expect, it } from "vitest";
import { compactMatrixGoal } from "../client/src/components/standards/compact-matrix-goal";

describe("Standards final objective preview", () => {
  it("shows the first concrete requirement instead of only saying that no threshold exists", () => {
    const summary = {
      numericConstraints: { requirements: [], pending: [] },
      goals: [{ text: "Instalar sensores de presença e documentar testes de funcionamento", columns: ["ISO 50001"] }],
      unresolved: [],
    } as any;
    expect(compactMatrixGoal(summary, "pt")).toContain("Cumprir: Instalar sensores de presença");
  });
  it("preserves a genuine manual English requirement", () => {
    const summary = { numericConstraints: { requirements: [], pending: [] }, goals: [{ text: "Install occupancy sensors and record functional test evidence", columns: ["ISO 50001"] }], unresolved: [], references: [] } as any;
    expect(compactMatrixGoal(summary, "en")).toContain("Meet: Install occupancy sensors");
  });
});

import { describe, expect, it } from "vitest";
import {
  emptyMatrixCell,
  type MatrixColumn,
  type MatrixRow,
} from "../shared/project-standards-matrix";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
import {
  elementRequirementSheet,
  sheetPreparationDocuments,
} from "../shared/project-standards-sheet";
import { matrixGuidanceDraft } from "../shared/project-standards-guidance";
import type { MatrixNumericRequirement } from "../shared/project-standards-constraints";

const row: MatrixRow = {
  id: "test-led",
  area: "eletrico",
  label: "LED",
  templateId: "interior-lighting",
};
const columns: MatrixColumn[] = [
  { id: "spec", label: "Especificação", kind: "standard" },
];
const limit = (
  id: string,
  value: number,
  overrides: Partial<MatrixNumericRequirement> = {}
): MatrixNumericRequirement => ({
  id,
  value,
  metric: "power",
  label: "Potência",
  operator: "max",
  unit: "W",
  scope: "Sistema completo",
  basis: "Ensaio com driver",
  reference: "Especificação R2",
  sourceUrl: "https://example.org/spec",
  confirmed: true,
  ...overrides,
});
const compile = (cell = emptyMatrixCell(), selectedColumns = columns) =>
  compileMatrixRowNeeds({
    row,
    columns: selectedColumns,
    cells: { "test-led:spec": cell },
    projectCode: "SIN02",
    leed: null,
    language: "pt",
  });

describe("presentation-only element requirements sheet", () => {
  it("retains the engine's exact bounds by identity, with conflicts and incomparable scopes separate", () => {
    const summary = compile({
      ...emptyMatrixCell(),
      numericRequirements: [
        limit("max-100", 100),
        limit("max-42", 42),
        limit("min-80", 80, { operator: "min", scope: "Só módulo" }),
        limit("max-60", 60, { scope: "Só módulo" }),
      ],
    });
    const before = JSON.stringify(summary);
    const sheet = elementRequirementSheet(summary);
    const numeric = sheet.filter(item => item.kind === "numeric");
    expect(numeric).toHaveLength(2);
    expect(numeric[0].requirement).toBe(
      summary.numericConstraints.requirements[0]
    );
    expect(numeric[0].requirement.max).toBe(42);
    expect(numeric[1].requirement.status).toBe("conflict");
    expect(numeric[1].requirement.max).toBeNull();
    expect(numeric[1].requirement.min).toBeNull();
    expect(numeric[0].requirement.incompatibleWith).toHaveLength(1);
    expect(JSON.stringify(summary)).toBe(before);
  });
  it("retains real zero and unconfirmed/invalid sources separately, never parsing numeric prose", () => {
    const summary = compile({
      ...emptyMatrixCell(),
      requirement: "Potência ≤ 15 W, só após revisão do driver.",
      numericRequirements: [
        limit("zero", 0),
        limit("unconfirmed", 10, { confirmed: false }),
        limit("invalid", 5, { sourceUrl: "javascript:alert(1)" }),
      ],
    });
    const sheet = elementRequirementSheet(summary);
    expect(
      sheet
        .filter(item => item.kind === "numeric")
        .map(item => item.requirement.max)
    ).toEqual([0]);
    expect(sheet.filter(item => item.kind === "pending")).toHaveLength(2);
    expect(sheet.find(item => item.kind === "recorded")).toMatchObject({
      text: "Potência ≤ 15 W, só após revisão do driver.",
    });
  });
  it("does not promote generated text and keeps ISO-only guidance out of product rows", () => {
    const iso: MatrixColumn = {
      id: "iso-50001",
      kind: "iso",
      label: "ISO 50001",
      standardId: "iso-50001",
    };
    const summary = compile(emptyMatrixCell(), [iso]);
    summary.references[0].cell.requirement = matrixGuidanceDraft(
      summary.references[0].guidance
    ).requirement;
    const sheet = elementRequirementSheet(summary);
    expect(sheet).toEqual([
      { kind: "undefined", key: "undefined:element", references: [] },
    ]);
    expect(summary.references[0].guidance.checks.length).toBeGreaterThan(0);
  });
  it("keeps explicitly saved ISO process requirements visible and exact, without reclassifying them as numeric", () => {
    const summary = compile();
    summary.references[0].column = {
      id: "iso-50001",
      kind: "iso",
      label: "ISO 50001",
      standardId: "iso-50001",
    };
    summary.references[0].cell.requirement =
      "Guardar registos da revisão energética.\nNão é aprovação da luminária.";
    const sheet = elementRequirementSheet(summary);
    expect(sheet).toHaveLength(1);
    expect(sheet[0]).toMatchObject({
      kind: "recorded",
      text: "Guardar registos da revisão energética.\nNão é aprovação da luminária.",
    });
    expect(sheet[0].references[0].column.kind).toBe("iso");
  });
  it("does not reintroduce a justified N/A source or its old limit and retains exclusions for detail", () => {
    const summary = compile({
      ...emptyMatrixCell(),
      status: "not_applicable",
      gap: "Fora do âmbito deste projeto.",
      numericRequirements: [limit("old", 42)],
    });
    expect(elementRequirementSheet(summary)).toEqual([
      { kind: "undefined", key: "undefined:element", references: [] },
    ]);
    expect(summary.excluded[0].reason).toBe("Fora do âmbito deste projeto.");
  });
  it("deduplicates only identical reference documents and preserves variants and caveats", () => {
    const summary = compile();
    const ref = summary.references[0];
    ref.guidance.documents = [
      "Ensaio do sistema completo",
      "Declaração R1 (se aplicável)",
    ];
    const other = {
      ...ref,
      guidance: {
        ...ref.guidance,
        documents: [
          "Ensaio do sistema completo",
          "Declaração R2 (não usar R1)",
        ],
      },
    };
    const before = JSON.stringify([ref, other]);
    expect(sheetPreparationDocuments([ref, other])).toEqual([
      "Ensaio do sistema completo",
      "Declaração R1 (se aplicável)",
      "Declaração R2 (não usar R1)",
    ]);
    expect(JSON.stringify([ref, other])).toBe(before);
  });
});

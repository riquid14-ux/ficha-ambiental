import { describe, expect, it, vi } from "vitest";
// Catalogue work is independent; thresholds in this file are synthetic mock data only.
vi.mock("../shared/project-standards-technical", () => ({
  TECHNICAL_MATRIX_ROWS: [],
  technicalMatrixRowLabel: () => undefined,
  technicalMatrixChecks: () => [],
}));
import {
  consolidateNumericRequirements,
  matrixNumericConstraintLabel,
  matrixNumericRequirementSchema,
  type MatrixNumericRequirement,
  type MatrixNumericRequirementEntry,
} from "../shared/project-standards-constraints";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixCellSchema,
  matrixLeedColumnKey,
} from "../shared/project-standards-matrix";
import {
  compileMatrixRowNeeds,
  matrixRowNeedsText,
} from "../shared/project-standards-summary";

function source(
  overrides: Partial<MatrixNumericRequirementEntry> = {}
): MatrixNumericRequirementEntry {
  return {
    id: "synthetic-source",
    metric: "mock-content",
    label: "Indicador sintético",
    operator: "min",
    value: 20,
    unit: "%",
    scope: "mock product",
    basis: "mock mass of product",
    reference: "Synthetic mock document R1 §1 (not a real standard)",
    sourceUrl: "https://example.org/mock-source-a",
    confirmed: true,
    column: "Mock A",
    ...overrides,
  };
}
const requirement = (entry = source()): MatrixNumericRequirement => {
  const { column: _column, ...value } = entry;
  return value;
};
function compile(
  numericRequirements: MatrixNumericRequirement[],
  second?: MatrixNumericRequirement[]
) {
  const row = defaultMatrixConfig().rows.find(row => row.id === "bms")!;
  return compileMatrixRowNeeds({
    row,
    columns: [
      { id: "standards", label: "Mock A", kind: "standard" },
      { id: "directives", label: "Mock B", kind: "directive" },
    ],
    cells: {
      "bms:standards": { ...emptyMatrixCell(), numericRequirements },
      "bms:directives": {
        ...emptyMatrixCell(),
        ...(second ? { numericRequirements: second } : {}),
      },
    },
    projectCode: "SIN01",
    leed: null,
    language: "pt",
  });
}

describe("numeric requirements strict backwards-compatible contract", () => {
  it("leaves numericRequirements absent from emptyMatrixCell and old JSON", () => {
    expect(matrixCellSchema.parse(emptyMatrixCell())).toEqual(
      emptyMatrixCell()
    );
    expect(emptyMatrixCell()).not.toHaveProperty("numericRequirements");
    expect(
      matrixCellSchema.parse({ ...emptyMatrixCell(), numericRequirements: [] })
        .numericRequirements
    ).toEqual([]);
  });
  it("accepts at most 30 structured requirements", () => {
    expect(
      matrixCellSchema.safeParse({
        ...emptyMatrixCell(),
        numericRequirements: Array.from({ length: 30 }, () => requirement()),
      }).success
    ).toBe(true);
    expect(
      matrixCellSchema.safeParse({
        ...emptyMatrixCell(),
        numericRequirements: Array.from({ length: 31 }, () => requirement()),
      }).success
    ).toBe(false);
  });
  it.each(["id", "metric", "label", "unit", "scope", "basis", "reference"])(
    "bounds and requires %s",
    field => {
      expect(
        matrixNumericRequirementSchema.safeParse({
          ...requirement(),
          [field]: "  ",
        }).success
      ).toBe(false);
      expect(
        matrixNumericRequirementSchema.safeParse({
          ...requirement(),
          [field]: "x".repeat(2100),
        }).success
      ).toBe(false);
    }
  );
  it.each([NaN, Infinity, -Infinity])("rejects nonfinite value %s", value => {
    expect(
      matrixNumericRequirementSchema.safeParse({ ...requirement(), value })
        .success
    ).toBe(false);
  });
  it.each([
    "http://example.org/mock",
    "https://user:pass@example.org/mock",
    "https://user@example.org/mock",
    "javascript:alert(1)",
    "/relative",
    "bad-url",
  ])("rejects unsafe or invalid source %s", sourceUrl => {
    expect(
      matrixNumericRequirementSchema.safeParse({ ...requirement(), sourceUrl })
        .success
    ).toBe(false);
  });
  it("rejects extra fields, invalid operators and a nonboolean confirmed flag", () => {
    expect(
      matrixNumericRequirementSchema.safeParse({
        ...requirement(),
        humanReviewed: true,
      }).success
    ).toBe(false);
    expect(
      matrixNumericRequirementSchema.safeParse({
        ...requirement(),
        operator: ">=",
      }).success
    ).toBe(false);
    expect(
      matrixNumericRequirementSchema.safeParse({
        ...requirement(),
        confirmed: "yes",
      }).success
    ).toBe(false);
  });
});

describe("synthetic numeric constraint consolidation", () => {
  it("consolidates synthetic minimum 20 vs 30 into minimum 30 with both source records", () => {
    const entries = [
      source(),
      source({
        id: "synthetic-b",
        value: 30,
        column: "Mock B",
        sourceUrl: "https://example.org/mock-source-b",
      }),
    ];
    const before = JSON.stringify(entries);
    const result = consolidateNumericRequirements(entries);
    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0]).toMatchObject({
      status: "consolidated",
      min: 30,
      max: null,
      exact: null,
    });
    expect(result.requirements[0].sources.map(s => [s.value, s.role])).toEqual([
      [20, "superseded"],
      [30, "binding"],
    ]);
    expect(
      matrixNumericConstraintLabel(result.requirements[0], "pt")
    ).toContain("mínimo 30 %");
    expect(
      matrixNumericConstraintLabel(result.requirements[0], "pt")
    ).not.toContain("20");
    expect(JSON.stringify(entries)).toBe(before);
  });
  it("uses the minimum maximum (synthetic max 5 vs 3)", () => {
    const result = consolidateNumericRequirements([
      source({ operator: "max", value: 5 }),
      source({ operator: "max", value: 3 }),
    ]);
    expect(result.requirements[0]).toMatchObject({
      min: null,
      max: 3,
      status: "consolidated",
    });
    expect(result.requirements[0].sources[0].role).toBe("superseded");
  });
  it("keeps a feasible interval", () => {
    expect(
      consolidateNumericRequirements([
        source({ value: 3 }),
        source({ operator: "max", value: 5 }),
      ]).requirements[0]
    ).toMatchObject({ min: 3, max: 5, status: "consolidated" });
  });
  it("blocks contradictory intervals, rather than calling either limit stricter", () => {
    const result = consolidateNumericRequirements([
      source({ value: 30 }),
      source({ operator: "max", value: 20 }),
    ]);
    expect(result.requirements[0]).toMatchObject({
      status: "conflict",
      min: null,
      max: null,
      exact: null,
      conflicts: ["min_exceeds_max"],
    });
    expect(
      result.requirements[0].sources.every(s => s.role === "conflicting")
    ).toBe(true);
  });
  it("consolidates compatible exact values and retains lesser bounds as provenance", () => {
    const result = consolidateNumericRequirements([
      source({ value: 20 }),
      source({ operator: "max", value: 40 }),
      source({ operator: "exact", value: 30 }),
      source({ operator: "exact", value: 30 }),
    ]);
    expect(result.requirements[0]).toMatchObject({
      min: 20,
      max: 40,
      exact: 30,
      status: "consolidated",
    });
    expect(result.requirements[0].sources.map(s => s.role)).toEqual([
      "superseded",
      "superseded",
      "binding",
      "binding",
    ]);
    expect(
      matrixNumericConstraintLabel(result.requirements[0], "en")
    ).toContain("exactly 30 %");
  });
  it.each([
    {
      entries: [
        source({ operator: "exact", value: 20 }),
        source({ operator: "exact", value: 30 }),
      ],
      conflict: "different_exacts",
    },
    {
      entries: [
        source({ value: 30 }),
        source({ operator: "exact", value: 20 }),
      ],
      conflict: "exact_below_min",
    },
    {
      entries: [
        source({ operator: "max", value: 20 }),
        source({ operator: "exact", value: 30 }),
      ],
      conflict: "exact_above_max",
    },
  ])("blocks incompatible exact values: $conflict", ({ entries, conflict }) => {
    expect(
      consolidateNumericRequirements(entries).requirements[0]
    ).toMatchObject({
      status: "conflict",
      min: null,
      max: null,
      exact: null,
      conflicts: [conflict],
    });
  });
  it("converts only explicitly supported units, preserving original units and values", () => {
    const result = consolidateNumericRequirements([
      source({ unit: "kW", value: 3 }),
      source({ unit: "W", value: 5000 }),
    ]);
    expect(result.requirements[0]).toMatchObject({ unit: "W", min: 5000 });
    expect(result.requirements[0].sources[0]).toMatchObject({
      value: 3,
      unit: "kW",
      normalizedValue: 3000,
      normalizedUnit: "W",
    });
  });
  it("supports exact compatibility after an explicit conversion", () => {
    const result = consolidateNumericRequirements([
      source({ operator: "exact", unit: "cm", value: 30 }),
      source({ operator: "exact", unit: "m", value: 0.3 }),
    ]);
    expect(result.requirements[0]).toMatchObject({
      unit: "m",
      exact: 0.3,
      status: "consolidated",
    });
  });
  it.each([
    { unit: "fraction" },
    { unit: "kg/m3" },
    { scope: "different mock product" },
    { basis: "mock cost of product" },
  ])(
    "does not merge incomparable units, scopes or measurement bases: %j",
    override => {
      const result = consolidateNumericRequirements([
        source(),
        source(override),
      ]);
      expect(result.requirements).toHaveLength(2);
      expect(
        result.requirements.every(r => r.incompatibleWith.length === 1)
      ).toBe(true);
    }
  );
  it("does not merge different indicators just because labels and numbers match", () => {
    const result = consolidateNumericRequirements([
      source(),
      source({ metric: "other-mock-indicator" }),
    ]);
    expect(result.requirements).toHaveLength(2);
    expect(
      result.requirements.every(r => r.incompatibleWith.length === 0)
    ).toBe(true);
  });
  it("does not treat pending source applicability as a final requirement", () => {
    const result = consolidateNumericRequirements([
      source(),
      source({ value: 30, confirmed: false }),
    ]);
    expect(result.requirements[0].min).toBe(20);
    expect(result.requirements[0].sources).toHaveLength(1);
    expect(result.pending[0]).toMatchObject({
      value: 30,
      reason: "applicability_unconfirmed",
    });
  });
  it("keeps invalid sources and nonfinite conversion results pending defensively", () => {
    const result = consolidateNumericRequirements([
      source({ sourceUrl: "http://example.org/mock" }),
      source({ unit: "MW", value: Number.MAX_VALUE }),
    ]);
    expect(result.requirements).toEqual([]);
    expect(result.pending.map(p => p.reason)).toEqual([
      "invalid_source",
      "conversion_overflow",
    ]);
  });
});

describe("numeric summary integration", () => {
  it("puts final minimum first and preserves superseded sources only in detailed text", () => {
    const result = compile(
      [requirement()],
      [
        requirement(
          source({ value: 30, sourceUrl: "https://example.org/mock-source-b" })
        ),
      ]
    );
    expect(result.numericConstraints.requirements[0].min).toBe(30);
    const text = matrixRowNeedsText(result, "pt");
    expect(text.startsWith("Requisitos numéricos finais:")).toBe(true);
    const final = text.split("Detalhe das fontes")[0];
    expect(final).toContain("mínimo 30 %");
    expect(final).not.toContain("20");
    expect(text).toContain("min 20 %");
    expect(text).toContain("https://example.org/mock-source-a");
    expect(text).toContain("https://example.org/mock-source-b");
    expect(result.humanReviewed).toBe(0);
    expect(result.references[0].cell.humanReviewed).toBe(false);
  });
  it("does not infer structured numbers from legacy prose", () => {
    const result = compileMatrixRowNeeds({
      row: defaultMatrixConfig().rows[0],
      columns: [{ id: "standards", label: "Mock", kind: "standard" }],
      cells: {
        "interior-lighting:standards": {
          ...emptyMatrixCell(),
          requirement:
            "Synthetic prose: minimum 20 or minimum 30; do not parse",
        },
      },
      projectCode: "SIN01",
      leed: null,
      language: "pt",
    });
    expect(result.numericConstraints).toEqual({
      requirements: [],
      pending: [],
    });
    expect(result.goals[0].text).toContain("minimum 20");
  });
  it("excludes justified NA, hidden columns and wrong client evidence from final limits", () => {
    const result = compileMatrixRowNeeds({
      row: defaultMatrixConfig().rows.find(r => r.id === "bms")!,
      columns: [
        { id: "orange", label: "Orange", kind: "client" },
        { id: "standards", label: "Mock", kind: "standard" },
      ],
      cells: {
        "bms:orange": {
          ...emptyMatrixCell(),
          numericRequirements: [requirement()],
        },
        "bms:hidden": {
          ...emptyMatrixCell(),
          numericRequirements: [requirement()],
        },
        "bms:standards": {
          ...emptyMatrixCell(),
          status: "not_applicable",
          gap: "Justificação registada fora do âmbito",
          numericRequirements: [requirement()],
        },
      },
      projectCode: "SIN02",
      leed: null,
      language: "pt",
    });
    expect(result.numericConstraints.requirements).toEqual([]);
    expect(result.excluded).toHaveLength(2);
  });
  it("collects only the exact LEED certification/version key", () => {
    const current = matrixLeedColumnKey(7, "Mock LEED current");
    const previous = matrixLeedColumnKey(6, "Mock LEED previous");
    const result = compileMatrixRowNeeds({
      row: defaultMatrixConfig().rows[0],
      columns: [{ id: "leed", label: "Mock LEED", kind: "leed" }],
      cells: {
        [`interior-lighting:${current}`]: {
          ...emptyMatrixCell(),
          numericRequirements: [requirement()],
        },
        [`interior-lighting:${previous}`]: {
          ...emptyMatrixCell(),
          numericRequirements: [requirement(source({ value: 30 }))],
        },
      },
      projectCode: "SIN01",
      leed: { id: 7, leedSystem: "Mock LEED current" },
      language: "en",
    });
    expect(result.numericConstraints.requirements[0].min).toBe(20);
  });
});

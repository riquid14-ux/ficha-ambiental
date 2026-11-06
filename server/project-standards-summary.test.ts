import { describe, expect, it } from "vitest";
import {
  compileMatrixRowNeeds,
  matrixRowNeedsText,
  matrixRequirementLabel,
} from "../shared/project-standards-summary";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixCellKey,
  matrixLeedColumnKey,
  type MatrixColumn,
} from "../shared/project-standards-matrix";
const row = (id: string) =>
  defaultMatrixConfig().rows.find(row => row.id === id)!;
const iso = (id: string): MatrixColumn => ({
  id,
  standardId: id,
  label: id.toUpperCase(),
  kind: "iso",
});
const leed = { id: 3, leedSystem: "LEED v4 BD+C: Data Centers" };
const args = (id = "bms", columns = [iso("iso-50001")]) => ({
  row: row(id),
  columns,
  cells: {},
  projectCode: "SIN02",
  leed,
  language: "pt" as const,
});
describe("consolidated matrix needs", () => {
  it("uses selected columns only and changes with the selection", () => {
    const a = compileMatrixRowNeeds(args());
    expect(a.references.map(r => r.column.id)).toEqual(["iso-50001"]);
    expect(a.goals.some(g => g.text.includes("BMS"))).toBe(true);
    expect(a.goals.some(g => g.text.includes("luminárias"))).toBe(false);
    expect(compileMatrixRowNeeds(args("bms", [])).documents).toEqual([]);
  });
  it("deduplicates exact shared documents while retaining their references", () => {
    const r = compileMatrixRowNeeds(
      args("bms", [iso("iso-50001"), iso("iso-14001")])
    );
    expect(new Set(r.documents.map(d => d.text)).size).toBe(r.documents.length);
    expect(
      r.documents.some(
        d => d.columns.length === 2 && d.text.includes("lista de pontos")
      )
    ).toBe(true);
  });
  it("retains complete conditional requirements and distinct evidence needs", () => {
    const r = compileMatrixRowNeeds(
      args("concrete", [
        iso("iso-14001"),
        { id: "leed", kind: "leed", label: leed.leedSystem },
      ])
    );
    expect(
      r.goals.some(g => g.text.includes("não é uma exigência universal"))
    ).toBe(true);
    expect(r.documents.some(d => /EPD|DAP/.test(d.text))).toBe(true);
    expect(r.documents.some(d => d.text.includes("mix design"))).toBe(true);
  });
  it("reads LEED evidence and gaps from the exact current certification/version key only", () => {
    const col: MatrixColumn = {
      id: "leed",
      kind: "leed",
      label: leed.leedSystem,
    };
    const old = matrixCellKey(
      "bms",
      matrixLeedColumnKey(2, "LEED v4.1 BD+C: Data Centers")
    );
    const current = matrixCellKey(
      "bms",
      matrixLeedColumnKey(leed.id, leed.leedSystem)
    );
    const r = compileMatrixRowNeeds({
      ...args("bms", [col]),
      cells: {
        [old]: { ...emptyMatrixCell(), gap: "Wrong version" },
        [current]: {
          ...emptyMatrixCell(),
          gap: "Obter tendências BMS",
          evidence: "Referência do dossier BMS",
        },
      },
    });
    expect(r.gaps.map(g => g.text)).toEqual(["Obter tendências BMS"]);
    expect(r.evidence.map(e => e.text)).toEqual(["Referência do dossier BMS"]);
    expect(r.references[0].guidance.reference).toContain(leed.leedSystem);
  });
  it("excludes NA only with recorded justification and keeps the reason", () => {
    const input = {
      ...args(),
      cells: {
        "bms:iso-50001": {
          ...emptyMatrixCell(),
          status: "not_applicable" as const,
          gap: "Fora do âmbito aprovado",
        },
      },
    };
    const r = compileMatrixRowNeeds(input);
    expect(r.documents).toEqual([]);
    expect(r.excluded[0].reason).toBe("Fora do âmbito aprovado");
    const emptyNA = compileMatrixRowNeeds({
      ...input,
      cells: {
        "bms:iso-50001": {
          ...emptyMatrixCell(),
          status: "not_applicable" as const,
        },
      },
    });
    expect(emptyNA.excluded).toEqual([]);
    expect(emptyNA.unresolved).toContain("ISO-50001");
  });
  it("does not invent a concrete ISO 50001 product obligation", () => {
    const r = compileMatrixRowNeeds(args("concrete"));
    expect(r.goals).toEqual([]);
    expect(r.documents).toEqual([]);
  });
  it("keeps unauthenticated client/directive sources pending, not as satisfied obligations", () => {
    const r = compileMatrixRowNeeds(
      args("bms", [
        { id: "nscale", kind: "client", label: "NSCALE" },
        { id: "directives", kind: "directive", label: "Diretivas" },
      ])
    );
    expect(r.unresolved).toContain("NSCALE");
    expect(
      r.references.some(reference => reference.column.id === "orange")
    ).toBe(false);
    expect(r.humanReviewed).toBe(0);
  });
  it("verification cannot be inferred from uploaded-reference text or a stale status", () => {
    const r = compileMatrixRowNeeds({
      ...args(),
      cells: {
        "bms:iso-50001": {
          ...emptyMatrixCell(),
          status: "verified",
          evidence: "document.pdf",
        },
      },
    });
    expect(r.humanReviewed).toBe(0);
    expect(r.reviewPending).toBe(1);
    expect(matrixRowNeedsText(r, "pt")).toContain("não é certificação");
  });
  it("preserves custom project instructions, evidence and gaps and does not mutate them", () => {
    const cells = {
      "bms:iso-50001": {
        ...emptyMatrixCell(),
        requirement: "BMS: confirmar integração",
        gap: "Falta calibração",
        evidence: "Registo A",
      },
    };
    const before = JSON.stringify(cells);
    const r = compileMatrixRowNeeds({ ...args(), cells });
    expect(r.goals[0].text).toBe("BMS: confirmar integração");
    expect(r.gaps[0].text).toBe("Falta calibração");
    expect(r.evidence[0].text).toBe("Registo A");
    expect(JSON.stringify(cells)).toBe(before);
  });
  it("creates distinct labels for the same ISO requirement in LED and BMS", () => {
    const check = {
      id: "operational-controls-seus",
      title: "Operational controls",
    };
    expect(matrixRequirementLabel("bms", check, "pt")).toBe(
      "Sequências e setpoints BMS"
    );
    expect(matrixRequirementLabel("interior-lighting", check, "pt")).toBe(
      "Horários, controlos e testes"
    );
  });
});

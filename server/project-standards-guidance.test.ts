import { describe, expect, it } from "vitest";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixHasMatch,
} from "../shared/project-standards-matrix";
import {
  guideDocumentLabel,
  matrixGuidance,
  matrixGuidanceDraft,
} from "../shared/project-standards-guidance";
const row = (id: string) =>
  defaultMatrixConfig().rows.find(row => row.id === id)!;
const iso = (id: string) => ({
  id,
  standardId: id,
  label: id,
  kind: "iso" as const,
});
const guidance = (
  element: string,
  standard: string,
  lang: "pt" | "en" = "pt"
) =>
  matrixGuidance(
    row(element),
    iso(standard),
    emptyMatrixCell(),
    "SIN02",
    "LEED v4 BD+C: Data Centers",
    lang
  );
describe("concrete project matrix guidance", () => {
  it("LED ISO 50001 opens design/procurement/control clauses and actual luminaire documents", () => {
    const g = guidance("interior-lighting", "iso-50001");
    expect(g.checks.map(check => check.id)).toEqual([
      "energy-design-criteria",
      "procurement-energy-performance",
      "operational-controls-seus",
    ]);
    expect(g.checks[0].detail).toContain("luminárias");
    expect(g.checks[0].detail).toContain("potência de entrada");
    expect(g.documents.join(" ")).toContain("fotometria");
    expect(g.reference).toContain("8.2");
    expect(g.sources[0].url).toContain("iso.org");
  });
  it("BMS ISO 50001 opens its own controls, metering and evidence, not the lighting block", () => {
    const g = guidance("bms", "iso-50001");
    expect(g.checks.map(check => check.id)).toEqual([
      "energy-baseline-enpis",
      "operational-controls-seus",
      "monitoring-measurement-analysis",
    ]);
    expect(g.checks[0].detail).toContain("intervalo de recolha");
    expect(g.documents.join(" ")).toContain("lista de pontos");
    expect(g.checks[0].detail).not.toContain("Para estas luminárias");
  });
  it("Concrete ISO 14001 is environmental procurement/design, with traceability, mix and volumes", () => {
    const g = guidance("concrete", "iso-14001");
    expect(g.checks.map(check => check.id)).toContain(
      "gerir-compras-fornecedores-cadeia"
    );
    expect(g.checks[0].detail).toContain("central de betão");
    expect(g.documents.join(" ")).toContain("mix design");
    expect(g.checks[0].detail).toContain("não é uma exigência universal");
  });
  it("Induction ISO 14001 includes competence and does not equate reading with learning", () => {
    const g = guidance("induction", "iso-14001");
    expect(
      matrixHasMatch(
        row("induction"),
        iso("iso-14001"),
        emptyMatrixCell(),
        "SIN02",
        true
      )
    ).toBe(true);
    expect(g.checks.map(check => check.id)).toContain(
      "manter-competencia-consciencia"
    );
    expect(g.checks[0].detail).toContain("não comprova aprendizagem");
  });
  it("does not invent a concrete ISO 50001 equipment requirement", () => {
    const g = guidance("concrete", "iso-50001");
    expect(g.checks).toEqual([]);
    expect(g.scope).toContain("Não está definida");
  });
  it("LEED BMS has advanced metering and commissioning, not UPS/PV requirements", () => {
    const g = matrixGuidance(
      row("bms"),
      { id: "leed", kind: "leed", label: "LEED" },
      emptyMatrixCell(),
      "SIN02",
      "LEED v4 BD+C: Data Centers",
      "pt"
    );
    expect(g.checks.map(check => check.id)).toContain(
      "electrical:electrical-advanced-metering-bms"
    );
    expect(g.checks.map(check => check.id)).not.toContain(
      "electrical:electrical-ups-elc"
    );
    expect(g.documents.length).toBeGreaterThan(0);
    expect(g.sources.length).toBeGreaterThan(0);
  });
  it("LEED concrete retains EPD verification and matching-product documentation", () => {
    const g = matrixGuidance(
      row("concrete"),
      { id: "leed", kind: "leed", label: "LEED" },
      emptyMatrixCell(),
      "SIN02",
      "LEED v4.1 BD+C: Data Centers",
      "pt"
    );
    expect(
      g.checks.some(check => check.id.includes("epd-product-and-plant"))
    ).toBe(true);
    expect(g.reference).toContain("v4.1");
    expect(g.documents.join(" ")).toMatch(/DAP|EPD/);
  });
  it.each([null, "LEED v5 BD+C", "LEED v4 O+M"])(
    "does not apply v4 BD+C guides to %s",
    version => {
      const g = matrixGuidance(
        row("interior-lighting"),
        { id: "leed", kind: "leed", label: "LEED" },
        emptyMatrixCell(),
        "SIN02",
        version,
        "pt"
      );
      expect(g.checks).toEqual([]);
      expect(g.scope).toContain("Não existe guia");
    }
  );
  it("keeps Orange internal and scoped exclusively to SIN04", () => {
    const g = matrixGuidance(
      row("rainwater"),
      { id: "orange", kind: "client", label: "Orange" },
      emptyMatrixCell(),
      "SIN04",
      null,
      "pt"
    );
    expect(g.scope).toContain("Resumo interno");
    expect(g.checks[0].detail).toContain("SIN04");
    expect(g.sources).toEqual([]);
    expect(g.checks[0].documents[0]).toContain("original do cliente");
    const elsewhere = matrixGuidance(
      row("rainwater"),
      { id: "orange", kind: "client", label: "Orange" },
      emptyMatrixCell(),
      "SIN02",
      null,
      "pt"
    );
    expect(elsewhere.checks).toEqual([]);
  });
  it("technical columns show sourced BMS checks but never an approved project specification", () => {
    const g = matrixGuidance(
      row("bms"),
      { id: "standards", kind: "standard", label: "Standards" },
      emptyMatrixCell(),
      "SIN02",
      null,
      "pt"
    );
    expect(g.checks.length).toBeGreaterThan(0);
    expect(g.scope).toContain("não é uma especificação aprovada");
    expect(g.sources.length).toBeGreaterThan(0);
    expect(g.documents.length).toBeGreaterThan(0);
  });
  it("using guidance produces only a draft, with no evidence, review or approval", () => {
    const draft = matrixGuidanceDraft(
      guidance("interior-lighting", "iso-50001")
    );
    expect(draft.requirement).toContain("luminárias");
    expect(draft.reference).toContain("8.2");
    expect(draft.evidence).toBe("");
    expect(draft).not.toHaveProperty("status");
    expect(draft).not.toHaveProperty("humanReviewed");
  });
  it("English guidance and document labels follow the selected language", () => {
    const g = guidance("bms", "iso-50001", "en");
    expect(g.checks[0].detail).toContain("For this BMS");
    expect(g.documents.join(" ")).toContain("points list");
    expect(guideDocumentLabel("Ficha técnica / Datasheet", "en")).toBe(
      "Datasheet"
    );
  });
});

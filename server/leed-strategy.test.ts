import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildLeedStrategySummary,
  currentScenarioPoints,
  importedScenarioPoints,
  initialLeedScenarios,
  isHumanDocumentaryVerified,
  isSelectedForTarget,
  knownAvailablePoints,
  leedEvidenceLink,
  parseLeedSourceSummary,
  parseStrategyPoints,
  scenarioColumnForLevel,
  strategyCreditRow,
  strategyPointValue,
  type LeedStrategyCredit,
} from "../shared/leed-strategy";
import { LeedStrategyPanel } from "../client/src/components/leed/LeedStrategyPanel";

let language: "pt" | "en" = "pt";
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language }),
}));

const credit = (
  overrides: Partial<LeedStrategyCredit> = {}
): LeedStrategyCredit => ({
  id: 1,
  sourceRow: 30,
  category: "Energy and Atmosphere",
  creditType: "credit",
  title: "Optimize Energy Performance",
  baseScenarioPoints: "0",
  goldScenarioPoints: "4",
  platinumScenarioPoints: "8",
  availablePoints: 18,
  availablePointsLabel: "18 points",
  selectedForTarget: true,
  technicalStatus: "not_assessed",
  ...overrides,
});
const certification = {
  targetLevel: "platinum",
  sourceFilename: "source.csv",
  sourceSummaryJson: JSON.stringify({ platinumScenarioPoints: 8 }),
};

describe("LEED strategy conservative parsing", () => {
  it("preserves explicit zeros and accepts only complete nonnegative numbers", () => {
    for (const value of [0, "0", " 0 "])
      expect(parseStrategyPoints(value)).toBe(0);
    expect(parseStrategyPoints("2,5")).toBe(2.5);
    expect(parseStrategyPoints("2.5")).toBe(2.5);
    for (const value of [
      null,
      undefined,
      "",
      " ",
      "TBC",
      "PENDING",
      "OK",
      "1 pending",
      "2 points",
      "1-3",
      "1/2",
      "2%",
      -2,
      "-2",
      true,
      Infinity,
      "1e2",
      {},
      [],
    ])
      expect(parseStrategyPoints(value)).toBeNull();
  });
  it("does not turn unknown original maximum labels into importer-default freebies", () => {
    expect(
      knownAvailablePoints(
        credit({ availablePointsLabel: "TBC 5 points", availablePoints: 5 })
      )
    ).toBeNull();
    expect(
      knownAvailablePoints(
        credit({ availablePointsLabel: "1–5 points", availablePoints: 1 })
      )
    ).toBeNull();
    expect(
      knownAvailablePoints(
        credit({ availablePointsLabel: "0 points", availablePoints: 8 })
      )
    ).toBe(0);
    expect(
      knownAvailablePoints(credit({ availablePointsLabel: "2,5 pontos" }))
    ).toBe(2.5);
    expect(
      knownAvailablePoints(
        credit({ availablePointsLabel: null, availablePoints: null })
      )
    ).toBeNull();
    expect(
      knownAvailablePoints(
        credit({ availablePointsLabel: null, availablePoints: 0 })
      )
    ).toBeNull();
    expect(knownAvailablePoints(credit({ sourceRow: null, availablePointsLabel: null, availablePoints: 0 }))).toBe(0);
  });
  it("ignores false strings and only accepts explicit selection values", () => {
    for (const value of [true, 1, "1", "true"])
      expect(isSelectedForTarget(value)).toBe(true);
    for (const value of [false, 0, "0", "false", "yes", {}, null])
      expect(isSelectedForTarget(value)).toBe(false);
  });
  it("uses the selected level without falling back to another scenario or the maximum", () => {
    expect(scenarioColumnForLevel("platinum")).toBe("platinum");
    expect(scenarioColumnForLevel("gold")).toBe("gold");
    expect(scenarioColumnForLevel("silver")).toBe("base");
    expect(strategyPointValue(credit(), "gold")).toBe(4);
    expect(strategyPointValue(credit(), "certified")).toBe(0);
    expect(
      strategyPointValue(credit({ platinumScenarioPoints: "0" }), "platinum")
    ).toBe(0);
    expect(strategyPointValue(credit({ goldScenarioPoints: "" }), "gold")).toBe(
      0
    );
    expect(
      currentScenarioPoints(credit({ goldScenarioPoints: "" }), "gold")
    ).toBeNull();
    expect(
      strategyPointValue(
        credit({ platinumScenarioPoints: "2 pending" }),
        "platinum"
      )
    ).toBe(0);
  });
  it("never assigns points to prerequisites, project information or unknown record types", () => {
    for (const creditType of [
      "prerequisite",
      "project_information",
      "unrecognised",
    ]) {
      const record = credit({
        creditType,
        baseScenarioPoints: "4",
        platinumScenarioPoints: "99",
      });
      expect(strategyPointValue(record, "platinum")).toBe(0);
      expect(importedScenarioPoints(record, "base")).toBe(0);
      const row = strategyCreditRow(record, "platinum");
      expect(row.countedPoints).toBe(0);
      expect(row.theoreticalExtrasPoints).toBe(0);
      expect(row.selectedHeadroomPoints).toBe(0);
    }
  });
  it("caps scenario values exceeding known maxima while exposing the source discrepancy", () => {
    const row = strategyCreditRow(
      credit({ platinumScenarioPoints: "20" }),
      "platinum"
    );
    expect(row.countedPoints).toBe(18);
    expect(row.overMaximum).toBe(true);
    expect(row.selectedHeadroomPoints).toBe(0);
  });
});

describe("initial source vs current selection", () => {
  it("keeps initial scenario columns fixed when toggles and chosen levels change", () => {
    const rows = [
      credit({
        baseScenarioPoints: "1",
        goldScenarioPoints: "2",
        platinumScenarioPoints: "3",
      }),
    ];
    const imported = {
      ...certification,
      sourceSummaryJson: JSON.stringify({
        baseScenarioPoints: 1,
        goldScenarioPoints: 2,
        platinumScenarioPoints: 3,
      }),
    };
    const before = JSON.stringify(rows);
    const initial = initialLeedScenarios(imported, rows);
    expect(initial.base.points).toBe(1);
    expect(initial.gold.points).toBe(2);
    expect(initial.platinum.points).toBe(3);
    const selected = buildLeedStrategySummary(imported, rows);
    const deselected = buildLeedStrategySummary(
      { ...imported, targetLevel: "gold" },
      rows.map(c => ({ ...c, selectedForTarget: false }))
    );
    expect(selected.currentPoints).toBe(3);
    expect(deselected.currentPoints).toBe(0);
    expect(deselected.initial).toEqual(selected.initial);
    expect(JSON.stringify(rows)).toBe(before);
  });
  it("reads the legacy platinum summary and derives missing base/Gold from imported source rows", () => {
    const initial = initialLeedScenarios(certification, [credit()]);
    expect(initial.platinum.origin).toBe("summary");
    expect(initial.gold.origin).toBe("imported_rows");
    expect(initial.base.points).toBe(0);
    expect(initial.gold.points).toBe(4);
  });
  it("labels partial numeric totals instead of extracting numeric prefixes from unknowns", () => {
    const result = buildLeedStrategySummary(
      { ...certification, targetLevel: "gold" },
      [
        credit(),
        credit({ id: 2, sourceRow: 31, goldScenarioPoints: "2 pending" }),
        credit({ id: 3, sourceRow: 32, goldScenarioPoints: "" }),
      ]
    );
    expect(result.currentPoints).toBe(4);
    expect(result.unknownSelectedCount).toBe(2);
    expect(result.initial.gold.points).toBe(4);
    expect(result.initial.gold.unknownCount).toBe(2);
  });
  it("does not label copied template columns as imported project baseline", () => {
    const result = buildLeedStrategySummary({ targetLevel: "platinum" }, [
      credit({ selectedForTarget: false }),
    ]);
    expect(result.initial.platinum.points).toBeNull();
    expect(result.initial.base.origin).toBe("none");
    expect(result.currentPoints).toBe(0);
  });
  it("does not accept permissive summary totals contaminated by prerequisite numeric cells", () => {
    const result = initialLeedScenarios(
      { ...certification, sourceSummaryJson: '{"platinumScenarioPoints":107}' },
      [
        credit(),
        credit({ creditType: "prerequisite", platinumScenarioPoints: "99" }),
      ]
    );
    expect(result.platinum.points).toBe(8);
    expect(result.platinum.summaryMismatch).toBe(true);
  });
  it("handles malformed summaries and missing strategy without fabricating data", () => {
    for (const value of ["broken", "[]", "null", 2, null])
      expect(parseLeedSourceSummary(value)).toBeNull();
    expect(parseLeedSourceSummary('{"platinumScenarioPoints":0}')).toEqual({
      platinumScenarioPoints: 0,
    });
    expect(
      initialLeedScenarios(
        { ...certification, sourceSummaryJson: '{"platinumScenarioPoints":0}' },
        [credit({ platinumScenarioPoints: "0" })]
      ).platinum.points
    ).toBe(0);
    expect(buildLeedStrategySummary(null, []).hasStrategy).toBe(false);
    expect(
      buildLeedStrategySummary({ targetLevel: "gold" }, [
        { creditType: "credit", availablePoints: 5 },
      ]).hasStrategy
    ).toBe(false);
  });
});

describe("counted points, documentary verification and possible extras", () => {
  it("requires a human conform status and explicit safe link, never delivery status or material inference", () => {
    expect(
      isHumanDocumentaryVerified(
        credit({
          technicalStatus: "conform",
          sourceEvidenceUrl: "https://acc.example/evidence",
        })
      )
    ).toBe(true);
    for (const sourceEvidenceUrl of [
      "_",
      "",
      "PENDING",
      "javascript:alert(1)",
      "https://user:password@example.org",
    ])
      expect(
        isHumanDocumentaryVerified(
          credit({ technicalStatus: "conform", sourceEvidenceUrl })
        )
      ).toBe(false);
    expect(
      isHumanDocumentaryVerified(
        credit({
          deliveryStatus: "OK",
          technicalStatus: "evidence_pending",
          sourceEvidenceUrl: "https://acc.example/evidence",
        })
      )
    ).toBe(false);
    expect(
      leedEvidenceLink("https://acc.example/one\nhttps://acc.example/two")
    ).toBe("https://acc.example/one");
    const result = buildLeedStrategySummary(
      certification,
      [credit()],
      [{ technicalStatus: "conform", recordStatus: "installed" }]
    );
    expect(result.verifiedSelectedPoints).toBe(0);
    expect(result.humanConformMaterialCount).toBe(1);
  });
  it("separates outside maxima from selected residual headroom without a promised combined total", () => {
    const rows = [
      credit({
        technicalStatus: "conform",
        sourceEvidenceUrl: "https://acc.example/evidence",
      }),
      credit({
        id: 2,
        title: "Independent extra credit",
        selectedForTarget: false,
        availablePoints: 5,
        availablePointsLabel: "5 points",
        platinumScenarioPoints: "0",
      }),
      credit({
        id: 3,
        title: "Independent unknown credit",
        selectedForTarget: false,
        availablePoints: 100,
        availablePointsLabel: "TBC 100 points",
      }),
      credit({
        id: 4,
        creditType: "prerequisite",
        platinumScenarioPoints: "OK",
        technicalStatus: "conform",
        sourceEvidenceUrl: "https://acc.example/prerequisite",
      }),
    ];
    const result = buildLeedStrategySummary(certification, rows);
    expect(result.currentPoints).toBe(8);
    expect(result.verifiedSelectedPoints).toBe(8);
    expect(result.theoreticalExtrasPoints).toBe(5);
    expect(result.selectedHeadroomPoints).toBe(10);
    expect(result.unknownOutsideMaximumCount).toBe(1);
    expect(result.prerequisiteCount).toBe(1);
    expect(result.verifiedPrerequisiteCount).toBe(1);
    expect(result).not.toHaveProperty("guaranteedTotal");
    expect(result.categories[0].currentPoints).toBe(8);
    expect(result.categories[0].contributionPercent).toBe(100);
  });
  it("unknown selected values cannot create residual headroom, and N/A does not create extras", () => {
    const result = buildLeedStrategySummary(certification, [
      credit({ platinumScenarioPoints: "PENDING" }),
      credit({
        id: 2,
        selectedForTarget: false,
        technicalStatus: "not_applicable",
      }),
    ]);
    expect(result.selectedHeadroomPoints).toBe(0);
    expect(result.unknownHeadroomCount).toBe(1);
    expect(result.theoreticalExtrasPoints).toBe(0);
  });
  it("keeps critical delivery distinct from the actual human decision", () => {
    const result = buildLeedStrategySummary(certification, [
      credit({
        deliveryStatus: "CRITICAL",
        technicalStatus: "conform",
        sourceEvidenceUrl: "https://acc.example/evidence",
      }),
    ]);
    expect(result.verifiedSelectedCount).toBe(1);
    expect(result.rows[0].credit.technicalStatus).toBe("conform");
  });
});

describe("strategy panel local bilingual rendering", () => {
  it("renders cards and expandable original detail in both languages without translating or executing source text", () => {
    const props = {
      certification,
      credits: [
        credit({
          strategy: "Source strategy <script>bad()</script>",
          requirements: "Original requirement",
        }),
      ],
      materials: [],
      onOpenScorecard: vi.fn(),
      onOpenMaterials: vi.fn(),
    };
    language = "pt";
    const pt = renderToStaticMarkup(createElement(LeedStrategyPanel, props));
    expect(pt).toContain("Estratégia inicial LEED");
    expect(pt).toContain("Extras fora do cenário");
    expect(pt).toContain("<details");
    expect(pt).toContain("Máximo");
    expect(pt).toContain("Validado");
    expect(pt).toContain("Por explorar");
    expect(pt).not.toMatch(/text-\[(?:10|11|12)px\]|text-xs/);
    expect(pt).toContain("Original requirement");
    expect(pt).toContain("&lt;script&gt;");
    expect(pt).not.toContain("<script>bad()");
    language = "en";
    const en = renderToStaticMarkup(createElement(LeedStrategyPanel, props));
    expect(en).toContain("Initial LEED strategy");
    expect(en).toContain("Extras outside scenario");
    expect(en).not.toContain("Estratégia inicial LEED");
    language = "pt";
  });
  it("renders an honest empty state instead of default points", () => {
    const html = renderToStaticMarkup(
      createElement(LeedStrategyPanel, {
        certification: null,
        credits: [],
        materials: [],
        onOpenScorecard: vi.fn(),
        onOpenMaterials: vi.fn(),
      })
    );
    expect(html).toContain("Ainda não há uma estratégia documentada");
    expect(html).not.toContain("Pontos no cenário atual");
  });
});

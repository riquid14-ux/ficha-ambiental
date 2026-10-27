import { describe, expect, it } from "vitest";
import { categoryScorecardSummary, matchesScorecardFilter, scorecardPoints } from "../shared/leed-scorecard-view";

const credits = [
  { selectedForTarget: true, creditType: "credit", deliveryStatus: "WIP", sourceEvidenceUrl: "https://acc.example/e1", platinumScenarioPoints: "8" },
  { selectedForTarget: false, creditType: "credit", deliveryStatus: "CRITICAL", sourceEvidenceUrl: null, platinumScenarioPoints: "4" },
  { selectedForTarget: true, creditType: "prerequisite", deliveryStatus: "CRITICAL", sourceEvidenceUrl: "", availablePoints: "0" },
];

describe("scorecard LEED compacto", () => {
  it("calcula pontos e os indicadores de decisão por categoria", () => {
    expect(scorecardPoints(credits[0])).toBe(8);
    expect(categoryScorecardSummary(credits)).toEqual({
      itemCount: 3,
      selectedCount: 2,
      selectedPoints: 8,
      prerequisiteCount: 1,
      criticalCount: 2,
      evidenceGapCount: 2,
    });
  });

  it("filtra a fila de trabalho sem esconder requisitos críticos", () => {
    expect(credits.filter((credit) => matchesScorecardFilter(credit, "target"))).toHaveLength(2);
    expect(credits.filter((credit) => matchesScorecardFilter(credit, "outside"))).toHaveLength(1);
    expect(credits.filter((credit) => matchesScorecardFilter(credit, "prerequisite"))).toHaveLength(1);
    expect(credits.filter((credit) => matchesScorecardFilter(credit, "critical"))).toHaveLength(2);
    expect(credits.filter((credit) => matchesScorecardFilter(credit, "needs_evidence"))).toHaveLength(2);
  });
});

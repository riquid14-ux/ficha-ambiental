import { isSelectedForTarget, parseStrategyPoints, strategyPointValue, type LeedStrategyCredit } from "./leed-strategy";

export type LeedScorecardFilter = "all" | "target" | "outside" | "prerequisite" | "critical" | "needs_evidence";
export type ScorecardCredit = LeedStrategyCredit;

export function leedPoints(value: unknown): number {
  return parseStrategyPoints(value) ?? 0;
}

/** A scorecard row displays its chosen scenario, never an available maximum. */
export function scorecardPoints(credit: ScorecardCredit, targetLevel = "platinum"): number {
  return strategyPointValue(credit, targetLevel);
}

export function matchesScorecardFilter(credit: ScorecardCredit, filter: LeedScorecardFilter): boolean {
  if (filter === "all") return true;
  if (filter === "target") return isSelectedForTarget(credit.selectedForTarget);
  if (filter === "outside") return credit.creditType === "credit" && !isSelectedForTarget(credit.selectedForTarget);
  if (filter === "prerequisite") return credit.creditType === "prerequisite";
  if (filter === "critical") return String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL");
  return !String(credit.sourceEvidenceUrl || "").trim();
}

export function categoryScorecardSummary(credits: ScorecardCredit[], targetLevel = "platinum") {
  const selected = credits.filter((credit) => isSelectedForTarget(credit.selectedForTarget));
  return {
    itemCount: credits.length,
    selectedCount: selected.length,
    selectedPoints: selected.reduce((total, credit) => total + scorecardPoints(credit, targetLevel), 0),
    prerequisiteCount: credits.filter((credit) => credit.creditType === "prerequisite").length,
    criticalCount: credits.filter((credit) => String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL")).length,
    evidenceGapCount: credits.filter((credit) => !String(credit.sourceEvidenceUrl || "").trim()).length,
  };
}

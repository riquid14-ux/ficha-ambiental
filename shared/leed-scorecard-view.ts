export type LeedScorecardFilter = "all" | "target" | "outside" | "prerequisite" | "critical" | "needs_evidence";

export type ScorecardCredit = {
  selectedForTarget?: boolean | number | null;
  creditType?: string | null;
  deliveryStatus?: string | null;
  sourceEvidenceUrl?: string | null;
  platinumScenarioPoints?: string | number | null;
  goldScenarioPoints?: string | number | null;
  availablePoints?: string | number | null;
};

export function leedPoints(value: unknown): number {
  const parsed = Number.parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function scorecardPoints(credit: ScorecardCredit): number {
  return leedPoints(credit.platinumScenarioPoints ?? credit.goldScenarioPoints ?? credit.availablePoints);
}

export function matchesScorecardFilter(credit: ScorecardCredit, filter: LeedScorecardFilter): boolean {
  if (filter === "all") return true;
  if (filter === "target") return Boolean(credit.selectedForTarget);
  if (filter === "outside") return credit.creditType === "credit" && !Boolean(credit.selectedForTarget);
  if (filter === "prerequisite") return credit.creditType === "prerequisite";
  if (filter === "critical") return String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL");
  return !String(credit.sourceEvidenceUrl || "").trim();
}

export function categoryScorecardSummary(credits: ScorecardCredit[]) {
  const selected = credits.filter((credit) => Boolean(credit.selectedForTarget));
  return {
    itemCount: credits.length,
    selectedCount: selected.length,
    selectedPoints: selected.reduce((total, credit) => total + scorecardPoints(credit), 0),
    prerequisiteCount: credits.filter((credit) => credit.creditType === "prerequisite").length,
    criticalCount: credits.filter((credit) => String(credit.deliveryStatus || "").toUpperCase().includes("CRITICAL")).length,
    evidenceGapCount: credits.filter((credit) => !String(credit.sourceEvidenceUrl || "").trim()).length,
  };
}

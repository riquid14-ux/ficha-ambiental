import { LEED_LEVELS, type LeedLevel } from "./leed-planning";

export type LeedStrategyScenario = "base" | "gold" | "platinum";
export type LeedStrategyCredit = {
  id?: number | string;
  sourceRow?: number | null;
  category?: string | null;
  creditType?: string | null;
  title?: string | null;
  itemCode?: string | null;
  availablePoints?: unknown;
  availablePointsLabel?: unknown;
  baseScenarioPoints?: unknown;
  goldScenarioPoints?: unknown;
  platinumScenarioPoints?: unknown;
  selectedForTarget?: unknown;
  technicalStatus?: string | null;
  sourceEvidenceUrl?: string | null;
  deliveryStatus?: string | null;
  strategy?: string | null;
  requirements?: string | null;
  aim?: string | null;
  deliverables?: string | null;
  responsibleParty?: string | null;
  projectComments?: string | null;
};
export type LeedStrategyCertification = {
  targetLevel?: string | null;
  sourceSummaryJson?: unknown;
  sourceFilename?: string | null;
  sourceHash?: string | null;
  sourceFileKey?: string | null;
};
export type LeedStrategyMaterial = {
  technicalStatus?: string | null;
  recordStatus?: string | null;
};
export type LeedSourceSummary = Record<string, unknown>;
export type LeedInitialScenario = {
  /** Source totals, never affected by selectedForTarget or technicalStatus. */
  points: number | null;
  numericCellPoints: number;
  knownCount: number;
  unknownCount: number;
  origin: "summary" | "imported_rows" | "none";
  /** Aggregate metadata differs from strict credit-only numeric cells. */
  summaryMismatch: boolean;
};
export type LeedStrategyCreditRow = {
  credit: LeedStrategyCredit;
  selected: boolean;
  pointBearing: boolean;
  scenarioPoints: number | null;
  countedPoints: number;
  maximumPoints: number | null;
  theoreticalExtrasPoints: number;
  selectedHeadroomPoints: number;
  humanDocumentaryVerified: boolean;
  overMaximum: boolean;
  unknownHeadroom: boolean;
};
export type LeedStrategyCategory = {
  category: string;
  rows: LeedStrategyCreditRow[];
  currentPoints: number;
  verifiedSelectedPoints: number;
  theoreticalExtrasPoints: number;
  selectedHeadroomPoints: number;
  selectedCount: number;
  prerequisiteCount: number;
  unknownSelectedCount: number;
  contributionPercent: number;
};

/** Strict parsing: blank, partial text, ranges, percentages and negatives stay unknown. */
export function parseStrategyPoints(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const clean = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(clean)) return null;
  const parsed = Number(clean.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** The original label takes precedence over the importer's numeric/default-zero projection. */
export function knownAvailablePoints(
  credit: LeedStrategyCredit
): number | null {
  if (credit.creditType !== "credit") return 0;
  const label =
    typeof credit.availablePointsLabel === "string"
      ? credit.availablePointsLabel.trim()
      : "";
  if (label)
    return parseStrategyPoints(label.replace(/\s+(?:points?|pontos?)$/i, ""));
  return parseStrategyPoints(credit.availablePoints);
}

export function isSelectedForTarget(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

export function scenarioColumnForLevel(
  level: string | null | undefined
): LeedStrategyScenario {
  return level === "platinum" ? "platinum" : level === "gold" ? "gold" : "base";
}

export function importedScenarioPoints(
  credit: LeedStrategyCredit,
  scenario: LeedStrategyScenario
): number | null {
  if (credit.creditType !== "credit") return 0;
  return parseStrategyPoints(credit[`${scenario}ScenarioPoints`]);
}

/** No fallback to another level or the available maximum: unknown is not a free point. */
export function currentScenarioPoints(
  credit: LeedStrategyCredit,
  level: string | null | undefined
): number | null {
  const scenarioPoints = importedScenarioPoints(
    credit,
    scenarioColumnForLevel(level)
  );
  const maximum = knownAvailablePoints(credit);
  return scenarioPoints === null
    ? null
    : maximum === null
      ? scenarioPoints
      : Math.min(scenarioPoints, maximum);
}

/** Point value for shared UI metrics. Unknown cells render as zero, never as a maximum. */
export function strategyPointValue(
  credit: LeedStrategyCredit,
  targetLevel: string | null | undefined
): number {
  return currentScenarioPoints(credit, targetLevel) ?? 0;
}

/** Safe, explicit source link. Multiple imported URLs are accepted; placeholders are not. */
export function leedEvidenceLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  for (const token of value.trim().split(/\s+/)) {
    try {
      const url = new URL(token);
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        url.hostname &&
        !url.username &&
        !url.password
      )
        return url.href;
    } catch {
      /* A source narrative or placeholder is not a URL. */
    }
  }
  return null;
}

/** A recorded human decision plus documentary source, not a GBCI award or material inference. */
export function isHumanDocumentaryVerified(
  credit: LeedStrategyCredit
): boolean {
  return (
    credit.technicalStatus === "conform" &&
    leedEvidenceLink(credit.sourceEvidenceUrl) !== null
  );
}

export function parseLeedSourceSummary(
  value: unknown
): LeedSourceSummary | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as LeedSourceSummary)
      : null;
  } catch {
    return null;
  }
}

/** Only actual imported records have an initial project baseline. Template copies do not. */
export function initialLeedScenarios(
  certification: LeedStrategyCertification | null | undefined,
  credits: LeedStrategyCredit[]
) {
  const source = parseLeedSourceSummary(certification?.sourceSummaryJson);
  const hasImportedSource = Boolean(
    certification?.sourceFilename ||
      certification?.sourceHash ||
      certification?.sourceFileKey
  );
  const sourceCredits = hasImportedSource
    ? credits.filter(
        credit => credit.creditType === "credit" && Number(credit.sourceRow) > 0
      )
    : [];
  const result = {} as Record<LeedStrategyScenario, LeedInitialScenario>;
  for (const scenario of ["base", "gold", "platinum"] as const) {
    const cells = sourceCredits.map(credit =>
      importedScenarioPoints(credit, scenario)
    );
    const numericCellPoints = cells.reduce<number>(
      (sum, value) => sum + (value ?? 0),
      0
    );
    const summaryPoints = source
      ? parseStrategyPoints(source[`${scenario}ScenarioPoints`])
      : null;
    // The legacy aggregate included all record types and permissive parsing. If numeric
    // non-credit cells contaminated it, use credit-only rows rather than awarding them.
    const nonCreditContamination = credits.some(
      credit =>
        credit.creditType !== "credit" &&
        (parseStrategyPoints(credit[`${scenario}ScenarioPoints`]) ?? 0) > 0
    );
    const useSummary =
      hasImportedSource && summaryPoints !== null && !nonCreditContamination;
    const hasRows = sourceCredits.length > 0;
    result[scenario] = {
      points: useSummary ? summaryPoints : hasRows ? numericCellPoints : null,
      numericCellPoints,
      knownCount: cells.filter(value => value !== null).length,
      unknownCount: cells.filter(value => value === null).length,
      origin: useSummary ? "summary" : hasRows ? "imported_rows" : "none",
      summaryMismatch: Boolean(
        summaryPoints !== null && hasRows && summaryPoints !== numericCellPoints
      ),
    };
  }
  return result;
}

export function strategyCreditRow(
  credit: LeedStrategyCredit,
  level: string | null | undefined
): LeedStrategyCreditRow {
  const pointBearing = credit.creditType === "credit";
  const selected = isSelectedForTarget(credit.selectedForTarget);
  const maximumPoints = knownAvailablePoints(credit);
  const rawScenario = importedScenarioPoints(
    credit,
    scenarioColumnForLevel(level)
  );
  const scenarioPoints = currentScenarioPoints(credit, level);
  const countedPoints = pointBearing && selected ? (scenarioPoints ?? 0) : 0;
  const applicable = credit.technicalStatus !== "not_applicable";
  return {
    credit,
    selected,
    pointBearing,
    scenarioPoints,
    countedPoints,
    maximumPoints,
    // Theoretical individual maxima are deliberately NOT added to a promised total.
    theoreticalExtrasPoints:
      pointBearing && !selected && applicable ? (maximumPoints ?? 0) : 0,
    selectedHeadroomPoints:
      pointBearing &&
      selected &&
      applicable &&
      maximumPoints !== null &&
      scenarioPoints !== null
        ? Math.max(0, maximumPoints - scenarioPoints)
        : 0,
    humanDocumentaryVerified: isHumanDocumentaryVerified(credit),
    overMaximum:
      pointBearing &&
      rawScenario !== null &&
      maximumPoints !== null &&
      rawScenario > maximumPoints,
    unknownHeadroom:
      pointBearing &&
      selected &&
      applicable &&
      (maximumPoints === null || scenarioPoints === null),
  };
}

export function buildLeedStrategySummary(
  certification: LeedStrategyCertification | null | undefined,
  credits: LeedStrategyCredit[],
  materials: LeedStrategyMaterial[] = []
) {
  const targetLevel: LeedLevel | null =
    LEED_LEVELS.find(level => level.id === certification?.targetLevel)?.id ??
    null;
  const scenario = scenarioColumnForLevel(targetLevel);
  const rows = credits.map(credit => strategyCreditRow(credit, targetLevel));
  const selectedCredits = rows.filter(row => row.pointBearing && row.selected);
  const prerequisites = rows.filter(
    row => row.credit.creditType === "prerequisite"
  );
  const currentPoints = selectedCredits.reduce(
    (sum, row) => sum + row.countedPoints,
    0
  );
  const verifiedSelectedPoints = selectedCredits
    .filter(row => row.humanDocumentaryVerified)
    .reduce((sum, row) => sum + row.countedPoints, 0);
  const grouped = new Map<string, LeedStrategyCreditRow[]>();
  for (const row of rows) {
    const key = row.credit.category?.trim() || "__uncategorized";
    const group = grouped.get(key) || [];
    group.push(row);
    grouped.set(key, group);
  }
  const categories: LeedStrategyCategory[] = Array.from(grouped.entries()).map(
    ([category, categoryRows]) => {
      const categoryPoints = categoryRows.reduce(
        (sum, row) => sum + row.countedPoints,
        0
      );
      return {
        category,
        rows: categoryRows,
        currentPoints: categoryPoints,
        verifiedSelectedPoints: categoryRows
          .filter(row => row.humanDocumentaryVerified)
          .reduce((sum, row) => sum + row.countedPoints, 0),
        theoreticalExtrasPoints: categoryRows.reduce(
          (sum, row) => sum + row.theoreticalExtrasPoints,
          0
        ),
        selectedHeadroomPoints: categoryRows.reduce(
          (sum, row) => sum + row.selectedHeadroomPoints,
          0
        ),
        selectedCount: categoryRows.filter(
          row => row.pointBearing && row.selected
        ).length,
        prerequisiteCount: categoryRows.filter(
          row => row.credit.creditType === "prerequisite"
        ).length,
        unknownSelectedCount: categoryRows.filter(
          row => row.pointBearing && row.selected && row.scenarioPoints === null
        ).length,
        contributionPercent:
          currentPoints > 0 ? (categoryPoints / currentPoints) * 100 : 0,
      };
    }
  );
  const minimumPoints =
    LEED_LEVELS.find(level => level.id === targetLevel)?.minimumPoints ?? null;
  const hasStrategy = Boolean(
    certification &&
      credits.some(
        credit =>
          String(credit.strategy || credit.requirements || "").trim() ||
          [
            credit.baseScenarioPoints,
            credit.goldScenarioPoints,
            credit.platinumScenarioPoints,
          ].some(value => parseStrategyPoints(value) !== null)
      )
  );
  return {
    hasStrategy,
    targetLevel,
    scenario,
    minimumPoints,
    rows,
    categories,
    initial: initialLeedScenarios(certification, credits),
    sourceSummary: parseLeedSourceSummary(certification?.sourceSummaryJson),
    currentPoints,
    verifiedSelectedPoints,
    unverifiedSelectedPoints: Math.max(
      0,
      currentPoints - verifiedSelectedPoints
    ),
    selectedCount: selectedCredits.length,
    verifiedSelectedCount: selectedCredits.filter(
      row => row.humanDocumentaryVerified
    ).length,
    unknownSelectedCount: selectedCredits.filter(
      row => row.scenarioPoints === null
    ).length,
    overMaximumCount: selectedCredits.filter(row => row.overMaximum).length,
    theoreticalExtrasPoints: rows.reduce(
      (sum, row) => sum + row.theoreticalExtrasPoints,
      0
    ),
    outsideCreditCount: rows.filter(row => row.pointBearing && !row.selected)
      .length,
    unknownOutsideMaximumCount: rows.filter(
      row =>
        row.pointBearing &&
        !row.selected &&
        row.credit.technicalStatus !== "not_applicable" &&
        row.maximumPoints === null
    ).length,
    selectedHeadroomPoints: rows.reduce(
      (sum, row) => sum + row.selectedHeadroomPoints,
      0
    ),
    unknownHeadroomCount: rows.filter(row => row.unknownHeadroom).length,
    prerequisiteCount: prerequisites.length,
    verifiedPrerequisiteCount: prerequisites.filter(
      row => row.humanDocumentaryVerified
    ).length,
    gapToTarget:
      minimumPoints === null
        ? null
        : Math.max(0, minimumPoints - currentPoints),
    materialCount: materials.length,
    humanConformMaterialCount: materials.filter(
      material => material.technicalStatus === "conform"
    ).length,
    installedMaterialCount: materials.filter(
      material => material.recordStatus === "installed"
    ).length,
  };
}
export type LeedStrategySummary = ReturnType<typeof buildLeedStrategySummary>;

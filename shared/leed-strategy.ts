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
  leedSystem?: string | null;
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
  unknownVerifiedSelectedCount: number;
  maximumPoints: number | null;
  knownMaximumPoints: number;
  unknownMaximumCount: number;
  officialMaximumPoints: number | null;
  decisionMaximumPoints: number | null;
  progressPercent: number | null;
  explorePoints: number;
  unknownExploreCount: number;
  alternativeCount: number;
  categoryReviewCount: number;
  contributionPercent: number;
};

/** Verified USGBC Data Centers worksheets; reference, not project eligibility. */
export function leedOfficialMaximumReference(system: string | null | undefined) {
  const version = /^LEED v(4(?:\.1)?) BD\+C:\s*Data Centers\s*$/i.exec(system?.trim() || "")?.[1];
  if (!version) return null;
  return {
    version,
    totalPoints: 110,
    categoryPoints: {
      "Integrative Process": 1,
      "Location and Transportation": 16,
      "Sustainable Sites": 10,
      "Water Efficiency": 11,
      "Energy and Atmosphere": 33,
      "Materials and Resources": 13,
      "Indoor Environmental Quality": 16,
      Innovation: 6,
      "Regional Priority": 4,
    } as Record<string, number>,
    sourceUrl: version === "4.1"
      ? "https://www.usgbc.org/resources/leed-v41-bdc-scorecard"
      : "https://www.usgbc.org/resources/checklist-leed-v4-building-design-and-construction",
  };
}

function normalizedCreditTitle(credit: LeedStrategyCredit) {
  return String(credit.title || "").trim().toLowerCase()
    .replace(/\s*[-–—:·(]\s*(?:option|path|opção|opcao|alternativa)\s+\d+.*$/i, "")
    .replace(/\s+/g, " ");
}

/** Display grouping only: never rewrite the imported category in stored records. */
export function strategyCategoryForCredit(credit: LeedStrategyCredit, system?: string | null) {
  const category = credit.category?.trim() || "__uncategorized";
  if (/^materials? and resources$/i.test(category)) return "Materials and Resources";
  // The CSV's singular MATERIAL AND RESOURCES header is missed by the legacy
  // importer. Repair only exact MR titles in imported Data Centers rows.
  const mrTitles = new Set([
    "storage and collection of recyclables", "building life-cycle impact reduction",
    "environmental product declarations", "sourcing of raw materials", "material ingredients",
    "construction and demolition waste management",
  ]);
  if (category === "Energy and Atmosphere" && Number(credit.sourceRow) > 0 &&
      leedOfficialMaximumReference(system) && mrTitles.has(normalizedCreditTitle(credit)))
    return "Materials and Resources";
  return category;
}

/** Repeated titles / option suffixes are one credit, not independent extra maxima.
 * Unknown identities stay independent and the UI flags alternatives for review.
 * LEED ND location is an alternative to the whole remaining LT category.
 */
function aggregateStrategyRows(rows: LeedStrategyCreditRow[]) {
  const groups = new Map<string, LeedStrategyCreditRow[]>();
  rows.filter(row => row.pointBearing).forEach((row, index) => {
    const key = normalizedCreditTitle(row.credit) || `__row_${index}`;
    groups.set(key, [...(groups.get(key) || []), row]);
  });
  const values = Array.from(groups.values()).map(group => {
    const selected = group.filter(row => row.selected);
    const applicable = group.filter(row => row.credit.technicalStatus !== "not_applicable");
    const knownMaximum = Math.max(0, ...group.map(row => row.maximumPoints ?? 0));
    const unknownMaximum = group.some(row => row.maximumPoints === null);
    const current = Math.max(0, ...selected.map(row => row.countedPoints));
    const verified = Math.max(0, ...selected.filter(row => row.humanDocumentaryVerified).map(row => row.countedPoints));
    const unknownExplore = applicable.length > 0 && (applicable.some(row => row.maximumPoints === null) || selected.some(row => row.scenarioPoints === null));
    const eligibleMaximum = Math.max(0, ...applicable.map(row => row.maximumPoints ?? 0));
    return { knownMaximum, unknownMaximum, current, verified,
      extras: selected.length || unknownExplore ? 0 : eligibleMaximum,
      headroom: selected.length && !unknownExplore ? Math.max(0, eligibleMaximum - current) : 0,
      unknownExplore, alternatives: Math.max(0, group.length - 1) };
  });
  const sum = (key: "knownMaximum" | "current" | "verified" | "extras" | "headroom") => values.reduce((total, value) => total + value[key], 0);
  const ndKey = Array.from(groups.keys()).find(key => /leed for neighbou?rhood development location/.test(key));
  const ndIndex = ndKey ? Array.from(groups.keys()).indexOf(ndKey) : -1;
  let knownMaximum = sum("knownMaximum"), current = sum("current"), verified = sum("verified");
  let extras = sum("extras"), headroom = sum("headroom");
  if (ndIndex >= 0 && values.length > 1) {
    const nd = values[ndIndex];
    knownMaximum = Math.max(nd.knownMaximum, knownMaximum - nd.knownMaximum);
    current = Math.max(nd.current, current - nd.current);
    verified = Math.max(nd.verified, verified - nd.verified);
    // Do not quantify an alternative route as additive spare capacity.
    extras = 0; headroom = 0;
  }
  const unknownMaximumCount = values.filter(value => value.unknownMaximum).length;
  return { knownMaximumPoints: knownMaximum, maximumPoints: unknownMaximumCount ? null : knownMaximum,
    currentPoints: current, verifiedSelectedPoints: verified,
    theoreticalExtrasPoints: extras, selectedHeadroomPoints: headroom,
    explorePoints: extras + headroom,
    unknownExploreCount: values.filter(value => value.unknownExplore).length + (ndIndex >= 0 && values.length > 1 ? 1 : 0),
    unknownMaximumCount, alternativeCount: values.reduce((n, v) => n + v.alternatives, 0) + (ndIndex >= 0 && values.length > 1 ? 1 : 0) };
}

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
  // Imported blanks are projected as 0 by the legacy parser. Not a known zero.
  if (Number(credit.sourceRow) > 0 && !label) return null;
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
  const officialReference = leedOfficialMaximumReference(certification?.leedSystem);
  const grouped = new Map<string, LeedStrategyCreditRow[]>();
  for (const row of rows) {
    if (!row.pointBearing && row.credit.creditType !== "prerequisite") continue;
    const key = strategyCategoryForCredit(row.credit, certification?.leedSystem);
    const group = grouped.get(key) || [];
    group.push(row);
    grouped.set(key, group);
  }
  const categories: LeedStrategyCategory[] = Array.from(grouped.entries()).map(
    ([category, categoryRows]) => {
      const aggregate = aggregateStrategyRows(categoryRows);
      const officialMaximumPoints = officialReference?.categoryPoints[category] ?? null;
      const decisionMaximumPoints = officialMaximumPoints ?? aggregate.maximumPoints;
      return {
        category,
        rows: categoryRows,
        ...aggregate,
        officialMaximumPoints,
        decisionMaximumPoints,
        progressPercent: decisionMaximumPoints !== null && decisionMaximumPoints > 0
          ? (aggregate.currentPoints / decisionMaximumPoints) * 100 : null,
        categoryReviewCount: categoryRows.filter(row => strategyCategoryForCredit(row.credit, certification?.leedSystem) !== row.credit.category?.trim()).length,
        selectedCount: categoryRows.filter(
          row => row.pointBearing && row.selected
        ).length,
        prerequisiteCount: categoryRows.filter(
          row => row.credit.creditType === "prerequisite"
        ).length,
        unknownSelectedCount: categoryRows.filter(
          row => row.pointBearing && row.selected && row.scenarioPoints === null
        ).length,
        unknownVerifiedSelectedCount: categoryRows.filter(row => row.pointBearing && row.selected && row.humanDocumentaryVerified && row.scenarioPoints === null).length,
        contributionPercent: 0,
      };
    }
  );
  const currentPoints = categories.reduce((sum, category) => sum + category.currentPoints, 0);
  const verifiedSelectedPoints = categories.reduce((sum, category) => sum + category.verifiedSelectedPoints, 0);
  const maximumAggregate = {
    knownMaximumPoints: categories.reduce((sum, category) => sum + category.knownMaximumPoints, 0),
    unknownMaximumCount: categories.reduce((sum, category) => sum + category.unknownMaximumCount, 0),
  };
  const maximumPoints = maximumAggregate.unknownMaximumCount ? null : maximumAggregate.knownMaximumPoints;
  for (const category of categories) category.contributionPercent = currentPoints > 0 ? category.currentPoints / currentPoints * 100 : 0;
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
    projectInformationRows: rows.filter(row => !row.pointBearing && row.credit.creditType !== "prerequisite"),
    officialReference,
    ...maximumAggregate,
    maximumPoints,
    decisionMaximumPoints: officialReference?.totalPoints ?? maximumPoints,
    alternativeCount: categories.reduce((sum, category) => sum + category.alternativeCount, 0),
    explorePoints: categories.reduce((sum, category) => sum + category.explorePoints, 0),
    unknownExploreCount: categories.reduce((sum, category) => sum + category.unknownExploreCount, 0),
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
    unknownVerifiedSelectedCount: selectedCredits.filter(row => row.humanDocumentaryVerified && row.scenarioPoints === null).length,
    overMaximumCount: selectedCredits.filter(row => row.overMaximum).length,
    theoreticalExtrasPoints: categories.reduce(
      (sum, category) => sum + category.theoreticalExtrasPoints,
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
    selectedHeadroomPoints: categories.reduce(
      (sum, category) => sum + category.selectedHeadroomPoints,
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

import {
  sin01LeedPoints,
  sin01MonthlyFields,
  type Sin01State,
  type Sin01Month,
} from "./sin01-certifications";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const present = (value: number | null): value is number =>
  value !== null && Number.isFinite(value);
const ratio = (numerator: number | null, denominator: number | null) =>
  present(numerator) && present(denominator) && denominator > 0
    ? numerator / denominator
    : null;
export function monthlySin01Metrics(month: Sin01Month) {
  return {
    pue:
      present(month.totalKwh) &&
      present(month.itKwh) &&
      month.totalKwh >= month.itKwh
        ? ratio(month.totalKwh, month.itKwh)
        : null,
    wue: ratio(
      present(month.waterM3) ? month.waterM3 * 1000 : null,
      month.itKwh
    ),
    freshWaterWue: ratio(
      present(month.freshWaterM3) ? month.freshWaterM3 * 1000 : null,
      month.itKwh
    ),
    ref:
      present(month.renewableKwh) &&
      present(month.totalKwh) &&
      month.renewableKwh <= month.totalKwh
        ? (ratio(month.renewableKwh, month.totalKwh) ?? null)
        : null,
    erf:
      present(month.reusedHeatKwh) &&
      present(month.totalKwh) &&
      month.reusedHeatKwh <= month.totalKwh
        ? ratio(month.reusedHeatKwh, month.totalKwh)
        : null,
  };
}
function pairedRatio(
  months: Sin01Month[],
  numerator:
    | "totalKwh"
    | "waterM3"
    | "freshWaterM3"
    | "renewableKwh"
    | "reusedHeatKwh",
  denominator: "itKwh" | "totalKwh",
  multiplier = 1
) {
  const pairs = months.filter(
    m => present(m[numerator]) && present(m[denominator]) && m[denominator]! > 0
  );
  if (!pairs.length) return null;
  if (numerator === "totalKwh" && pairs.some(m => m.totalKwh! < m.itKwh!))
    return null;
  if (
    (numerator === "renewableKwh" || numerator === "reusedHeatKwh") &&
    pairs.some(m => m[numerator]! > m.totalKwh!)
  )
    return null;
  return (
    (sum(pairs.map(m => m[numerator]!)) * multiplier) /
    sum(pairs.map(m => m[denominator]!))
  );
}
export function annualSin01Metrics(state: Sin01State) {
  const months = state.months;
  const subtotal = (
    key: "totalKwh" | "itKwh" | "waterM3" | "renewableKwh" | "reusedHeatKwh"
  ) => {
    const values = months.map(m => m[key]).filter(present);
    return values.length ? sum(values) : null;
  };
  return {
    pue: pairedRatio(months, "totalKwh", "itKwh"),
    wue: pairedRatio(months, "waterM3", "itKwh", 1000),
    freshWaterWue: pairedRatio(months, "freshWaterM3", "itKwh", 1000),
    ref: pairedRatio(months, "renewableKwh", "totalKwh"),
    erf: pairedRatio(months, "reusedHeatKwh", "totalKwh"),
    completeEnergyMonths: months.filter(
      m =>
        present(m.totalKwh) &&
        present(m.itKwh) &&
        m.itKwh > 0 &&
        m.totalKwh >= m.itKwh
    ).length,
    completeWaterMonths: months.filter(
      m => present(m.waterM3) && present(m.itKwh) && m.itKwh > 0
    ).length,
    completeFreshWaterMonths: months.filter(
      m => present(m.freshWaterM3) && present(m.itKwh) && m.itKwh > 0
    ).length,
    completeRenewableMonths: months.filter(
      m =>
        present(m.renewableKwh) &&
        present(m.totalKwh) &&
        m.totalKwh > 0 &&
        m.renewableKwh <= m.totalKwh
    ).length,
    completeReuseMonths: months.filter(
      m =>
        present(m.reusedHeatKwh) &&
        present(m.totalKwh) &&
        m.totalKwh > 0 &&
        m.reusedHeatKwh <= m.totalKwh
    ).length,
    monthsWithData: months.filter(m =>
      sin01MonthlyFields.some(k => present(m[k]))
    ).length,
    totalKwh: subtotal("totalKwh"),
    itKwh: subtotal("itKwh"),
    waterM3: subtotal("waterM3"),
    renewableKwh: subtotal("renewableKwh"),
    reusedHeatKwh: subtotal("reusedHeatKwh"),
  };
}
/** Existing guide thresholds; indicative only, never an official EU label. */
export const SIN01_EED_GUIDE_THRESHOLDS = {
  pue: [1.15, 1.25, 1.35, 1.5, 1.7, 1.9],
  wue: [0.1, 0.2, 0.4, 0.6, 0.8, 1],
} as const;
export function eedGuideBands(metric: "pue" | "wue") {
  const thresholds = SIN01_EED_GUIDE_THRESHOLDS[metric];
  return Array.from({ length: 7 }, (_, index) => ({
    letter: "ABCDEFG"[index],
    lower: index === 0 ? (metric === "pue" ? 1 : 0) : thresholds[index - 1],
    upper: index === 6 ? null : thresholds[index],
    lowerInclusive: index === 0,
  }));
}
/** Internal comparison using the user's guide, NOT a legal label or European database result. */
export function eedGuideClass(value: number | null, metric: "pue" | "wue") {
  if (!present(value) || value < 0 || (metric === "pue" && value < 1))
    return null;
  const thresholds = SIN01_EED_GUIDE_THRESHOLDS[metric];
  const index = thresholds.findIndex(t => value <= t);
  const classIndex = index < 0 ? 6 : index;
  const nextThreshold = classIndex > 0 ? thresholds[classIndex - 1] : null;
  return {
    letter: "ABCDEFG"[classIndex],
    nextThreshold,
    gap: nextThreshold === null ? null : value - nextThreshold,
  };
}
export function leedSin01Summary(state: Sin01State) {
  const versionSupported = state.installation.leedVersion === "v4.1";
  const complete =
    versionSupported &&
    sin01LeedPoints.every(c => present(state.leedScores[c.id]));
  const filled = sin01LeedPoints
    .map(c => state.leedScores[c.id])
    .filter(present);
  const total = versionSupported && filled.length ? sum(filled) : null;
  const level =
    total === null || !complete
      ? null
      : total >= 80
        ? "Platinum"
        : total >= 60
          ? "Gold"
          : total >= 50
            ? "Silver"
            : total >= 40
              ? "Certified"
              : "Uncertified";
  const target = { Certified: 40, Silver: 50, Gold: 60, Platinum: 80 }[
    state.installation.leedTarget
  ];
  return {
    total,
    complete,
    level,
    target,
    gap: total === null ? null : Math.max(0, target - total),
    isArc: state.installation.leedScoreSource === "arc",
    versionSupported,
    remaining: sin01LeedPoints.map(c => ({
      id: c.id,
      max: c.max,
      points: state.leedScores[c.id],
      remaining:
        state.leedScores[c.id] === null
          ? null
          : c.max - state.leedScores[c.id]!,
    })),
  };
}
export function celeSin01Summary(state: Sin01State) {
  let confirmedThermalKw = 0,
    estimatedThermalKw = 0,
    unknownThermalUnits = 0;
  for (const generator of state.generators) {
    // From 2026, biomass is assessed at installation level; fuel labels do not exclude units.
    if (present(generator.thermalKw)) {
      if (generator.thermalKw >= 3000)
        confirmedThermalKw += generator.thermalKw;
    } else if (
      present(generator.electricKw) &&
      present(generator.efficiency) &&
      generator.efficiency > 0
    ) {
      const estimate = generator.electricKw / generator.efficiency;
      if (estimate >= 3000) estimatedThermalKw += estimate;
    } else unknownThermalUnits++;
  }
  const thermalKw =
    state.generators.length && !unknownThermalUnits
      ? confirmedThermalKw + estimatedThermalKw
      : null;
  const inScopeEstimate =
    confirmedThermalKw > 20000
      ? true
      : thermalKw === null
        ? null
        : thermalKw > 20000;
  let litres = 0,
    proofHvoLitres = 0,
    unprovenHvoLitres = 0,
    unquantifiedLitres = 0,
    kg = 0;
  const evidence = new Set(state.evidence.map(e => e.id));
  for (const batch of state.fuelBatches) {
    litres += batch.litres;
    const zeroRated =
      batch.fuel === "hvo" &&
      batch.zeroRatedConfirmed &&
      !!batch.proofEvidenceId &&
      evidence.has(batch.proofEvidenceId);
    if (batch.fuel === "hvo") {
      if (zeroRated) proofHvoLitres += batch.litres;
      else unprovenHvoLitres += batch.litres;
    }
    if (!zeroRated) {
      const factor =
        batch.factorKgCo2PerLitre ??
        state.installation.approvedFactorKgCo2PerLitre;
      if (factor === null || factor <= 0) unquantifiedLitres += batch.litres;
      else kg += batch.litres * factor;
    }
  }
  const emissionsTonnes =
    state.fuelBatches.length && !unquantifiedLitres ? kg / 1000 : null;
  const planned =
    state.generators.length &&
    state.generators.every(
      g =>
        g.remainingTests !== null &&
        (g.remainingTests === 0 ||
          (g.testDurationHours !== null && g.litresPerHour !== null))
    );
  const remainingTestLitres = planned
    ? sum(
        state.generators.map(
          g =>
            g.remainingTests! *
            (g.testDurationHours ?? 0) *
            (g.litresPerHour ?? 0)
        )
      )
    : null;
  const futureFactor = state.installation.approvedFactorKgCo2PerLitre;
  const baseTonnes =
    emissionsTonnes !== null &&
    remainingTestLitres !== null &&
    (remainingTestLitres === 0 || (futureFactor !== null && futureFactor > 0))
      ? emissionsTonnes + (remainingTestLitres * (futureFactor ?? 0)) / 1000
      : null;
  const emergencies =
    state.generators.length &&
    state.generators.every(
      g =>
        g.pessimisticEmergencyHours !== null &&
        (g.pessimisticEmergencyHours === 0 || g.litresPerHour !== null)
    )
      ? sum(
          state.generators.map(
            g => g.pessimisticEmergencyHours! * (g.litresPerHour ?? 0)
          )
        )
      : null;
  const pessimisticTonnes =
    baseTonnes !== null &&
    emergencies !== null &&
    (emergencies === 0 || (futureFactor !== null && futureFactor > 0))
      ? baseTonnes + (emergencies * (futureFactor ?? 0)) / 1000
      : null;
  const costEur =
    baseTonnes !== null && state.installation.euaPriceEur !== null
      ? baseTonnes * state.installation.euaPriceEur
      : null;
  return {
    thermalKw,
    confirmedThermalKw,
    estimatedThermalKw,
    unknownThermalUnits,
    inScopeEstimate,
    litres,
    proofHvoLitres,
    unprovenHvoLitres,
    emissionsTonnes,
    unquantifiedLitres,
    remainingTestLitres,
    baseTonnes,
    pessimisticTonnes,
    costEur,
  };
}
/** Selected year is the DATA year. Its annual submissions occur in the following year. */
export function deadlinesSin01(year: number, now = Date.now()) {
  const date = new Date(now);
  const today = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  return [
    { id: "cele-rea", regime: "CELE", dueAt: Date.UTC(year + 1, 2, 31) },
    { id: "eed-report", regime: "EED", dueAt: Date.UTC(year + 1, 4, 15) },
    { id: "cele-surrender", regime: "CELE", dueAt: Date.UTC(year + 1, 8, 30) },
  ].map(d => ({
    ...d,
    daysRemaining: Math.round((d.dueAt - today) / 86400000),
  }));
}

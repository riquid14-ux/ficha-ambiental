/**
 * Read-only aggregate of real SIN01 Certificações form data for the selected DATA year.
 * Never contains raw state, notes, owners, URLs, document identifiers, or file bytes.
 * Independent of operation telemetry: no isDemo/hasDemo values are combined here.
 *
 * EED guideClass/nextThreshold/gap are an indicative comparison against the guide,
 * NOT an official EU energy label, legal certification, or European database result.
 * Annual PUE/WUE use weighted numerator/denominator pairs, not monthly averages;
 * coverageMonths explicitly counts complete pairs (0..12). Missing values stay null.
 * PUE is dimensionless; WUE is L/kWh; energy is kWh; water is m³; fractions are 0..1.
 * nextThreshold/gap refer to the next better guide class and are null for class A.
 * LEED source is the form's controlled value (estimate or arc), not a URL.
 * CELE unknownUnits maps the calculation helper's unknownThermalUnits.
 * Months contain at most 12 unique, ordered calendar months; no fabricated readings.
 * A notes-only/default draft is returned by its DashboardSource as empty/data:null.
 */
export interface DashboardCertificationSummary {
  year: number;
  revision: number;
  updatedAt: number | null;
  pue: {
    value: number | null;
    coverageMonths: number;
    guideClass: string | null;
    nextThreshold: number | null;
    gap: number | null;
  };
  wue: {
    value: number | null;
    coverageMonths: number;
    guideClass: string | null;
    nextThreshold: number | null;
    gap: number | null;
  };
  renewableFraction: number | null;
  reusedHeatFraction: number | null;
  months: {
    month: number;
    pue: number | null;
    wue: number | null;
    totalKwh: number | null;
    itKwh: number | null;
    waterM3: number | null;
  }[];
  leed: {
    points: number | null;
    target: number;
    gap: number | null;
    level: string | null;
    complete: boolean;
    source: string;
  };
  cele: {
    thermalKw: number | null;
    emissionsTonnes: number | null;
    unknownUnits: number;
    unquantifiedLitres: number;
  };
  evidenceCount: number;
  checks: { total: number; validated: number; pending: number };
}

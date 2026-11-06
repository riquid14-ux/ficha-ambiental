import { TRPCError } from "@trpc/server";
import type { DashboardCertificationSummary } from "../shared/dashboard-certification-summary";
import {
  annualSin01Metrics,
  monthlySin01Metrics,
  eedGuideClass,
  leedSin01Summary,
  celeSin01Summary,
} from "../shared/sin01-certification-calculations";
import type { Sin01Workspace } from "../shared/sin01-certifications";

export const DASHBOARD_CERTIFICATION_MAX_MONTHS = 12;
export const DASHBOARD_CERTIFICATION_MAX_BYTES = 16 * 1024;
const finite = (value: number | null): number | null =>
  value !== null && Number.isFinite(value) ? value : null;
const oversized = (): never => {
  throw new TRPCError({ code: "PAYLOAD_TOO_LARGE" });
};

/** Pure allowlisted projection. The reader validates persisted state; no raw state is emitted. */
export function buildDashboardCertificationSummary(
  workspace: Sin01Workspace
): DashboardCertificationSummary | null {
  const { state } = workspace;
  // Never silently truncate the annual calculation or return misleading partial totals.
  if (
    state.months.length > DASHBOARD_CERTIFICATION_MAX_MONTHS ||
    state.generators.length > 200 ||
    state.fuelBatches.length > 1000 ||
    state.checks.length > 50 ||
    state.evidence.length > 200
  )
    oversized();
  if (
    state.months.some(
      m => !Number.isInteger(m.month) || m.month < 1 || m.month > 12
    ) ||
    new Set(state.months.map(m => m.month)).size !== state.months.length
  )
    throw new Error("Invalid certification months");

  const annual = annualSin01Metrics(state);
  const leed = leedSin01Summary(state);
  const cele = celeSin01Summary(state);
  // Default months/checklist and a saved note are not measured/calculated data.
  const hasData =
    annual.monthsWithData > 0 ||
    Object.values(state.leedScores).some(value => finite(value) !== null) ||
    state.generators.length > 0 ||
    state.fuelBatches.length > 0 ||
    state.evidence.length > 0 ||
    state.checks.some(check => check.status !== "todo");
  if (!hasData) return null;

  const guide = (
    value: number | null,
    coverageMonths: number,
    metric: "pue" | "wue"
  ): DashboardCertificationSummary["pue"] => {
    const safeValue = finite(value);
    const comparison = eedGuideClass(safeValue, metric);
    return {
      value: safeValue,
      coverageMonths,
      guideClass: comparison?.letter ?? null,
      nextThreshold: finite(comparison?.nextThreshold ?? null),
      gap: finite(comparison?.gap ?? null),
    };
  };
  const validated = state.checks.filter(
    check => check.status === "validated"
  ).length;
  const summary: DashboardCertificationSummary = {
    year: workspace.year,
    revision: workspace.revision,
    updatedAt: finite(workspace.updatedAt),
    pue: guide(annual.pue, annual.completeEnergyMonths, "pue"),
    wue: guide(annual.wue, annual.completeWaterMonths, "wue"),
    renewableFraction: finite(annual.ref),
    reusedHeatFraction: finite(annual.erf),
    months: [...state.months]
      .sort((a, b) => a.month - b.month)
      .map(month => {
        const metrics = monthlySin01Metrics(month);
        return {
          month: month.month,
          pue: finite(metrics.pue),
          wue: finite(metrics.wue),
          totalKwh: finite(month.totalKwh),
          itKwh: finite(month.itKwh),
          waterM3: finite(month.waterM3),
        };
      }),
    leed: {
      points: finite(leed.total),
      target: leed.target,
      gap: finite(leed.gap),
      level: leed.level,
      complete: leed.complete,
      source: state.installation.leedScoreSource,
    },
    cele: {
      thermalKw: finite(cele.thermalKw),
      emissionsTonnes: finite(cele.emissionsTonnes),
      unknownUnits: cele.unknownThermalUnits,
      unquantifiedLitres: cele.unquantifiedLitres,
    },
    evidenceCount: state.evidence.length,
    checks: {
      total: state.checks.length,
      validated,
      pending: state.checks.length - validated,
    },
  };
  if (
    Buffer.byteLength(JSON.stringify(summary), "utf8") >
    DASHBOARD_CERTIFICATION_MAX_BYTES
  )
    oversized();
  return summary;
}

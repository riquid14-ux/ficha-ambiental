import type { DashboardOperationData } from "../shared/dashboard-intelligence";
import { numericValue } from "../shared/kpi-forecast";

export const OPERATION_CHART_POINT_LIMIT = 400;
type Reading = {
  metricCode: string;
  unit: string;
  granularity?: string;
  measuredAt: number;
  value: unknown;
  isDemo: boolean;
};

/** Display readings only. No interpolation, summation or causal inference. */
export function buildDashboardOperationSeries(
  readings: readonly Reading[]
): NonNullable<DashboardOperationData["series"]> {
  const groups = new Map<
    string,
    { code: string; unit: string; granularity: string; points: Reading[] }
  >();
  for (const reading of readings) {
    if (
      !reading.metricCode ||
      typeof reading.measuredAt !== "number" ||
      !Number.isFinite(reading.measuredAt)
    )
      continue;
    const code = reading.metricCode;
    const granularity = reading.granularity || "unknown";
    const key = JSON.stringify([code, reading.unit, granularity]);
    const group = groups.get(key) || {
      code,
      unit: reading.unit,
      granularity,
      points: [],
    };
    group.points.push(reading);
    groups.set(key, group);
  }
  return Array.from(groups.values()).map(group => {
    const ordered = group.points
      .slice()
      .sort((a, b) => a.measuredAt - b.measuredAt);
    return {
      code: group.code,
      unit: group.unit,
      granularity: group.granularity,
      totalPoints: ordered.length,
      truncated: ordered.length > OPERATION_CHART_POINT_LIMIT,
      points: ordered.slice(-OPERATION_CHART_POINT_LIMIT).map(reading => ({
        date: reading.measuredAt,
        value: numericValue(reading.value),
        isDemo: reading.isDemo,
      })),
    };
  });
}

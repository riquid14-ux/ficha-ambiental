import { describe, expect, it } from "vitest";
import {
  buildDashboardOperationSeries,
  OPERATION_CHART_POINT_LIMIT,
} from "./dashboard-operation-series";

const reading = (value: unknown, measuredAt = 1, extra = {}) => ({
  metricCode: "site_energy_kwh_daily",
  unit: "kWh",
  granularity: "diario",
  measuredAt,
  value,
  isDemo: false,
  ...extra,
});

describe("operational dashboard chart readings", () => {
  it("keeps units separate and never converts kWh to MWh implicitly", () => {
    const result = buildDashboardOperationSeries([
      reading("1200"),
      reading("1.2", 2, { unit: "MWh" }),
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].points[0].value).toBe(1200);
    expect(result[1]).toMatchObject({
      unit: "MWh",
      points: [{ date: 2, value: 1.2, isDemo: false }],
    });
  });
  it("does not combine daily and hourly readings of the same metric", () => {
    const result = buildDashboardOperationSeries([
      reading("4"),
      reading("3", 1, { granularity: "horario" }),
    ]);
    expect(result).toHaveLength(2);
    expect(result.map(row => row.granularity)).toEqual(["diario", "horario"]);
  });
  it("orders timestamps without modifying the original records or summing ratios", () => {
    const input = [
      reading("1.2", 20, { metricCode: "pue" }),
      reading("1.1", 10, { metricCode: "pue" }),
    ];
    expect(buildDashboardOperationSeries(input)[0].points).toEqual([
      { date: 10, value: 1.1, isDemo: false },
      { date: 20, value: 1.2, isDemo: false },
    ]);
    expect(input[0].measuredAt).toBe(20);
  });
  it("retains zero, null gaps and demo provenance independently", () => {
    const points = buildDashboardOperationSeries([
      reading("0", 1),
      reading("", 2),
      reading("invalid", 3),
      reading("1,25", 4, { isDemo: true }),
    ])[0].points;
    expect(points.map(point => point.value)).toEqual([0, null, null, 1.25]);
    expect(points.map(point => point.isDemo)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });
  it("exposes a recropped latest reading window instead of silently claiming full-year coverage", () => {
    const input = Array.from(
      { length: OPERATION_CHART_POINT_LIMIT + 3 },
      (_, index) => reading(index, index)
    );
    const result = buildDashboardOperationSeries(input)[0];
    expect(result.totalPoints).toBe(OPERATION_CHART_POINT_LIMIT + 3);
    expect(result.truncated).toBe(true);
    expect(result.points).toHaveLength(OPERATION_CHART_POINT_LIMIT);
    expect(result.points[0].date).toBe(3);
    expect(result.points[result.points.length - 1].date).toBe(
      OPERATION_CHART_POINT_LIMIT + 2
    );
  });
  it("keeps the exact complete window at the limit and rejects undated rows", () => {
    const input = Array.from(
      { length: OPERATION_CHART_POINT_LIMIT },
      (_, index) => reading(index, index)
    );
    const result = buildDashboardOperationSeries([
      ...input,
      reading(12, NaN),
      reading(13, Infinity),
      reading(14, 4, { metricCode: "" }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].truncated).toBe(false);
    expect(result[0].totalPoints).toBe(OPERATION_CHART_POINT_LIMIT);
  });
  it("does not fabricate a series when there are no readings", () => {
    expect(buildDashboardOperationSeries([])).toEqual([]);
  });
});

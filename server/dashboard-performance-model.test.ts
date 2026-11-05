import { describe, expect, it } from "vitest";
import type {
  DashboardKpiData,
  DashboardOperationData,
  DashboardProjectSnapshot,
} from "../shared/dashboard-intelligence";
import {
  galleryPage,
  operationGalleryOptions,
  operationPlotWindow,
  operationSeries,
  performanceMetricOptions,
  wasteStreamRows,
} from "../client/src/components/dashboard/dashboard-performance-model";
import {
  metricComparison,
  metricKey,
  metricSeries,
  metricWeeks,
} from "../client/src/components/dashboard/dashboard-intelligence-model";
function metric(
  id: number,
  category = "water",
  unit = "m³"
): DashboardKpiData["metrics"][number] {
  return {
    id,
    category,
    unit,
    name: `Métrica ${id}`,
    nameEn: `Metric ${id}`,
    aggregation: category === "workforce" ? "sum" : "average",
    series: [
      { week: 42, value: 0, contributors: 1 },
      { week: 44, value: id, contributors: 2 },
    ],
    latestValue: id,
    latestWeek: 44,
  };
}
function project(
  id: number,
  metrics: DashboardKpiData["metrics"] = []
): DashboardProjectSnapshot {
  const none = { state: "disabled" as const, data: null };
  return {
    id,
    code: `SIN0${id}`,
    name: `Projeto ${id}`,
    enabledModules: "[]",
    pmAccessModules: null,
    phases: none,
    weekly: none,
    monthly: none,
    kpi: {
      state: "ready",
      data: { metrics, submittedWeeks: 2, contributionCount: 3 },
    },
    waste: none,
    leed: none,
    siteReports: none,
    operation: none,
    reporting: none,
    calendar: none,
  };
}
const operation = (
  series: NonNullable<DashboardOperationData["series"]> = []
): DashboardOperationData => ({
  metrics: [],
  pueSeries: [],
  hasDemo: false,
  coverage: null,
  series,
});
const point = (value: number | null = 1, date = 100) => ({
  date,
  value,
  isDemo: false,
});
describe("performance gallery exact-data model", () => {
  it("selects diverse observed categories first and never renders hundreds of metrics at once", () => {
    const options = performanceMetricOptions([
      project(2, [
        metric(1),
        metric(2),
        metric(3, "energy", "kWh"),
        metric(4, "workforce", "pessoas"),
        metric(5, "incidents", "N.º"),
        ...Array.from({ length: 100 }, (_, i) => metric(i + 6)),
      ]),
    ]);
    const gallery = galleryPage(options, 0);
    expect(gallery.rows).toHaveLength(6);
    expect(new Set(gallery.rows.map(row => row.category))).toEqual(
      new Set(["water", "energy", "workforce", "safety"])
    );
    expect(galleryPage(options, 999).current).toBe(gallery.pages - 1);
    expect(new Set(options.map(option => option.key)).size).toBe(105);
  });
  it("retains weekly headcounts and ratios, not annual sums, and separates incompatible units", () => {
    const p = project(2, [
      metric(1, "workforce", "pessoas"),
      metric(2, "energy", "rácio"),
      { ...metric(1, "workforce", "pessoas"), unit: "h" },
    ]);
    const options = performanceMetricOptions([p]);
    expect(options).toHaveLength(3);
    const workers = options.find(
      option => option.metric.unit === "pessoas"
    )!.metric;
    expect(workers.series.map(point => point.value)).toEqual([0, 1]);
    expect(metricSeries(workers)[1].value).toBeNull();
    expect(workers.latestValue).toBe(1);
  });
  it("uses only the common metric week and leaves missing projects null, never zero", () => {
    const a = project(2, [metric(1)]),
      b = project(3, [
        {
          ...metric(1),
          series: [
            { week: 42, value: 8, contributors: 3 },
            { week: 45, value: 9, contributors: 2 },
          ],
        },
      ]),
      c = project(4);
    const key = metricKey(metric(1));
    expect(metricWeeks([a, b, c], key).common).toBe(42);
    expect(metricComparison([a, b, c], key, 42).map(row => row.value)).toEqual([
      0,
      8,
      null,
    ]);
    expect(metricComparison([a, b, c], key, 44).map(row => row.value)).toEqual([
      1,
      null,
      null,
    ]);
  });
  it("never exposes restricted KPI or waste payloads", () => {
    const p = project(2, [metric(999)]);
    p.kpi.state = "restricted";
    p.waste = {
      state: "restricted",
      data: {
        records: 1,
        tonnes: 999,
        invalid: 0,
        streams: [{ code: "SECRET", name: "SECRET", tonnes: 999 }],
        months: [],
        destinations: [],
      },
    };
    expect(performanceMetricOptions([p])).toEqual([]);
    expect(wasteStreamRows([p])).toEqual([]);
  });
  it("keeps operation codes, units and granularities separate and preserves exact dates, values and demo flags", () => {
    const data = operation([
      {
        code: "pue",
        unit: "rácio",
        granularity: "diario",
        points: [point(1.23, 200), { ...point(null, 100), isDemo: true }],
        totalPoints: 2,
        truncated: false,
      },
      {
        code: "pue",
        unit: "rácio",
        granularity: "quinze_minutos",
        points: [point(1.25)],
        totalPoints: 1,
        truncated: false,
      },
      {
        code: "pue",
        unit: "%",
        granularity: "diario",
        points: [point(123)],
        totalPoints: 1,
        truncated: false,
      },
      {
        code: "wue",
        unit: "L/kWh",
        granularity: "diario",
        points: [point(0.2, 201)],
        totalPoints: 1,
        truncated: false,
      },
    ]);
    const series = operationSeries(data);
    expect(series).toHaveLength(4);
    expect(series[0].points).toEqual([
      { ...point(null, 100), isDemo: true },
      point(1.23, 200),
    ]);
    expect(series[3].points[0].date).toBe(201);
  });
  it("prioritises six real SIN01 graphs across PUE, WUE, energy, temperatures and cooling", () => {
    const codes = [
      "pue",
      "wue_reportado",
      "site_energy_kwh_daily",
      "it_energy_kwh_daily",
      "seawater_intake_temp_c",
      "seawater_return_temp_c",
      "seawater_flow_lps",
    ];
    const data = operation(
      codes.map(code => ({
        code,
        unit: code,
        granularity: "diario",
        points: [point()],
        totalPoints: 1,
        truncated: false,
      }))
    );
    expect(
      galleryPage(operationGalleryOptions(data), 0).rows.map(
        series => series.code
      )
    ).toEqual([
      "pue",
      "wue_reportado",
      "site_energy_kwh_daily",
      "seawater_intake_temp_c",
      "seawater_flow_lps",
      "it_energy_kwh_daily",
    ]);
  });
  it("limits only a contiguous recent window without decimation or hidden averaging, preserving total source coverage", () => {
    const points = Array.from({ length: 12000 }, (_, date) =>
      point(date / 17, date)
    );
    const window = operationPlotWindow(points);
    expect(window.total).toBe(12000);
    expect(window.limited).toBe(true);
    expect(window.points).toEqual(points.slice(-400));
    const data = operation([
      {
        code: "pue",
        unit: "rácio",
        granularity: "diario",
        points: points.slice(-400),
        totalPoints: 12000,
        truncated: true,
      },
    ]);
    expect(operationSeries(data)[0]).toMatchObject({
      totalPoints: 12000,
      truncated: true,
    });
  });
  it("supports old PUE payloads without inventing cadence or plotting undated snapshots", () => {
    const data: DashboardOperationData = {
      pueSeries: [{ date: 200, value: 1.1, isDemo: true }],
      metrics: [
        { code: "PUE", unit: "", value: 1.1, measuredAt: null, isDemo: true },
        {
          code: "wue_reportado",
          unit: "L/kWh",
          value: 0.2,
          measuredAt: null,
          isDemo: false,
        },
      ],
      hasDemo: true,
      coverage: null,
    };
    expect(operationSeries(data)).toEqual([
      {
        code: "pue",
        unit: "",
        granularity: "",
        points: [{ date: 200, value: 1.1, isDemo: true }],
      },
    ]);
  });
});

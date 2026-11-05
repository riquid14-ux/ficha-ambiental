import type {
  DashboardKpiData,
  DashboardOperationData,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import {
  metricOptions,
  readable,
  selectedMetrics,
} from "./dashboard-intelligence-model";

type Metric = DashboardKpiData["metrics"][number];
export const PERFORMANCE_CATEGORIES = [
  "water",
  "energy",
  "workforce",
  "safety",
  "other",
] as const;
export type PerformanceCategory = (typeof PERFORMANCE_CATEGORIES)[number];
export const PERFORMANCE_CATEGORY_LABELS: Record<PerformanceCategory, string> =
  {
    water: "Água",
    energy: "Energia",
    workforce: "Trabalhadores",
    safety: "Segurança",
    other: "Outras métricas",
  };
export const GALLERY_PAGE_SIZE = 6;
export const OPERATION_WINDOW_SIZE = 400;
export function performanceCategory(
  metric: Pick<Metric, "category">
): PerformanceCategory {
  const category = metric.category.toLowerCase();
  if (["water", "agua", "água"].includes(category)) return "water";
  if (["energy", "energia", "fuel", "generators"].includes(category))
    return "energy";
  if (["workforce", "workers", "trabalhadores"].includes(category))
    return "workforce";
  if (["incidents", "safety", "seguranca", "segurança"].includes(category))
    return "safety";
  return "other";
}
export function hasObservations(points: readonly { value: number | null }[]) {
  return points.some(
    point => point.value !== null && Number.isFinite(point.value)
  );
}
/** Round-robin categories: six distinct metrics, not a sum or a synthetic KPI. */
export function performanceMetricOptions(projects: DashboardProjectSnapshot[]) {
  const options = metricOptions(projects).map(option => ({
    ...option,
    category: performanceCategory(option.metric),
    observed: selectedMetrics(projects, option.key).some(
      entry => entry.metric && hasObservations(entry.metric.series)
    ),
  }));
  const result: typeof options = [];
  for (const observed of [true, false]) {
    const buckets = PERFORMANCE_CATEGORIES.map(category =>
      options.filter(
        option => option.category === category && option.observed === observed
      )
    );
    while (buckets.some(bucket => bucket.length)) {
      for (const bucket of buckets) {
        const option = bucket.shift();
        if (option) result.push(option);
      }
    }
  }
  return result;
}
export function galleryPage<T>(options: T[], page: number) {
  const pages = Math.max(1, Math.ceil(options.length / GALLERY_PAGE_SIZE));
  const current = Math.min(Math.max(0, page), pages - 1);
  return {
    rows: options.slice(
      current * GALLERY_PAGE_SIZE,
      (current + 1) * GALLERY_PAGE_SIZE
    ),
    current,
    pages,
    total: options.length,
  };
}
export interface PerformanceOperationSeries {
  code: string;
  unit: string;
  granularity: string;
  points: { date: number; value: number | null; isDemo: boolean }[];
  totalPoints?: number;
  truncated?: boolean;
}
// Structural extension allows the parent to add the optional contract without coupling
// this component to a backend change. Codes, units and granularities are NEVER merged.
type OperationWithSeries = DashboardOperationData & {
  series?: PerformanceOperationSeries[];
};
export function operationSeries(
  data: OperationWithSeries
): PerformanceOperationSeries[] {
  const groups = new Map<string, PerformanceOperationSeries>();
  for (const series of data.series ?? []) {
    const key = operationSeriesKey(series);
    const group = groups.get(key) ?? {
      code: series.code,
      unit: series.unit,
      granularity: series.granularity,
      points: [],
    };
    group.points.push(...series.points);
    group.totalPoints =
      (group.totalPoints ?? 0) + (series.totalPoints ?? series.points.length);
    group.truncated = group.truncated || series.truncated;
    groups.set(key, group);
  }
  // Compatibility only: do not infer a daily/hourly cadence from legacy timestamps.
  if (
    !Array.from(groups.values()).some(
      series => series.code.toLowerCase() === "pue"
    ) &&
    data.pueSeries.length
  ) {
    const metric = data.metrics.find(
      metric => metric.code.toLowerCase() === "pue"
    );
    const series = {
      code: "pue",
      unit: metric?.unit ?? "",
      granularity: "",
      points: data.pueSeries.map(point => ({ ...point })),
    };
    groups.set(operationSeriesKey(series), series);
  }
  // A legacy snapshot is one observation, not an invented curve. Undated readings
  // remain in the source snapshot table and are never plotted at epoch zero.
  for (const metric of data.metrics) {
    if (
      !Array.from(groups.values()).some(
        series => series.code === metric.code && series.unit === metric.unit
      ) &&
      !(
        metric.code.toLowerCase() === "pue" &&
        Array.from(groups.values()).some(
          series =>
            series.code.toLowerCase() === "pue" && series.unit === metric.unit
        )
      ) &&
      metric.measuredAt !== null &&
      Number.isFinite(metric.measuredAt)
    ) {
      const series = {
        code: metric.code,
        unit: metric.unit,
        granularity: "",
        points: [
          {
            date: metric.measuredAt,
            value: metric.value,
            isDemo: metric.isDemo,
          },
        ],
      };
      groups.set(operationSeriesKey(series), series);
    }
  }
  return Array.from(groups.values()).map(series => ({
    ...series,
    points: series.points
      .filter(point => Number.isFinite(point.date))
      .sort((a, b) => a.date - b.date),
  }));
}
export function operationSeriesKey(
  series: Pick<PerformanceOperationSeries, "code" | "unit" | "granularity">
) {
  return JSON.stringify([series.code, series.unit, series.granularity]);
}
function operationCategory(code: string): string {
  const normalized = code.toLowerCase();
  if (/^pue(?:_|$)/.test(normalized)) return "pue";
  if (/^wue(?:_|$)/.test(normalized)) return "wue";
  if (/energy|power/.test(normalized)) return "energy";
  if (/temp|delta_t|approach/.test(normalized)) return "temperature";
  if (/flow|cool|cop|thermal/.test(normalized)) return "cooling";
  return "other";
}
export function operationGalleryOptions(data: OperationWithSeries) {
  const options = operationSeries(data);
  const result: PerformanceOperationSeries[] = [];
  for (const observed of [true, false]) {
    const buckets = [
      "pue",
      "wue",
      "energy",
      "temperature",
      "cooling",
      "other",
    ].map(category =>
      options.filter(
        series =>
          operationCategory(series.code) === category &&
          hasObservations(series.points) === observed
      )
    );
    while (buckets.some(bucket => bucket.length)) {
      for (const bucket of buckets) {
        const series = bucket.shift();
        if (series) result.push(series);
      }
    }
  }
  return result;
}
/** A contiguous recent source window, not decimation, averaging or interpolation. */
export function operationPlotWindow(
  points: PerformanceOperationSeries["points"]
) {
  return {
    points: points.slice(-OPERATION_WINDOW_SIZE),
    total: points.length,
    limited: points.length > OPERATION_WINDOW_SIZE,
  };
}
export function wasteStreamRows(projects: DashboardProjectSnapshot[]) {
  const streams = new Map<string, { name: string; value: number }>();
  for (const project of projects)
    for (const stream of readable(project.waste)?.streams ?? []) {
      const key = JSON.stringify([stream.code, stream.name]);
      const existing = streams.get(key);
      streams.set(key, {
        name: `${stream.code} · ${stream.name}`,
        value: (existing?.value ?? 0) + stream.tonnes,
      });
    }
  return Array.from(streams.values()).sort((a, b) => b.value - a.value);
}

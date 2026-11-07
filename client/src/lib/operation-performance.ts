import {
  aggregateOperationReadings,
  operationPeriodAt,
  operationPeriodLabel,
  operationReadingNumber,
  type OperationGrouping,
  type OperationReading,
} from "./operation-time-series";

export type PerformanceSettings = {
  configurationMode?: string | null;
  electricityCarbonFactorKgKwh?: unknown;
  targetPue?: unknown;
  maxPue?: unknown;
  targetWueLkwh?: unknown;
};
export type PerformancePoint = {
  at: number;
  x: number;
  y: number;
  isDemo: boolean;
  wueSource: "calculated" | "reported";
};
export const TEMPORAL_FIELDS = [
  "siteEnergy",
  "itEnergy",
  "sitePower",
  "itPower",
  "waterM3",
  "potableWaterM3",
  "industrialWaterM3",
  "carbonKg",
] as const;
export type TemporalField = (typeof TEMPORAL_FIELDS)[number];
export type TemporalRow = { at: number; date: string } & Record<
  TemporalField,
  number | null
>;

export function buildPueWuePairs(
  readings: OperationReading[],
  granularity: "diario" | "quinze_minutos"
): PerformancePoint[] {
  // Separate demonstration from non-demonstration before pairing; never join a
  // real PUE to a demonstration WUE even when their timestamps match.
  const groups = new Map<
    string,
    { at: number; isDemo: boolean; values: Record<string, number> }
  >();
  const codes =
    granularity === "diario"
      ? ["pue", "wue_calculated_daily", "wue_reportado"]
      : ["pue_15m", "wue_15m"];
  for (const reading of readings) {
    const value = operationReadingNumber(reading.value);
    if (
      reading.granularity !== granularity ||
      reading.dataQuality === "invalid" ||
      value === null ||
      value < 0 ||
      !Number.isFinite(Number(reading.measuredAt)) ||
      !codes.includes(reading.metricCode)
    )
      continue;
    const at =
      granularity === "diario"
        ? operationPeriodAt(Number(reading.measuredAt), "dia")
        : Number(reading.measuredAt);
    const isDemo = Boolean(reading.isDemo);
    const key = `${at}:${isDemo}`;
    const group = groups.get(key) || { at, isDemo, values: {} };
    group.values[reading.metricCode] = value;
    groups.set(key, group);
  }
  return Array.from(groups.values())
    .flatMap(({ at, isDemo, values }) => {
      const x = values[codes[0]];
      const calculated =
        granularity === "diario" ? values.wue_calculated_daily : undefined;
      const y = calculated ?? values[codes[granularity === "diario" ? 2 : 1]];
      return Number.isFinite(x) && x > 0 && Number.isFinite(y)
        ? [
            {
              at,
              x,
              y,
              isDemo,
              wueSource:
                calculated !== undefined
                  ? ("calculated" as const)
                  : ("reported" as const),
            },
          ]
        : [];
    })
    .sort((left, right) => left.at - right.at);
}

function nextPeriod(at: number, grouping: OperationGrouping) {
  const date = new Date(at);
  if (grouping === "hora") return at + 3_600_000;
  if (grouping === "dia") return at + 86_400_000;
  if (grouping === "semana") return at + 7 * 86_400_000;
  if (grouping === "mes")
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  return Date.UTC(date.getUTCFullYear() + 1, 0, 1);
}

export function buildOperationTemporalSeries(
  readings: OperationReading[],
  grouping: OperationGrouping,
  settings: PerformanceSettings | null | undefined,
  locale = "pt-PT"
) {
  const factorValue = operationReadingNumber(
    settings?.electricityCarbonFactorKgKwh
  );
  const factor = factorValue !== null && factorValue >= 0 ? factorValue : null;
  const rows = aggregateOperationReadings(readings, grouping, locale);
  const atMap = new Map(rows.map(row => [Number(row.at), row]));
  const points: TemporalRow[] = [];
  if (rows.length) {
    // Null buckets expose missing periods but are never readings or zeros.
    // A bounded range avoids unbounded work for corrupted timestamps.
    const first = Number(rows[0].at);
    const last = Number(rows[rows.length - 1].at);
    let at = first;
    for (
      let count = 0;
      at <= last && count < 5000;
      count++, at = nextPeriod(at, grouping)
    ) {
      const row = atMap.get(at);
      const point = Object.fromEntries(
        TEMPORAL_FIELDS.map(field => [
          field,
          operationReadingNumber(row?.[field]),
        ])
      ) as Record<TemporalField, number | null>;
      point.carbonKg =
        grouping !== "hora" && factor !== null && point.siteEnergy !== null
          ? point.siteEnergy * factor
          : null;
      points.push({
        at,
        date: operationPeriodLabel(at, grouping, locale),
        ...point,
      });
    }
  }
  const dailyOrHourly = readings.filter(
    reading =>
      reading.granularity ===
        (grouping === "hora" ? "quinze_minutos" : "diario") &&
      reading.dataQuality !== "invalid" &&
      operationReadingNumber(reading.value) !== null
  );
  return {
    points,
    factor,
    illustrative: settings?.configurationMode === "illustrative",
    hasDemo: dailyOrHourly.some(row => row.isDemo),
    truncated:
      rows.length > 0 &&
      points.length > 0 &&
      points[points.length - 1].at < Number(rows[rows.length - 1].at),
  };
}

export function operationSettingsHref(
  section: "eficiencia" | "fontes"
): string {
  return `/admin?tab=operacao&section=${section}`;
}

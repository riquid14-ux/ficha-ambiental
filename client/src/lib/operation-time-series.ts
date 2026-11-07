export type OperationGrouping = "hora" | "dia" | "semana" | "mes" | "ano";
export type OperationReading = {
  metricCode: string;
  value: unknown;
  measuredAt: number;
  granularity?: string;
  dataQuality: string;
  isDemo?: boolean;
  source?: string;
};

const AVERAGE_FIELDS: Record<string, string> = {
  pue: "pue",
  pue_15m: "pue",
  seawater_intake_temp_c: "seawaterTemperature",
  seawater_intake_15m_c: "seawaterTemperature",
  seawater_return_temp_c: "seawaterReturn",
  seawater_flow_lps: "seawaterFlow",
  seawater_flow_15m_lps: "seawaterFlow",
  seawater_pumping_cop: "cop",
  site_power_15m_kw: "sitePower",
  it_power_15m_kw: "itPower",
};
const TOTAL_FIELDS: Record<string, string> = {
  site_energy_kwh_daily: "siteEnergy",
  it_energy_kwh_daily: "itEnergy",
  esw_energy_kwh_daily: "eswEnergy",
  water_consumption_m3_daily: "waterM3",
  water_potable_m3_daily: "potableWaterM3",
  water_industrial_m3_daily: "industrialWaterM3",
};

export function operationReadingNumber(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && !value.trim())
  )
    return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// Daily reports and manual readings use UTC reporting dates. Never group by a
// short display label (01/01 in two different years must remain two periods).
export function operationPeriodAt(
  timestamp: number,
  grouping: OperationGrouping
): number {
  const date = new Date(timestamp);
  if (grouping === "hora")
    return Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours()
    );
  if (grouping === "dia")
    return Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate()
    );
  if (grouping === "semana")
    return Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() - ((date.getUTCDay() + 6) % 7)
    );
  if (grouping === "mes")
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  return Date.UTC(date.getUTCFullYear(), 0, 1);
}

export function operationPeriodLabel(
  at: number,
  grouping: OperationGrouping,
  locale = "pt-PT"
): string {
  // Hourly telemetry is displayed in the user's local timezone; reporting dates
  // retain their UTC date in both languages.
  if (grouping === "hora")
    return new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(at);
  if (grouping === "ano") return String(new Date(at).getUTCFullYear());
  const label = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    ...(grouping === "mes"
      ? ({ month: "short", year: "numeric" } as const)
      : ({ day: "2-digit", month: "2-digit", year: "numeric" } as const)),
  }).format(at);
  return grouping === "semana"
    ? `${locale.startsWith("en") ? "Week of" : "Semana de"} ${label}`
    : label;
}

export function aggregateOperationReadings(
  readings: OperationReading[],
  grouping: OperationGrouping,
  locale = "pt-PT"
) {
  const requiredGranularity = grouping === "hora" ? "quinze_minutos" : "diario";
  const byPeriod = new Map<number, Record<string, number | string>>();
  for (const reading of readings) {
    const value = operationReadingNumber(reading.value);
    if (
      reading.granularity !== requiredGranularity ||
      reading.dataQuality === "invalid" ||
      value === null ||
      !Number.isFinite(Number(reading.measuredAt))
    )
      continue;
    const totalField = TOTAL_FIELDS[reading.metricCode];
    const averageField = AVERAGE_FIELDS[reading.metricCode];
    if (!totalField && !averageField) continue;
    const at = operationPeriodAt(Number(reading.measuredAt), grouping);
    const row = byPeriod.get(at) || {
      date: operationPeriodLabel(at, grouping, locale),
      at,
    };
    if (totalField) row[totalField] = Number(row[totalField] ?? 0) + value;
    if (averageField) {
      const countField = `${averageField}Count`;
      const count = Number(row[countField] ?? 0);
      row[averageField] =
        (Number(row[averageField] ?? 0) * count + value) / (count + 1);
      row[countField] = count + 1;
    }
    byPeriod.set(at, row);
  }
  return Array.from(byPeriod.values()).sort(
    (left, right) => Number(left.at) - Number(right.at)
  );
}

export function pairOperationReadings(
  readings: OperationReading[],
  xMetricCode: string,
  yMetricCode: string,
  granularity: string,
  locale = "pt-PT"
) {
  const byTimestamp = new Map<number, Record<string, number>>();
  for (const reading of readings) {
    const value = operationReadingNumber(reading.value);
    if (
      reading.granularity !== granularity ||
      reading.dataQuality === "invalid" ||
      value === null ||
      !Number.isFinite(Number(reading.measuredAt))
    )
      continue;
    if (
      reading.metricCode !== xMetricCode &&
      reading.metricCode !== yMetricCode
    )
      continue;
    const at = Number(reading.measuredAt);
    const row = byTimestamp.get(at) || {};
    row[reading.metricCode] = value;
    byTimestamp.set(at, row);
  }
  return Array.from(byTimestamp.entries())
    .filter(
      ([, row]) =>
        Number.isFinite(row[xMetricCode]) && Number.isFinite(row[yMetricCode])
    )
    .sort(([left], [right]) => left - right)
    .map(([at, row]) => ({
      at,
      x: row[xMetricCode],
      y: row[yMetricCode],
      label: new Date(at).toLocaleString(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
}

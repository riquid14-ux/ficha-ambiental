// Bounded, deterministic statistics over submitted construction KPIs only. No LLM or jobs.
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const FORECAST_EVENT_KINDS = [
  "christmas",
  "holiday",
  "shutdown",
  "incident",
  "major_works",
  "other",
] as const;
export type ForecastEventKind = (typeof FORECAST_EVENT_KINDS)[number];
export type ForecastDomain = "consumption" | "incident" | "other";
export type Aggregation = "sum" | "average" | "exclude";
export interface ForecastMetric {
  id: number;
  name: string;
  nameEn?: string | null;
  unit: string;
  category: string;
  inputType?: string;
  formulaType?: string | null;
}
export interface ForecastValue {
  submissionId: number;
  companyId?: number;
  sourceType?: string;
  metricId: number;
  weekNumber: number;
  weekYear: number;
  status: string | null;
  value: unknown;
}
export interface ForecastContributor {
  companyId: number;
  start: number | null;
  end: number | null;
}
export interface ForecastEvent {
  id: number;
  projectId: number;
  name: string;
  kind: ForecastEventKind;
  notes: string;
  firstDate: number;
  endDate: number;
  metricIds?: number[];
  confirmed: boolean;
  ownerId?: number | null;
  ownerName?: string | null;
}
export interface MetricForecastConfig {
  metricId: number;
  domain?: ForecastDomain;
  aggregation?: Aggregation;
  scenarioBaseline?: number;
  comparables?: {
    projectId: number;
    metricId: number;
    weight: number;
    compatiblePhase: boolean;
  }[];
  eventAdjustments?: { kind: ForecastEventKind; percent: number }[];
}
export interface ForecastSettings {
  version: 1;
  metricConfigs: MetricForecastConfig[];
}
export interface WeeklyObservation {
  date: number;
  value: number | null;
  observedValue?: number | null;
  coverage?: number | null;
  expectedContributors?: number;
  contributions: number;
  skipped: number;
  eventIds: number[];
}
export interface EventAssociation {
  kind: ForecastEventKind;
  weeks: number;
  occurrences: number;
  referenceWeeks: number;
  multiplier: number | null;
}
export interface ForecastPoint {
  date: number;
  expected: number;
  lower: number | null;
  upper: number | null;
  probabilityAtLeastOne: number | null;
  eventIds: number[];
  scenario: boolean;
  multiplier: number;
}
export interface ForecastResult {
  metric: ForecastMetric;
  domain: ForecastDomain;
  aggregation: Aggregation;
  history: WeeklyObservation[];
  forecast: ForecastPoint[];
  samples: number;
  trainingEnd: number | null;
  lastObservation: number | null;
  method:
    | "insufficient"
    | "admin_scenario"
    | "recent_median"
    | "bounded_trend"
    | "simple_poisson";
  backtest: {
    samples: number;
    mae: number;
    baselineMae: number;
    trendMae: number | null;
    selected: "recent_median" | "bounded_trend" | "simple_poisson";
  } | null;
  associations: EventAssociation[];
  warnings: string[];
  bandLabel: "indicative_uncalibrated";
  skipped: number;
}
export interface ComparatorContext {
  projectId: number;
  projectName: string;
  metricId: number;
  unit: string;
  scale: number | null;
  weight: number;
  points: { relativeWeek: number; date: number; normalized: number | null }[];
  warning: string | null;
}
export interface ForecastWorkspace {
  project: { id: number; name: string };
  canManage: boolean;
  asOf: number;
  settings: ForecastSettings;
  metrics: ForecastMetric[];
  events: ForecastEvent[];
  result: ForecastResult | null;
  comparators: ComparatorContext[];
  comparatorOptions: { id: number; name: string }[];
  warnings: string[];
}
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export function median(values: number[]): number {
  if (!values.length) return 0;
  const a = [...values].sort((x, y) => x - y),
    n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}
export function utcMonday(date: number): number {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.getTime();
}
export function isoWeek(date: number): {
  weekYear: number;
  weekNumber: number;
} {
  const d = new Date(utcMonday(date) + 3 * 86400000),
    year = d.getUTCFullYear();
  const jan4 = utcMonday(Date.UTC(year, 0, 4));
  return {
    weekYear: year,
    weekNumber: Math.round((utcMonday(date) - jan4) / WEEK_MS) + 1,
  };
}
export function isoMonday(year: number, week: number): number | null {
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(week) ||
    week < 1 ||
    week > 53
  )
    return null;
  const date = utcMonday(Date.UTC(year, 0, 4)) + (week - 1) * WEEK_MS;
  const check = isoWeek(date);
  return check.weekYear === year && check.weekNumber === week ? date : null;
}
export function numericValue(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const text = raw.trim(); // Strict decimal comma/dot; never parse an incomplete numeric prefix or thousands separators.
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(text))
    return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
function norm(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
export function metricSemantics(
  metric: ForecastMetric,
  config?: MetricForecastConfig
): { domain: ForecastDomain; aggregation: Aggregation } {
  const unit = norm(metric.unit).replace(/³/g, "3").replace(/²/g, "2");
  const namedIncident =
    /\b(incident|incidents|incidente|incidentes|acidente|acidentes|accident|accidents|ocorrencias)\b/.test(
      norm(`${metric.name} ${metric.nameEn ?? ""}`)
    );
  const countUnit =
    /^(n[.º°o]*|numero|number|count|counts|un|unid\.?|unidades|units|#|incidentes|incidents)$/.test(
      unit
    );
  // Explicit human domain configuration is authoritative, but counts still require a count unit.
  const domain: ForecastDomain =
    config?.domain === "other" || config?.domain === "consumption"
      ? config.domain
      : countUnit &&
          (config?.domain === "incident" ||
            (namedIncident && metric.category === "incidents"))
        ? "incident"
        : ["water", "energy", "fuel", "generators"].includes(metric.category)
          ? "consumption"
          : "other";
  if (metric.formulaType || metric.inputType === "calculated")
    return { domain, aggregation: "exclude" };
  if (config?.aggregation === "exclude")
    return { domain, aggregation: "exclude" };
  const ratio = /[/%]|\b(ratio|indice|index|intensidade|intensity)\b/.test(
    unit
  );
  if (ratio) return { domain, aggregation: "average" };
  if (
    metric.category === "workforce" &&
    /^(pessoas|persons|workers|trabalhadores|n[.º°o]*)$/.test(unit)
  )
    return { domain, aggregation: "average" };
  const quantity =
    /^(m3|l|litro[s]?|liter[s]?|litre[s]?|kwh|mwh|wh|kg|t|ton|tonnes|h|horas|hours|km)$/.test(
      unit
    ) || countUnit;
  // Ambiguous snapshot/derived units are excluded, even if an arbitrary sum override was posted.
  return {
    domain,
    aggregation:
      domain === "incident"
        ? "sum"
        : quantity
          ? config?.aggregation === "average"
            ? "average"
            : "sum"
          : "exclude",
  };
}
export function eventApplies(
  event: ForecastEvent,
  date: number,
  metricId: number
): boolean {
  return (
    (!event.metricIds?.length || event.metricIds.includes(metricId)) &&
    event.firstDate < date + WEEK_MS &&
    event.endDate >= date
  );
}
export function buildWeeklySeries(
  metric: ForecastMetric,
  rows: ForecastValue[],
  events: ForecastEvent[],
  asOf: number,
  config?: MetricForecastConfig,
  contributors?: ForecastContributor[]
): WeeklyObservation[] {
  const { aggregation, domain } = metricSemantics(metric, config),
    end = utcMonday(asOf) - WEEK_MS,
    start = end - 103 * WEEK_MS;
  const groups = new Map<
      number,
      { values: number[]; companies: Set<number>; skipped: number }
    >(),
    seen = new Set<string>();
  for (const row of rows) {
    if (
      row.metricId !== metric.id ||
      !(
        row.status === "submitted" ||
        (row.status === "partial" && row.sourceType === "ee_partner")
      )
    )
      continue;
    const date = isoMonday(row.weekYear, row.weekNumber);
    if (date === null || date < start || date > end) continue;
    const key = `${row.submissionId}:${row.metricId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const group = groups.get(date) ?? {
      values: [],
      companies: new Set<number>(),
      skipped: 0,
    };
    groups.set(date, group);
    const value = numericValue(row.value);
    if (
      value === null ||
      value < 0 ||
      (domain === "incident" && !Number.isInteger(value)) ||
      aggregation === "exclude"
    )
      group.skipped++;
    else {
      group.values.push(value);
      if (row.companyId) group.companies.add(row.companyId);
    }
  }
  if (!groups.size) return [];
  const first = Math.min(...Array.from(groups.keys())),
    history: WeeklyObservation[] = [];
  for (let date = first; date <= end; date += WEEK_MS) {
    const g = groups.get(date),
      n = g?.values.length ?? 0;
    const expected = contributors?.filter(
      c =>
        (c.start === null || c.start <= date) &&
        (c.end === null || c.end >= date)
    );
    const observedValue = n
      ? g!.values.reduce((a, b) => a + b, 0) /
        (aggregation === "average" ? n : 1)
      : null;
    const coverage = expected?.length
      ? expected.filter(c => g?.companies.has(c.companyId)).length /
        expected.length
      : null;
    const complete = !contributors || (coverage !== null && coverage === 1);
    history.push({
      date,
      value: complete ? observedValue : null,
      observedValue,
      coverage,
      expectedContributors: expected?.length,
      contributions: n,
      skipped: g?.skipped ?? 0,
      eventIds: events
        .filter(e => eventApplies(e, date, metric.id))
        .map(e => e.id),
    });
  }
  return history;
}
function valid(history: WeeklyObservation[]) {
  return history.filter(
    (p): p is WeeklyObservation & { value: number } =>
      p.value !== null && Number.isFinite(p.value) && p.value >= 0
  );
}
function baseline(
  points: (WeeklyObservation & { value: number })[],
  date: number,
  trend: boolean
): number {
  const recent = points.slice(-6),
    level = median(recent.map(p => p.value));
  if (!trend || !recent.length) return level;
  const slopes = recent
    .slice(1)
    .map(
      (p, i) =>
        (p.value - recent[i].value) / ((p.date - recent[i].date) / WEEK_MS)
    );
  const slope = clamp(median(slopes), -level * 0.1, level * 0.1),
    steps = (date - recent[recent.length - 1].date) / WEEK_MS;
  return Math.max(0, level + clamp(slope * steps, -level * 0.25, level * 0.25));
}
export function rollingBacktest(
  history: WeeklyObservation[]
): ForecastResult["backtest"] {
  const points = valid(history);
  if (points.length < 10) return null;
  const errors: number[] = [],
    trends: number[] = [];
  for (let i = Math.max(6, points.length - 26); i < points.length; i++) {
    const train = points.slice(0, i),
      target = points[i]; // All fitted statistics use only this prefix; no holdout leakage.
    errors.push(Math.abs(target.value - baseline(train, target.date, false)));
    trends.push(Math.abs(target.value - baseline(train, target.date, true)));
  }
  const mean = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length,
    baselineMae = mean(errors),
    trendMae = mean(trends);
  const selected =
    trendMae < baselineMae * 0.95 ? "bounded_trend" : "recent_median";
  return {
    samples: errors.length,
    mae: selected === "bounded_trend" ? trendMae : baselineMae,
    baselineMae,
    trendMae,
    selected,
  };
}
export function learnEventAssociations(
  history: WeeklyObservation[],
  events: ForecastEvent[],
  metricId: number,
  trainingEnd: number
): EventAssociation[] {
  const points = valid(history),
    past = events.filter(
      e =>
        e.confirmed &&
        e.endDate < trainingEnd + WEEK_MS &&
        e.firstDate <= trainingEnd
    );
  return FORECAST_EVENT_KINDS.map(kind => {
    const occurrences = past.filter(
      e =>
        e.kind === kind && points.some(p => eventApplies(e, p.date, metricId))
    );
    // Overlapping records are one observed occurrence, not independent supporting evidence.
    const intervals = occurrences
      .map(e => ({ start: e.firstDate, end: e.endDate }))
      .sort((a, b) => a.start - b.start);
    let distinct = 0,
      lastEnd = -Infinity;
    for (const interval of intervals) {
      if (interval.start > lastEnd) distinct++;
      lastEnd = Math.max(lastEnd, interval.end);
    }
    const tagged = points.filter(p =>
      occurrences.some(e => eventApplies(e, p.date, metricId))
    );
    const reference = points.filter(
      p => !past.some(e => eventApplies(e, p.date, metricId))
    );
    const ref = median(reference.map(p => p.value));
    return {
      kind,
      weeks: tagged.length,
      occurrences: distinct,
      referenceWeeks: reference.length,
      multiplier:
        tagged.length >= 3 && distinct >= 2 && reference.length >= 3 && ref > 0
          ? clamp(median(tagged.map(p => p.value)) / ref, 0.5, 1.5)
          : null,
    };
  });
}
export function forecastKpi(
  metric: ForecastMetric,
  history: WeeklyObservation[],
  events: ForecastEvent[],
  horizonWeeks = 6,
  asOf = Date.now(),
  config?: MetricForecastConfig
): ForecastResult {
  const semantics = metricSemantics(metric, config),
    end = utcMonday(asOf) - WEEK_MS;
  // Defense in depth: callers cannot inject future observations or over 104 weeks.
  const bounded = history
      .filter(p => p.date >= end - 103 * WEEK_MS && p.date <= end)
      .slice(-104)
      .map(p =>
        semantics.domain === "incident" &&
        p.value !== null &&
        !Number.isInteger(p.value)
          ? { ...p, value: null, skipped: p.skipped + 1 }
          : p
      ),
    points = valid(bounded);
  let backtest = rollingBacktest(bounded);
  const associations = learnEventAssociations(bounded, events, metric.id, end),
    warnings: string[] = [];
  if (semantics.aggregation === "exclude")
    warnings.push("ambiguous_or_formula");
  if (bounded.some(p => p.value === null)) warnings.push("missing_not_zero");
  if (bounded.some(p => p.skipped)) warnings.push("invalid_values_skipped");
  if (bounded.some(p => p.coverage !== undefined && p.coverage !== 1))
    warnings.push("incomplete_coverage");
  if (points.length && end - points[points.length - 1].date >= 2 * WEEK_MS)
    warnings.push("stale_history");
  const trained = points.length >= 6 && semantics.aggregation !== "exclude";
  const manual =
    !trained &&
    config?.scenarioBaseline !== undefined &&
    semantics.aggregation !== "exclude";
  let method: ForecastResult["method"] = !trained
    ? manual
      ? "admin_scenario"
      : "insufficient"
    : (backtest?.selected ?? "recent_median");
  if (!trained) warnings.push("insufficient_history");
  if (!backtest) warnings.push("backtest_needs_10");
  const incident = semantics.domain === "incident";
  if (incident && trained && points.length >= 8) method = "simple_poisson";
  else if (incident && trained) {
    method = "insufficient";
    warnings.push("poisson_needs_8");
  }
  if (incident && backtest) {
    const errors: number[] = [],
      baselineErrors: number[] = [];
    for (let i = Math.max(8, points.length - 26); i < points.length; i++) {
      const lambda = points.slice(0, i).reduce((s, p) => s + p.value, 0) / i;
      errors.push(Math.abs(points[i].value - lambda));
      baselineErrors.push(
        Math.abs(
          points[i].value - baseline(points.slice(0, i), points[i].date, false)
        )
      );
    }
    backtest = {
      ...backtest,
      samples: errors.length,
      mae: errors.reduce((s, n) => s + n, 0) / errors.length,
      baselineMae:
        baselineErrors.reduce((s, n) => s + n, 0) / baselineErrors.length,
      trendMae: null,
      selected: "simple_poisson",
    };
  }
  if (incident) warnings.push("rare_events_unvalidated", "poisson_assumption");
  if (associations.some(a => a.occurrences > 0 && a.multiplier === null))
    warnings.push("event_evidence_insufficient");
  const residuals: number[] = [];
  for (let i = method === "simple_poisson" ? 8 : 6; i < points.length; i++) {
    const estimate =
      method === "simple_poisson"
        ? points.slice(0, i).reduce((s, p) => s + p.value, 0) / i
        : baseline(
            points.slice(0, i),
            points[i].date,
            method === "bounded_trend"
          );
    residuals.push(Math.abs(points[i].value - estimate));
  }
  residuals.sort((a, b) => a - b);
  const empirical = residuals.length
    ? residuals[Math.max(0, Math.ceil(0.8 * residuals.length) - 1)]
    : median(
        points.map(p => Math.abs(p.value - median(points.map(x => x.value))))
      ) * 1.4826;
  const forecast: ForecastPoint[] = [];
  for (
    let h = 1;
    h <= clamp(Math.floor(horizonWeeks), 1, 12) && method !== "insufficient";
    h++
  ) {
    const date = utcMonday(asOf) + (h - 1) * WEEK_MS,
      futureEvents = events.filter(e => eventApplies(e, date, metric.id));
    let multiplier = 1,
      scenario = manual;
    for (const kind of Array.from(new Set(futureEvents.map(e => e.kind)))) {
      const adjustment = config?.eventAdjustments?.find(a => a.kind === kind);
      if (adjustment) {
        multiplier *= 1 + adjustment.percent / 100;
        scenario = true;
      } else
        multiplier *= associations.find(a => a.kind === kind)?.multiplier ?? 1;
    }
    multiplier = clamp(multiplier, 0.1, 3);
    const lambda = points.length
      ? points.reduce((s, p) => s + p.value, 0) / points.length
      : 0;
    const level = manual
      ? config!.scenarioBaseline!
      : method === "simple_poisson"
        ? lambda
        : baseline(points, date, method === "bounded_trend");
    const expected = Math.max(0, level * multiplier),
      gap = points.length
        ? Math.max(0, (end - points[points.length - 1].date) / WEEK_MS)
        : 0;
    const width =
      Math.max(empirical, level * 0.1) *
      Math.sqrt(h + gap) *
      Math.max(1, multiplier);
    forecast.push({
      date,
      expected,
      lower: manual ? null : Math.max(0, expected - width),
      upper: manual ? null : expected + width,
      probabilityAtLeastOne:
        method === "simple_poisson" ? 1 - Math.exp(-expected) : null,
      eventIds: futureEvents.map(e => e.id),
      scenario,
      multiplier,
    });
  }
  return {
    metric,
    ...semantics,
    history: bounded,
    forecast,
    samples: points.length,
    trainingEnd: points.length ? end : null,
    lastObservation: points.at(-1)?.date ?? null,
    method,
    backtest,
    associations,
    warnings,
    bandLabel: "indicative_uncalibrated",
    skipped: bounded.reduce((s, p) => s + p.skipped, 0),
  };
}
export function normalizedComparator(
  projectId: number,
  projectName: string,
  metric: ForecastMetric,
  history: WeeklyObservation[],
  weight: number
): ComparatorContext {
  const points = valid(history),
    scale = median(points.map(p => p.value));
  const first = points[0]?.date;
  return {
    projectId,
    projectName,
    metricId: metric.id,
    unit: metric.unit,
    scale: scale > 0 ? scale : null,
    weight,
    warning:
      points.length < 6
        ? "comparator_insufficient"
        : scale <= 0
          ? "comparator_zero_scale"
          : null,
    points:
      first === undefined || scale <= 0
        ? []
        : history
            .filter(p => p.date >= first)
            .map(p => ({
              relativeWeek: Math.round((p.date - first) / WEEK_MS) + 1,
              date: p.date,
              normalized: p.value === null ? null : p.value / scale,
            })),
  };
}
export function csvCell(value: unknown): string {
  let s = String(value ?? "");
  if (/^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export function forecastCsv(result: ForecastResult): string {
  const rows: unknown[][] = [
    [
      "date_utc_monday",
      "series",
      "metric",
      "unit",
      "actual_complete",
      "expected",
      "lower",
      "upper",
      "probability_at_least_one",
      "scenario_admin",
      "method",
      "band",
      "observed_partial",
      "coverage",
    ],
  ];
  for (const p of result.history)
    rows.push([
      new Date(p.date).toISOString().slice(0, 10),
      "history",
      result.metric.name,
      result.metric.unit,
      p.value,
      "",
      "",
      "",
      "",
      false,
      result.aggregation,
      "",
      p.observedValue,
      p.coverage,
    ]);
  for (const p of result.forecast)
    rows.push([
      new Date(p.date).toISOString().slice(0, 10),
      "forecast",
      result.metric.name,
      result.metric.unit,
      "",
      p.expected,
      p.lower,
      p.upper,
      p.probabilityAtLeastOne,
      p.scenario,
      result.method,
      "indicative_uncalibrated",
      "",
      "",
    ]);
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

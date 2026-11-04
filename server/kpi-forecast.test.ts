import { describe, expect, it } from "vitest";
import {
  WEEK_MS,
  buildWeeklySeries,
  csvCell,
  eventApplies,
  forecastCsv,
  forecastKpi,
  isoMonday,
  isoWeek,
  learnEventAssociations,
  metricSemantics,
  normalizedComparator,
  numericValue,
  rollingBacktest,
  utcMonday,
  type ForecastEvent,
  type ForecastMetric,
  type ForecastValue,
  type WeeklyObservation,
} from "../shared/kpi-forecast";
const metric: ForecastMetric = {
  id: 1,
  name: "Água consumida",
  nameEn: "Water consumed",
  unit: "m³",
  category: "water",
  inputType: "manual",
};
const monday = Date.UTC(2026, 0, 5),
  asOf = monday + 12 * WEEK_MS;
const points = (values: (number | null)[]): WeeklyObservation[] =>
  values.map((value, i) => ({
    date: monday + i * WEEK_MS,
    value,
    contributions: value === null ? 0 : 1,
    skipped: 0,
    eventIds: [],
  }));
const rows = (values: unknown[]): ForecastValue[] =>
  values.map((value, i) => ({
    ...isoWeek(monday + i * WEEK_MS),
    submissionId: i + 1,
    metricId: 1,
    status: "submitted",
    value,
    companyId: 10,
    sourceType: "ee",
  }));
const event = (
  id: number,
  start: number,
  end: number,
  extra: Partial<ForecastEvent> = {}
): ForecastEvent => ({
  id,
  projectId: 1,
  name: "Observed shutdown",
  kind: "shutdown",
  notes: "",
  firstDate: start,
  endDate: end,
  confirmed: true,
  ...extra,
});
describe("real weekly KPI series", () => {
  it("strictly parses explicit zero without inventing missing or invalid values", () => {
    for (const raw of ["0", "0,0", "0.0", 0]) expect(numericValue(raw)).toBe(0);
    for (const raw of [
      null,
      undefined,
      "",
      " ",
      "N/A",
      "2 apples",
      Infinity,
      "1,000.00",
      {},
    ])
      expect(numericValue(raw)).toBeNull();
    expect(numericValue("2,5")).toBe(2.5);
    const series = buildWeeklySeries(
      metric,
      rows(["0", "", null, "-2", "2,5"]),
      [],
      asOf
    );
    expect(series.map(p => p.value).slice(0, 5)).toEqual([
      0,
      null,
      null,
      null,
      2.5,
    ]);
    expect(series[3].skipped).toBe(1);
  });
  it("does not include drafts, arbitrary partial statuses or future/incomplete current weeks", () => {
    const data = rows([8, 8, 8]);
    data[0].status = "draft";
    data[1].status = "partial";
    expect(buildWeeklySeries(metric, data, [], monday + 2 * WEEK_MS)).toEqual(
      []
    );
  });
  it("uses valid ISO Monday including cross-year week 53, rejects impossible week 53", () => {
    expect(isoMonday(2020, 53)).toBe(Date.UTC(2020, 11, 28));
    expect(isoMonday(2021, 53)).toBeNull();
    expect(isoWeek(Date.UTC(2021, 0, 1))).toEqual({
      weekYear: 2020,
      weekNumber: 53,
    });
    expect(utcMonday(Date.UTC(2026, 0, 11, 23, 59))).toBe(monday);
  });
  it("caps at 104 calendar weeks rather than filling missing weeks with zeros", () => {
    const data = rows(Array.from({ length: 130 }, () => 10));
    const series = buildWeeklySeries(metric, data, [], monday + 130 * WEEK_MS);
    expect(series).toHaveLength(104);
    expect(series[0].date).toBe(monday + 26 * WEEK_MS);
    expect(
      buildWeeklySeries(
        metric,
        [rows([2])[0], rows([2, 2, 4])[2]],
        [],
        monday + 3 * WEEK_MS
      ).map(p => p.value)
    ).toEqual([2, null, 4]);
  });
  it("includes disjoint delivered EEP partial contributions, excludes incomplete metric coverage", () => {
    const data = rows([5, 0]);
    const partner = {
      ...data[0],
      submissionId: 99,
      companyId: 11,
      sourceType: "ee_partner",
      status: "partial",
      value: "7",
    };
    const series = buildWeeklySeries(
      metric,
      [...data, partner],
      [],
      monday + 2 * WEEK_MS,
      undefined,
      [
        { companyId: 10, start: null, end: null },
        { companyId: 11, start: null, end: null },
      ]
    );
    expect(series[0]).toMatchObject({
      value: 12,
      observedValue: 12,
      coverage: 1,
      contributions: 2,
    });
    expect(series[1]).toMatchObject({
      value: null,
      observedValue: 0,
      coverage: 0.5,
    });
  });
  it("unknown companies never create apparently complete training data", () => {
    const series = buildWeeklySeries(
      metric,
      rows([10]),
      [],
      monday + WEEK_MS,
      undefined,
      []
    );
    expect(series[0]).toMatchObject({
      value: null,
      observedValue: 10,
      coverage: null,
    });
  });
  it("uses company activity ranges, and deduplicates per submission/metric", () => {
    const data = rows([5, 6]);
    const series = buildWeeklySeries(
      metric,
      [...data, data[0]],
      [],
      monday + 2 * WEEK_MS,
      undefined,
      [
        { companyId: 10, start: null, end: null },
        { companyId: 11, start: monday + 2 * WEEK_MS, end: null },
      ]
    );
    expect(series.map(p => p.value)).toEqual([5, 6]);
    expect(series[0].contributions).toBe(1);
  });
  it("sums quantities, averages ratios/snapshot workforce, excludes formula/ambiguous units", () => {
    expect(metricSemantics(metric).aggregation).toBe("sum");
    const ratio = { ...metric, unit: "m³/worker" };
    expect(
      buildWeeklySeries(
        ratio,
        [...rows([10]), { ...rows([20])[0], submissionId: 99 }],
        [],
        monday + WEEK_MS
      )[0].value
    ).toBe(15);
    expect(
      metricSemantics({ ...metric, unit: "pessoas", category: "workforce" })
        .aggregation
    ).toBe("average");
    expect(
      metricSemantics({ ...metric, formulaType: "fuel_to_co2" }).aggregation
    ).toBe("exclude");
    expect(
      metricSemantics(
        { ...metric, unit: "unknown" },
        { metricId: 1, aggregation: "sum" }
      ).aggregation
    ).toBe("exclude");
  });
});
describe("bounded forecasting and rolling holdout", () => {
  it("requires 6 real valid observations, not 6 gaps or comparator samples", () => {
    expect(
      forecastKpi(metric, points([1, 2, null, 3, 4, 5]), [], 6, asOf).forecast
    ).toEqual([]);
    expect(
      forecastKpi(metric, points([0, 0, 0, 0, 0, 0]), [], 6, asOf).forecast[0]
        .expected
    ).toBe(0);
    expect(forecastKpi(metric, [], [], 6, asOf).method).toBe("insufficient");
  });
  it("shows an explicit admin scenario without claiming fitting or a calibrated band", () => {
    const model = forecastKpi(metric, [], [], 6, asOf, {
      metricId: 1,
      scenarioBaseline: 20,
    });
    expect(model.method).toBe("admin_scenario");
    expect(model.samples).toBe(0);
    expect(model.forecast[0]).toMatchObject({
      expected: 20,
      lower: null,
      upper: null,
      scenario: true,
    });
  });
  it("widens the indicative band with horizon, caps the horizon at 12", () => {
    const model = forecastKpi(
      metric,
      points([10, 15, 10, 15, 10, 15]),
      [],
      99,
      asOf
    );
    expect(model.forecast).toHaveLength(12);
    expect(model.bandLabel).toBe("indicative_uncalibrated");
    expect(
      model.forecast[11].upper! - model.forecast[11].lower!
    ).toBeGreaterThan(model.forecast[0].upper! - model.forecast[0].lower!);
  });
  it("rolling holdout never leaks target or later values into fitting", () => {
    const history = points([10, 10, 10, 10, 10, 10, 10, 10, 10, 1010]);
    const evaluated = rollingBacktest(history)!;
    expect(evaluated.samples).toBe(4);
    expect(evaluated.baselineMae).toBe(250);
    expect(evaluated.trendMae).toBe(250);
    expect(rollingBacktest(history.slice(0, 9))).toBeNull();
  });
  it("selects bounded trend only when rolling MAE improves on median baseline", () => {
    const model = forecastKpi(
      metric,
      points(Array.from({ length: 12 }, (_, i) => 10 + i)),
      [],
      6,
      asOf
    );
    expect(model.backtest!.trendMae).toBeLessThan(model.backtest!.baselineMae);
    expect(model.method).toBe("bounded_trend");
    expect(model.forecast.at(-1)!.expected).toBeLessThanOrEqual(1.25 * 18.5);
  });
  it("excludes future input history even when a caller injects it", () => {
    const real = points([5, 5, 5, 5, 5, 5]),
      future = { ...real[0], date: asOf, value: 900000 };
    expect(forecastKpi(metric, [...real, future], [], 6, asOf).samples).toBe(6);
    expect(
      forecastKpi(metric, [...real, future], [], 6, asOf).forecast[0].expected
    ).toBe(5);
  });
});
describe("context is associational, not historical causal invention", () => {
  it("one incident spanning 3 weeks still has insufficient distinct evidence", () => {
    const history = points([5, 5, 5, 10, 10, 10]);
    const incident = event(1, monday, monday + 3 * WEEK_MS - 86400000, {
      kind: "incident",
    });
    expect(
      learnEventAssociations(history, [incident], 1, monday + 5 * WEEK_MS).find(
        a => a.kind === "incident"
      )
    ).toMatchObject({ weeks: 3, occurrences: 1, multiplier: null });
  });
  it("overlapping event records do not count as independent occurrences", () => {
    const history = points([5, 5, 5, 10, 10, 10]);
    const a = event(1, monday, monday + 2 * WEEK_MS);
    const b = event(2, monday + WEEK_MS, monday + 2 * WEEK_MS);
    expect(
      learnEventAssociations(history, [a, b], 1, monday + 5 * WEEK_MS).find(
        x => x.kind === "shutdown"
      )
    ).toMatchObject({ weeks: 3, occurrences: 1, multiplier: null });
  });
  it("requires confirmed past occurrences, never learns from future or unconfirmed events", () => {
    const history = points([100, 100, 100, 10, 10, 10]);
    const future = event(1, asOf, asOf + WEEK_MS),
      draft = event(2, monday, monday + 2 * WEEK_MS, { confirmed: false });
    expect(
      learnEventAssociations(
        history,
        [future, draft],
        1,
        monday + 5 * WEEK_MS
      ).find(a => a.kind === "shutdown")
    ).toMatchObject({ occurrences: 0, multiplier: null });
  });
  it("measures and clamps a supported historical ratio, manual adjustments replace it and are labelled", () => {
    const history = points([
      100, 100, 100, 100, 10, 10, 10, 10, 10, 10, 10, 10,
    ]);
    const past = [
      event(1, monday, monday + WEEK_MS),
      event(2, monday + 2 * WEEK_MS, monday + 3 * WEEK_MS),
    ];
    const future = event(3, asOf, asOf + WEEK_MS);
    const model = forecastKpi(metric, history, [...past, future], 2, asOf, {
      metricId: 1,
      eventAdjustments: [{ kind: "shutdown", percent: -20 }],
    });
    expect(
      model.associations.find(a => a.kind === "shutdown")!.multiplier
    ).toBe(1.5);
    expect(model.forecast[0]).toMatchObject({
      expected: 8,
      multiplier: 0.8,
      scenario: true,
    });
  });
  it("respects metric scope and UTC ranges for event markers", () => {
    const e = event(1, monday, monday + 86400000, { metricIds: [2] });
    expect(eventApplies(e, monday, 1)).toBe(false);
    expect(eventApplies(e, monday, 2)).toBe(true);
    expect(eventApplies(e, monday + WEEK_MS, 2)).toBe(false);
  });
});
describe("incident domain and comparator scale", () => {
  const incident: ForecastMetric = {
    id: 1,
    name: "Incidentes ambientais",
    unit: "n.º",
    category: "incidents",
  };
  it("does not infer incident domain from arbitrary metric values", () => {
    expect(metricSemantics({ ...incident, name: "Medição geral" }).domain).toBe(
      "other"
    );
    expect(
      metricSemantics(
        { ...incident, name: "Medição geral" },
        { metricId: 1, domain: "incident" }
      ).domain
    ).toBe("incident");
    expect(metricSemantics({ ...incident, unit: "kWh" }).domain).not.toBe(
      "incident"
    );
    expect(
      metricSemantics(incident, { metricId: 1, domain: "other" }).domain
    ).toBe("other");
  });
  it("only gives simple Poisson probability with 8+ integer valid observations", () => {
    expect(
      forecastKpi(incident, points([0, 1, 0, 0, 1, 0, 0]), [], 6, asOf).forecast
    ).toEqual([]);
    const model = forecastKpi(
      incident,
      points([0, 1, 0, 0, 1, 0, 0, 0]),
      [],
      6,
      asOf
    );
    expect(model.method).toBe("simple_poisson");
    expect(model.forecast[0].expected).toBe(0.25);
    expect(model.forecast[0].probabilityAtLeastOne).toBeCloseTo(
      1 - Math.exp(-0.25)
    );
    expect(model.warnings).toContain("rare_events_unvalidated");
    expect(
      buildWeeklySeries(incident, rows([0.5]), [], monday + WEEK_MS)[0].value
    ).toBeNull();
  });
  it("Poisson MAE uses only prefix means with identical median holdouts", () => {
    const model = forecastKpi(
      incident,
      points([0, 0, 0, 0, 0, 0, 0, 0, 0, 8]),
      [],
      2,
      asOf
    );
    expect(model.backtest).toMatchObject({
      selected: "simple_poisson",
      samples: 2,
      mae: 4,
      baselineMae: 4,
      trendMae: null,
    });
    expect(
      metricSemantics(incident, { metricId: 1, aggregation: "average" })
        .aggregation
    ).toBe("sum");
  });
  it("normalizes project context to its disclosed median, never pools absolute consumption", () => {
    const a = normalizedComparator(
      1,
      "A",
      metric,
      points([10, 20, 30, 40, 50, 60]),
      0.5
    );
    const b = normalizedComparator(
      2,
      "B",
      metric,
      points([100, 200, 300, 400, 500, 600]),
      0.5
    );
    expect(a.scale).toBe(35);
    expect(b.scale).toBe(350);
    expect(a.points.map(p => p.normalized)).toEqual(
      b.points.map(p => p.normalized)
    );
    expect(
      normalizedComparator(1, "A", metric, points([0, 0, 0, 0, 0, 0]), 1).points
    ).toEqual([]);
  });
  it("exports real Monday dates, explicit zeros, units and safe spreadsheet formula cells", () => {
    const model = forecastKpi(
      { ...metric, name: '=HYPERLINK("x")' },
      points([0, null, 1, 2, 3, 4]),
      [],
      1,
      asOf
    );
    const csv = forecastCsv(model);
    expect(csv).toContain("2026-01-05");
    expect(csv).toContain("m³");
    expect(csv).toContain("' =".replace(" ", ""));
    expect(csvCell("\t=CMD()")).toBe('"\'\t=CMD()"');
    expect(csvCell("0")).toBe('"0"');
  });
});

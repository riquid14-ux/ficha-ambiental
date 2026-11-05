import { describe, it, expect } from "vitest";
import type {
  DashboardProjectSnapshot,
  DashboardIntelligenceWorkspace,
  DashboardKpiData,
} from "../shared/dashboard-intelligence";
import {
  readable,
  portfolioSummary,
  nullableSum,
  metricKey,
  metricWeeks,
  metricComparison,
  sameUnitMetricSum,
  metricSeries,
  agenda,
  corporateTotals,
  monthlyStrip,
  priorities,
  taskPath,
  filterProjects,
  phaseChart,
  reportingMix,
} from "../client/src/components/dashboard/dashboard-intelligence-model";
export function fixtureProject(id = 2): DashboardProjectSnapshot {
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
    kpi: none,
    waste: none,
    leed: none,
    siteReports: none,
    operation: none,
    reporting: none,
    calendar: none,
  };
}
export function fixtureWorkspace(
  projects: DashboardProjectSnapshot[] = [fixtureProject()]
): DashboardIntelligenceWorkspace {
  return {
    scope: "portfolio",
    year: 2026,
    month: 11,
    asOf: Date.UTC(2026, 10, 5),
    projects,
    corporate: { state: "disabled", data: null },
    nextProjectCursor: null,
    totalAccessibleProjects: projects.length,
  };
}
const metric = (
  overrides: Partial<DashboardKpiData["metrics"][number]> = {}
): DashboardKpiData["metrics"][number] => ({
  id: 17,
  name: "Água",
  nameEn: "Water",
  unit: "m³",
  category: "water",
  aggregation: "sum",
  series: [
    { week: 43, value: 5, contributors: 1 },
    { week: 44, value: 7, contributors: 2 },
  ],
  latestValue: 7,
  latestWeek: 44,
  ...overrides,
});
function withMetric(id: number, value = metric()) {
  const p = fixtureProject(id);
  p.kpi = {
    state: "ready",
    data: { metrics: [value], submittedWeeks: 2, contributionCount: 3 },
  };
  return p;
}
describe("dashboard intelligence numerical model", () => {
  it("never exposes restricted data or turns errors into zero", () => {
    const p = fixtureProject();
    p.waste = {
      state: "restricted",
      data: {
        records: 999,
        tonnes: 999,
        invalid: 0,
        months: [],
        destinations: [],
        streams: [],
      },
    };
    p.phases = { state: "unavailable", data: null };
    expect(readable(p.waste)).toBeNull();
    expect(portfolioSummary([p]).tonnes).toBeNull();
    expect(portfolioSummary([p]).phasePending).toBeNull();
    expect(nullableSum([null, undefined, NaN])).toBeNull();
    expect(nullableSum([0, null])).toBe(0);
  });
  it("adds only an identical metric ID, name, unit and sum semantics in the same week", () => {
    const a = withMetric(2),
      b = withMetric(3, metric({ unit: "L" })),
      c = withMetric(4, metric({ id: 99 }));
    const key = metricKey(metric());
    expect(sameUnitMetricSum([a, b, c], key, 44)).toBe(7);
    expect(sameUnitMetricSum([a, withMetric(5)], key, 44)).toBe(14);
    const average = metric({ aggregation: "average" });
    expect(
      sameUnitMetricSum([withMetric(2, average)], metricKey(average), 44)
    ).toBeNull();
  });
  it("compares latest common week, never latest mismatched weeks or annual workforce sums", () => {
    const a = withMetric(2),
      b = withMetric(
        3,
        metric({
          series: [
            { week: 43, value: 20, contributors: 3 },
            { week: 45, value: 40, contributors: 4 },
          ],
        })
      );
    const key = metricKey(metric());
    expect(metricWeeks([a, b], key)).toEqual({
      weeks: [45, 44, 43],
      common: 43,
    });
    expect(metricComparison([a, b], key, 44).map(row => row.value)).toEqual([
      7,
      null,
    ]);
  });
  it("keeps missing series weeks as null gaps and exact contributors", () => {
    expect(
      metricSeries(
        metric({
          series: [
            { week: 42, value: 0, contributors: 1 },
            { week: 44, value: 7, contributors: 3 },
          ],
        })
      )
    ).toEqual([
      { week: 42, value: 0, contributors: 1 },
      { week: 43, value: null, contributors: 0 },
      { week: 44, value: 7, contributors: 3 },
    ]);
  });
  it("uses one corporate source and deduplicates its calendar without multiplying projects", () => {
    const ws = fixtureWorkspace([fixtureProject(2), fixtureProject(3)]);
    const event = {
      id: 7,
      name: "Auditoria",
      date: ws.asOf + 86400000,
      status: "pending",
      owner: null,
      sourceType: null,
      corporate: true,
    };
    ws.corporate = {
      state: "ready",
      data: {
        iso: [
          {
            code: "ISO 14001",
            title: "Ambiente",
            assessed: 8,
            verified: 3,
            pending: 5,
          },
        ],
        calendar: { events: [event, event] },
      },
    };
    ws.projects[0].calendar = {
      state: "ready",
      data: {
        events: [event, { ...event, id: 8, corporate: false, date: null }],
      },
    };
    expect(agenda(ws)).toHaveLength(1);
    expect(corporateTotals(ws)).toEqual({
      assessed: 8,
      verified: 3,
      pending: 5,
    });
  });
  it("never calls an uncreated report overdue and preserves selected month paths", () => {
    const p = fixtureProject();
    p.monthly = {
      state: "ready",
      data: {
        reports: [
          {
            id: 1,
            month: 10,
            status: "draft",
            evaluated: 3,
            total: 9,
            nc: 1,
            dueAt: null,
            updatedAt: null,
          },
        ],
      },
    };
    const rows = monthlyStrip(p, 2026, 11, Date.UTC(2026, 10, 5));
    expect(rows[9].overdue).toBe(false);
    expect(rows[10]).toMatchObject({
      status: "uncreated",
      overdue: false,
      selected: true,
      path: "/relatorio-mensal?year=2026&month=11",
    });
  });
  it("ranks actionable phase blockers before future reporting and omits unstarted lifecycle measures", () => {
    const p = fixtureProject();
    p.phases = {
      state: "ready",
      data: {
        current: "construction",
        next: null,
        rows: [],
        pending: [
          {
            id: 1,
            number: "1",
            label: "Bloqueio",
            status: "bloqueado",
            owner: null,
            update: null,
            updatedAt: null,
          },
          {
            id: 2,
            number: "2",
            label: "Futuro",
            status: "nao_iniciado",
            owner: null,
            update: null,
            updatedAt: null,
          },
        ],
      },
    };
    p.reporting = {
      state: "ready",
      data: {
        expected: 1,
        delivered: 0,
        approved: 0,
        late: 0,
        missing: 1,
        pendingReview: 0,
        draft: 0,
        upcoming: 1,
        tasks: [
          {
            id: "a",
            kind: "monthly_inspection",
            label: "Mensal",
            company: null,
            owner: null,
            dueAt: Date.UTC(2026, 10, 9),
            status: "missing",
            sourcePath: "/relatorio-mensal",
            period: "2026-11",
          },
        ],
      },
    };
    const result = priorities([p], 2026, 11, Date.UTC(2026, 10, 5));
    expect(result).toHaveLength(2);
    expect(result[0].label).toContain("Bloqueio");
    expect(result[1].path).toBe("/relatorio-mensal?year=2026&month=11");
  });
  it("returns precise report paths and rejects unsafe sources", () => {
    expect(
      taskPath(
        { kind: "site_esq", sourcePath: "/leed", period: "2026-11" },
        2026,
        11
      )
    ).toBe("/leed?tab=reports");
    expect(
      taskPath(
        {
          kind: "monthly_inspection",
          sourcePath: "/relatorio-mensal",
          period: "2026-10",
        },
        2026,
        11
      )
    ).toBe("/relatorio-mensal?year=2026&month=10");
    expect(
      taskPath(
        { kind: "custom", sourcePath: "https://private.example", period: "" },
        2026,
        11
      )
    ).toBeNull();
  });
  it("retains empty source semantics and excludes them from reporting percentages", () => {
    const p = fixtureProject();
    p.leed = { state: "empty", data: null };
    expect(filterProjects([p], "unavailable")).toHaveLength(1);
    expect(readable(p.leed)).toBeNull();
    expect(reportingMix([p])).toEqual([]);
    expect(phaseChart([p])).toEqual([]);
  });
});

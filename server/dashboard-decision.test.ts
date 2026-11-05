import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  scopeSubmissions,
  submissionSummary,
  submissionSeries,
  phaseTotals,
  calendarSummary,
  calendarSourcePath,
  wasteSummary,
  operationalPueSeries,
} from "../client/src/components/dashboard/decision-model";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";
const row = (status = "approved", overrides = {}) => ({
  id: 1,
  projectId: 2,
  companyId: 10,
  weekYear: 2026,
  weekNumber: 45,
  status,
  ...overrides,
});
describe("dashboard decision data", () => {
  it("uses only valid PUE readings in the selected year and retains demo labels", () => {
    const measuredAt = Date.UTC(2026, 4, 10);
    const readings = [
      {
        metricCode: "pue",
        measuredAt,
        value: 1.2,
        dataQuality: "valid",
        isDemo: true,
      },
      { metricCode: "pue", measuredAt, value: 1.8, dataQuality: "invalid" },
      { metricCode: "pue", measuredAt: Date.UTC(2025, 4, 10), value: 1.4 },
      { metricCode: "wue_reportado", measuredAt, value: 3 },
    ];
    expect(operationalPueSeries(readings, 2026)).toEqual([
      { measuredAt, value: 1.2, quality: "valid", isDemo: true },
    ]);
  });
  it("limits every submission snapshot to accessible projects and the selected year", () => {
    expect(
      scopeSubmissions(
        [
          row(),
          row("approved", { projectId: 3 }),
          row("approved", { projectId: null }),
          row("approved", { weekYear: 2025 }),
          row("deleted"),
        ],
        { projectIds: [2], year: 2026 }
      )
    ).toEqual([row()]);
  });
  it("honours company and week without reopening the project scope", () => {
    expect(
      scopeSubmissions(
        [
          row(),
          row("submitted", { companyId: 11 }),
          row("approved", { weekNumber: 44 }),
        ],
        { projectIds: [2], year: 2026, companyId: 10, weekNumber: 45 }
      )
    ).toEqual([row()]);
  });
  it("does not equate approval with completeness or legal compliance", () => {
    expect(
      submissionSummary([
        row(),
        row("draft"),
        row("submitted"),
        row("rejected"),
      ])
    ).toEqual({
      total: 4,
      approved: 1,
      review: 1,
      rejected: 1,
      draft: 1,
      approvalPercent: 33,
    });
    expect(submissionSummary([]).approvalPercent).toBeNull();
    expect(submissionSummary([row("draft")]).approvalPercent).toBeNull();
  });
  it("uses recorded ISO week labels including week 53, without synthesising weeks", () => {
    expect(
      submissionSeries([
        row("approved", { weekYear: 2025, weekNumber: 53 }),
        row("draft"),
        row("submitted", { weekNumber: 1 }),
      ]).map(point => point.week)
    ).toEqual(["2025-S53", "2026-S01"]);
  });
  it("weights phase progress by obligations rather than averaging phase percentages", () => {
    expect(
      phaseTotals([
        { total: 1, concluido: 1 },
        { total: 9, concluded: 0 },
      ])
    ).toEqual({ total: 10, completed: 1, pending: 9, percent: 10 });
    expect(phaseTotals([]).percent).toBeNull();
  });
  it("only pending, active events can be overdue and treats confirmed distinctly", () => {
    const result = calendarSummary(
      [
        { id: 1, name: "Pending", status: "pending", nextDate: 1 },
        { id: 2, name: "Confirmed", status: "confirmed", nextDate: 1 },
        { id: 3, name: "No date", status: "pending", nextDate: null },
        { id: 4, name: "Archived", status: "pending", nextDate: 1, active: 0 },
      ],
      10
    );
    expect(result.overdue.map(event => event.id)).toEqual([1]);
    expect(result.undated).toBe(1);
    expect(result.confirmed).toBe(1);
    expect(result.reported).toBe(0);
  });
  it("connects managed reporting events to their actual source", () => {
    expect(calendarSourcePath("apa_reporting_cycle")).toBe("/planos");
    expect(calendarSourcePath("kpi_forecast_event")).toBe("/previsoes-kpi");
    expect(calendarSourcePath(null)).toBe("/calendario");
  });
  it("respects corrected zero and never labels unknown destinations as landfill", () => {
    const result = wasteSummary([
      { quantity: "5", correctedQuantity: "0", destination: "recycled" },
      { quantity: "1,5", destination: null },
      { quantity: "2", destination: "landfill" },
      { quantity: "broken", destination: "recycled" },
    ]);
    expect(result.total).toBe(3.5);
    expect(result.destinations).toEqual({
      recycled: 0,
      incinerated: 0,
      landfill: 2,
      unknown: 1.5,
    });
    expect(result.invalid).toBe(1);
  });
  it("uses existing PM module grants and keeps EE/EEP away from corporate ISO routes", () => {
    expect(
      getVisibleNavigationPaths({
        role: "pm",
        isAllProjects: false,
        isOperationOnly: false,
        pmAccessModules: '["dashboard"]',
      })
    ).not.toContain("/kpi");
    expect(
      getVisibleNavigationPaths({
        role: "ee_partner",
        isAllProjects: false,
        isOperationOnly: false,
      })
    ).not.toContain("/standards");
    expect(
      getVisibleNavigationPaths({
        role: "ee",
        isAllProjects: true,
        isOperationOnly: false,
      })
    ).not.toContain("/standards");
  });
  it("does not introduce browser persistence or random reporting dates", () => {
    const dashboard = readFileSync(
      new URL("../client/src/pages/Dashboard.tsx", import.meta.url),
      "utf8"
    );
    expect(dashboard).not.toContain("localStorage");
    expect(dashboard).not.toContain("weeksUntilNextRDCD");
    expect(dashboard).not.toContain("handleMonthlyReport");
    expect(dashboard).toContain("setActiveProjectId(id)");
    expect(dashboard).toContain(
      "trpc.dashboardIntelligence.workspace.useQuery"
    );
    expect(dashboard).toContain('const allowed = paths.includes("/dashboard")');
    const legacy = readFileSync(
      new URL("../client/src/pages/DashboardLegacy.tsx", import.meta.url),
      "utf8"
    );
    expect(legacy).toContain("enabled: !!user && canSeeAll && canWeekly");
  });
});

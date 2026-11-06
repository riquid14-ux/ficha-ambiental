// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import {
  ControlRoomDiagnostics,
  type ControlRoomDiagnosticsProps,
} from "../client/src/components/reporting-control/ControlRoomDiagnostics";
import {
  buildControlDiagnostics,
  buildMetricPoints,
  compareMetricPoints,
  diagnosticAggregation,
  diagnosticsMetrics,
  metricOptions,
  taskMatchesWeekMeasure,
  temporalControlTasks,
  type DiagnosticsScope,
  type DiagnosticsMetric,
} from "../client/src/components/reporting-control/control-room-diagnostics-model";
import { diagnosticsText } from "../client/src/components/reporting-control/control-room-diagnostics-text";
import {
  CONTROL_DEFAULTS,
  controlWeeks,
  type ControlMetric,
  type ControlTask,
  type ControlWorkspace,
} from "../shared/reporting-control";

const weeks = controlWeeks(2026, 11);
const scope: DiagnosticsScope = {
  company: "all",
  projectCut: "all",
  kind: "all",
  period: "all",
};
const asOf = weeks[2].endAt;
function task(overrides: Partial<ControlTask> = {}): ControlTask {
  return {
    id: "gc1",
    projectId: 2,
    projectCode: "SIN02",
    companyId: 3,
    companyName: "Empresa A",
    ownerId: 4,
    ownerName: "Responsável A",
    kind: "weekly_gc",
    label: "Ficha GC",
    period: weeks[0].key,
    weekKey: weeks[0].key,
    dueAt: weeks[1].startAt,
    graceUntil: weeks[1].startAt,
    submittedAt: null,
    collectionAt: null,
    status: "missing",
    deliveredCount: 0,
    expectedCount: 1,
    approvedCount: 0,
    lateDelivery: false,
    sourceId: null,
    sourcePath: "/ficha",
    reason: "internal_default",
    ...overrides,
  };
}
function metric(overrides: Partial<ControlMetric> = {}): ControlMetric {
  return {
    projectId: 2,
    projectCode: "SIN02",
    companyId: 3,
    companyName: "Empresa A",
    submissionId: 11,
    weekKey: weeks[0].key,
    metricId: 18,
    name: "Consumo de água",
    nameEn: "Water consumption",
    value: "10",
    unit: "m³",
    recordedAt: weeks[0].endAt,
    historicalSnapshot: true,
    ...overrides,
  };
}
const catalog: DiagnosticsMetric[] = [
  {
    id: 18,
    name: "Consumo de água",
    nameEn: "Water consumption",
    category: "water",
    unit: "m³",
    inputType: "manual",
  },
  {
    id: 31,
    name: "Eletricidade",
    nameEn: "Electricity",
    category: "energy",
    unit: "kWh",
    inputType: "manual",
  },
  {
    id: 45,
    name: "Trabalhadores",
    nameEn: "Workers",
    category: "workforce",
    unit: "pessoas",
    inputType: "manual",
  },
  {
    id: 52,
    name: "Incidentes",
    nameEn: "Incidents",
    category: "incidents",
    unit: "nº",
    inputType: "manual",
  },
];
function workspace(
  tasks: ControlTask[] = [],
  metrics: ControlMetric[] = []
): ControlWorkspace {
  return {
    projects: [{ id: 2, code: "SIN02", name: "Projeto" }],
    companies: [{ id: 3, name: "Empresa A", projectId: 2, companyType: "ee" }],
    owners: [],
    weeks,
    tasks,
    metrics,
    requirements: [],
    defaults: CONTROL_DEFAULTS,
    asOf,
    nextProjectCursor: null,
    totalProjectsInPage: 1,
    sourceLimit: 2000,
    summary: {
      expected: 0,
      delivered: 0,
      late: 0,
      missing: 0,
      pendingReview: 0,
      draft: 0,
      upcoming: 0,
      approved: 0,
      wasteCount: 0,
      wasteTonnes: 0,
      invalidWasteQuantities: 0,
    },
  };
}
const getOption = (data: ControlWorkspace, id = 18) =>
  metricOptions(data.metrics, catalog).find(option => option.id === id)!;

afterEach(() => cleanup());
describe("Control Room diagnostics · real data aggregation", () => {
  it("separates delivered, GC-approved, review, undelivered overdue and future without double-additive totals", () => {
    const data = workspace([
      task({
        id: "approved",
        deliveredCount: 1,
        approvedCount: 1,
        status: "delivered",
      }),
      task({ id: "review", deliveredCount: 1, status: "pending_review" }),
      task({
        id: "partial",
        expectedCount: 3,
        deliveredCount: 1,
        status: "late",
      }),
      task({
        id: "kpi",
        kind: "weekly_kpi",
        deliveredCount: 1,
        approvedCount: 1,
        status: "delivered",
      }),
      task({
        id: "no-work",
        expectedCount: 0,
        status: "not_expected",
        reason: "no_work",
      }),
      task({
        id: "unconfigured",
        expectedCount: 0,
        status: "not_expected",
        reason: "unconfigured",
      }),
      task({
        id: "future",
        period: weeks[3].key,
        weekKey: weeks[3].key,
        status: "late",
      }),
    ]);
    const result = buildControlDiagnostics(data, scope);
    expect(result.weeks[0]).toMatchObject({
      expected: 6,
      delivered: 4,
      approved: 1,
      review: 1,
      overdue: 2,
      pending: 0,
      future: 0,
    });
    expect(result.weeks[3]).toMatchObject({
      expected: 0,
      overdue: 0,
      future: 1,
    });
    expect(result.priorities.map(row => row.id)).toEqual(["partial", "review"]);
    expect(
      result.weeks[0].delivered +
        result.weeks[0].overdue +
        result.weeks[0].pending
    ).toBe(result.weeks[0].expected);
  });
  it("normalizes future stale statuses and hides future/post-snapshot metrics", () => {
    const future = task({
      period: weeks[3].key,
      weekKey: weeks[3].key,
      status: "late",
      deliveredCount: 1,
      approvedCount: 1,
    });
    expect(temporalControlTasks([future], weeks, asOf)[0]).toMatchObject({
      status: "upcoming",
      deliveredCount: 0,
      approvedCount: 0,
    });
    const data = workspace(
      [],
      [
        metric(),
        metric({ weekKey: weeks[3].key }),
        metric({ recordedAt: asOf + 1 }),
      ]
    );
    expect(diagnosticsMetrics(data, scope)).toHaveLength(1);
    expect(buildMetricPoints(data, scope, getOption(data))[3]).toMatchObject({
      value: null,
      future: true,
      contributors: 0,
    });
  });
  it("keeps current period decisions selected while chart context is independent from queue quick filters", () => {
    const data = workspace([
      task({ status: "late" }),
      task({
        id: "later",
        weekKey: weeks[1].key,
        period: weeks[1].key,
        status: "draft",
      }),
    ]);
    const result = buildControlDiagnostics(data, {
      ...scope,
      period: weeks[1].key,
    });
    expect(result.weeks).toHaveLength(weeks.length);
    expect(result.weeks[0].overdue).toBe(1);
    expect(result.priorities.map(row => row.id)).toEqual(["later"]);
    expect(taskMatchesWeekMeasure(data.tasks[0], weeks[0].key, "overdue")).toBe(
      true
    );
    expect(taskMatchesWeekMeasure(data.tasks[0], weeks[1].key, "overdue")).toBe(
      false
    );
    expect(
      taskMatchesWeekMeasure(
        task({ status: "pending_review", deliveredCount: 1 }),
        weeks[0].key,
        "approved"
      )
    ).toBe(false);
  });
  it("preserves explicit company/project/kind eligibility rather than fabricating EE/EEP assignments", () => {
    const data = workspace([
      task(),
      task({ id: "eep", kind: "weekly_kpi", companyId: 9 }),
      task({ id: "other-project", projectId: 5, companyId: 3 }),
      task({ id: "project-wide", companyId: null }),
    ]);
    const ee = buildControlDiagnostics(data, {
      ...scope,
      company: "3",
      projectCut: "2",
      kind: "weekly_gc",
    });
    expect(ee.current.map(row => row.id)).toEqual(["gc1"]);
    expect(
      buildControlDiagnostics(data, {
        ...scope,
        company: "project",
      }).current.map(row => row.id)
    ).toEqual(["project-wide"]);
    expect(
      buildControlDiagnostics(data, scope)
        .companies.find(row => row.companyId === 9)!
        .weeks[0].tasks.map(row => row.kind)
    ).toEqual(["weekly_kpi"]);
  });
  it("sums cross-company water/electricity/workforce counts within one week, never a multi-week workforce total", () => {
    for (const definition of catalog) {
      const data = workspace(
        [],
        [
          metric({
            metricId: definition.id,
            name: definition.name,
            unit: definition.unit,
            value: "0",
          }),
          metric({
            companyId: 9,
            metricId: definition.id,
            name: definition.name,
            unit: definition.unit,
            value: "12,5",
          }),
        ]
      );
      const points = buildMetricPoints(
        data,
        scope,
        getOption(data, definition.id)
      );
      expect(points[0]).toMatchObject({
        value: 12.5,
        contributors: 2,
        expected: null,
      });
      expect(points[1].value).toBeNull();
    }
  });
  it("preserves average units and excludes ratios, calculated, unknown and empty units", () => {
    expect(
      diagnosticAggregation({
        id: 8,
        name: "Temperatura",
        category: "other",
        unit: "°C",
      })
    ).toBe("average");
    expect(
      diagnosticAggregation({
        id: 8,
        name: "Índice",
        category: "water",
        unit: "m³/pessoa",
      })
    ).toBe("none");
    expect(
      diagnosticAggregation({ ...catalog[0], unit: "", aggregation: "sum" })
    ).toBe("none");
    expect(
      diagnosticAggregation({
        ...catalog[0],
        inputType: "calculated",
        aggregation: "sum",
      })
    ).toBe("none");
    const data = workspace(
      [],
      [
        metric({ metricId: 8, unit: "°C", value: "10" }),
        metric({ metricId: 8, unit: "°C", companyId: 9, value: "20" }),
      ]
    );
    const option = metricOptions(data.metrics, [
      { id: 8, name: "Temperatura", category: "other", unit: "°C" },
    ])[0];
    expect(buildMetricPoints(data, scope, option)[0].value).toBe(15);
    const emptyUnit = workspace([], [metric({ unit: "", value: "0" })]);
    const unknownOption = metricOptions(emptyUnit.metrics, [])[0];
    expect(buildMetricPoints(emptyUnit, scope, unknownOption)[0]).toMatchObject(
      { value: null, contributors: 1 }
    );
  });
  it("does not collapse missing samples into zero and never mixes IDs or incompatible units", () => {
    const data = workspace(
      [],
      [
        metric({ value: "0" }),
        metric({ companyId: 9, value: "" }),
        metric({ companyId: 10, value: "0x10" }),
        metric({ companyId: 11, unit: "l", value: "500" }),
        metric({ companyId: 12, metricId: 99, value: "500" }),
      ]
    );
    const result = buildMetricPoints(data, scope, getOption(data));
    expect(result[0]).toMatchObject({
      value: 0,
      contributors: 1,
      invalid: 2,
      expected: null,
    });
    expect(result[1]).toMatchObject({ value: null, contributors: 0 });
    expect(
      metricOptions(data.metrics, catalog).filter(option => option.id === 18)
    ).toHaveLength(2);
  });
  it("deduplicates same company/project/week by record timestamp without changing legitimate zeros", () => {
    const data = workspace(
      [],
      [
        metric(),
        metric({ submissionId: 12, value: "0", recordedAt: weeks[1].startAt }),
      ]
    );
    expect(buildMetricPoints(data, scope, getOption(data))[0]).toMatchObject({
      value: 0,
      contributors: 1,
    });
  });
  it("compares only common contributors in consecutive weeks and suppresses invented causes/percentages from zero", () => {
    const data = workspace(
      [],
      [
        metric({ value: "0" }),
        metric({ companyId: 9, value: "400" }),
        metric({
          weekKey: weeks[1].key,
          value: "10",
          recordedAt: weeks[1].endAt,
        }),
        metric({
          weekKey: weeks[1].key,
          companyId: 12,
          value: "800",
          recordedAt: weeks[1].endAt,
        }),
      ]
    );
    const option = getOption(data),
      points = buildMetricPoints(data, scope, option);
    expect(compareMetricPoints(points, option, weeks[1].key)).toMatchObject({
      previousValue: 0,
      currentValue: 10,
      delta: 10,
      percent: null,
      contributors: 1,
    });
    const disjoint = workspace(
      [],
      [metric(), metric({ weekKey: weeks[1].key, companyId: 9 })]
    );
    expect(
      compareMetricPoints(
        buildMetricPoints(disjoint, scope, getOption(disjoint)),
        getOption(disjoint),
        "all"
      )
    ).toBeNull();
    const gap = workspace([], [metric(), metric({ weekKey: weeks[2].key })]);
    expect(
      compareMetricPoints(
        buildMetricPoints(gap, scope, getOption(gap)),
        getOption(gap),
        "all"
      )
    ).toBeNull();
    expect(diagnosticsText("pt", "comparisonHint")).toContain(
      "não causa nem previsão"
    );
  });
  it("reports missing KPI data with known categories selectable but no manufactured points", () => {
    const data = workspace([task({ kind: "weekly_kpi" })]);
    expect(metricOptions([], catalog)).toHaveLength(4);
    const points = buildMetricPoints(data, scope, getOption(data));
    expect(points[0]).toMatchObject({
      value: null,
      expected: 1,
      contributors: 0,
    });
    expect(points[1].expected).toBeNull();
    expect(diagnosticsMetrics(data, { ...scope, kind: "waste" })).toEqual([]);
  });
});
function props(
  data = workspace([task({ status: "late" })], [metric({ value: "0" })])
): ControlRoomDiagnosticsProps {
  return {
    workspace: data,
    scope,
    language: "pt",
    catalog,
    catalogUnavailable: false,
    expanded: true,
    onExpanded: vi.fn(),
    onWeek: vi.fn(),
    onResetWeek: vi.fn(),
    onTask: vi.fn(),
    onSource: vi.fn(),
    onMetricSource: vi.fn(),
  };
}
describe("Control Room diagnostics · UI contracts without browser", () => {
  it("connects week/bar/matrix to exact drill-down and keeps real metric points visible", () => {
    const p = props();
    render(createElement(ControlRoomDiagnostics, p));
    fireEvent.click(
      screen.getByRole("button", {
        name: `${weeks[0].key} · Por entregar · atraso: 1`,
      })
    );
    expect(p.onWeek).toHaveBeenLastCalledWith(weeks[0].key, "overdue");
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(".crd-matrix-cell")!
    );
    expect(p.onWeek).toHaveBeenLastCalledWith(weeks[0].key, undefined, {
      projectId: 2,
      companyId: 3,
    });
    expect(screen.getAllByText("0").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sem valor entregue").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Métrica e unidade")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Métrica e unidade"), {
      target: { value: JSON.stringify([31, "kWh"]) },
    });
    expect(
      (screen.getByLabelText("Métrica e unidade") as HTMLSelectElement).value
    ).toBe(JSON.stringify([31, "kWh"]));
  });
  it("labels negative chart bars as magnitude while keeping a signed numeric value", () => {
    const p = props(workspace([], [metric({ value: "-10" })]));
    render(createElement(ControlRoomDiagnostics, p));
    expect(screen.getByRole("note").textContent).toContain(
      "Magnitude das barras"
    );
    expect(
      document.querySelector(".crd-metric-point > strong")!.textContent
    ).toBe("-10");
    expect(document.querySelector(".crd-negative")).toBeTruthy();
  });
  it("preserves exact deadline/owner/source actions and selected-week reset", () => {
    const p = props();
    p.scope = { ...scope, period: weeks[0].key };
    render(createElement(ControlRoomDiagnostics, p));
    fireEvent.click(screen.getByRole("button", { name: "Detalhes e prazo" }));
    expect(p.onTask).toHaveBeenCalledWith(
      expect.objectContaining({ id: "gc1", ownerId: 4 })
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir origem" }));
    expect(p.onSource).toHaveBeenCalledWith(
      expect.objectContaining({ sourcePath: "/ficha" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Limpar seleção semanal" })
    );
    expect(p.onResetWeek).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Valores e fontes · 1"));
    fireEvent.click(screen.getByRole("button", { name: "#11" }));
    expect(p.onMetricSource).toHaveBeenCalledWith(
      expect.objectContaining({ submissionId: 11, value: "0" })
    );
  });
  it("collapses expensive visual content, uses local EN copy, and retains scope in chart context", () => {
    const p = props();
    p.expanded = false;
    p.language = "en";
    render(createElement(ControlRoomDiagnostics, p));
    expect(screen.queryByLabelText("Metric and unit")).toBeNull();
    const button = screen.getByRole("button", { name: "Show diagnostics" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(p.onExpanded).toHaveBeenCalledWith(true);
  });
  it("provides responsive scrolling, 16px reading type and keyboard-focus contracts scoped locally", () => {
    const css = readFileSync(
      "client/src/components/reporting-control/control-room-diagnostics.css",
      "utf8"
    );
    expect(css).toContain("font-size: 16px");
    expect(css).toContain(".dark .crd");
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("@media (max-width: 700px)");
    expect(css).toContain("grid-template-columns: 1fr");
    expect(css).toContain(":focus-visible");
    const p = props();
    render(createElement(ControlRoomDiagnostics, p));
    expect(
      document.querySelector(".crd-matrix-scroll")!.getAttribute("tabindex")
    ).toBe("0");
    expect(
      screen
        .getByRole("button", {
          name: `${weeks[0].key} · Por entregar · atraso: 1`,
        })
        .getAttribute("title")
    ).toContain("Esperado");
  });
  it("keeps Admin-only gating, existing mutations, historical queries, CSV and institutional photograph", () => {
    const page = readFileSync("client/src/pages/ReportingControl.tsx", "utf8");
    expect(page).toContain('enabled: user?.role === "admin"');
    expect(page).toContain('if (user?.role !== "admin")');
    expect(page).toContain("controlTasksCsv(listTasks)");
    expect(page).toContain("saveRequirement.useMutation");
    expect(page).toContain("saveEvent.useMutation");
    expect(page).toContain("saveDefaults.useMutation");
    expect(page).toContain("image={reportingImage.url}");
    expect(page).toContain('useBrandImage("reporting")');
    expect(page).toContain("temporalControlTasks(");
    expect(page).not.toContain("dashboardIntelligence.workspace");
    expect(page).not.toMatch(/localStorage|Math\.random|fonts\.googleapis/);
  });
});

// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import ts from "typescript";
import { Performance } from "../client/src/components/dashboard/IntelligencePerformance";
import { performanceLineDomain } from "../client/src/components/dashboard/PerformanceVisualCharts";
import type {
  DashboardIntelligenceWorkspace,
  DashboardKpiData,
  DashboardProjectSnapshot,
} from "../shared/dashboard-intelligence";
vi.mock("../client/src/contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (key: string) => key, language: "pt" }),
}));
vi.mock("recharts", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      createElement(
        "div",
        null,
        React.cloneElement(children, { width: 500, height: 260 } as any)
      ),
  };
});
const metric = (
  id: number,
  category = "water",
  unit = "m³"
): DashboardKpiData["metrics"][number] => ({
  id,
  name: `Métrica ${id}`,
  nameEn: `Metric ${id}`,
  unit,
  category,
  aggregation: "average",
  series: [
    { week: 42, value: id, contributors: 2 },
    { week: 43, value: null, contributors: 0 },
    { week: 44, value: id + 1, contributors: 3 },
  ],
  latestValue: id + 1,
  latestWeek: 44,
});
function project(
  id = 2,
  metrics = [
    metric(1),
    metric(2, "energy", "kWh"),
    metric(3, "workforce", "pessoas"),
    metric(4, "incidents", "N.º"),
    metric(5, "other", "%"),
    metric(6),
    metric(7),
    metric(8),
  ]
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
      data: { metrics, submittedWeeks: 3, contributionCount: 5 },
    },
    waste: none,
    leed: none,
    siteReports: none,
    operation: none,
    reporting: none,
    calendar: none,
  };
}
function workspace(
  projects: DashboardProjectSnapshot[],
  scope: DashboardIntelligenceWorkspace["scope"] = "project"
): DashboardIntelligenceWorkspace {
  return {
    scope,
    year: 2026,
    month: 11,
    asOf: Date.UTC(2026, 10, 5),
    projects,
    corporate: { state: "disabled", data: null },
    nextProjectCursor: null,
    totalAccessibleProjects: projects.length,
  };
}
const show = (
  projects = [project()],
  scope: DashboardIntelligenceWorkspace["scope"] = "project",
  overrides: Record<string, unknown> = {}
) =>
  render(
    createElement(Performance, {
      workspace: workspace(projects, scope),
      projects,
      metricKey: "",
      onMetric: vi.fn(),
      week: "common",
      onWeek: vi.fn(),
      open: vi.fn(),
      ...overrides,
    })
  );
beforeEach(() => {
  vi.stubGlobal("React", React);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("performance visual gallery", () => {
  it("shows six useful charts immediately, preserving unit-specific metric cards and a closed advanced explorer", () => {
    show();
    const gallery = screen.getByRole("region", { name: "Galeria de métricas" });
    expect(within(gallery).getAllByRole("img")).toHaveLength(6);
    expect(
      within(gallery).getByRole("heading", { name: "Métrica 2" })
    ).toBeTruthy();
    expect(
      within(gallery).getByRole("heading", { name: "Métrica 3" })
    ).toBeTruthy();
    expect(
      within(gallery).getByRole("heading", { name: "Métrica 4" })
    ).toBeTruthy();
    expect(within(gallery).getByText("Energia · kWh · #2")).toBeTruthy();
    expect(
      within(gallery).getByText("Trabalhadores · pessoas · #3")
    ).toBeTruthy();
    expect(
      screen
        .getByText("Explorador avançado · métrica e semana")
        .closest("details")!.open
    ).toBe(false);
    for (const plot of within(gallery).getAllByRole("img"))
      expect(plot.getAttribute("aria-label")!.length).toBeLessThan(250);
  });
  it("filters by category and pages through the remaining metrics instead of creating hundreds of charts", async () => {
    const user = userEvent.setup();
    show();
    const gallery = screen.getByRole("region", { name: "Galeria de métricas" });
    await user.click(
      within(gallery).getByRole("button", { name: "Mais gráficos" })
    );
    expect(within(gallery).getAllByRole("img")).toHaveLength(2);
    await user.selectOptions(
      screen.getByLabelText("Categoria dos gráficos"),
      "energy"
    );
    expect(within(gallery).getAllByRole("img")).toHaveLength(1);
    expect(
      within(gallery).getByRole("heading", { name: "Métrica 2" })
    ).toBeTruthy();
    expect(
      within(gallery).queryByRole("button", { name: "Mais gráficos" })
    ).toBeNull();
  });
  it("uses per-metric common weeks in portfolio, allows exact week selection and never inserts a missing project zero", async () => {
    const user = userEvent.setup();
    const a = project(2, [metric(1)]),
      b = project(3, [
        {
          ...metric(1),
          series: [
            { week: 42, value: 8, contributors: 1 },
            { week: 45, value: 9, contributors: 1 },
          ],
        },
      ]),
      c = project(4, []);
    const open = vi.fn();
    show([a, b, c], "portfolio", { open });
    const gallery = screen.getByRole("region", { name: "Galeria de métricas" });
    expect(
      within(gallery).getByText("Semana 42 · 2/3 projetos com valor")
    ).toBeTruthy();
    await user.selectOptions(
      within(gallery).getByLabelText("Semana de comparação · Métrica 1"),
      "44"
    );
    expect(
      within(gallery).getByText("Semana 44 · 1/3 projetos com valor")
    ).toBeTruthy();
    await user.click(within(gallery).getByText("Dados exatos"));
    const rows = within(gallery).getAllByRole("row");
    expect(rows[2].textContent).toContain("Sem valor nesta semana");
    expect(rows[3].textContent).toContain("Sem valor nesta semana");
    await user.click(within(gallery).getByRole("button", { name: "SIN03" }));
    expect(open).toHaveBeenCalledWith(3, "/kpi");
  });
  it("keeps a zero observation real, but shows a compact empty state for series with no observations", () => {
    const p = project(2, [
      { ...metric(1), series: [{ week: 42, value: null, contributors: 0 }] },
      { ...metric(2), series: [{ week: 42, value: 0, contributors: 1 }] },
    ]);
    show([p]);
    const gallery = screen.getByRole("region", { name: "Galeria de métricas" });
    expect(within(gallery).getAllByRole("img")).toHaveLength(1);
    expect(
      within(gallery).getByText("Sem observações nesta série")
    ).toBeTruthy();
    expect(
      within(gallery).getByRole("img").getAttribute("aria-label")
    ).toContain("Último valor disponível: 0");
  });
  it("does not leak restricted payloads or render a source error as zero", () => {
    const p = project();
    p.kpi.state = "restricted";
    p.waste = { state: "unavailable", data: null };
    show([p]);
    expect(screen.queryByText("Métrica 1")).toBeNull();
    expect(screen.getByText("Acesso restrito")).toBeTruthy();
    expect(screen.queryByText("0 registos nas fontes legíveis")).toBeNull();
  });
  it("turns monthly waste, LER and destination data into three visible charts", () => {
    const p = project(2, []);
    p.waste = {
      state: "ready",
      data: {
        records: 3,
        tonnes: 12,
        invalid: 0,
        months: [
          { month: 1, tonnes: 4, records: 1 },
          { month: 2, tonnes: 8, records: 2 },
        ],
        streams: [{ code: "17 01 01", name: "Betão", tonnes: 12 }],
        destinations: [
          { key: "recycled", tonnes: 8 },
          { key: "unknown", tonnes: 4 },
        ],
      },
    };
    show([p]);
    expect(
      within(
        screen.getByRole("region", { name: "Gráficos de resíduos" })
      ).getAllByRole("img")
    ).toHaveLength(3);
    expect(screen.getByText("Reciclagem declarada")).toBeTruthy();
    expect(screen.getByText("Destino por identificar")).toBeTruthy();
  });
  it("shows six SIN01 charts with separate units and demo flags, explicitly marking a truncated source window", () => {
    const p = project(1, []);
    const codes = [
      "pue",
      "wue_reportado",
      "site_energy_kwh_daily",
      "seawater_intake_temp_c",
      "seawater_flow_lps",
      "it_energy_kwh_daily",
    ];
    p.operation = {
      state: "ready",
      data: {
        metrics: [],
        pueSeries: [],
        coverage: null,
        hasDemo: true,
        series: codes.map((code, index) => ({
          code,
          unit: ["rácio", "L/kWh TI", "kWh", "°C", "L/s", "kWh"][index],
          granularity: "diario",
          points: Array.from({ length: index === 0 ? 400 : 2 }, (_, day) => ({
            date: Date.UTC(2026, 0, 1) + day * 86400000,
            value: index + day / 100,
            isDemo: index === 0,
          })),
          totalPoints: index === 0 ? 12000 : 2,
          truncated: index === 0,
        })),
      },
    };
    show([p]);
    const operation = screen.getByRole("region", { name: "NEST · operação" });
    expect(within(operation).getAllByRole("img")).toHaveLength(6);
    expect(
      within(operation).getByText(
        "400 últimas leituras de 12000 · Janela parcial, não o ano completo · Sem agregação ou interpolação"
      )
    ).toBeTruthy();
    expect(
      within(operation).getByText("Contém dados de demonstração")
    ).toBeTruthy();
    expect(
      within(operation).getAllByText("Dados de demonstração").length
    ).toBeGreaterThan(0);
    for (const plot of within(operation).getAllByRole("img"))
      expect(plot.getAttribute("aria-label")!.length).toBeLessThan(250);
    expect(
      within(operation).getByRole("heading", { name: "WUE reportado" })
    ).toBeTruthy();
  });
  it("preserves PUE-only legacy payloads, without inventing missing WUE curves or Date(0)", () => {
    const p = project(1, []);
    p.operation = {
      state: "ready",
      data: {
        metrics: [
          { code: "PUE", value: 1.1, unit: "", measuredAt: null, isDemo: true },
        ],
        pueSeries: [{ date: Date.UTC(2026, 10, 5), value: 1.1, isDemo: true }],
        coverage: null,
        hasDemo: true,
      },
    };
    show([p]);
    expect(
      within(
        screen.getByRole("region", { name: "NEST · operação" })
      ).getAllByRole("img")
    ).toHaveLength(1);
    expect(screen.queryByText(/1970/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "WUE reportado" })).toBeNull();
  });
});
describe("performance Recharts regression guard", () => {
  it("uses a non-degenerate axis for single or constant readings without altering any readings", () => {
    expect(performanceLineDomain([{ value: 283000 }])).toEqual([0, "auto"]);
    expect(
      performanceLineDomain([
        { value: 283000 },
        { value: 283000 },
        { value: null },
      ])
    ).toEqual([0, "auto"]);
    expect(performanceLineDomain([{ value: 0 }])).toEqual([0, 1]);
    expect(performanceLineDomain([{ value: -5 }])).toEqual(["auto", 0]);
    expect(performanceLineDomain([{ value: 1.15 }, { value: 1.25 }])).toEqual([
      "auto",
      "auto",
    ]);
    expect(performanceLineDomain([{ value: null }])).toEqual(["auto", "auto"]);
  });
  it("places axes, grid and tooltip directly in each chart, never a Fragment helper", () => {
    const source = fs.readFileSync(
      "client/src/components/dashboard/PerformanceVisualCharts.tsx",
      "utf8"
    );
    const ast = ts.createSourceFile(
      "PerformanceVisualCharts.tsx",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    let count = 0;
    function visit(node: ts.Node) {
      if (
        ts.isJsxElement(node) &&
        ["BarChart", "LineChart"].includes(
          node.openingElement.tagName.getText(ast)
        )
      ) {
        const direct = node.children
          .filter(ts.isJsxSelfClosingElement)
          .map(child => child.tagName.getText(ast));
        for (const name of ["XAxis", "YAxis", "Tooltip", "CartesianGrid"])
          expect(direct).toContain(name);
        expect(node.children.some(ts.isJsxFragment)).toBe(false);
        count++;
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
    expect(count).toBe(2);
    expect(source).toContain("fontSize: 14");
    expect(source).toContain("connectNulls={false}");
    expect(source).not.toContain('type="monotone"');
  });
});

// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import ts from "typescript";
import {
  DashboardIntelligence,
  type DashboardIntelligenceProps,
} from "../client/src/components/dashboard/DashboardIntelligence";
import type {
  DashboardProjectSnapshot,
  DashboardIntelligenceWorkspace,
} from "../shared/dashboard-intelligence";
vi.mock("../client/src/contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (key: string) => key, language: "pt" }),
}));
vi.mock("recharts", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) =>
      createElement("div", null, children),
  };
});
function project(id = 2): DashboardProjectSnapshot {
  const none = { state: "disabled" as const, data: null };
  return {
    id,
    code: `SIN0${id}`,
    name: `Projeto ${id}`,
    enabledModules: "[]",
    pmAccessModules: null,
    phases: {
      state: "ready",
      data: {
        current: "construction",
        next: null,
        rows: [
          {
            key: "construction",
            name: "Construção",
            nameEn: "Construction",
            total: 10,
            completed: 3,
            pending: 7,
          },
        ],
        pending: [],
      },
    },
    weekly: none,
    monthly: { state: "ready", data: { reports: [] } },
    kpi: {
      state: "ready",
      data: {
        submittedWeeks: 2,
        contributionCount: 3,
        metrics: [
          {
            id: 17,
            name: "Água",
            nameEn: "Water",
            unit: "m³",
            category: "water",
            aggregation: "sum",
            series: [
              { week: 43, value: 5, contributors: 1 },
              { week: 45, value: null, contributors: 0 },
            ],
            latestValue: null,
            latestWeek: 45,
          },
        ],
      },
    },
    waste: none,
    leed: { state: "empty", data: null },
    siteReports: none,
    operation: none,
    reporting: {
      state: "ready",
      data: {
        expected: 1,
        delivered: 0,
        approved: 0,
        late: 1,
        missing: 0,
        pendingReview: 0,
        draft: 0,
        upcoming: 0,
        tasks: [
          {
            id: "monthly",
            kind: "monthly_inspection",
            label: "Fiscalização Novembro",
            company: "Empresa A",
            owner: null,
            dueAt: null,
            status: "late",
            period: "2026-11",
            sourcePath: "/relatorio-mensal",
          },
        ],
      },
    },
    calendar: none,
  };
}
function workspace(projects = [project()]): DashboardIntelligenceWorkspace {
  return {
    scope: "project",
    year: 2026,
    month: 11,
    asOf: Date.UTC(2026, 10, 5),
    projects,
    totalAccessibleProjects: projects.length,
    nextProjectCursor: null,
    corporate: { state: "disabled", data: null },
  };
}
let props: DashboardIntelligenceProps;
beforeEach(() => {
  vi.stubGlobal("React", React);
  props = {
    data: workspace(),
    loading: false,
    error: false,
    onRefresh: vi.fn(),
    role: "admin",
    openProject: vi.fn(),
    onNextPage: vi.fn(),
    onFirstPage: vi.fn(),
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const show = () => render(createElement(DashboardIntelligence, props));
describe("dashboard intelligence UI", () => {
  it("uses four accessible keyboard-operable tabs, a global progress label and no stacked hidden analysis", async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.getByText("Progresso global de medidas")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Construção" })).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "KPI · evolução semanal" })
    ).toBeNull();
    screen.getByRole("tab", { name: "Visão geral" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(
      screen
        .getByRole("tab", { name: "Reporting" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(
      screen.getByRole("tab", { name: "Reporting" }).id
    );
  });
  it("connects refresh and monthly priorities to the exact selected year/month without Date(0)", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: "Atualizar dados" }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
    await user.click(
      screen.getByRole("button", { name: /Fiscalização Novembro/ })
    );
    expect(props.openProject).toHaveBeenCalledWith(
      2,
      "/relatorio-mensal?year=2026&month=11"
    );
    expect(screen.queryByText(/1970/)).toBeNull();
  });
  it("shows uncreated months as Sem relatório, never overdue, and opens a monthly source", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("tab", { name: "Reporting" }));
    const month = screen.getByRole("button", {
      name: "Relatório Mensal 2026-11: Sem relatório",
    });
    expect(month.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Prazo vencido na fonte")).toBeNull();
    await user.click(month);
    expect(props.openProject).toHaveBeenLastCalledWith(
      2,
      "/relatorio-mensal?year=2026&month=11"
    );
  });
  it("keeps metric/week selection controlled across project changes and offers exact series contributors", async () => {
    const user = userEvent.setup();
    props.data!.scope = "portfolio";
    props.data!.projects.push(project(3));
    show();
    await user.click(screen.getByRole("tab", { name: "Desempenho" }));
    await user.click(
      screen.getByText("Explorador avançado · métrica e semana")
    );
    await user.selectOptions(
      screen.getByLabelText("Semana de comparação"),
      "45"
    );
    const explorer = screen
      .getByRole("heading", { name: "KPI · comparação entre projetos" })
      .closest("section")!;
    expect(
      within(explorer).getAllByText("Sem valor nesta semana")
    ).toHaveLength(2);
    const selected = (
      screen.getByLabelText("Métrica e unidade") as HTMLSelectElement
    ).value;
    const next = workspace([project(4)]);
    next.scope = "portfolio";
    cleanup();
    const view = show();
    await user.click(screen.getByRole("tab", { name: "Desempenho" }));
    await user.click(
      screen.getByText("Explorador avançado · métrica e semana")
    );
    await user.selectOptions(
      screen.getByLabelText("Semana de comparação"),
      "45"
    );
    props.data = next;
    view.rerender(createElement(DashboardIntelligence, props));
    expect(
      (screen.getByLabelText("Semana de comparação") as HTMLSelectElement).value
    ).toBe("45");
    expect(
      (screen.getByLabelText("Métrica e unidade") as HTMLSelectElement).value
    ).toBe(selected);
  });
  it("never renders private restricted payloads and does not convert source errors into green zero", async () => {
    const user = userEvent.setup();
    const p = props.data!.projects[0];
    p.reporting = {
      state: "restricted",
      data: {
        ...p.reporting.data!,
        tasks: [{ ...p.reporting.data!.tasks[0], label: "PRIVATE SECRET" }],
      },
    };
    p.waste = { state: "unavailable", data: null };
    show();
    expect(screen.queryByText(/PRIVATE SECRET/)).toBeNull();
    expect(screen.getByText(/Valores em falta não são zero/)).toBeTruthy();
    const modules = screen
      .getByRole("heading", { name: "Estado dos módulos" })
      .closest("section")!;
    expect(within(modules).getByText("Fonte indisponível")).toBeTruthy();
    expect(within(modules).queryByText(/0 t/)).toBeNull();
    expect(
      within(modules)
        .getByRole("button", { name: /Reporting e aprovações/ })
        .hasAttribute("disabled")
    ).toBe(true);
    await user.click(screen.getByRole("tab", { name: "Desempenho" }));
    expect(screen.queryByText("0 registos nas fontes legíveis")).toBeNull();
  });
  it("renders ISO exactly once in portfolio, never in the project view", async () => {
    const user = userEvent.setup();
    props.data!.scope = "portfolio";
    props.data!.corporate = {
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
        calendar: { events: [] },
      },
    };
    const view = show();
    await user.click(
      screen.getByRole("tab", { name: "Fases e certificações" })
    );
    expect(screen.getAllByText("ISO 14001")).toHaveLength(1);
    props.data = workspace();
    view.rerender(createElement(DashboardIntelligence, props));
    expect(
      screen.queryByRole("heading", { name: "ISO · corporativo" })
    ).toBeNull();
  });
  it("shows operation metrics and PUE demo flags with construction explicitly not applicable", async () => {
    const user = userEvent.setup();
    const p = project(1);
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
    props.data = workspace([p]);
    show();
    const telemetry = screen
      .getByRole("heading", { name: "Telemetria operacional" })
      .closest("section")!;
    expect(
      within(telemetry).getByText("PUE", { selector: ".di-metric-label" })
    ).toBeTruthy();
    expect(within(telemetry).queryByText("Cobertura operacional")).toBeNull();
    expect(within(telemetry).queryByText("Entregas registadas")).toBeNull();
    const eed = screen
      .getByRole("heading", { name: "EED · eficiência reportada" })
      .closest("section")!;
    expect(within(eed).getAllByText("Sem dados para classificar")).toHaveLength(
      2
    );
    expect(eed.querySelector(".do-eed-strip")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "ESQ / IAQ · âmbito de leitura" })
    ).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Desempenho" }));
    expect(
      screen.getByRole("heading", { name: "NEST · operação" })
    ).toBeTruthy();
    expect(screen.getAllByText(/Dados de demonstração/).length).toBeGreaterThan(
      0
    );
    expect(screen.getByText(/Contém dados de demonstração/)).toBeTruthy();
    expect(screen.getByText(/KPI de construção não aplicáveis/)).toBeTruthy();
  });
  it("handles unavailable initial data and next/first pagination with real handlers", async () => {
    const user = userEvent.setup();
    props.data = undefined;
    props.error = true;
    const view = show();
    expect(screen.getByRole("alert").textContent).toContain("Não foi possível");
    await user.click(screen.getByRole("button", { name: "Atualizar dados" }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
    props.data = workspace();
    props.data.scope = "portfolio";
    props.data.nextProjectCursor = 12;
    props.data.totalAccessibleProjects = 20;
    props.error = false;
    view.rerender(createElement(DashboardIntelligence, props));
    await user.click(screen.getByRole("button", { name: "Próximos projetos" }));
    await user.click(screen.getByRole("button", { name: "Primeira página" }));
    expect(props.onNextPage).toHaveBeenCalledOnce();
    expect(props.onFirstPage).toHaveBeenCalledOnce();
  });
  it("filters portfolio actions without treating empty or inaccessible sources as completed", async () => {
    const user = userEvent.setup();
    props.data = workspace([project(2), project(3)]);
    props.data.scope = "portfolio";
    props.data.projects[1].phases = { state: "disabled", data: null };
    props.data.projects[1].reporting = { state: "restricted", data: null };
    show();
    await user.selectOptions(
      screen.getByLabelText("Filtrar projetos"),
      "pending"
    );
    expect(
      screen.queryByRole("button", { name: /SIN03.*Projeto 3/ })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: /SIN02.*Projeto 2/ })
    ).toBeTruthy();
  });
});
describe("Recharts regression guard", () => {
  it("keeps axes, grid and tooltip as direct children rather than a Fragment helper", () => {
    const file = fs.readFileSync(
      "client/src/components/dashboard/IntelligenceCharts.tsx",
      "utf8"
    );
    const ast = ts.createSourceFile(
      "chart.tsx",
      file,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    let count = 0;
    function visit(node: ts.Node) {
      if (
        ts.isJsxElement(node) &&
        ["BarChart", "LineChart", "PieChart"].includes(
          node.openingElement.tagName.getText(ast)
        )
      ) {
        const direct = node.children
          .filter(ts.isJsxSelfClosingElement)
          .map(child => child.tagName.getText(ast));
        expect(direct).toContain("Tooltip");
        if (node.openingElement.tagName.getText(ast) !== "PieChart") {
          expect(direct).toContain("XAxis");
          expect(direct).toContain("YAxis");
          expect(direct).toContain("CartesianGrid");
        }
        count++;
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
    expect(count).toBe(4);
  });
});

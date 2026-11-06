// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import {
  DashboardIntelligence,
  type DashboardIntelligenceProps,
} from "../client/src/components/dashboard/DashboardIntelligence";
import {
  recentMetricPoints,
  overviewMetrics,
  PortfolioComparison,
  CertificationPanel,
} from "../client/src/components/dashboard/DecisionOverviewVisuals";
import {
  decisionText,
  humanDeliverable,
} from "../client/src/components/dashboard/decision-overview-text";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
  DashboardSource,
  DashboardKpiData,
} from "../shared/dashboard-intelligence";
import type { DashboardCertificationSummary } from "../shared/dashboard-certification-summary";

let language = "pt";
vi.mock("../client/src/contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (key: string) => key, language }),
}));
vi.mock("recharts", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) =>
      createElement("div", null, children),
  };
});
const disabled = (): DashboardSource<never> => ({
  state: "disabled",
  data: null,
});
function metric(
  id: number,
  name: string,
  unit: string,
  aggregation: "sum" | "average" | "none" = "sum"
): DashboardKpiData["metrics"][number] {
  return {
    id,
    name,
    nameEn: name === "Água" ? "Water" : name,
    unit,
    aggregation,
    category: "other",
    series: [
      { week: 38, value: 9999, contributors: 1 },
      { week: 40, value: 8, contributors: 2 },
      { week: 41, value: null, contributors: 0 },
      { week: 42, value: 10, contributors: 2 },
      { week: 43, value: 0, contributors: 2 },
      { week: 45, value: 12, contributors: 3 },
    ],
    latestValue: 12,
    latestWeek: 45,
  };
}
function project(id = 2): DashboardProjectSnapshot {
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
        pending: [
          {
            id: 6,
            number: "M6",
            label: "Contenção de derrames",
            owner: "Ana",
            update: "Evidência por validar",
            status: "bloqueado",
            updatedAt: Date.UTC(2026, 10, 4),
          },
        ],
      },
    },
    weekly: {
      state: "ready",
      data: {
        total: 6,
        approved: 2,
        review: 3,
        rejected: 1,
        draft: 0,
        series: [{ week: 45, approved: 2, review: 3, rejected: 1, draft: 0 }],
        companies: [],
      },
    },
    monthly: {
      state: "ready",
      data: {
        reports: [
          {
            id: 8,
            month: 11,
            status: "draft",
            evaluated: 12,
            total: 20,
            nc: 3,
            dueAt: Date.UTC(2026, 10, 10),
            updatedAt: Date.UTC(2026, 10, 4),
          },
        ],
      },
    },
    kpi: {
      state: "ready",
      data: {
        submittedWeeks: 6,
        contributionCount: 12,
        metrics: [
          metric(1, "Água", "m³"),
          metric(2, "Eletricidade", "kWh"),
          metric(3, "Trabalhadores", "pessoas", "average"),
          metric(4, "Incidentes", "n.º", "none"),
        ],
      },
    },
    waste: disabled(),
    leed: {
      state: "ready",
      data: {
        certificationId: 2,
        version: "v4.1",
        targetLevel: "Gold",
        plannedPoints: 60,
        confirmedPoints: 31,
        maxPoints: 110,
        areas: [],
      },
    },
    siteReports: {
      state: "ready",
      data: {
        total: 1,
        draft: 1,
        finalized: 0,
        reports: [
          {
            id: 19,
            kind: "esq",
            companyName: "Empresa A",
            start: Date.UTC(2026, 10, 1),
            end: Date.UTC(2026, 10, 4),
            status: "draft",
            assessed: 5,
            items: 10,
            nc: 2,
            photos: 4,
          },
        ],
      },
    },
    operation: disabled(),
    reporting: {
      state: "ready",
      data: {
        expected: 4,
        delivered: 2,
        approved: 1,
        late: 1,
        missing: 1,
        pendingReview: 1,
        draft: 0,
        upcoming: 1,
        tasks: [
          {
            id: "late",
            kind: "monthly_inspection",
            label: "Fiscalização Novembro",
            company: "Empresa A",
            owner: "João",
            dueAt: Date.UTC(2026, 10, 1),
            status: "late",
            sourcePath: "/relatorio-mensal",
            period: "2026-11",
          },
          {
            id: "future",
            kind: "monthly_inspection",
            label: "monthly_inspection",
            company: null,
            owner: "Rita",
            dueAt: Date.UTC(2026, 10, 20),
            status: "upcoming",
            sourcePath: "/relatorio-mensal",
            period: "2026-11",
          },
        ],
      },
    },
    calendar: disabled(),
  };
}
function certification(): DashboardCertificationSummary {
  return {
    year: 2026,
    revision: 4,
    updatedAt: Date.UTC(2026, 10, 4),
    pue: {
      value: 1.25,
      coverageMonths: 8,
      guideClass: "C",
      nextThreshold: 1.2,
      gap: 0.05,
    },
    wue: {
      value: null,
      coverageMonths: 0,
      guideClass: null,
      nextThreshold: null,
      gap: null,
    },
    renewableFraction: 0.72,
    reusedHeatFraction: null,
    months: [
      {
        month: 10,
        pue: 1.25,
        wue: null,
        totalKwh: 125000,
        itKwh: 100000,
        waterM3: null,
      },
    ],
    leed: {
      points: 42,
      target: 60,
      gap: 18,
      level: "Gold",
      complete: false,
      source: "estimate",
    },
    cele: {
      thermalKw: null,
      emissionsTonnes: null,
      unknownUnits: 1,
      unquantifiedLitres: 9,
    },
    evidenceCount: 3,
    checks: { total: 8, validated: 3, pending: 5 },
  };
}
function workspace(projects = [project()]): DashboardIntelligenceWorkspace {
  return {
    scope: "project",
    year: 2026,
    month: 11,
    asOf: Date.UTC(2026, 10, 5),
    projects,
    corporate: disabled(),
    nextProjectCursor: null,
    totalAccessibleProjects: projects.length,
  };
}
let props: DashboardIntelligenceProps;
beforeEach(() => {
  language = "pt";
  vi.stubGlobal("React", React);
  props = {
    data: workspace(),
    loading: false,
    error: false,
    role: "admin",
    openProject: vi.fn(),
    onRefresh: vi.fn(),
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
const section = (heading: string) =>
  screen.getByRole("heading", { name: heading }).closest("section")!;

describe("decision overview data semantics", () => {
  it("keeps the last six weeks, null gaps and real zeroes; never sums headcounts, ratios or successive weeks", () => {
    const rows = recentMetricPoints(
      metric(3, "Trabalhadores", "pessoas", "average")
    );
    expect(rows.map(row => row.week)).toEqual([40, 41, 42, 43, 44, 45]);
    expect(rows.map(row => row.value)).toEqual([8, null, 10, 0, null, 12]);
    expect(rows[5].contributors).toBe(3);
    expect(rows.some(row => row.value === 9999)).toBe(false);
    const p = project();
    expect(overviewMetrics(p).map(row => row.id)).toEqual([1, 2, 3, 4]);
    p.code = "SIN01";
    expect(overviewMetrics(p)).toEqual([]);
    p.code = "SIN02";
    p.kpi.state = "restricted";
    expect(overviewMetrics(p)).toEqual([]);
  });
  it("selects electricity consumption rather than electric vehicles, and water volume rather than pH or intensity", () => {
    const p = project();
    p.kpi.data!.metrics.unshift(
      metric(10, "Veículos elétricos", "N.º"),
      metric(11, "Qualidade da água pH", "pH"),
      metric(12, "Intensidade de água", "L/kWh")
    );
    expect(overviewMetrics(p).map(row => row.id)).toEqual([1, 2, 3, 4]);
  });
  it("uses human local PT/EN aliases and preserves authored task labels", () => {
    expect(
      humanDeliverable("monthly_inspection", "monthly_inspection", "pt")
    ).toBe("Relatório mensal");
    expect(humanDeliverable("weekly_gc", "weekly_gc", "en")).toBe(
      "Weekly sheet"
    );
    expect(
      humanDeliverable("Fiscalização Novembro", "monthly_inspection", "pt")
    ).toBe("Fiscalização Novembro");
    expect(decisionText("en", "guide")).toBe(
      "Guide reference · not an official label"
    );
  });
});
describe("decision overview UI", () => {
  it("renders useful project modules, trend units, documentary phase owner/update and a visible configurable official photograph", () => {
    show();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.getByRole("heading", { name: "Construção" })).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Progresso documental DCAPE" })
    ).toBeTruthy();
    expect(screen.getByText("Primeira fase com pendências")).toBeTruthy();
    expect(screen.getByText("Progresso global de medidas")).toBeTruthy();
    const phases = section("Progresso documental DCAPE");
    expect(phases.textContent).toContain("Ana");
    expect(phases.textContent).toContain("Evidência por validar");
    expect(phases.textContent).toContain("04/11/2026");
    const trends = section("Tendências recentes");
    expect(within(trends).getAllByRole("img")).toHaveLength(4);
    expect(trends.textContent).toContain("kWh");
    expect(trends.textContent).toContain("pessoas");
    expect(within(trends).getAllByText(/Último valor observado/)).toHaveLength(
      4
    );
    expect(
      screen.getByRole("img", { name: "Start Campus" }).getAttribute("src")
    ).toMatch(/^\/api\/brand\/media\?key=start-campus-/);
    expect(
      screen.queryByRole("heading", { name: "Telemetria operacional" })
    ).toBeNull();
    expect(
      within(section("Estado dos módulos")).queryByRole("button", {
        name: /Resíduos/,
      })
    ).toBeNull();
    expect(
      within(section("Reporting e aprovações")).getAllByRole("img")
    ).toHaveLength(2);
  });
  it("keeps meaningful permitted weekly/monthly/KPI data for DO/PM with restricted reporting, and never leaks hidden payloads", () => {
    props.role = "do";
    const p = props.data!.projects[0];
    p.reporting = {
      state: "restricted",
      data: {
        ...p.reporting.data!,
        expected: 9999,
        tasks: [
          { ...p.reporting.data!.tasks[0], label: "PRIVATE REPORT SECRET" },
        ],
      },
    };
    p.waste = { state: "unavailable", data: null };
    show();
    expect(screen.queryByText(/PRIVATE REPORT SECRET/)).toBeNull();
    expect(screen.queryByText(/9999/)).toBeNull();
    const reports = section("Reporting e aprovações");
    expect(within(reports).getAllByRole("img")).toHaveLength(1);
    expect(reports.textContent).toContain("12 / 20");
    expect(section("Tendências recentes").textContent).toContain("Água");
    const module = section("Estado dos módulos");
    expect(module.textContent).toContain("Fonte indisponível");
    expect(module.textContent).not.toContain("0 t");
    expect(screen.getByRole("heading", { name: "Agir agora" })).toBeTruthy();
  });
  it("places future reporting tasks in agenda instead of act-now, and opens exact monthly and phase routes", async () => {
    const user = userEvent.setup();
    show();
    const priorities = section("Agir agora");
    expect(priorities.textContent).not.toContain("monthly_inspection");
    expect(priorities.textContent).not.toContain("20/11/2026");
    const agenda = section("Agenda · próximos 30 dias");
    expect(agenda.textContent).toContain("Relatório mensal");
    await user.click(
      within(priorities).getByRole("button", { name: /Fiscalização Novembro/ })
    );
    expect(props.openProject).toHaveBeenLastCalledWith(
      2,
      "/relatorio-mensal?year=2026&month=11"
    );
    await user.click(
      within(section("Progresso documental DCAPE")).getByRole("button", {
        name: /Abrir detalhe/,
      })
    );
    expect(props.openProject).toHaveBeenLastCalledWith(2, "/timeline");
    await user.click(
      within(agenda).getByRole("button", { name: /Relatório mensal/ })
    );
    expect(props.openProject).toHaveBeenLastCalledWith(
      2,
      "/relatorio-mensal?year=2026&month=11"
    );
    expect(screen.queryByText(/1970/)).toBeNull();
  });
  it("uses certification source coverage and guide class only, with no class inferred from demo telemetry or null WUE", async () => {
    const user = userEvent.setup();
    const p = project(1) as DashboardProjectSnapshot & {
      certifications?: DashboardSource<DashboardCertificationSummary>;
    };
    p.certifications = { state: "ready", data: certification() };
    p.operation = {
      state: "ready",
      data: {
        metrics: [
          {
            code: "pue",
            value: 1.05,
            unit: "",
            measuredAt: Date.UTC(2026, 10, 5),
            isDemo: true,
          },
        ],
        pueSeries: [{ date: Date.UTC(2026, 10, 5), value: 1.05, isDemo: true }],
        coverage: 1,
        hasDemo: true,
      },
    };
    props.data = workspace([p]);
    show();
    const cert = section("EED · eficiência reportada");
    expect(cert.textContent).toContain("1,25");
    expect(cert.textContent).toContain("8/12");
    expect(cert.textContent).toContain("0/12");
    expect(cert.textContent).not.toContain("1,05");
    expect(within(cert).getAllByRole("img")).toHaveLength(1);
    expect(within(cert).getByRole("img").getAttribute("aria-label")).toContain(
      "Classe de referência C"
    );
    expect(within(cert).getByText("Sem dados para classificar")).toBeTruthy();
    expect(
      within(cert).getByRole("button", { name: /Pontos LEED/ }).textContent
    ).toContain("Objetivo: 60 pontos");
    expect(
      within(cert).getByRole("button", { name: /Pontos LEED/ }).textContent
    ).not.toContain("Gold");
    expect(section("Telemetria operacional").textContent).toContain(
      "não usados na classificação EED"
    );
    await user.click(
      within(cert).getByRole("button", { name: /^Certificações/ })
    );
    expect(props.openProject).toHaveBeenLastCalledWith(1, "/certificacoes");
    cleanup();
    p.certifications = { state: "restricted", data: certification() };
    show();
    const restricted = section("EED · eficiência reportada");
    expect(within(restricted).queryByRole("img")).toBeNull();
    expect(restricted.textContent).not.toContain("1,25");
    expect(restricted.textContent).toContain("—/12");
  });
  it("hides explicitly disabled certification source instead of a placeholder", () => {
    const p = project(1) as DashboardProjectSnapshot & {
      certifications?: DashboardSource<DashboardCertificationSummary>;
    };
    p.certifications = disabled();
    render(
      createElement(CertificationPanel, {
        project: p,
        year: 2026,
        open: vi.fn(),
      })
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });
  it("compares operation separately from construction with periods, microtrends, filter and pagination still working", async () => {
    const user = userEvent.setup();
    const p = project(1) as DashboardProjectSnapshot & {
      certifications?: DashboardSource<DashboardCertificationSummary>;
    };
    p.certifications = { state: "ready", data: certification() };
    props.data = workspace([p, project(2)]);
    props.data.scope = "portfolio";
    props.data.nextProjectCursor = 2;
    props.data.totalAccessibleProjects = 8;
    show();
    const table = within(section("Projetos lado a lado")).getByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows[1].textContent).toContain("Operação · SIN01");
    expect(rows[1].textContent).toContain("8/12");
    expect(rows[1].textContent).not.toContain("Trabalhadores");
    expect(rows[2].textContent).toContain("Âmbito de construção");
    expect(rows[2].textContent).toContain("kWh");
    expect(rows[2].textContent).toContain("Semana 45");
    await user.selectOptions(
      screen.getByLabelText("Filtrar projetos"),
      "pending"
    );
    await user.click(screen.getByRole("button", { name: "Próximos projetos" }));
    await user.click(screen.getByRole("button", { name: "Primeira página" }));
    expect(props.onNextPage).toHaveBeenCalledOnce();
    expect(props.onFirstPage).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("tab", { name: "Reporting" }));
    expect(
      screen
        .getByRole("tab", { name: "Reporting" })
        .getAttribute("aria-selected")
    ).toBe("true");
  });
  it("renders new decision copy in English and does not publish private certification/metric payloads", () => {
    language = "en";
    const p = project(1) as DashboardProjectSnapshot & {
      certifications?: DashboardSource<DashboardCertificationSummary>;
    };
    p.certifications = { state: "restricted", data: certification() };
    render(
      createElement(PortfolioComparison, {
        projects: [p],
        year: 2026,
        month: 11,
        open: vi.fn(),
      })
    );
    expect(
      screen.getByRole("heading", { name: "Projects side by side" })
    ).toBeTruthy();
    expect(screen.getAllByText(/No data to classify/)).toHaveLength(2);
    expect(screen.queryByText(/1,25/)).toBeNull();
    expect(screen.queryByText(/8\/12/)).toBeNull();
  });
  it("keeps construction projects without observations concise and never infers EED or all-good zeroes", () => {
    const p = project(7);
    p.code = "SUB400";
    p.kpi = { state: "empty", data: null };
    p.reporting = { state: "restricted", data: null };
    p.weekly = { state: "empty", data: null };
    p.monthly = { state: "empty", data: null };
    p.leed = { state: "empty", data: null };
    p.siteReports = disabled();
    props.data = workspace([p]);
    show();
    expect(screen.getByRole("heading", { name: /SUB400/ })).toBeTruthy();
    expect(
      within(section("Tendências recentes")).queryByRole("img")
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "EED · eficiência reportada" })
    ).toBeNull();
    expect(screen.queryByText(/0 t/)).toBeNull();
    expect(
      within(section("Estado dos módulos"))
        .getByRole("button", { name: /Reporting e aprovações/ })
        .hasAttribute("disabled")
    ).toBe(true);
  });
  it("omits SIN01 empty reporting and labels a no-deliveries window without 0/0", () => {
    const p = project(1);
    p.weekly = disabled();
    p.monthly = disabled();
    p.reporting = {
      state: "ready",
      data: {
        expected: 0,
        delivered: 0,
        approved: 0,
        late: 0,
        missing: 0,
        pendingReview: 0,
        draft: 0,
        upcoming: 0,
        tasks: [],
      },
    };
    props.data = workspace([p]);
    show();
    expect(
      screen.queryByRole("heading", { name: "Reporting e aprovações" })
    ).toBeNull();
    expect(
      screen.getByText("Sem entregas previstas nesta janela")
    ).toBeTruthy();
  });
  it("uses isolated readable CSS and no opaque green photo veil or huge empty minimum heights", () => {
    const css = readFileSync(
      "client/src/components/dashboard/decision-overview.css",
      "utf8"
    );
    expect(css).toContain("font-size: 16px");
    expect(css).toContain("font-size: 22px");
    expect(css).toContain("font-size: 34px");
    expect(css).toContain("min-height: auto");
    expect(css).toContain("max-width: 540px");
    const photo = css.slice(
      css.indexOf(".do-context-photo::after"),
      css.indexOf(".do-two-column")
    );
    expect(photo).toContain("width: 28px");
    expect(photo).not.toContain("green");
  });
});

// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type OperationReading } from "../client/src/lib/operation-time-series";
const mocks = vi.hoisted(() => ({ language: "pt" }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language, t: (key: string) => key }),
}));
vi.mock("recharts", () => {
  const Box = ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children);
  const Scatter = ({ data, name }: { data: unknown[]; name: string }) =>
    React.createElement(
      "div",
      { "data-testid": "pue-pairs", "data-name": name },
      String(data.length)
    );
  const Line = ({
    connectNulls,
    dataKey,
  }: {
    connectNulls: boolean;
    dataKey: string;
  }) =>
    React.createElement("div", {
      "data-testid": "temporal-line",
      "data-connect-nulls": String(connectNulls),
      "data-key": dataKey,
    });
  const ReferenceLine = ({ x, y }: { x?: number; y?: number }) =>
    React.createElement("div", {
      "data-testid": "target-line",
      "data-x": x,
      "data-y": y,
    });
  return {
    CartesianGrid: Box,
    ReferenceLine,
    ResponsiveContainer: Box,
    Scatter,
    ScatterChart: Box,
    Tooltip: Box,
    XAxis: Box,
    YAxis: Box,
    Line,
    LineChart: Box,
    Legend: Box,
  };
});
import { OperationPueWueChart } from "../client/src/components/operation-decision/OperationPueWueChart";
import { OperationTemporalCharts } from "../client/src/components/operation-decision/OperationTemporalCharts";
const row = (
  metricCode: string,
  day: string,
  value: unknown,
  extra: Partial<OperationReading> = {}
): OperationReading => ({
  metricCode,
  measuredAt: Date.parse(`${day}T00:00:00Z`),
  value,
  granularity: "diario",
  dataQuality: "valid",
  ...extra,
});
afterEach(() => {
  cleanup();
  mocks.language = "pt";
});

describe("Operations — gráficos e integração de apresentação", () => {
  it("renderiza um par PUE/WUE e não exige uma série de dois pontos", () => {
    render(
      React.createElement(OperationPueWueChart, {
        readings: [
          row("pue", "2026-01-01", 1.2),
          row("wue_calculated_daily", "2026-01-01", 0),
        ],
        settings: { targetPue: 1.3, targetWueLkwh: 0 },
      })
    );
    expect(screen.getByTestId("operation-pue-wue-plot")).toBeTruthy();
    expect(screen.getByTestId("pue-pairs").textContent).toBe("1");
    expect(screen.getAllByTestId("target-line")).toHaveLength(2);
    expect(screen.getByText(/Um ponto isolado é visível/)).toBeTruthy();
  });
  it("mostra vazio sem fabricar pontos a partir de metas ilustrativas", () => {
    render(
      React.createElement(OperationPueWueChart, {
        readings: [row("pue", "2026-01-01", 1.2)],
        settings: { configurationMode: "illustrative", targetWueLkwh: 0.3 },
        canConfigure: true,
      })
    );
    expect(screen.queryByTestId("pue-pairs")).toBeNull();
    expect(screen.getByText(/Sem pares PUE\/WUE válidos/)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Metas e fator de carbono" })
        .getAttribute("href")
    ).toBe("/admin?tab=operacao&section=eficiencia");
  });
  it("separa pares demo/reais e permite selecionar pares detalhados explicitamente", async () => {
    const readings = [
      row("pue", "2026-01-01", 1.2),
      row("wue_reportado", "2026-01-01", 0.1),
      row("pue", "2026-01-01", 1.3, { isDemo: true }),
      row("wue_reportado", "2026-01-01", 0.2, { isDemo: true }),
    ];
    render(
      React.createElement(OperationPueWueChart, {
        readings,
        allowDetailed: true,
      })
    );
    expect(
      screen
        .getAllByTestId("pue-pairs")
        .map(item => item.getAttribute("data-name"))
    ).toEqual(["Medições", "Demonstração"]);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "15 minutos" }));
    expect(screen.queryByTestId("pue-pairs")).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "15 minutos" })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });
  it("mostra energia, água e carbono em gráficos separados com lacunas na tabela", () => {
    const readings = [
      row("site_energy_kwh_daily", "2026-01-01", 100),
      row("site_energy_kwh_daily", "2026-01-03", 0),
      row("water_consumption_m3_daily", "2026-01-01", 2),
    ];
    render(
      React.createElement(OperationTemporalCharts, {
        readings,
        grouping: "dia",
        settings: { electricityCarbonFactorKgKwh: 0.25 },
        canConfigure: true,
      })
    );
    expect(
      screen.getByText("Evolução de água, energia e carbono")
    ).toBeTruthy();
    expect(screen.getAllByTestId("operation-measured-timeline")).toHaveLength(
      3
    );
    expect(
      screen
        .getAllByTestId("temporal-line")
        .every(item => item.getAttribute("data-connect-nulls") === "false")
    ).toBe(true);
    const tables = screen.getAllByRole("table", { hidden: true });
    expect(tables).toHaveLength(3);
    expect(within(tables[0]).getByText("02/01/2026")).toBeTruthy();
    expect(within(tables[0]).getAllByText("—").length).toBeGreaterThan(0);
    expect(
      screen
        .getByRole("link", { name: "Fontes e cálculos" })
        .getAttribute("href")
    ).toBe("/admin?tab=operacao&section=fontes");
  });
  it("não expõe links admin nem gráfico de carbono sem fator", () => {
    render(
      React.createElement(OperationTemporalCharts, {
        readings: [row("site_energy_kwh_daily", "2026-01-01", 100)],
        grouping: "dia",
      })
    );
    expect(screen.getAllByTestId("operation-measured-timeline")).toHaveLength(
      1
    );
    expect(screen.getByText(/Configure um fator de eletricidade/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("mantém dados demo num gráfico separado e indica o fator ilustrativo", () => {
    render(
      React.createElement(OperationTemporalCharts, {
        readings: [
          row("site_energy_kwh_daily", "2026-01-01", 100, { isDemo: true }),
        ],
        grouping: "dia",
        settings: {
          electricityCarbonFactorKgKwh: 0.25,
          configurationMode: "illustrative",
        },
      })
    );
    expect(screen.queryByTestId("operation-measured-timeline")).toBeNull();
    expect(screen.getAllByTestId("operation-demo-timeline")).toHaveLength(2);
    expect(screen.getByText(/Fator ilustrativo · estimativa/)).toBeTruthy();
  });
  it("apresenta estados EN, carregamento e erro recuperável", async () => {
    mocks.language = "en";
    const retry = vi.fn();
    render(
      React.createElement(OperationTemporalCharts, {
        readings: [],
        grouping: "dia",
        loading: true,
        error: "query unavailable",
        onRetry: retry,
      })
    );
    expect(screen.getByText("Water, energy and carbon over time")).toBeTruthy();
    expect(
      screen.getAllByText("Loading operational readings…").length
    ).toBeGreaterThan(0);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    cleanup();
    render(React.createElement(OperationPueWueChart, { readings: [] }));
    expect(screen.getByText(/No valid PUE\/WUE pairs/)).toBeTruthy();
  });
});

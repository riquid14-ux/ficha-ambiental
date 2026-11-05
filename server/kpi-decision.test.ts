import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import {
  metricAnalysis,
  periodWeeks,
  reportingSummary,
  submissionLabel,
  type DecisionMetric,
  type DecisionValue,
} from "../client/src/components/kpi-decision/data";
import { ForecastEvidence } from "../client/src/components/kpi-decision/ForecastEvidence";
import type { ForecastResult, ForecastWorkspace } from "../shared/kpi-forecast";

const metric: DecisionMetric = {
  id: 1,
  name: "Eletricidade",
  category: "energy",
  unit: "kWh",
  inputType: "manual",
};
const period = { year: 2026, start: 1, end: 3 };
const row = (
  weekNumber: number,
  value: unknown,
  companyId = 1,
  metricId = 1
): DecisionValue => ({
  metricId,
  value,
  companyId,
  companyName: `Empresa ${companyId}`,
  weekNumber,
  weekYear: 2026,
  sourceType: companyId === 2 ? "ee_partner" : "ee",
});

describe("KPI decision data semantics", () => {
  it("keeps missing weeks distinct from reported zero", () => {
    const analysis = metricAnalysis(
      metric,
      [row(1, "0"), row(3, "12.5")],
      period
    );
    expect(analysis.weeks.map(week => week.total)).toEqual([0, null, 12.5]);
    expect(analysis.value).toBe(12.5);
    expect(analysis.zeroValues).toBe(1);
    expect(analysis.missingWeeks).toBe(1);
  });
  it("does not replace a completely absent metric with zero", () => {
    expect(metricAnalysis(metric, [], period).value).toBeNull();
  });
  it("does not mix another metric or unit into the selected series", () => {
    const analysis = metricAnalysis(
      metric,
      [row(1, "20"), row(1, "999", 1, 2)],
      period
    );
    expect(analysis.value).toBe(20);
  });
  it("parses decimal comma strictly and excludes invalid or negative values", () => {
    const analysis = metricAnalysis(
      metric,
      [row(1, "1,25"), row(1, "12 lixo", 2), row(2, ""), row(3, "-3")],
      period
    );
    expect(analysis.value).toBe(1.25);
    expect(analysis.invalid).toBe(3);
    expect(analysis.companies).toHaveLength(1);
  });
  it("keeps EEP own contributions separate from their EE in the same unit", () => {
    const analysis = metricAnalysis(metric, [row(1, 20), row(1, 5, 2)], period);
    expect(analysis.value).toBe(25);
    expect(analysis.contributions.map(company => company.value)).toEqual([
      20, 5,
    ]);
    expect(analysis.contributions[1].sourceType).toBe("ee_partner");
    expect(
      metricAnalysis(metric, [row(1, 20), row(1, 5, 2)], period, 2).value
    ).toBe(5);
  });
  it("shows a last reported workforce snapshot rather than adding people across weeks", () => {
    const workforce = {
      ...metric,
      category: "workforce",
      name: "Trabalhadores em projeto",
      unit: "N.º",
    };
    const analysis = metricAnalysis(
      workforce,
      [row(1, 100), row(2, 120), row(2, 30, 2)],
      period
    );
    expect(analysis.mode).toBe("snapshot");
    expect(analysis.value).toBe(150);
    expect(analysis.latest?.week).toBe(2);
  });
  it("accumulates maintenance events rather than treating them as headcount", () => {
    const maintenance = {
      ...metric,
      category: "generators",
      name: "Manutenções aos geradores",
      unit: "N.º",
    };
    expect(
      metricAnalysis(maintenance, [row(1, 2), row(2, 3)], period).value
    ).toBe(5);
  });
  it("averages ratio weeks instead of accumulating percentages", () => {
    const ratio = { ...metric, unit: "%" };
    expect(metricAnalysis(ratio, [row(1, 20), row(2, 40)], period).value).toBe(
      30
    );
  });
  it("does not publish a variation across a gap or a changed contributor base", () => {
    expect(
      metricAnalysis(metric, [row(1, 20), row(3, 25)], period).difference
    ).toBeNull();
    expect(
      metricAnalysis(metric, [row(1, 20), row(2, 25), row(2, 5, 2)], period)
        .difference
    ).toBeNull();
  });
  it("compares consecutive weeks with the same contributors and handles a zero base", () => {
    const analysis = metricAnalysis(metric, [row(1, 10), row(2, 12)], period);
    expect(analysis.difference).toBe(2);
    expect(analysis.percentage).toBe(20);
    const zero = metricAnalysis(metric, [row(1, 0), row(2, 12)], period);
    expect(zero.difference).toBe(12);
    expect(zero.percentage).toBeNull();
  });
  it("respects selected year, bounds and ISO week validity", () => {
    expect(periodWeeks({ year: 2025, start: 52, end: 53 })).toEqual([52]);
    expect(periodWeeks({ year: 2026, start: 52, end: 53 })).toEqual([52, 53]);
    expect(periodWeeks({ year: 2026, start: 3, end: 1 })).toEqual([]);
    expect(
      metricAnalysis(
        metric,
        [{ ...row(1, 999), weekYear: 2025 }, row(4, 999), row(1, 10)],
        period
      ).value
    ).toBe(10);
  });
  it("does not call drafts submitted or partial EEP contributions approved", () => {
    expect(submissionLabel("draft")).toBe("Rascunho");
    expect(submissionLabel("partial")).toBe("Contributo EEP");
    const summary = reportingSummary(
      [
        { id: 1, companyId: 1, weekYear: 2026, weekNumber: 1, status: "draft" },
        {
          id: 2,
          companyId: 2,
          weekYear: 2026,
          weekNumber: 1,
          status: "partial",
        },
        {
          id: 3,
          companyId: 1,
          weekYear: 2025,
          weekNumber: 1,
          status: "submitted",
        },
      ],
      period
    );
    expect(summary.draft).toBe(1);
    expect(summary.partial).toBe(1);
    expect(summary.submitted).toBe(0);
  });
});

describe("Forecast evidence UI uses returned outputs", () => {
  it("renders actual coverage, a zero observation, uncalibrated limits and backtest without fabricating certainty", () => {
    const date = Date.UTC(2026, 0, 5);
    const result: ForecastResult = {
      metric,
      domain: "consumption",
      aggregation: "sum",
      samples: 1,
      trainingEnd: date,
      lastObservation: date,
      method: "insufficient",
      bandLabel: "indicative_uncalibrated",
      skipped: 2,
      warnings: [],
      associations: [],
      backtest: null,
      history: [
        {
          date,
          value: 0,
          observedValue: 0,
          coverage: 1,
          expectedContributors: 1,
          contributions: 1,
          skipped: 0,
          eventIds: [],
        },
        {
          date: date + 604800000,
          value: null,
          observedValue: 5,
          coverage: 0.5,
          expectedContributors: 2,
          contributions: 1,
          skipped: 2,
          eventIds: [],
        },
      ],
      forecast: [
        {
          date: date + 1209600000,
          expected: 9,
          lower: 3,
          upper: 15,
          probabilityAtLeastOne: null,
          eventIds: [1],
          scenario: true,
          multiplier: 1.2,
        },
      ],
    };
    const workspace: ForecastWorkspace = {
      project: { id: 1, name: "Projeto de teste" },
      canManage: false,
      asOf: date,
      settings: { version: 1, metricConfigs: [] },
      metrics: [metric],
      events: [
        {
          id: 1,
          projectId: 1,
          name: "Paragem registada",
          kind: "shutdown",
          notes: "",
          firstDate: date,
          endDate: date,
          confirmed: false,
        },
      ],
      result,
      comparators: [],
      comparatorOptions: [],
      warnings: [],
    };
    const html = renderToStaticMarkup(
      createElement(ForecastEvidence, { result, workspace, language: "pt" })
    );
    expect(html).toContain("Não é um intervalo de confiança");
    expect(html).toContain("50%");
    expect(html).toContain("Paragem registada");
    expect(html).toContain("Cenário do admin");
    expect(html).toContain("Semanas parciais");
    expect(html).toContain("Disponível com 10 semanas válidas");
    expect(result.forecast[0].expected).toBe(9);
  });
  it("preserves original role gates and backend-only data access", () => {
    const page = readFileSync(
      new URL("../client/src/pages/KPI.tsx", import.meta.url),
      "utf8"
    );
    const component = readFileSync(
      new URL(
        "../client/src/components/kpi-decision/KpiDecisionDashboard.tsx",
        import.meta.url
      ),
      "utf8"
    );
    const forecast = readFileSync(
      new URL("../client/src/pages/KpiForecast.tsx", import.meta.url),
      "utf8"
    );
    expect(page).toContain("{isAdminOrDO && (");
    expect(forecast).toContain(
      '["admin", "dono_obra", "pm"].includes(user.role)'
    );
    expect(component).toContain("trpc.kpi.values.useQuery");
    expect(component).not.toMatch(
      /localStorage|sessionStorage|\.useMutation\(/
    );
    expect(page).toContain("completeWeekSnapshot: true");
    expect(page).toContain("importKpiExcel");
    expect(page).toContain("handleExportExcel");
    expect(page).toContain("Comparação não validada");
    expect(page).not.toContain("Dentro da meta");
  });
});

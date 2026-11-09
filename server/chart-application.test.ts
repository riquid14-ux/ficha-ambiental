import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DATA_SERIES_COLOR, DATA_SERIES_PALETTE } from "../shared/chart-palette";
import {
  exactNumber,
  metricAnalysis,
  type DecisionMetric,
  type DecisionValue,
} from "../client/src/components/kpi-decision/data";

const readClient = (name: string) => readFileSync(resolve(process.cwd(), "client/src", name), "utf8");
const readPage = (name: string) => readClient(`pages/${name}`);
const decisionSource = () => readClient("components/kpi-decision/KpiDecisionDashboard.tsx");
const cssRule = (source: string, selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = source.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  expect(rule, `Regra CSS ${selector}`).not.toBeNull();
  return rule![1];
};

// Dados inteiramente sintéticos: os gráficos recebem apenas resultados já autorizados.
const period = { year: 2026, start: 1, end: 3 };
const metric: DecisionMetric = { id: 901, name: "Emissões de ensaio", unit: "t CO₂", category: "emissions", inputType: "manual" };
const value = (overrides: Partial<DecisionValue> = {}): DecisionValue => ({
  metricId: metric.id,
  value: "2",
  companyId: 801,
  companyName: "EE sintética",
  sourceType: "ee",
  weekNumber: 1,
  weekYear: period.year,
  ...overrides,
});

describe("dashboards KPI — aplicação da paleta", () => {
  it("preserva cores semânticas distintas nos parceiros e nos cartões do resumo extraído", () => {
    const partner = readPage("PartnerDashboard.tsx");
    const kpi = readPage("KPI.tsx");
    const decision = decisionSource();
    const css = readPage("kpi-decision.css");
    const keys = ["fuel", "electricity", "carbon", "water", "workforce", "transport", "incident"] as const;
    expect(new Set(keys.map(key => DATA_SERIES_COLOR[key])).size).toBe(keys.length);
    for (const key of keys) expect(partner).toContain(`DATA_SERIES_COLOR.${key}`);
    expect(kpi).toMatch(/import\s*\{[^}]*KpiDecisionDashboard[^}]*KpiExecutiveSummary[^}]*\}\s*from\s*["']@\/components\/kpi-decision\/KpiDecisionDashboard["']/);
    expect(decision).toMatch(/import\s*\{\s*DATA_SERIES_PALETTE\s*\}\s*from\s*["']@shared\/chart-palette["']/);
    for (const [tone, key] of [["energy", "electricity"], ["water", "water"], ["workforce", "workforce"], ["incident", "incident"]] as const) {
      expect(decision).toContain(`tone: "${tone}"`);
      expect(cssRule(css, `.kpd-tone-${tone}`).toLowerCase()).toContain(`--metric-color: ${DATA_SERIES_COLOR[key].toLowerCase()}`);
    }
    expect(new Set(DATA_SERIES_PALETTE).size).toBe(DATA_SERIES_PALETTE.length);
    expect(partner).toMatch(/dataKey="cumulativeCo2"[^>]*stroke=\{DATA_SERIES_COLOR\.carbon\}/);
    // O dashboard novo explora uma métrica/unidade, não um acumulado de combustível disfarçado de CO₂.
    for (const source of [kpi, decision, partner]) expect(source).not.toContain('dataKey="cumFuel"');
  });

  it("elimina o fundo verde genérico e aplica a mesma semântica ao dashboard de parceiros", () => {
    const source = readPage("PartnerDashboard.tsx");
    expect(source).toMatch(/import\s*\{\s*DATA_SERIES_COLOR,\s*DATA_SERIES_PALETTE\s*\}\s*from\s*["']@shared\/chart-palette["']/);
    expect(source).toContain('const chartColors = DATA_SERIES_PALETTE;');
    expect(source).toContain('className="border-border bg-card"');
    expect(source).not.toContain('from-emerald-50 to-white');
  });

  it("dá escala responsiva à análise atual e torna a comparação por entidade explícita", () => {
    const partner = readPage("PartnerDashboard.tsx");
    const kpi = readPage("KPI.tsx");
    const decision = decisionSource();
    const css = readPage("kpi-decision.css");
    expect(partner).toContain('const companySeries = useMemo');
    expect(partner).toContain('const companySeriesDefinitions = useMemo');
    expect(partner).toContain('height="h-[27rem]"');
    expect(partner).toContain('StandPageHeader');
    expect(partner).toMatch(/<Line[^>]*dataKey=\{series\.key\}[^>]*name=\{series\.name\}[^>]*stroke=\{series\.color\}/);
    expect(kpi).toMatch(/\{isAdminOrDO && \(\s*<TabsContent[^>]*value="dashboard"[^>]*>\s*<KpiDecisionDashboard/);
    expect(kpi).toContain('const isAdminOrDO = user?.role === "admin" || user?.role === "dono_obra";');
    const integration = kpi.match(/<KpiDecisionDashboard\b[\s\S]*?\n\s*\/>/);
    expect(integration).not.toBeNull();
    for (const prop of ['key={projectId}', 'metrics={metrics}', 'values={allValues}', 'year: selectedYear', 'start: Number(reportStartWeek)', 'end: Number(reportEndWeek)', 'error={allValuesQuery.isError || metricsQuery.isError}']) {
      expect(integration![0]).toContain(prop);
    }
    expect(cssRule(css, '.kpd-chart')).toMatch(/height:\s*400px/);
    expect(cssRule(css, '.kpd-analysis-layout')).toContain('minmax(0, 1fr)');
    expect(css).toMatch(/@media\s*\(max-width:\s*620px\)[\s\S]*?\.kpd-chart\s*\{\s*height:\s*360px/);
    expect(decision).toContain('aria-label={t("Legenda das séries")}');
    expect(decision).toContain('key: `c_${company.id}`');
    expect(decision).toContain('color: DATA_SERIES_PALETTE[index % DATA_SERIES_PALETTE.length]');
    expect(decision).toContain('dash: index >= DATA_SERIES_PALETTE.length ? "6 3" : undefined');
    expect(decision).toContain('connectNulls={false}');
    expect(decision).toContain('aria-label={t("Valores semanais exatos")}');
    expect(decision).toContain('data={analysis.weeks}');
  });

  it("analisa CO₂ na sua própria unidade sem somar combustível ou dados fora do período", () => {
    const rows = [
      value(), value({ weekNumber: 2, value: "3" }),
      value({ metricId: 902, value: "900" }), value({ metricId: 902, weekNumber: 2, value: "1100" }),
      value({ weekNumber: 4, value: "7000" }), value({ weekYear: 2025, value: "8000" }),
    ];
    const carbon = metricAnalysis(metric, rows, period);
    expect(carbon.value).toBe(5);
    expect(carbon.difference).toBe(1);
    expect(carbon.percentage).toBe(50);
    expect(carbon.weeks.map(week => week.total)).toEqual([2, 3, null]);
    const fuel = metricAnalysis({ ...metric, id: 902, name: "Combustível sintético", category: "fuel", unit: "L" }, rows, period);
    expect(fuel.value).toBe(2000);
    expect(carbon.value).not.toBe(fuel.value);
  });

  it("mantém contributos EE/EEP separados e não converte lacunas nem dados inválidos em zero", () => {
    const rows = [
      value(),
      value({ companyId: 802, companyName: "EEP sintética", sourceType: "ee_partner", parentCompanyId: 801, value: "3" }),
      value({ weekNumber: 2, value: "0" }),
      value({ weekNumber: 3, value: "inválido" }),
      value({ weekNumber: 3, value: "-1" }),
    ];
    const analysis = metricAnalysis(metric, rows, period);
    expect(analysis.weeks.map(week => [week.total, week.c_801, week.c_802])).toEqual([[5, 2, 3], [0, 0, null], [null, null, null]]);
    expect(analysis.invalid).toBe(2);
    expect(analysis.zeroValues).toBe(1);
    expect(analysis.missingWeeks).toBe(1);
    expect(analysis.difference).toBeNull();
    expect(analysis.percentage).toBeNull();
    expect(analysis.contributions).toEqual([
      { id: 801, name: "EE sintética", sourceType: "ee", value: 2, weeks: 2, zeroValues: 1 },
      { id: 802, name: "EEP sintética", sourceType: "ee_partner", value: 3, weeks: 1, zeroValues: 0 },
    ]);
    const filtered = metricAnalysis(metric, rows, period, 802);
    expect(filtered.value).toBe(3);
    expect(filtered.companies.map(company => company.id)).toEqual([802]);
    expect(filtered.weeks.map(week => week.total)).toEqual([3, null, null]);
    expect(metricAnalysis(metric, [], period).value).toBeNull();
    expect(exactNumber(null)).toBe("—");
    expect(exactNumber(0)).toBe("0");
  });

  it("mantém estados de erro sem fabricar indicadores e conserva o âmbito autorizado dos parceiros", () => {
    const decision = decisionSource();
    const partner = readPage("PartnerDashboard.tsx");
    expect(decision).toContain('Não foi possível obter os indicadores. Não são apresentados zeros como alternativa.');
    expect(decision).toContain('Não existem métricas manuais neste domínio. Não foram criados valores de demonstração.');
    expect(partner).toContain('const enabled = user?.role === "ee" && projectId > 0;');
    expect(partner).toMatch(/if \(user\?\.role !== "ee"\) return/);
    expect(partner).toContain('companyId: selectedCompanyId');
  });

  it("expõe um Word de estado global sem inferir dados de origem", () => {
    const dashboard = readPage("DashboardLegacy.tsx");
    expect(dashboard).toContain("handlePortfolioStatusReport");
    expect(dashboard).toContain("Estado_Portefolio_Ambiental_");
    expect(dashboard).toContain("O relatório é uma fotografia de acompanhamento");
    expect(dashboard).toContain("utils.phaseMeasures.transitionReport.fetch");
    expect(dashboard).toContain("allCalendarEventsQuery");
  });
});

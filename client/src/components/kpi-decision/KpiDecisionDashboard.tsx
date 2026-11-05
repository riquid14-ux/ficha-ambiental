import { useLanguage } from "@/contexts/LanguageContext";
import { useMemo, useState } from "react";
import {
  Droplets,
  Zap,
  Users,
  AlertTriangle,
  ArrowUpRight,
  Table2,
  RefreshCw,
  BarChart3,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { describeKpiValue, splitWaterMetrics } from "@/lib/kpi-context";
import { DATA_SERIES_PALETTE } from "@shared/chart-palette";
import {
  exactNumber,
  metricAnalysis,
  periodWeeks,
  reportingSummary,
  submissionLabel,
  type DecisionCompany,
  type DecisionMetric,
  type DecisionPeriod,
  type DecisionSubmission,
  type DecisionValue,
} from "./data";
import "@/pages/kpi-decision.css";

type Props = {
  metrics: DecisionMetric[];
  values: DecisionValue[];
  period: DecisionPeriod;
  projectCode?: string;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
};
const periodLabel = (period: DecisionPeriod) =>
  `S${period.start}–S${period.end} · ${period.year}`;
const dataLabel = (
  analysis: ReturnType<typeof metricAnalysis>,
  t: (key: string) => string
) =>
  analysis.mode === "snapshot"
    ? `${t("Último valor semanal reportado")} · ${analysis.latest?.name || "—"}`
    : analysis.mode === "average"
      ? t("Média das semanas com dados · não ponderada")
      : t("Total reportado no período");
const metricName = (
  metrics: DecisionMetric[],
  category: string,
  name: string
) =>
  metrics.find(
    metric =>
      metric.category === category &&
      metric.name.toLowerCase().includes(name.toLowerCase())
  );

export function KpiExecutiveSummary({
  metrics,
  values,
  period,
  isLoading,
  error,
  onRetry,
}: Props) {
  const { t, language } = useLanguage();
  const definitions = [
    {
      metric: metricName(metrics, "water", "Água de Construção"),
      label: t("Água de construção"),
      icon: Droplets,
      tone: "water",
    },
    {
      metric: metricName(metrics, "energy", "Eletricidade"),
      label: t("Eletricidade"),
      icon: Zap,
      tone: "energy",
    },
    {
      metric: metricName(metrics, "workforce", "Trabalhadores em projeto"),
      label: t("Trabalhadores em projeto"),
      icon: Users,
      tone: "workforce",
    },
    {
      metric: metricName(metrics, "incidents", "Incidentes Ambientais"),
      label: "Incidentes ambientais",
      icon: AlertTriangle,
      tone: "incident",
    },
  ];
  return (
    <section className="kpd" aria-labelledby="kpi-executive-title">
      <div className="kpd-section-head">
        <div>
          <p className="kpd-kicker">{t("LEITURA OPERACIONAL")}</p>
          <h2 id="kpi-executive-title">
            {t("O que os dados já permitem decidir")}
          </h2>
        </div>
        <span className="kpd-period">{periodLabel(period)}</span>
      </div>
      {error ? (
        <div className="kpd-notice" role="alert">
          {" "}
          {t(
            "Não foi possível obter os indicadores. Não são apresentados zeros como alternativa."
          )}{" "}
          <Button variant="outline" onClick={onRetry}>
            <RefreshCw size={16} /> {t("Tentar novamente")}{" "}
          </Button>
        </div>
      ) : (
        <div className="kpd-executive-grid">
          {definitions.map(({ metric, label, icon: Icon, tone }) => {
            const analysis = metric
              ? metricAnalysis(metric, values, period)
              : null;
            return (
              <article key={label} className={`kpd-metric kpd-tone-${tone}`}>
                <div className="kpd-card-top">
                  <span>{label}</span>
                  <Icon size={21} aria-hidden />
                </div>
                <strong className="kpd-big-value">
                  {isLoading ? "…" : exactNumber(analysis?.value)}{" "}
                  <small>{metric?.unit || ""}</small>
                </strong>
                <p>
                  {analysis
                    ? dataLabel(analysis, t)
                    : t("Métrica não configurada")}
                </p>
                <div className="kpd-metric-foot">
                  {isLoading
                    ? t("A carregar os dados do período")
                    : analysis
                      ? `${analysis.observed.length}/${analysis.weeks.length} ${t("semanas")} · ${analysis.companies.length} ${t("empresas com dados")}`
                      : t("Sem indicador equivalente no catálogo")}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="kpd-caption">
        {" "}
        {t(
          "Valores entregues pelas entidades autorizadas. Lacunas não são zero; trabalhadores representam o efetivo da última semana com dados, não pessoas únicas no período. Entrega e cobertura não demonstram cumprimento nem aprovação."
        )}{" "}
      </p>
    </section>
  );
}

export function KpiDecisionDashboard({
  metrics,
  values,
  period,
  projectCode,
  isLoading,
  error,
  onRetry,
}: Props) {
  const { t, language } = useLanguage();
  const manual = useMemo(
    () =>
      metrics.filter(
        metric => metric.inputType !== "calculated" && !metric.formulaType
      ),
    [metrics]
  );
  const [domain, setDomain] = useState("energy");
  const [chosenMetric, setChosenMetric] = useState<number | undefined>();
  const [companyId, setCompanyId] = useState(0);
  const [chartType, setChartType] = useState("line");
  const [seriesMode, setSeriesMode] = useState("total");
  const domains = [
    {
      id: "energy",
      label: t("Energia e combustível"),
      categories: ["energy", "fuel", "emissions", "generators"],
    },
    { id: "water", label: t("Água e águas afluentes"), categories: ["water"] },
    {
      id: "workforce",
      label: "Trabalhadores e transporte",
      categories: ["workforce", "transport"],
    },
    {
      id: "incidents",
      label: "Incidentes e outros",
      categories: ["incidents", "air_noise", "other"],
    },
  ];
  const available = manual.filter(metric =>
    domains
      .find(item => item.id === domain)!
      .categories.includes(metric.category)
  );
  const metric =
    available.find(item => Number(item.id) === chosenMetric) || available[0];
  const whole = useMemo(
    () => (metric ? metricAnalysis(metric, values, period) : null),
    [metric, values, period]
  );
  const effectiveCompany = whole?.companies.some(
    company => company.id === companyId
  )
    ? companyId
    : 0;
  const analysis = useMemo(
    () =>
      metric ? metricAnalysis(metric, values, period, effectiveCompany) : null,
    [metric, values, period, effectiveCompany]
  );
  const water = splitWaterMetrics(available);
  const byCompany = seriesMode === "companies" && !effectiveCompany;
  const series = byCompany
    ? analysis?.companies.map((company, index) => ({
        key: `c_${company.id}`,
        name: `${company.name} · ${company.sourceType === "ee_partner" ? "EEP" : "EE"}`,
        color: DATA_SERIES_PALETTE[index % DATA_SERIES_PALETTE.length],
        dash: index >= DATA_SERIES_PALETTE.length ? "6 3" : undefined,
      })) || []
    : [
        {
          key: "total",
          name: effectiveCompany
            ? whole?.companies.find(company => company.id === effectiveCompany)
                ?.name || "Empresa"
            : t("Consolidado reportado"),
          color: DATA_SERIES_PALETTE[0],
          dash: undefined,
        },
      ];
  const selectedName = effectiveCompany
    ? whole?.companies.find(company => company.id === effectiveCompany)?.name
    : t("contributos autorizados");
  const renderSeries = () =>
    series.map(item =>
      chartType === "bar" ? (
        <Bar
          key={item.key}
          dataKey={item.key}
          name={item.name}
          fill={item.color}
          radius={[5, 5, 0, 0]}
          isAnimationActive={false}
        />
      ) : (
        <Line
          key={item.key}
          type="linear"
          dataKey={item.key}
          name={item.name}
          stroke={item.color}
          strokeWidth={3}
          strokeDasharray={item.dash}
          dot={{ r: 3 }}
          connectNulls={false}
          isAnimationActive={false}
        />
      )
    );
  // Recharts discovers direct children; a Fragment hides axes/grid/tooltip.
  const axes = [
    <CartesianGrid
      key="grid"
      stroke="var(--border)"
      strokeDasharray="3 4"
      vertical={false}
    />,
    <XAxis
      key="x"
      dataKey="name"
      tick={{ fill: "var(--muted-foreground)", fontSize: 14 }}
      minTickGap={24}
      tickMargin={10}
    />,
    <YAxis
      key="y"
      width={80}
      tick={{ fill: "var(--muted-foreground)", fontSize: 14 }}
      tickFormatter={value => exactNumber(Number(value))}
    />,
    <Tooltip
      key="tooltip"
      contentStyle={{
        background: "var(--card)",
        color: "var(--foreground)",
        borderColor: "var(--border)",
        borderRadius: 12,
        fontSize: 14,
      }}
      formatter={(value: unknown, name: unknown) => [
        `${exactNumber(Number(value))} ${metric?.unit || ""}`,
        String(name),
      ]}
      labelFormatter={label => `${label} · ${period.year}`}
    />,
  ];
  return (
    <section className="kpd kpd-dashboard" aria-labelledby="kpi-analysis-title">
      <div className="kpd-section-head">
        <div>
          <p className="kpd-kicker">{t("EXPLORAR E COMPARAR")}</p>
          <h2 id="kpi-analysis-title">
            {" "}
            {t("Uma métrica. Uma unidade. Uma leitura fiável.")}{" "}
          </h2>
          <p>
            {" "}
            {t(
              "Sem misturar horas com pessoas, água residual com consumo ou totais com subcategorias."
            )}{" "}
          </p>
        </div>
        <BarChart3 size={28} aria-hidden />
      </div>
      <div
        className="kpd-domain-tabs"
        role="group"
        aria-label={t("Domínio de análise")}
      >
        {domains.map(item => (
          <button
            type="button"
            key={item.id}
            aria-pressed={domain === item.id}
            onClick={() => {
              setDomain(item.id);
              setChosenMetric(undefined);
              setCompanyId(0);
            }}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      <div className="kpd-controls">
        <label>
          {" "}
          {t("Métrica")}{" "}
          <select
            value={metric?.id || ""}
            disabled={!available.length}
            onChange={event => {
              setChosenMetric(Number(event.target.value));
              setCompanyId(0);
            }}
          >
            {!available.length && (
              <option value="">{t("Sem métricas neste domínio")}</option>
            )}
            {domain === "water" ? (
              <>
                {[
                  { name: t("Água · fontes e usos"), rows: water.operational },
                  {
                    name: t("Águas afluentes · recolha e operações"),
                    rows: water.affluent,
                  },
                ].map(group => (
                  <optgroup key={group.name} label={t(group.name)}>
                    {group.rows.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.unit}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </>
            ) : (
              available.map(item => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.unit}
                </option>
              ))
            )}
          </select>
        </label>
        <label>
          {" "}
          {t("Entidade")}{" "}
          <select
            value={effectiveCompany}
            onChange={event => setCompanyId(Number(event.target.value))}
          >
            <option value={0}>{t("Todas as entidades autorizadas")}</option>
            {whole?.companies.map(company => (
              <option key={company.id} value={company.id}>
                {company.name} ·{" "}
                {company.sourceType === "ee_partner" ? "EEP" : "EE"}
              </option>
            ))}
          </select>
        </label>
        <label>
          {" "}
          {t("Visualização")}{" "}
          <select
            value={chartType}
            onChange={event => setChartType(event.target.value)}
          >
            <option value="line">{t("Evolução · linhas")}</option>
            <option value="bar">{t("Comparação · barras")}</option>
          </select>
        </label>
        <label>
          {" "}
          {t("Séries")}{" "}
          <select
            value={seriesMode}
            disabled={!!effectiveCompany}
            onChange={event => setSeriesMode(event.target.value)}
          >
            <option value="total">{t("Consolidado reportado")}</option>
            <option value="companies">{t("Contributos por empresa")}</option>
          </select>
        </label>
      </div>
      {isLoading ? (
        <div className="kpd-notice" role="status">
          {" "}
          {t("A carregar valores do período…")}{" "}
        </div>
      ) : error ? (
        <div className="kpd-notice" role="alert">
          {" "}
          {t("Os dados não estão disponíveis.")}{" "}
          <Button variant="outline" onClick={onRetry}>
            {" "}
            {t("Tentar novamente")}{" "}
          </Button>
        </div>
      ) : !metric || !analysis ? (
        <div className="kpd-notice">
          {" "}
          {t(
            "Não existem métricas manuais neste domínio. Não foram criados valores de demonstração."
          )}{" "}
        </div>
      ) : (
        <>
          <div className="kpd-analysis-layout">
            <article className="kpd-chart-panel">
              <div className="kpd-section-head">
                <div>
                  <h3>{metric.name}</h3>
                  <p>{describeKpiValue(metric, projectCode, selectedName)}</p>
                </div>
                <span className="kpd-unit">{metric.unit}</span>
              </div>
              <div className="kpd-legend" aria-label={t("Legenda das séries")}>
                {series.map(item => (
                  <span key={item.key}>
                    <i style={{ background: item.color }} />
                    {item.name}
                    {item.dash ? " · tracejado" : ""}
                  </span>
                ))}
              </div>
              {analysis.observed.length ? (
                <div
                  className="kpd-chart"
                  role="img"
                  aria-label={`${metric.name}, ${t("em")} ${metric.unit}; ${periodLabel(period)}. ${t("Dados exatos na tabela abaixo.")}`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === "bar" ? (
                      <BarChart
                        data={analysis.weeks}
                        margin={{ top: 20, right: 12, left: 0, bottom: 10 }}
                      >
                        {axes}
                        {renderSeries()}
                      </BarChart>
                    ) : (
                      <LineChart
                        data={analysis.weeks}
                        margin={{ top: 20, right: 12, left: 0, bottom: 10 }}
                      >
                        {axes}
                        {renderSeries()}
                      </LineChart>
                    )}
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="kpd-empty">
                  <Table2 size={30} aria-hidden />
                  <h3>{t("Sem valores entregues para esta métrica")}</h3>
                  <p>
                    {" "}
                    {t(
                      "A ausência de informação não é um consumo ou uma contagem de zero."
                    )}{" "}
                  </p>
                </div>
              )}
              <p className="kpd-caption">
                {analysis.mode === "average"
                  ? t("Consolidado: média não ponderada por semana.")
                  : t(
                      "Consolidado: soma dos valores da mesma métrica por semana."
                    )}{" "}
                {t(
                  "Os contributos EEP são mostrados separadamente da EE principal. Sem extrapolação de empresas em falta."
                )}{" "}
              </p>
            </article>
            <aside className="kpd-insight-panel">
              <p className="kpd-kicker">{t("QUALIDADE E VARIAÇÃO")}</p>
              <strong className="kpd-big-value">
                {exactNumber(analysis.value)} <small>{metric.unit}</small>
              </strong>
              <p>{dataLabel(analysis, t)}</p>
              <dl>
                <div>
                  <dt>{t("Semanas com dados")}</dt>
                  <dd>
                    {analysis.observed.length} / {analysis.weeks.length}
                  </dd>
                </div>
                <div>
                  <dt>{t("Empresas com dados")}</dt>
                  <dd>{analysis.companies.length}</dd>
                </div>
                <div>
                  <dt>{t("Semanas sem dados")}</dt>
                  <dd>{analysis.missingWeeks}</dd>
                </div>
                <div>
                  <dt>{t("Zeros declarados")}</dt>
                  <dd>{analysis.zeroValues}</dd>
                </div>
                <div>
                  <dt>{t("Valores inválidos excluídos")}</dt>
                  <dd>{analysis.invalid}</dd>
                </div>
              </dl>
              <div className="kpd-comparison">
                <h4>{t("Variação da última semana")}</h4>
                {analysis.difference !== null ? (
                  <>
                    <strong>
                      {analysis.difference > 0 ? "+" : ""}
                      {exactNumber(analysis.difference)} {metric.unit}
                    </strong>
                    <p>
                      {analysis.percentage === null
                        ? t("Base anterior zero: percentagem não definida.")
                        : `${analysis.percentage > 0 ? "+" : ""}${exactNumber(analysis.percentage)}% ${t("face a")} ${analysis.previous?.name}`}
                    </p>
                    <p>
                      {" "}
                      {t(
                        "Mesmas empresas com valores nas duas semanas consecutivas. Não indica causa nem cumprimento."
                      )}{" "}
                    </p>
                  </>
                ) : (
                  <p>
                    {" "}
                    {t(
                      "Comparação indisponível: faltam semanas consecutivas com as mesmas empresas. Não se apresenta uma variação artificial."
                    )}{" "}
                  </p>
                )}
              </div>
            </aside>
          </div>
          <details className="kpd-table-panel">
            <summary>
              <Table2 size={18} aria-hidden />{" "}
              {t("Abrir dados exatos · semanas e contributos")}{" "}
            </summary>
            <div
              className="kpd-table-scroll"
              tabIndex={0}
              role="region"
              aria-label={t("Valores semanais exatos")}
            >
              <table>
                <caption>
                  {metric.name} · {metric.unit} · {periodLabel(period)}
                  {t(". «—» significa sem valor, não zero.")}{" "}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t("Semana")}</th>
                    <th scope="col">
                      {t("Consolidado (")}
                      {metric.unit})
                    </th>
                    <th scope="col">{t("Empresas com dados")}</th>
                    {analysis.companies.map(company => (
                      <th scope="col" key={company.id}>
                        {company.name} ({metric.unit})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.weeks.map(week => (
                    <tr key={String(week.week)}>
                      <th scope="row">
                        {week.name} / {period.year}
                      </th>
                      <td>
                        {exactNumber(
                          Number.isFinite(week.total)
                            ? Number(week.total)
                            : null
                        )}
                      </td>
                      <td>{week.contributors}</td>
                      {analysis.companies.map(company => (
                        <td key={company.id}>
                          {exactNumber(
                            week[`c_${company.id}`] as number | null
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <article className="kpd-table-panel">
            <div className="kpd-section-head">
              <div>
                <h3>{t("Contribuição das entidades")}</h3>
                <p>
                  {dataLabel(analysis, t)}{" "}
                  {t("· não é uma classificação de desempenho.")}{" "}
                </p>
              </div>
            </div>
            <div className="kpd-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t("Entidade de origem")}</th>
                    <th scope="col">
                      {t("Valor (")}
                      {metric.unit})
                    </th>
                    <th scope="col">{t("Semanas com dados")}</th>
                    <th scope="col">{t("Zeros declarados")}</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.contributions.map((company, index) => (
                    <tr key={company.id}>
                      <th scope="row">
                        <span className="kpd-company-name">
                          <i
                            style={{
                              background:
                                DATA_SERIES_PALETTE[
                                  index % DATA_SERIES_PALETTE.length
                                ],
                            }}
                          />
                          {company.name}
                          <span className="kpd-source">
                            {company.sourceType === "ee_partner"
                              ? t("EEP · contributo próprio")
                              : t("EE · contributo próprio")}
                          </span>
                        </span>
                      </th>
                      <td>{exactNumber(company.value)}</td>
                      <td>
                        {company.weeks} / {analysis.weeks.length}
                      </td>
                      <td>{company.zeroValues}</td>
                    </tr>
                  ))}
                  {!analysis.contributions.length && (
                    <tr>
                      <td colSpan={4}>
                        {" "}
                        {t(
                          "Nenhuma empresa tem valores válidos desta métrica no período."
                        )}{" "}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </section>
  );
}

export function KpiReportingMatrix({
  rows,
  companies,
  metrics,
  period,
  projectCode,
  isLoading,
  error,
  onRetry,
}: {
  rows: DecisionSubmission[];
  companies: DecisionCompany[];
  metrics: DecisionMetric[];
  period: DecisionPeriod;
  projectCode?: string;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const { t, language } = useLanguage();
  const [selected, setSelected] = useState<DecisionSubmission | null>(null);
  const summary = reportingSummary(rows, period);
  const visibleSelected =
    selected &&
    summary.scoped.find(row => Number(row.id) === Number(selected.id));
  const details = trpc.kpi.values.useQuery(
    { submissionId: Number(visibleSelected?.id) || 0 },
    { enabled: !!visibleSelected, retry: false }
  );
  const weeks = periodWeeks(period);
  const entities = new Map<number, string>();
  for (const company of companies)
    entities.set(
      Number(company.id),
      company.shortName || company.name || `${t("Empresa")} ${company.id}`
    );
  for (const row of summary.scoped)
    entities.set(
      Number(row.companyId),
      row.shortName || row.companyName || `${t("Empresa")} ${row.companyId}`
    );
  return (
    <section
      className="kpd kpd-reporting"
      aria-labelledby="kpi-reporting-title"
    >
      <div className="kpd-section-head">
        <div>
          <p className="kpd-kicker">{t("ENTREGA E RASTREABILIDADE")}</p>
          <h2 id="kpi-reporting-title">
            {" "}
            {t("Quem reportou, em que semana e com que estado")}{" "}
          </h2>
          <p>
            {" "}
            {t(
              "Abra uma célula para consultar valores e autoria. Entrega não significa aprovação ou preenchimento completo."
            )}{" "}
          </p>
        </div>
        <span className="kpd-period">{periodLabel(period)}</span>
      </div>
      <div className="kpd-report-stats">
        {[
          { label: t("Submissões EE"), value: summary.submitted },
          { label: t("Contributos EEP"), value: summary.partial },
          { label: "Rascunhos", value: summary.draft },
          { label: "Outros estados registados", value: summary.other },
        ].map(item => (
          <article key={t(item.label)}>
            <strong>{isLoading || error ? "—" : item.value}</strong>
            <span>{t(item.label)}</span>
          </article>
        ))}
      </div>
      <p className="kpd-caption">
        {" "}
        {t(
          "A matriz usa apenas as entidades do projeto devolvidas pelas consultas autorizadas. Empresas sem registo são lacunas de reporte, não incumprimentos: os prazos e períodos de atividade não são fornecidos por esta consulta."
        )}{" "}
      </p>
      {isLoading ? (
        <div className="kpd-notice" role="status">
          {" "}
          {t("A carregar a matriz…")}{" "}
        </div>
      ) : error ? (
        <div className="kpd-notice" role="alert">
          {" "}
          {t("Não foi possível obter a matriz.")}{" "}
          <Button variant="outline" onClick={onRetry}>
            {" "}
            {t("Tentar novamente")}{" "}
          </Button>
        </div>
      ) : (
        <div
          className="kpd-table-scroll"
          tabIndex={0}
          role="region"
          aria-label={t("Matriz de reporte por entidade e semana")}
        >
          <table>
            <caption>
              {" "}
              {t("Estados reais de reporte ·")} {periodLabel(period)}
              {t(". Selecione uma célula com registo para abrir a fonte.")}{" "}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t("Entidade")}</th>
                {weeks.map(week => (
                  <th key={week} scope="col">
                    {" "}
                    {t("S")}
                    {week}
                    <small>{period.year}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(entities.entries()).map(([id, name]) => (
                <tr key={id}>
                  <th scope="row">{name}</th>
                  {weeks.map(week => {
                    const row = summary.scoped.find(
                      item =>
                        Number(item.companyId) === id &&
                        Number(item.weekNumber) === week
                    );
                    return (
                      <td key={week}>
                        {row ? (
                          <button
                            type="button"
                            className={`kpd-status kpd-status-${row.status === "draft" ? "draft" : row.status === "partial" ? "partial" : "submitted"}`}
                            aria-label={`${name}, ${t("Semana")} ${week}/${period.year}, ${t(submissionLabel(row.status))}: ${t("ver valores")}`}
                            onClick={() => setSelected(row)}
                          >
                            {t(submissionLabel(row.status))}
                            <ArrowUpRight size={13} aria-hidden />
                          </button>
                        ) : (
                          <span className="kpd-missing">
                            {t("Sem registo")}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!entities.size && (
                <tr>
                  <td colSpan={weeks.length + 1}>
                    {" "}
                    {t(
                      "Sem entidades ou registos disponíveis para este âmbito."
                    )}{" "}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {visibleSelected && (
        <article className="kpd-source-panel" aria-live="polite">
          <div className="kpd-section-head">
            <div>
              <p className="kpd-kicker">
                {" "}
                {t("FONTE · REGISTO #")}
                {visibleSelected.id}
              </p>
              <h3>
                {visibleSelected.shortName || visibleSelected.companyName}{" "}
                {t("· S")} {visibleSelected.weekNumber}/
                {visibleSelected.weekYear}
              </h3>
              <p>
                {t(submissionLabel(visibleSelected.status))} ·{" "}
                {visibleSelected.sourceType === "ee_partner"
                  ? "Contributo EEP"
                  : "Contributo EE"}
              </p>
            </div>
            <Button variant="outline" onClick={() => setSelected(null)}>
              {" "}
              {t("Fechar detalhe")}{" "}
            </Button>
          </div>
          <p className="kpd-caption">
            {" "}
            {t("Autor do registo:")}{" "}
            {visibleSelected.contributorName || t("Não identificado")}
            {visibleSelected.createdAt
              ? ` · ${t("Criado em")} ${new Date(visibleSelected.createdAt).toLocaleString(language === "en" ? "en-GB" : "pt-PT")}`
              : ""}{" "}
            {t(". Não é uma data de aprovação.")}{" "}
          </p>
          {details.isLoading ? (
            <p role="status">{t("A carregar valores…")}</p>
          ) : details.error ? (
            <p role="alert">{details.error.message}</p>
          ) : (
            <div className="kpd-table-scroll">
              <table>
                <caption>
                  {" "}
                  {t(
                    "Valores guardados na submissão. Rascunhos não entram nos indicadores entregues."
                  )}{" "}
                </caption>
                <thead>
                  <tr>
                    <th>{t("Métrica")}</th>
                    <th>{t("Valor guardado")}</th>
                    <th>{t("Unidade")}</th>
                    <th>{t("Descrição")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    (details.data as
                      | { metricId: number; value: string | null }[]
                      | undefined) || []
                  ).map(value => {
                    const metric = metrics.find(
                      item => Number(item.id) === Number(value.metricId)
                    );
                    return (
                      <tr key={value.metricId}>
                        <th scope="row">
                          {metric?.name || `${t("Métrica")} ${value.metricId}`}
                        </th>
                        <td>{value.value?.trim() || "—"}</td>
                        <td>{metric?.unit || "—"}</td>
                        <td>
                          {metric
                            ? describeKpiValue(
                                metric,
                                projectCode,
                                visibleSelected.shortName ||
                                  visibleSelected.companyName,
                                String(visibleSelected.weekNumber),
                                String(visibleSelected.weekYear)
                              )
                            : t("Métrica não disponível no catálogo ativo.")}
                        </td>
                      </tr>
                    );
                  })}
                  {!details.data?.length && (
                    <tr>
                      <td colSpan={4}>
                        {" "}
                        {t("Este registo não tem valores disponíveis.")}{" "}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}
    </section>
  );
}

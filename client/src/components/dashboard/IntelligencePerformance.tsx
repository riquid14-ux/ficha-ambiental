import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { operationMetricLabel } from "./operation-metric-labels";
import type {
  DashboardIntelligenceWorkspace,
  DashboardKpiData,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import {
  readable,
  metricOptions,
  metricWeeks,
  metricComparison,
  metricSeries,
  selectedMetrics,
  wasteComparison,
  wasteDestinations,
  DESTINATION_LABELS,
  nullableSum,
} from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
  IntelligenceDonut,
  INTELLIGENCE_COLORS,
} from "./IntelligenceCharts";
import { Source, Table, type Open } from "./IntelligenceCommon";
import {
  PERFORMANCE_CATEGORIES,
  PERFORMANCE_CATEGORY_LABELS,
  galleryPage,
  performanceMetricOptions,
  operationGalleryOptions,
  operationPlotWindow,
  operationSeriesKey,
  wasteStreamRows,
  type PerformanceCategory,
} from "./dashboard-performance-model";
import {
  PerformanceBars,
  PerformanceLine,
  performanceNumber,
} from "./PerformanceVisualCharts";
import "./dashboard-performance-visual.css";

type PerformanceProps = {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  metricKey: string;
  onMetric: (key: string) => void;
  week: string;
  onWeek: (week: string) => void;
  open: Open;
};
export function Performance(props: PerformanceProps) {
  const { t } = useLanguage();
  const { workspace, projects } = props;
  const operational =
    workspace.scope === "project" && projects[0]?.code === "SIN01";
  return (
    <div className="dp-performance">
      <div className="di-section-intro">
        <div>
          <h2>{t("Desempenho em gráficos")}</h2>
          <p>
            {t(
              "Cada gráfico, uma métrica e uma unidade. Lacunas não são zero."
            )}
          </p>
        </div>
        <span className="dp-period">
          {t("Ano")} {workspace.year}
        </span>
      </div>
      {operational ? (
        <Operation project={projects[0]} />
      ) : (
        <>
          <MetricGallery
            projects={projects}
            workspace={workspace}
            open={props.open}
          />
          <details className="dp-explorer">
            <summary>{t("Explorador avançado · métrica e semana")}</summary>
            <MetricExplorer {...props} />
          </details>
        </>
      )}
      <Waste projects={projects} workspace={workspace} open={props.open} />
    </div>
  );
}
function GalleryPager({
  current,
  pages,
  onPage,
}: {
  current: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  const { t } = useLanguage();
  if (pages <= 1) return null;
  return (
    <div className="dp-pager">
      <button
        className="di-button"
        disabled={current === 0}
        onClick={() => onPage(current - 1)}
      >
        {t("Gráficos anteriores")}
      </button>
      <span aria-live="polite">
        {current + 1} / {pages}
      </span>
      <button
        className="di-button"
        disabled={current === pages - 1}
        onClick={() => onPage(current + 1)}
      >
        {t("Mais gráficos")}
      </button>
    </div>
  );
}
function MetricGallery({
  projects,
  workspace,
  open,
}: Pick<PerformanceProps, "projects" | "workspace" | "open">) {
  const { t } = useLanguage();
  const [category, setCategory] = useState<PerformanceCategory | "all">("all");
  const [page, setPage] = useState(0);
  const options = performanceMetricOptions(projects);
  const activeCategory =
    category === "all" || options.some(option => option.category === category)
      ? category
      : "all";
  const filtered = options.filter(
    option => activeCategory === "all" || option.category === activeCategory
  );
  const gallery = galleryPage(filtered, page);
  return (
    <section className="dp-gallery" aria-label={t("Galeria de métricas")}>
      <div className="dp-gallery-heading">
        <label className="di-filter">
          {t("Categoria dos gráficos")}
          <select
            value={activeCategory}
            onChange={event => {
              setCategory(event.target.value as PerformanceCategory | "all");
              setPage(0);
            }}
          >
            <option value="all">
              {t("Todas as categorias")} · {options.length}
            </option>
            {PERFORMANCE_CATEGORIES.filter(category =>
              options.some(option => option.category === category)
            ).map(category => (
              <option key={category} value={category}>
                {t(PERFORMANCE_CATEGORY_LABELS[category])} ·{" "}
                {options.filter(option => option.category === category).length}
              </option>
            ))}
          </select>
        </label>
        <p className="di-note">
          {t(
            workspace.scope === "portfolio"
              ? "Comparação por semana · projetos desta página"
              : "Evolução semanal · valores de origem"
          )}
        </p>
      </div>
      {gallery.rows.length ? (
        <div className="dp-grid">
          {gallery.rows.map(option => (
            <MetricCard
              key={option.key}
              option={option}
              projects={projects}
              portfolio={workspace.scope === "portfolio"}
              open={open}
            />
          ))}
        </div>
      ) : (
        <div className="dp-empty">
          <Empty text={t("Sem métricas disponíveis")} />
          {projects.map(project => (
            <Source key={project.id} source={project.kpi} />
          ))}
        </div>
      )}
      <GalleryPager {...gallery} onPage={setPage} />
    </section>
  );
}
function MetricCard({
  option,
  projects,
  portfolio,
  open,
}: {
  option: ReturnType<typeof performanceMetricOptions>[number];
  projects: DashboardProjectSnapshot[];
  portfolio: boolean;
  open: Open;
}) {
  const { t, language } = useLanguage();
  const [week, setWeek] = useState("common");
  const { metric, key, category } = option;
  const title = language === "en" ? metric.nameEn || metric.name : metric.name;
  const { weeks, common } = metricWeeks(projects, key);
  const selectedWeek =
    week === "common"
      ? common
      : weeks.includes(Number(week))
        ? Number(week)
        : null;
  const comparison = metricComparison(projects, key, selectedWeek);
  const single = selectedMetrics(projects, key).find(
    entry => entry.metric
  )?.metric;
  const series = single ? metricSeries(single) : [];
  const latest = series
    .filter(point => point.value !== null && Number.isFinite(point.value))
    .at(-1);
  const color =
    category === "water"
      ? "var(--di-cyan)"
      : category === "safety"
        ? "var(--di-amber)"
        : "var(--di-green)";
  return (
    <Panel
      title={title}
      className="dp-card"
      note={`${t(PERFORMANCE_CATEGORY_LABELS[category])} · ${metric.unit || t("Sem unidade indicada")} · #${metric.id}`}
    >
      {portfolio ? (
        <>
          <label className="dp-week">
            {t("Semana de comparação")} · {title}
            <select
              value={week}
              onChange={event => setWeek(event.target.value)}
            >
              <option value="common">
                {t("Última semana comum")} · {common ?? t("Sem semana comum")}
              </option>
              {weeks.map(value => (
                <option key={value} value={value}>
                  {t("Semana")} {value}
                </option>
              ))}
            </select>
          </label>
          <p className="dp-chart-context">
            {t("Semana")} {selectedWeek ?? "—"} ·{" "}
            {comparison.filter(row => row.value !== null).length}/
            {projects.length} {t("projetos com valor")}
          </p>
          <PerformanceBars
            rows={comparison}
            title={title}
            unit={metric.unit}
            color={color}
            onOpen={id => open(id, "/kpi")}
          />
          <details className="di-data-details">
            <summary>{t("Dados exatos")}</summary>
            <ComparisonTable
              rows={comparison}
              week={selectedWeek}
              open={open}
              caption={`${title} · ${t("Valores da semana e contribuições")}`}
            />
          </details>
        </>
      ) : (
        <>
          <div className="dp-reading">
            <strong>
              {performanceNumber(latest?.value, language)}{" "}
              <small>{metric.unit}</small>
            </strong>
            <span>
              {t("Último valor disponível")} · {t("Semana")}{" "}
              {latest?.week ?? "—"}
            </span>
          </div>
          <PerformanceLine
            rows={series}
            title={title}
            unit={metric.unit}
            color={color}
          />
          <details className="di-data-details">
            <summary>{t("Dados exatos")}</summary>
            <MetricTable
              metric={single ?? metric}
              caption={`${title} · ${t("Série exata e contribuições por semana")}`}
            />
          </details>
        </>
      )}
      <p className="dp-card-note">
        {t("Agregação na fonte")}:{" "}
        {t(
          metric.aggregation === "sum"
            ? "Soma"
            : metric.aggregation === "average"
              ? "Média"
              : "Sem agregação"
        )}{" "}
        · {t("Sem soma anual")}
      </p>
    </Panel>
  );
}
function ComparisonTable({
  rows,
  week,
  open,
  caption,
}: {
  rows: ReturnType<typeof metricComparison>;
  week: number | null;
  open: Open;
  caption: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          <th>{t("Projeto")}</th>
          <th>{t("Valor")}</th>
          <th>{t("Semana")}</th>
          <th>{t("Contribuições")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.id}>
            <td>
              <button
                className="di-project-link"
                onClick={() => open(row.id, "/kpi")}
              >
                {row.name}
              </button>
            </td>
            <td>
              {row.value === null ? (
                <span className="di-state">
                  {t(
                    row.state === "restricted"
                      ? "Acesso restrito"
                      : row.state === "disabled"
                        ? "Não aplicável"
                        : row.state === "unavailable"
                          ? "Fonte indisponível"
                          : row.state === "empty"
                            ? "Sem registos"
                            : "Sem valor nesta semana"
                  )}
                </span>
              ) : (
                `${performanceNumber(row.value, language)} ${row.unit}`
              )}
            </td>
            <td>{week ?? "—"}</td>
            <td>{row.value === null ? "—" : row.contributors}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
function MetricTable({
  metric,
  caption,
}: {
  metric: DashboardKpiData["metrics"][number];
  caption: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          <th>{t("Semana")}</th>
          <th>{t("Valor")}</th>
          <th>{t("Contribuições")}</th>
        </tr>
      </thead>
      <tbody>
        {metric.series.map(point => (
          <tr key={point.week}>
            <td>{point.week}</td>
            <td>
              {performanceNumber(point.value, language)} {metric.unit}
            </td>
            <td>{point.contributors}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
function MetricExplorer({
  projects,
  workspace,
  metricKey: savedKey,
  onMetric,
  week,
  onWeek,
  open,
}: PerformanceProps) {
  const { t, language } = useLanguage();
  const options = metricOptions(projects);
  const key = options.some(option => option.key === savedKey)
    ? savedKey
    : (options[0]?.key ?? "");
  const metric = options.find(option => option.key === key)?.metric;
  const { weeks, common } = metricWeeks(projects, key);
  const selectedWeek =
    week === "common"
      ? common
      : weeks.includes(Number(week))
        ? Number(week)
        : null;
  const comparison = metricComparison(projects, key, selectedWeek);
  const single = selectedMetrics(projects, key).find(
    entry => entry.metric
  )?.metric;
  const title = metric
    ? language === "en"
      ? metric.nameEn || metric.name
      : metric.name
    : t("KPI's");
  return (
    <Panel
      title={t(
        workspace.scope === "portfolio"
          ? "KPI · comparação entre projetos"
          : "KPI · evolução semanal"
      )}
      note={`${t("Ano")} ${workspace.year} · ${t("Valores agregados pela fonte; não somados neste dashboard.")}`}
      action={
        <div className="di-filter">
          <label>
            {t("Métrica e unidade")}
            <select
              value={key}
              onChange={event => onMetric(event.target.value)}
              disabled={!options.length}
            >
              <option value="" disabled>
                {t("Sem métricas disponíveis")}
              </option>
              {options.map(option => (
                <option key={option.key} value={option.key}>
                  {language === "en"
                    ? option.metric.nameEn || option.metric.name
                    : option.metric.name}{" "}
                  · {option.metric.unit} · #{option.metric.id}
                </option>
              ))}
            </select>
          </label>
          {workspace.scope === "portfolio" && (
            <label>
              {t("Semana de comparação")}
              <select
                value={week}
                onChange={event => onWeek(event.target.value)}
              >
                <option value="common">
                  {t("Última semana comum")} · {common ?? t("Sem semana comum")}
                </option>
                {weeks.map(value => (
                  <option key={value} value={value}>
                    {t("Semana")} {value}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      }
    >
      {workspace.scope === "portfolio" ? (
        <>
          <PerformanceBars
            rows={comparison}
            title={title}
            unit={metric?.unit ?? ""}
            onOpen={id => open(id, "/kpi")}
          />
          <ComparisonTable
            rows={comparison}
            week={selectedWeek}
            open={open}
            caption={t("Valores da semana e contribuições")}
          />
        </>
      ) : single ? (
        <>
          <PerformanceLine
            rows={metricSeries(single)}
            title={title}
            unit={single.unit}
          />
          <details className="di-data-details">
            <summary>{t("Série exata e contribuições por semana")}</summary>
            <MetricTable
              metric={single}
              caption={t("Série exata e contribuições por semana")}
            />
          </details>
        </>
      ) : (
        <Empty />
      )}
      <p className="di-note">
        {t("Agregação na fonte")}:{" "}
        {t(
          metric?.aggregation === "sum"
            ? "Soma"
            : metric?.aggregation === "average"
              ? "Média"
              : "Sem agregação"
        )}
        .{" "}
        {t(
          "Lacunas permanecem sem valor. A semana comum considera apenas projetos com esta métrica."
        )}
      </p>
    </Panel>
  );
}
function Waste({
  projects,
  workspace,
  open,
}: Pick<PerformanceProps, "projects" | "workspace" | "open">) {
  const { t, language } = useLanguage();
  const single = workspace.scope === "project" ? projects[0] : undefined;
  const data = single ? readable(single.waste) : null;
  const destinations = wasteDestinations(projects);
  const streams = wasteStreamRows(projects);
  const monthlyRows =
    data?.months.map(month => ({
      name: new Date(
        Date.UTC(workspace.year, month.month - 1, 1)
      ).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT", {
        month: "short",
        timeZone: "UTC",
      }),
      value: month.tonnes,
    })) ?? [];
  const tonnesRows = single ? monthlyRows : wasteComparison(projects);
  return (
    <section className="dp-waste" aria-label={t("Gráficos de resíduos")}>
      <div className="dp-subheading">
        <h3>{t("Resíduos")}</h3>
        <span>{workspace.year} · t</span>
      </div>
      <div className="dp-grid">
        <Panel
          className="dp-card"
          title={t(
            single
              ? "Resíduos · evolução mensal"
              : "Resíduos · comparação anual"
          )}
          note={t(
            "Toneladas declaradas · ausência de fonte não significa zero"
          )}
        >
          <PerformanceBars
            title={t("Resíduos registados")}
            rows={tonnesRows}
            unit="t"
            onOpen={single ? undefined : id => open(id, "/residuos")}
          />
          <details className="di-data-details">
            <summary>{t("Dados exatos")}</summary>
            <WasteTable rows={tonnesRows} caption={t("Resíduos registados")} />
          </details>
          <p className="dp-card-note">
            {nullableSum(
              projects.map(project => readable(project.waste)?.records)
            ) ?? "—"}{" "}
            {t("registos nas fontes legíveis")} ·{" "}
            {nullableSum(
              projects.map(project => readable(project.waste)?.invalid)
            ) ?? "—"}{" "}
            {t("registos inválidos sinalizados pela fonte")}
          </p>
          {single && !data && <Source source={single.waste} />}
        </Panel>
        <Panel
          className="dp-card"
          title={t("Principais fluxos de resíduos")}
          note={t("6 maiores fluxos LER · massa anual declarada")}
        >
          <PerformanceBars
            title={t("Código LER e massa declarada")}
            rows={streams.slice(0, 6)}
            unit="t"
            color="var(--di-cyan)"
          />
          <details className="di-data-details">
            <summary>
              {t("Todos os fluxos disponíveis")} · {streams.length}
            </summary>
            <WasteTable
              rows={streams}
              caption={t("Código LER e massa declarada")}
            />
          </details>
        </Panel>
        <Panel
          className="dp-card"
          title={t("Destinos declarados dos resíduos")}
          note={t("Massa anual · não prova reciclagem verificada")}
        >
          <IntelligenceDonut
            label={t("Destinos declarados")}
            unit="t"
            rows={destinations.map(row => ({
              name: t(DESTINATION_LABELS[row.key] ?? "Destino por identificar"),
              value: row.value,
            }))}
          />
        </Panel>
      </div>
    </section>
  );
}
function WasteTable({
  rows,
  caption,
}: {
  rows: { name: string; value: number | null }[];
  caption: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Table caption={caption}>
      <thead>
        <tr>
          <th>{t("Período ou fluxo")}</th>
          <th>{t("Massa declarada")} · t</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            <td>{row.name}</td>
            <td>{performanceNumber(row.value, language)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
function Operation({ project }: { project: DashboardProjectSnapshot }) {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("all");
  const data = readable(project.operation);
  if (!data)
    return (
      <Panel title={t("NEST · operação")}>
        <Source source={project.operation} />
      </Panel>
    );
  const options = operationGalleryOptions(data);
  const selectedSeries = options.find(
    series => operationSeriesKey(series) === selected
  );
  const gallery = galleryPage(
    selectedSeries ? [selectedSeries] : options,
    page
  );
  return (
    <section className="dp-operation" aria-label={t("NEST · operação")}>
      <div className="dp-gallery-heading">
        <div>
          <h3>{t("NEST · operação")}</h3>
          <p className="di-note">
            {t(
              "Fichas e KPI de construção não aplicáveis. Métricas operacionais com data e qualidade de origem."
            )}
          </p>
          {data.hasDemo && (
            <p className="di-demo">{t("Contém dados de demonstração")}</p>
          )}
        </div>
        <label className="di-filter">
          {t("Série operacional")}
          <select
            value={selectedSeries ? selected : "all"}
            onChange={event => {
              setSelected(event.target.value);
              setPage(0);
            }}
          >
            <option value="all">
              {t("Todas as séries")} · {options.length}
            </option>
            {options.map(series => (
              <option
                key={operationSeriesKey(series)}
                value={operationSeriesKey(series)}
              >
                {operationMetricLabel(series.code, language)} ·{" "}
                {series.unit || t("Sem unidade indicada")} ·{" "}
                {t(series.granularity || "Granularidade não indicada")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {gallery.rows.length ? (
        <div className="dp-grid">
          {gallery.rows.map(series => {
            const window = operationPlotWindow(series.points);
            const latest = window.points
              .filter(
                point => point.value !== null && Number.isFinite(point.value)
              )
              .at(-1);
            const title = operationMetricLabel(series.code, language);
            const limited = window.limited || series.truncated;
            const total = series.totalPoints ?? window.total;
            return (
              <Panel
                key={operationSeriesKey(series)}
                className="dp-card"
                title={title}
                note={`${series.unit || t("Sem unidade indicada")} · ${t(series.granularity || "Granularidade não indicada")}`}
              >
                <div className="dp-reading">
                  <strong>
                    {performanceNumber(latest?.value, language)}{" "}
                    <small>{series.unit}</small>
                  </strong>
                  <span>
                    {latest
                      ? new Date(latest.date).toLocaleString(
                          language === "en" ? "en-GB" : "pt-PT"
                        )
                      : t("Sem data")}
                  </span>
                </div>
                {window.points.some(point => point.isDemo) && (
                  <p className="di-demo">{t("Dados de demonstração")}</p>
                )}
                <PerformanceLine
                  rows={window.points}
                  title={title}
                  unit={series.unit}
                  dateAxis
                />
                <p className="dp-card-note">
                  {limited
                    ? `${window.points.length} ${t("últimas leituras de")} ${total} · ${t("Janela parcial, não o ano completo")}`
                    : `${window.points.length} ${t("leituras disponíveis")}`}{" "}
                  · {t("Sem agregação ou interpolação")}
                </p>
                <details className="di-data-details">
                  <summary>{t("Leituras exatas da janela")}</summary>
                  <Table
                    caption={`${title} · ${series.code} · ${t("Leituras exatas da janela")}`}
                  >
                    <thead>
                      <tr>
                        <th>{t("Data e hora")}</th>
                        <th>
                          {t("Valor")} · {series.unit}
                        </th>
                        <th>{t("Origem")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {window.points.map((point, index) => (
                        <tr key={`${point.date}:${index}`}>
                          <td>
                            {new Date(point.date).toLocaleString(
                              language === "en" ? "en-GB" : "pt-PT"
                            )}
                          </td>
                          <td>{performanceNumber(point.value, language)}</td>
                          <td>
                            {point.isDemo
                              ? t("Dados de demonstração")
                              : t("Leitura de origem")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </details>
                <p className="dp-source-code" title={series.code}>
                  {series.code}
                </p>
              </Panel>
            );
          })}
        </div>
      ) : (
        <div className="dp-empty">
          <Empty text={t("Sem observações nesta série")} />
        </div>
      )}
      <GalleryPager {...gallery} onPage={setPage} />
      <details className="dp-explorer">
        <summary>{t("Últimas leituras de origem")}</summary>
        <Table caption={t("Últimas leituras de origem")}>
          <thead>
            <tr>
              <th>{t("Métrica e unidade")}</th>
              <th>{t("Valor")}</th>
              <th>{t("Data e hora")}</th>
              <th>{t("Origem")}</th>
            </tr>
          </thead>
          <tbody>
            {data.metrics.map((metric, index) => (
              <tr key={`${metric.code}:${metric.unit}:${index}`}>
                <td>
                  {operationMetricLabel(metric.code, language)} · {metric.unit}
                </td>
                <td>{performanceNumber(metric.value, language)}</td>
                <td>
                  {metric.measuredAt === null
                    ? t("Sem data")
                    : new Date(metric.measuredAt).toLocaleString(
                        language === "en" ? "en-GB" : "pt-PT"
                      )}
                </td>
                <td>
                  {metric.isDemo
                    ? t("Dados de demonstração")
                    : t("Leitura de origem")}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </details>
    </section>
  );
}

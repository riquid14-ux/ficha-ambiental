import { useLanguage } from "@/contexts/LanguageContext";
import { operationMetricLabel } from "./operation-metric-labels";
import type {
  DashboardIntelligenceWorkspace,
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
  percent,
  nullableSum,
} from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
  IntelligenceBars,
  IntelligenceDonut,
  IntelligenceLine,
  INTELLIGENCE_COLORS,
} from "./IntelligenceCharts";

import { Source, Badge, Table, KINDS, type Open } from "./IntelligenceCommon";
export function Performance({
  workspace,
  projects,
  metricKey: savedKey,
  onMetric,
  week,
  onWeek,
  open,
}: {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  metricKey: string;
  onMetric: (key: string) => void;
  week: string;
  onWeek: (week: string) => void;
  open: Open;
}) {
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
  const single = selectedMetrics(projects, key)[0]?.metric;
  const fmt = (value: number | null) =>
    value === null
      ? "—"
      : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
          maximumFractionDigits: 2,
        }).format(value);
  return (
    <>
      <div className="di-section-intro">
        <div>
          <h2>{t("Desempenho com contexto")}</h2>
          <p>
            {t(
              "Uma métrica e unidade de cada vez. Sem juntar semanas, sem substituir lacunas por zero."
            )}
          </p>
        </div>
      </div>
      {workspace.scope === "project" && projects[0]?.code === "SIN01" ? (
        <Operation project={projects[0]} />
      ) : (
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
                      {t("Última semana comum")}
                      {common !== null
                        ? ` · ${common}`
                        : ` · ${t("Sem semana comum")}`}
                    </option>
                    {weeks.map(w => (
                      <option key={w} value={w}>
                        {t("Semana")} {w}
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
              <IntelligenceBars
                label={
                  metric
                    ? language === "en"
                      ? metric.nameEn || metric.name
                      : metric.name
                    : t("KPI's")
                }
                rows={comparison}
                unit={metric?.unit}
                onOpen={pid => open(pid, "/kpi")}
                color={INTELLIGENCE_COLORS[1]}
              />
              <Table caption={t("Valores da semana e contribuições")}>
                <thead>
                  <tr>
                    <th>{t("Projeto")}</th>
                    <th>{t("Valor")}</th>
                    <th>{t("Semana")}</th>
                    <th>{t("Contribuições")}</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map(row => (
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
                          `${fmt(row.value)} ${row.unit}`
                        )}
                      </td>
                      <td>{selectedWeek ?? "—"}</td>
                      <td>{row.value === null ? "—" : row.contributors}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          ) : single ? (
            <>
              <IntelligenceLine
                rows={metricSeries(single)}
                label={
                  language === "en" ? single.nameEn || single.name : single.name
                }
                unit={single.unit}
              />
              <details className="di-data-details">
                <summary>{t("Série exata e contribuições por semana")}</summary>
                <Table caption={t("Série exata e contribuições por semana")}>
                  <thead>
                    <tr>
                      <th>{t("Semana")}</th>
                      <th>{t("Valor")}</th>
                      <th>{t("Contribuições")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {single.series.map(point => (
                      <tr key={point.week}>
                        <td>{point.week}</td>
                        <td>
                          {fmt(point.value)} {single.unit}
                        </td>
                        <td>{point.contributors}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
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
      )}
      <Waste projects={projects} workspace={workspace} open={open} />
    </>
  );
}
function Waste({
  projects,
  workspace,
  open,
}: {
  projects: DashboardProjectSnapshot[];
  workspace: DashboardIntelligenceWorkspace;
  open: Open;
}) {
  const { t } = useLanguage();
  const single = workspace.scope === "project" ? projects[0] : undefined;
  const data = single && readable(single.waste);
  const destinations = wasteDestinations(projects);
  return (
    <>
      <div className="di-grid">
        <Panel
          title={t(
            single
              ? "Resíduos · evolução mensal"
              : "Resíduos · comparação anual"
          )}
          note={`${workspace.year} · ${t("Toneladas e registos declarados. Ausência de fonte não significa zero.")}`}
        >
          <IntelligenceBars
            label={t("Resíduos registados")}
            unit="t"
            rows={
              single
                ? (data?.months.map(month => ({
                    name: `${month.month}`,
                    value: month.tonnes,
                  })) ?? [])
                : wasteComparison(projects)
            }
            onOpen={single ? undefined : pid => open(pid, "/residuos")}
          />
          <p className="di-note">
            {nullableSum(projects.map(p => readable(p.waste)?.records)) ?? "—"}{" "}
            {t("registos nas fontes legíveis")} ·{" "}
            {nullableSum(projects.map(p => readable(p.waste)?.invalid)) ?? "—"}{" "}
            {t("registos inválidos sinalizados pela fonte")}
          </p>
        </Panel>
        <Panel
          title={t("Destinos declarados dos resíduos")}
          note={t(
            "Distribuição anual em massa. Destino desconhecido separado; não prova reciclagem verificada."
          )}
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
      {single && (
        <Panel
          title={t("Principais fluxos de resíduos")}
          note={`${t("Anual")} ${workspace.year} · ${t("Código LER e massa declarada")}`}
        >
          {data ? (
            <ul className="di-waste-streams">
              {data.streams.slice(0, 6).map(stream => (
                <li key={stream.code}>
                  <span>
                    {stream.code} · {stream.name}
                  </span>
                  <strong>
                    {new Intl.NumberFormat(undefined, {
                      maximumFractionDigits: 2,
                    }).format(stream.tonnes)}{" "}
                    t
                  </strong>
                  <div className="di-progress" aria-hidden="true">
                    <span
                      style={{
                        width: `${percent(stream.tonnes, data.tonnes) ?? 0}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Source source={single.waste} />
          )}
        </Panel>
      )}
    </>
  );
}
function Operation({ project }: { project: DashboardProjectSnapshot }) {
  const { t, language } = useLanguage();
  const data = readable(project.operation);
  return (
    <Panel
      title={t("NEST · operação")}
      note={t(
        "Fichas e KPI de construção não aplicáveis. Métricas operacionais com data e qualidade de origem."
      )}
    >
      {data ? (
        <>
          <div className="di-operation-metrics">
            {data.metrics.map(metric => (
              <div key={metric.code}>
                <p title={metric.code}>
                  {operationMetricLabel(metric.code, language)}
                </p>
                <strong>
                  {metric.value === null
                    ? "—"
                    : new Intl.NumberFormat(
                        language === "en" ? "en-GB" : "pt-PT",
                        { maximumFractionDigits: 2 }
                      ).format(metric.value)}{" "}
                  <small>{metric.unit}</small>
                </strong>
                <small>
                  {metric.measuredAt === null
                    ? t("Sem data")
                    : new Date(metric.measuredAt).toLocaleString(
                        language === "en" ? "en-GB" : "pt-PT"
                      )}
                </small>
                {metric.isDemo && (
                  <p className="di-demo">{t("Dados de demonstração")}</p>
                )}
              </div>
            ))}
          </div>
          <p className="di-note">
            {t("PUE · série operacional")}
            {data.pueSeries.some(point => point.isDemo) && (
              <span className="di-demo">
                {" "}
                · {t("Contém dados de demonstração")}
              </span>
            )}
          </p>
          <IntelligenceLine
            rows={data.pueSeries.map(point => ({
              label: new Date(point.date).toLocaleDateString(
                language === "en" ? "en-GB" : "pt-PT"
              ),
              value: point.value,
              isDemo: point.isDemo,
            }))}
            xKey="label"
            label="PUE"
          />
          {!data.metrics.length && !data.pueSeries.length && <Empty />}
        </>
      ) : (
        <Source source={project.operation} />
      )}
    </Panel>
  );
}

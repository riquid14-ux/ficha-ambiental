import { useId, useState } from "react";
import { RefreshCw, ChevronRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import {
  readable,
  SOURCE_LABELS,
  STATUS_LABELS,
  portfolioSummary,
  filterProjects,
  pendingTasks,
  reportingMix,
  phaseSummary,
  percent,
  type ProjectFilter,
} from "./dashboard-intelligence-model";
import {
  IntelligenceEmpty as Empty,
  IntelligencePanel as Panel,
  IntelligenceBars,
  IntelligenceDonut,
  INTELLIGENCE_COLORS,
} from "./IntelligenceCharts";

import "@/pages/dashboard-intelligence.css";

import {
  ProjectMatrix,
  PriorityList,
  Agenda,
  SiteReports,
} from "./IntelligenceOverview";
import { Reporting } from "./IntelligenceReporting";
import { Performance } from "./IntelligencePerformance";
import { Phases } from "./IntelligencePhases";

export interface DashboardIntelligenceProps {
  data: DashboardIntelligenceWorkspace | undefined;
  loading: boolean;
  error: boolean;
  onRefresh: () => void;
  role: string;
  openProject: (projectId: number, path: string) => void;
  onNextPage?: () => void;
  onFirstPage?: () => void;
}
const TABS = [
  { key: "overview", label: "Visão geral" },
  { key: "reporting", label: "Reporting" },
  { key: "performance", label: "Desempenho" },
  { key: "phases", label: "Fases e certificações" },
];

export function DashboardIntelligence(props: DashboardIntelligenceProps) {
  const { t, language } = useLanguage();
  const [tab, setTab] = useState("overview");
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [metric, setMetric] = useState("");
  const [week, setWeek] = useState("common");
  const id = useId();
  const { data, loading, error, onRefresh, openProject } = props;
  const refresh = (
    <button className="di-button" onClick={onRefresh} disabled={loading}>
      <RefreshCw aria-hidden="true" />
      {t("Atualizar dados")}
    </button>
  );
  if (!data)
    return (
      <div className="di-workspace">
        <div
          className={`di-empty ${loading ? "di-loading" : ""}`}
          role={error ? "alert" : "status"}
        >
          <strong>
            {t(
              loading
                ? "A carregar..."
                : error
                  ? "Não foi possível carregar as fontes do dashboard."
                  : "Sem dados disponíveis"
            )}
          </strong>
          {!loading && (
            <>
              <p>{t("Atualize os dados ou confirme o acesso ao projeto.")}</p>
              {refresh}
            </>
          )}
        </div>
      </div>
    );
  const portfolio = data.scope === "portfolio";
  const projects = portfolio
    ? filterProjects(data.projects, filter)
    : data.projects;
  const project = portfolio ? undefined : projects[0];
  const summary = portfolioSummary(projects);
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const fmt = (n: number | null | undefined, digits = 0) =>
    n == null
      ? "—"
      : new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(
          n
        );
  const phase = project && phaseSummary(project);
  const report = project && readable(project.reporting);
  const phasePct = phase ? percent(phase.completed, phase.total) : null;
  const operation =
    project?.code === "SIN01" ? readable(project.operation) : null;
  const operationalCards = [
    { code: "pue", label: "PUE" },
    { code: "wue_reportado", label: "WUE reportado" },
    { code: "site_energy_kwh_daily", label: "Energia diária do site" },
  ].map(item => {
    const reading = operation?.metrics.find(
      metric => metric.code.toLowerCase() === item.code
    );
    return {
      label: item.label,
      value: fmt(reading?.value, 2),
      suffix: reading?.unit || "",
      detail: reading
        ? `${t("Última leitura")}: ${reading.measuredAt === null ? t("Sem data") : new Date(reading.measuredAt).toLocaleDateString(locale)}${reading.isDemo ? ` · ${t("Dados de demonstração")}` : ""}`
        : project
          ? t(SOURCE_LABELS[project.operation.state]) +
            " · " +
            t("Sem leitura desta métrica")
          : "—",
    };
  });
  const metricCards = portfolio
    ? [
        {
          label: "Projetos em análise",
          value: `${projects.length}`,
          detail: `${t("Projetos acessíveis")}: ${data.totalAccessibleProjects}. ${t(data.projects.length === data.totalAccessibleProjects && filter === "all" ? "Carteira completa" : "Página atual; não representa toda a carteira.")}`,
        },
        {
          label: "Entregas registadas",
          value: fmt(summary.delivered),
          suffix: summary.expected === null ? "" : `/ ${fmt(summary.expected)}`,
          detail: `${t("Reporting")}: ${summary.reportingSources}/${projects.length} ${t("fontes legíveis no mês selecionado")}. ${t("Entregue não significa aprovado.")}`,
        },
        {
          label: "Medidas por concluir",
          value: fmt(summary.phasePending),
          suffix:
            summary.phaseTotal === null ? "" : `/ ${fmt(summary.phaseTotal)}`,
          detail: `${t("Fases")}: ${summary.phaseSources}/${projects.length} ${t("fontes legíveis")}. ${t("Não é uma taxa de certificação.")}`,
        },
        {
          label: "Resíduos registados",
          value: fmt(summary.tonnes, 2),
          suffix: "t",
          detail: `${t("Anual")} ${data.year} · ${summary.wasteSources}/${projects.length} ${t("fontes legíveis")}. ${t("Massa declarada, não reciclagem verificada.")}`,
        },
      ]
    : project?.code === "SIN01"
      ? [
          {
            label: "Medidas concluídas",
            value: fmt(phase?.completed),
            suffix: phase ? `/ ${fmt(phase.total)}` : "",
            detail: `${t("Fases")} · ${t(SOURCE_LABELS[project.phases.state])}. ${t("Progresso documental, não certificação.")}`,
          },
          ...operationalCards,
        ]
      : [
          {
            label: "Medidas concluídas",
            value: fmt(phase?.completed),
            suffix: phase ? `/ ${fmt(phase.total)}` : "",
            detail: `${t("Fases")} · ${project ? t(SOURCE_LABELS[project.phases.state]) : "—"}. ${t("Progresso documental, não certificação.")}`,
          },
          {
            label: "Entregas registadas",
            value: fmt(report?.delivered),
            suffix: report ? `/ ${fmt(report.expected)}` : "",
            detail: `${t("Reporting")} · ${project ? t(SOURCE_LABELS[project.reporting.state]) : "—"} · ${t("Mês selecionado")}. ${t("Entregue não significa aprovado.")}`,
          },
          {
            label: "Prazos ultrapassados",
            value: fmt(report?.late),
            detail: `${t("Reporting")} · ${project ? t(SOURCE_LABELS[project.reporting.state]) : "—"} · ${t("Apenas tarefas com prazo na fonte.")}`,
          },
          {
            label:
              project?.code === "SIN01"
                ? "Cobertura operacional"
                : "Resíduos registados",
            value:
              project?.code === "SIN01"
                ? fmt(
                    readable(project.operation)?.coverage == null
                      ? null
                      : readable(project.operation)!.coverage! * 100,
                    1
                  )
                : fmt(project ? readable(project.waste)?.tonnes : null, 2),
            suffix: project?.code === "SIN01" ? "%" : "t",
            detail:
              project?.code === "SIN01"
                ? `${t("Operação")} · ${t("Cobertura declarada pela fonte.")}`
                : `${t("Resíduos")} · ${t("Anual")} ${data.year}. ${t("Massa declarada, não reciclagem verificada.")}`,
          },
        ];
  return (
    <div className="di-workspace" aria-busy={loading}>
      <div className="di-toolbar">
        <p>
          {t("Atualizado em")} {new Date(data.asOf).toLocaleString(locale)} ·{" "}
          {t("Âmbito de avaliação")}:{" "}
          {portfolio ? t("Página da carteira") : project?.code}
        </p>
        {refresh}
      </div>
      {error && (
        <div className="di-message" role="alert">
          {t(
            "A atualização falhou. Os dados apresentados são da última resposta disponível."
          )}
        </div>
      )}
      {projects.some(p =>
        Object.values(p).some(
          source =>
            typeof source === "object" &&
            source !== null &&
            "state" in source &&
            source.state === "unavailable"
        )
      ) && (
        <div className="di-message">
          {t(
            "Existem fontes indisponíveis. Valores em falta não são zero nem incumprimento."
          )}
        </div>
      )}
      <section className="di-hero" aria-label={t("Resumo das fontes visíveis")}>
        {metricCards.map(card => (
          <div className="di-metric" key={card.label}>
            <p className="di-metric-label">{t(card.label)}</p>
            <p className="di-metric-value">
              {card.value}
              {card.suffix && <small>{card.suffix}</small>}
            </p>
            <p className="di-metric-detail">{card.detail}</p>
          </div>
        ))}
      </section>
      <div
        className="di-tabs"
        role="tablist"
        aria-label={t("Áreas do dashboard")}
      >
        {TABS.map((item, index) => (
          <button
            key={item.key}
            id={`${id}-${item.key}`}
            role="tab"
            aria-selected={tab === item.key}
            aria-controls={`${id}-content`}
            tabIndex={tab === item.key ? 0 : -1}
            onClick={() => setTab(item.key)}
            onKeyDown={event => {
              if (
                ["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)
              ) {
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? TABS.length - 1
                      : (index +
                          (event.key === "ArrowRight" ? 1 : -1) +
                          TABS.length) %
                        TABS.length;
                setTab(TABS[next].key);
                document.getElementById(`${id}-${TABS[next].key}`)?.focus();
              }
            }}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      <div
        className="di-tab-body"
        role="tabpanel"
        id={`${id}-content`}
        aria-labelledby={`${id}-${tab}`}
      >
        {tab === "overview" && (
          <>
            <div className="di-section-intro">
              <div>
                <h2>
                  {t(
                    portfolio
                      ? "Uma carteira, decisões por projeto."
                      : "O que precisa de atenção agora."
                  )}
                </h2>
                <p>
                  {t(
                    "Compare fontes, identifique prioridades e abra o contexto certo. Sem misturar âmbitos ou certificações."
                  )}
                </p>
              </div>
              {portfolio && (
                <label className="di-filter">
                  {t("Filtrar projetos")}
                  <select
                    value={filter}
                    onChange={event =>
                      setFilter(event.target.value as ProjectFilter)
                    }
                  >
                    <option value="all">{t("Todos")}</option>
                    <option value="pending">{t("Com pendências")}</option>
                    <option value="unavailable">
                      {t("Com fontes em falta")}
                    </option>
                  </select>
                </label>
              )}
            </div>
            {portfolio ? (
              <ProjectMatrix
                projects={projects}
                open={openProject}
                year={data.year}
              />
            ) : project ? (
              <div className="di-grid di-grid-asymmetric">
                <section className="di-panel di-story">
                  <p className="di-kicker">
                    {t(project.code === "SIN01" ? "Operação" : "Fase atual")}
                  </p>
                  <h3>
                    {readable(project.phases)?.current
                      ? t(
                          readable(project.phases)!.rows.find(
                            row => row.key === readable(project.phases)!.current
                          )?.name ?? readable(project.phases)!.current!
                        )
                      : t("Fase por confirmar")}
                  </h3>
                  <p className="di-note">{t("Progresso global de medidas")}</p>
                  <p className="di-story-stat">
                    {fmt(phasePct, 1)}
                    <small> %</small>
                  </p>
                  <p>
                    {phase
                      ? `${fmt(phase.completed)} / ${fmt(phase.total)} ${t("medidas concluídas")}`
                      : t(SOURCE_LABELS[project.phases.state])}
                  </p>
                  {phasePct !== null && (
                    <div className="di-progress" aria-hidden="true">
                      <span style={{ width: `${phasePct}%` }} />
                    </div>
                  )}
                  <p className="di-note">
                    {t("Próxima fase")}:{" "}
                    {readable(project.phases)?.next
                      ? t(
                          readable(project.phases)!.rows.find(
                            row => row.key === readable(project.phases)!.next
                          )?.name ?? readable(project.phases)!.next!
                        )
                      : t("Sem fase seguinte definida")}
                    . {t("O fecho depende das medidas e evidências na fonte.")}
                  </p>
                </section>
                {project.code === "SIN01" ? (
                  <Panel
                    title={t("NEST · operação")}
                    note={t(
                      "Últimas leituras no ano selecionado, não totais do mês."
                    )}
                  >
                    <p>
                      {t("Métricas com registo")}:{" "}
                      {operation?.metrics.length ?? "—"}
                    </p>
                    <p className="di-note">
                      {t(
                        "PUE, WUE, energia e sistemas de arrefecimento com datas e unidades de origem."
                      )}
                    </p>
                    {operation?.hasDemo && (
                      <p className="di-demo">
                        {t("Contém dados de demonstração")}
                      </p>
                    )}
                    <button
                      className="di-link"
                      onClick={() => openProject(project.id, "/operacao")}
                    >
                      {t("Abrir Operação")} ↗
                    </button>
                  </Panel>
                ) : (
                  <SiteReports project={project} open={openProject} />
                )}
              </div>
            ) : (
              <Empty />
            )}
            {portfolio && (
              <div className="di-grid">
                <Panel
                  title={t("Pendências de reporting por projeto")}
                  note={t(
                    "Tarefas abertas na página atual, não um score de cumprimento."
                  )}
                >
                  <IntelligenceBars
                    label={t("Tarefas abertas")}
                    color={INTELLIGENCE_COLORS[2]}
                    rows={projects.map(p => ({
                      name: p.code,
                      id: p.id,
                      value: readable(p.reporting)
                        ? pendingTasks(p).length
                        : null,
                    }))}
                    onOpen={pid => openProject(pid, "/dashboard")}
                  />
                </Panel>
                <Panel
                  title={t("Estados do reporting")}
                  note={t(
                    "Percentagem de tarefas reais por estado. Não mede certificação."
                  )}
                >
                  <IntelligenceDonut
                    label={t("Estados do reporting")}
                    unit="%"
                    rows={reportingMix(projects).map(row => ({
                      name: `${t(STATUS_LABELS[row.key] ?? "Estado por confirmar")} (${row.count})`,
                      value: row.value,
                    }))}
                  />
                </Panel>
              </div>
            )}
            <div className="di-grid di-grid-asymmetric">
              <PriorityList
                projects={projects}
                year={data.year}
                month={data.month}
                asOf={data.asOf}
                open={openProject}
              />
              <Agenda workspace={data} projects={projects} open={openProject} />
            </div>
          </>
        )}
        {tab === "reporting" && (
          <Reporting workspace={data} projects={projects} open={openProject} />
        )}
        {tab === "performance" && (
          <Performance
            workspace={data}
            projects={projects}
            metricKey={metric}
            onMetric={setMetric}
            week={week}
            onWeek={setWeek}
            open={openProject}
          />
        )}
        {tab === "phases" && (
          <Phases workspace={data} projects={projects} open={openProject} />
        )}
      </div>
      {portfolio && (
        <div className="di-pager">
          <p>
            {projects.length} {t("projetos visíveis")} ·{" "}
            {data.totalAccessibleProjects} {t("projetos acessíveis")}.{" "}
            {t("Os agregados referem-se apenas à página atual.")}
          </p>
          <div>
            {props.onFirstPage && (
              <button
                className="di-button"
                onClick={props.onFirstPage}
                disabled={loading}
              >
                {t("Primeira página")}
              </button>
            )}
            {data.nextProjectCursor !== null &&
              (props.onNextPage ? (
                <button
                  className="di-button"
                  onClick={props.onNextPage}
                  disabled={loading}
                >
                  {t("Próximos projetos")}
                  <ChevronRight aria-hidden="true" />
                </button>
              ) : (
                <span>{t("Existem mais projetos fora desta página.")}</span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
export default DashboardIntelligence;

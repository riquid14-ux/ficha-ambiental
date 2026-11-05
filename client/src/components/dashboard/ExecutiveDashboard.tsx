import { useMemo } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import {
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  ClipboardList,
  FileBarChart,
  FolderKanban,
  Recycle,
  ShieldCheck,
  Users,
  Activity,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { ReadableChartTooltip } from "@/components/stand/ReadableChart";
import {
  operationalPueSeries,
  calendarSourcePath,
  calendarSummary,
  phaseTotals,
  submissionSeries,
  submissionSummary,
  wasteSummary,
  type DashboardSubmission,
  type DecisionEvent,
} from "./decision-model";

type Project = {
  id: number;
  code: string;
  name: string;
  enabledModules: string;
  pmAccessModules?: string | null;
};
type Transition = {
  current: {
    name: string;
    nameEn: string;
    pending: {
      measureId: number;
      number: string;
      description: string;
      status: string;
      ownerName: string | null;
      supportName: string | null;
      latestUpdate: {
        updateText: string;
        createdByName?: string | null;
        createdAt: Date | string;
      } | null;
    }[];
  } | null;
  next: { name: string; nameEn: string } | null;
  phases: { name: string; nameEn: string; total: number; concluded: number }[];
};
type Props = {
  projects: Project[];
  activeProject: Project | null;
  isAllProjects: boolean;
  isOperationOnly: boolean;
  role: string;
  paths: string[];
  year: number;
  submissions: DashboardSubmission[];
  submissionsReady: boolean;
  submissionsLimited: boolean;
  events: DecisionEvent[];
  eventsReady: boolean;
  eventsError: boolean;
  transition?: Transition;
  transitionReady: boolean;
  transitionError: boolean;
  portfolioProgress?: {
    projectId: number;
    phases: { total: number; concluido: number; endDate?: string | null }[];
  }[];
  waste?: {
    quantity: string;
    correctedQuantity?: string | null;
    destination?: string | null;
  }[];
  operationReadings?: {
    metricCode: string;
    measuredAt: number;
    value: number;
    dataQuality?: string;
    isDemo?: boolean;
  }[];
  operationReady: boolean;
  wasteReady: boolean;
  openProject: (project: Project, path: string) => void;
};
const ACTION_LABELS: Record<string, string> = {
  bloqueado: "Bloqueado",
  em_validacao: "Em validação",
  em_curso: "Em curso",
  nao_iniciado: "Não iniciado",
};
const DESTINATIONS: Record<string, string> = {
  recycled: "Reciclado",
  incinerated: "Incinerado",
  landfill: "Aterro",
  unknown: "Destino por identificar",
};
const DESTINATION_COLORS: Record<string, string> = {
  recycled: "var(--chart-1)",
  incinerated: "var(--chart-2)",
  landfill: "var(--data-incomplete)",
  unknown: "var(--data-estimated)",
};

export function ExecutiveDashboard(props: Props) {
  const { t, language } = useLanguage();
  const [, navigate] = useLocation();
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const { activeProject, isAllProjects, paths, role, year } = props;
  const corporate = isAllProjects && ["admin", "dono_obra"].includes(role);
  const monthly = trpc.monthlyInspection.list.useQuery(
    { projectId: activeProject?.id ?? 0, year },
    {
      enabled: !!activeProject && paths.includes("/relatorio-mensal"),
      retry: 1,
    }
  );
  const kpis = trpc.kpi.allValues.useQuery(
    { projectId: activeProject?.id ?? 0, weekYear: year },
    { enabled: !!activeProject && paths.includes("/kpi"), retry: 1 }
  );
  const standards = trpc.standards.workspace.useQuery(
    {},
    { enabled: corporate, staleTime: 30000, retry: 1 }
  );
  const summary = submissionSummary(props.submissions);
  const calendar = calendarSummary(props.events, Date.now());
  const phase = phaseTotals(
    isAllProjects
      ? (props.portfolioProgress || []).flatMap(project => project.phases)
      : props.transition?.phases || []
  );
  const series = useMemo(
    () => submissionSeries(props.submissions),
    [props.submissions]
  );
  const waste = wasteSummary(props.waste || []);
  const pueSeries = operationalPueSeries(props.operationReadings || [], year);
  const format = (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(
      value
    );
  const date = (value?: number | Date | string | null) =>
    value
      ? new Date(value).toLocaleDateString(locale)
      : t("Sem data registada");
  const phasePath = props.isOperationOnly ? "/fases" : "/timeline";
  const hasTimeline = isAllProjects || paths.includes(phasePath);
  const weekly =
    !props.isOperationOnly && (isAllProjects || paths.includes("/ficha"));
  const hasCalendar = paths.includes("/calendario");
  const metric = (
    label: string,
    value: string | number,
    detail: string,
    path: string,
    Icon: typeof Activity,
    tone = "neutral"
  ) => (
    <button
      type="button"
      className={`decision-metric decision-tone-${tone}`}
      onClick={() =>
        path.startsWith("#")
          ? document
              .getElementById(path.slice(1))
              ?.scrollIntoView({ behavior: "auto", block: "start" })
          : navigate(path)
      }
    >
      <div className="decision-metric-label">
        <Icon size={20} />
        <span>{t(label)}</span>
        <ArrowUpRight size={18} />
      </div>
      <strong className="decision-metric-value">{value}</strong>
      <span className="decision-caption">{detail}</span>
    </button>
  );
  const pending = (props.transition?.current?.pending || [])
    .slice()
    .sort(
      (a, b) =>
        (a.status === "bloqueado" ? -1 : 0) -
          (b.status === "bloqueado" ? -1 : 0) ||
        Number(!!a.ownerName) - Number(!!b.ownerName)
    );
  const visibleReports = monthly.data || [];
  const latestMonthly = visibleReports
    .slice()
    .sort((a, b) => b.month - a.month)[0];
  const corporateAssessments =
    standards.data?.canRead !== false
      ? (standards.data?.assessments || []).filter(
          item => item.projectId === null
        )
      : [];
  const corporatePending = corporateAssessments.filter(
    item => item.status !== "verified" && item.status !== "not_applicable"
  );
  const corporateLate = corporatePending.filter(
    item => item.dueAt && item.dueAt < Date.now()
  );
  const modules = [
    {
      path: "/ficha",
      label: "Fichas semanais",
      detail: "Respostas aprovadas e histórico de submissões",
      icon: ClipboardList,
    },
    {
      path: "/relatorio-mensal",
      label: "Fiscalização mensal",
      detail: "Avaliação PAAO independente das fichas semanais",
      icon: FileBarChart,
    },
    {
      path: phasePath,
      label: "Fases DCAPE",
      detail: "Obrigações, responsáveis e histórico de updates",
      icon: FolderKanban,
    },
    {
      path: "/calendario",
      label: "Calendário",
      detail: "Entregas, destinatários e próximos prazos",
      icon: CalendarDays,
    },
    {
      path: props.isOperationOnly ? "/mirr" : "/residuos",
      label: "Resíduos",
      detail: "e-GARs e quantidades corrigidas",
      icon: Recycle,
    },
    {
      path: "/kpi",
      label: "Indicadores KPI",
      detail: "Valores reportados por entidade e semana",
      icon: Activity,
    },
    {
      path: "/previsoes-kpi",
      label: "Previsões KPI",
      detail: "Planeamento e eventos do período",
      icon: Activity,
    },
    {
      path: "/operacao",
      label: "Operação",
      detail: "Leituras, qualidade e desempenho do edifício",
      icon: Activity,
    },
    {
      path: "/standards",
      label: corporate ? "ISO corporativo" : "Normas do projeto",
      detail: corporate
        ? "Sistema corporativo único, não duplicado por projeto"
        : "Requisitos e evidências do âmbito autorizado",
      icon: ShieldCheck,
    },
    {
      path: "/certificacoes",
      label: "Licenças e certificações",
      detail: "Abrir registos de operação; sem certificação inferida",
      icon: ShieldCheck,
    },
    {
      path: "/leed",
      label: "LEED",
      detail: "Evidências e preparação do projeto, não certificação",
      icon: ShieldCheck,
    },
    {
      path: "/planos",
      label: "Planos de monitorização",
      detail: "Fonte dos ciclos de reporting e entregáveis",
      icon: ClipboardList,
    },
    {
      path: "/documentacao",
      label: "Documentação",
      detail: "Biblioteca e ficheiros autorizados",
      icon: ClipboardList,
    },
  ].filter(module => paths.includes(module.path));

  return (
    <div className="decision-workspace">
      <section aria-labelledby="dashboard-now">
        <div className="decision-section-heading">
          <div>
            <p className="decision-eyebrow">
              START CAMPUS · {t("VISÃO EXECUTIVA")}
            </p>
            <h2 id="dashboard-now">{t("Estado agora")}</h2>
            <p>
              {t("Fases e prazos atuais; reporting no ano selecionado")} ·{" "}
              {year}
            </p>
          </div>
          <span className="decision-scope">
            <Users size={16} />
            {isAllProjects
              ? `${props.projects.length} ${t("projetos acessíveis")}`
              : activeProject?.code || t("Selecione um projeto")}
          </span>
        </div>
        <div className="decision-metrics">
          {hasTimeline &&
            metric(
              "Obrigações por concluir",
              (
                isAllProjects
                  ? props.portfolioProgress !== undefined
                  : props.transitionReady && !props.transitionError
              )
                ? phase.pending
                : "—",
              phase.total
                ? `${phase.completed}/${phase.total} ${t("concluídas")} · ${phase.percent}% ${t("progresso de registo")}`
                : t("Sem inventário de fases disponível"),
              phasePath,
              FolderKanban,
              phase.pending ? "attention" : "neutral"
            )}
          {weekly &&
            metric(
              "Fichas para revisão",
              props.submissionsReady ? summary.review : "—",
              props.submissionsLimited
                ? t(
                    "A API de lista de fichas não disponibiliza visão transversal ao PM. Consulte a fiscalização mensal e a analítica aprovada."
                  )
                : props.submissionsReady
                  ? `${summary.rejected} ${t("rejeitadas")} · ${summary.draft} ${t("rascunhos")} · ${t("âmbito e período ativos")}`
                  : t("Fonte de fichas indisponível ou em carregamento."),
              isAllProjects ? "#dashboard-projects" : "/ficha",
              ClipboardList,
              summary.review || summary.rejected ? "attention" : "neutral"
            )}
          {hasCalendar &&
            metric(
              "Prazos ultrapassados",
              props.eventsReady && !props.eventsError
                ? calendar.overdue.length
                : "—",
              props.eventsError
                ? t("Calendário indisponível; não é possível confirmar atrasos")
                : `${calendar.unassigned} ${t("sem responsável")} · ${calendar.undated} ${t("sem data")}`,
              "/calendario",
              CalendarDays,
              calendar.overdue.length ? "danger" : "neutral"
            )}
          {paths.includes("/relatorio-mensal") &&
            metric(
              "Fiscalização mensal",
              monthly.isSuccess
                ? visibleReports.filter(item => item.status === "finalized")
                    .length
                : "—",
              latestMonthly
                ? `${t("Último registo")}: ${String(latestMonthly.month).padStart(2, "0")}/${latestMonthly.year} · ${latestMonthly.status === "finalized" ? t("Finalizado") : t("Rascunho")} · ${latestMonthly.summary.evaluated}/${latestMonthly.summary.total} ${t("avaliadas")} · ${latestMonthly.summary.NC} NC`
                : monthly.isError
                  ? t("Não foi possível consultar a fiscalização")
                  : t("Sem relatórios disponíveis no ano"),
              "/relatorio-mensal",
              FileBarChart
            )}
          {paths.includes("/kpi") &&
            metric(
              "Semanas com valores KPI",
              kpis.isSuccess
                ? new Set(
                    (kpis.data || []).map(
                      (row: { weekNumber: number }) => row.weekNumber
                    )
                  ).size
                : "—",
              kpis.isSuccess
                ? `${(kpis.data || []).length} ${t("valores reportados")} · ${year} · ${t("não inclui rascunhos")}`
                : t("Valores indisponíveis no período"),
              "/kpi",
              Activity
            )}
        </div>
        <p className="decision-source-note">
          {t(
            "Progresso documental, aprovação de fichas e datas ultrapassadas não comprovam cumprimento legal nem certificação."
          )}
        </p>
      </section>

      {isAllProjects && (
        <section
          id="dashboard-projects"
          aria-labelledby="dashboard-project-heading"
        >
          <div className="decision-section-heading">
            <div>
              <p className="decision-eyebrow">{t("PORTEFÓLIO")}</p>
              <h2 id="dashboard-project-heading">{t("Saúde dos projetos")}</h2>
              <p>
                {t(
                  "Pendências reais, responsáveis e entregas por contexto autorizado."
                )}
              </p>
            </div>
          </div>
          <div className="decision-project-grid">
            {props.projects.map(project => (
              <ProjectDecisionCard
                key={project.id}
                project={project}
                role={role}
                submissions={props.submissions.filter(
                  item => item.projectId === project.id
                )}
                events={props.events.filter(
                  item => item.projectId === project.id
                )}
                eventsReady={props.eventsReady}
                submissionsReady={props.submissionsReady}
                progress={props.portfolioProgress?.find(
                  item => item.projectId === project.id
                )}
                open={path => props.openProject(project, path)}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="dashboard-actions">
        <div className="decision-section-heading">
          <div>
            <p className="decision-eyebrow">{t("PRIORIDADES")}</p>
            <h2 id="dashboard-actions">{t("Próximas ações")}</h2>
            <p>
              {t(
                "Abra a fonte para rever, atribuir ou atualizar; o dashboard não altera estados."
              )}
            </p>
          </div>
        </div>
        <div className="decision-actions-grid">
          {!isAllProjects && hasTimeline && (
            <article className="decision-panel">
              <header>
                <FolderKanban size={21} />
                <div>
                  <h3>{t("Fechar pendências da fase")}</h3>
                  <p>
                    {props.transition?.current
                      ? language === "en"
                        ? props.transition.current.nameEn
                        : props.transition.current.name
                      : t("Acompanhamento DCAPE")}
                  </p>
                </div>
              </header>
              {props.transitionError ? (
                <p className="decision-empty">
                  {t(
                    "Não foi possível consultar as pendências. Abra a fonte para confirmar."
                  )}
                </p>
              ) : !props.transitionReady ? (
                <p className="decision-empty">
                  {t("A carregar pendências...")}
                </p>
              ) : pending.length === 0 ? (
                <p className="decision-empty">
                  {phase.total
                    ? t("Sem pendências registadas nas fases aplicáveis.")
                    : t(
                        "Sem obrigações carregadas; não é possível avaliar o fecho de fase."
                      )}
                </p>
              ) : (
                <div className="decision-action-list">
                  {pending.slice(0, 3).map(item => (
                    <button
                      type="button"
                      className="decision-action"
                      key={item.measureId}
                      onClick={() => navigate(phasePath)}
                    >
                      <div className="decision-action-top">
                        <span className="decision-tag">
                          {t("N.º")} {item.number}
                        </span>
                        <span
                          className={`decision-tag ${item.status === "bloqueado" ? "decision-tag-danger" : ""}`}
                        >
                          {t(ACTION_LABELS[item.status] || item.status)}
                        </span>
                      </div>
                      <strong>{item.description}</strong>
                      <span className="decision-caption">
                        {t("Responsável")}: {item.ownerName || t("Por definir")}
                        {item.supportName
                          ? ` · ${t("Suporte")}: ${item.supportName}`
                          : ""}
                      </span>
                      <span className="decision-update">
                        {item.latestUpdate?.updateText ||
                          t("Sem update registado")}
                      </span>
                      {item.latestUpdate && (
                        <span className="decision-caption">
                          {date(item.latestUpdate.createdAt)} ·{" "}
                          {item.latestUpdate.createdByName ||
                            t("Autor não identificado")}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="decision-link"
                onClick={() => navigate(phasePath)}
              >
                {t("Abrir acompanhamento de fases")}
                <ArrowUpRight size={16} />
              </button>
              {props.transition?.next && (
                <p className="decision-caption">
                  {t("Fase seguinte")}:{" "}
                  {language === "en"
                    ? props.transition.next.nameEn
                    : props.transition.next.name}
                </p>
              )}
            </article>
          )}
          {hasCalendar && (
            <article className="decision-panel">
              <header>
                <CalendarDays size={21} />
                <div>
                  <h3>{t("Entregas e responsáveis")}</h3>
                  <p>
                    {isAllProjects
                      ? t("Inclui agenda corporativa uma única vez")
                      : t(
                          "Agenda do projeto e eventos corporativos aplicáveis"
                        )}
                  </p>
                </div>
              </header>
              {props.eventsError ? (
                <p className="decision-empty">
                  {t("Não foi possível carregar o calendário.")}
                </p>
              ) : !props.eventsReady ? (
                <p className="decision-empty">{t("A carregar prazos...")}</p>
              ) : !calendar.dated.length ? (
                <p className="decision-empty">
                  {t("Sem entregas pendentes com data registada.")}
                </p>
              ) : (
                <div className="decision-action-list">
                  {calendar.dated.slice(0, 4).map(event => {
                    const origin = calendarSourcePath(event.sourceType);
                    const destination = paths.includes(origin)
                      ? origin
                      : "/calendario";
                    return (
                      <button
                        type="button"
                        className="decision-action"
                        key={event.id}
                        onClick={() => {
                          const project = props.projects.find(
                            item => item.id === event.projectId
                          );
                          if (
                            isAllProjects &&
                            project &&
                            destination !== "/planos"
                          )
                            props.openProject(project, destination);
                          else navigate(destination);
                        }}
                      >
                        <div className="decision-action-top">
                          <span
                            className={`decision-tag ${Number(event.nextDate) < Date.now() ? "decision-tag-danger" : ""}`}
                          >
                            {date(event.nextDate)}
                            {Number(event.nextDate) < Date.now()
                              ? ` · ${t("Em atraso")}`
                              : ""}
                          </span>
                          <ArrowUpRight size={17} />
                        </div>
                        <strong>{event.name}</strong>
                        <span className="decision-caption">
                          {t("Responsável")}:{" "}
                          {event.ownerName || t("Por definir")}
                        </span>
                        {event.entityToDeliver && (
                          <span className="decision-caption">
                            {t("Entregar a")}: {event.entityToDeliver}
                          </span>
                        )}
                        <span className="decision-caption">
                          {event.projectId
                            ? props.projects.find(
                                project => project.id === event.projectId
                              )?.code || activeProject?.code
                            : t("Corporativo")}{" "}
                          ·{" "}
                          {event.periodicity || t("Periodicidade não definida")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                className="decision-link"
                onClick={() => navigate("/calendario")}
              >
                {t("Abrir calendário completo")}
                <ArrowUpRight size={16} />
              </button>
            </article>
          )}
          {weekly && !isAllProjects && !props.submissionsLimited && (
            <article className="decision-panel">
              <header>
                <ClipboardList size={21} />
                <div>
                  <h3>{t("Desbloquear o reporting semanal")}</h3>
                  <p>
                    {year} · {t("Fichas, não medidas DCAPE")}
                  </p>
                </div>
              </header>
              <div className="decision-review-state">
                <strong>
                  {props.submissionsReady
                    ? summary.review + summary.rejected
                    : "—"}
                </strong>
                <p>{t("fichas em revisão ou devolvidas")}</p>
              </div>
              {props.submissions
                .filter(item =>
                  ["submitted", "under_review", "rejected"].includes(
                    item.status
                  )
                )
                .sort((a, b) => a.weekNumber - b.weekNumber)
                .slice(0, 3)
                .map(item => (
                  <button
                    type="button"
                    className="decision-action"
                    key={item.id}
                    onClick={() => navigate(`/ficha/${item.id}`)}
                  >
                    <strong>
                      {item.companyName || t("Entidade não identificada")} · S
                      {item.weekNumber}/{item.weekYear}
                    </strong>
                    <span className="decision-caption">
                      {item.status === "rejected"
                        ? t("Devolvida para correção")
                        : t("Aguarda revisão")}
                      {item.updatedAt ? ` · ${date(item.updatedAt)}` : ""}
                    </span>
                  </button>
                ))}
              <button
                type="button"
                className="decision-link"
                onClick={() => navigate("/ficha")}
              >
                {t("Abrir fichas semanais")}
                <ArrowUpRight size={16} />
              </button>
            </article>
          )}
          {paths.includes("/relatorio-mensal") && (
            <article className="decision-panel">
              <header>
                <FileBarChart size={21} />
                <div>
                  <h3>{t("Fiscalização mensal: próximos passos")}</h3>
                  <p>
                    {t(
                      "PAAO independente da ficha semanal; só relatórios autorizados"
                    )}
                  </p>
                </div>
              </header>
              {!monthly.isSuccess ? (
                <p className="decision-empty">
                  {t("Fonte mensal indisponível ou em carregamento.")}
                </p>
              ) : !visibleReports.length ? (
                <p className="decision-empty">
                  {t("Sem relatórios mensais disponíveis no ano selecionado.")}
                </p>
              ) : (
                visibleReports
                  .slice()
                  .sort((a, b) => b.month - a.month)
                  .slice(0, 2)
                  .map(report => (
                    <button
                      key={report.id}
                      type="button"
                      className="decision-action"
                      onClick={() => navigate("/relatorio-mensal")}
                    >
                      <div className="decision-action-top">
                        <strong>
                          {String(report.month).padStart(2, "0")}/{report.year}
                        </strong>
                        <span className="decision-tag">
                          {report.status === "finalized"
                            ? t("Finalizado")
                            : t("Rascunho")}
                        </span>
                      </div>
                      <span className="decision-caption">
                        {report.summary.evaluated}/{report.summary.total}{" "}
                        {t("avaliadas")} · {report.summary.pendente}{" "}
                        {t("pendentes")} · {report.summary.NC} NC
                      </span>
                      <span className="decision-caption">
                        {t("Prazo registado")}: {date(report.dueAt)}
                      </span>
                      <span className="decision-caption">
                        {t("Última atualização")}: {date(report.updatedAt)} ·{" "}
                        {t("Revisão")} {report.revision}
                      </span>
                    </button>
                  ))
              )}
              <p className="decision-caption">
                {t(
                  "Completude da avaliação não equivale a cumprimento. DO e PM só recebem relatórios finalizados."
                )}
              </p>
              <button
                type="button"
                className="decision-link"
                onClick={() => navigate("/relatorio-mensal")}
              >
                {t("Abrir fiscalização mensal")}
                <ArrowUpRight size={16} />
              </button>
            </article>
          )}
        </div>
      </section>

      {corporate && (
        <section
          className="decision-corporate"
          aria-label={t("Preparação ISO corporativa")}
        >
          <ShieldCheck size={26} />
          <div>
            <p className="decision-eyebrow">{t("ÂMBITO CORPORATIVO ÚNICO")}</p>
            <h3>{t("Preparação e evidências ISO")}</h3>
            <p>
              {standards.isError
                ? t(
                    "Avaliações corporativas indisponíveis; sem conclusão inferida."
                  )
                : standards.isLoading
                  ? t("A carregar avaliações corporativas...")
                  : `${corporateAssessments.length} ${t("avaliações registadas")} · ${corporatePending.length} ${t("por verificar")} · ${corporateLate.length} ${t("com prazo ultrapassado")}`}
            </p>
            <p className="decision-caption">
              {t(
                "Não representa certificação ISO e não é somado ao progresso dos projetos."
              )}
            </p>
          </div>
          <button
            type="button"
            className="decision-link"
            onClick={() => navigate("/standards")}
          >
            {t("Abrir sistema corporativo")}
            <ArrowUpRight size={16} />
          </button>
        </section>
      )}

      <section aria-labelledby="dashboard-evolution">
        <div className="decision-section-heading">
          <div>
            <p className="decision-eyebrow">{t("LEITURA DO PERÍODO")}</p>
            <h2 id="dashboard-evolution">{t("Evolução do período")}</h2>
            <p>
              {year} ·{" "}
              {t(
                "Apenas registos da fonte no âmbito ativo; ausência de dados não é zero desempenho."
              )}
            </p>
          </div>
        </div>
        <div className="decision-evolution-grid">
          {weekly && !props.submissionsLimited && (
            <article className="decision-panel decision-chart">
              <header>
                <Activity size={21} />
                <div>
                  <h3>{t("Fluxo de fichas por semana")}</h3>
                  <p>
                    {t(
                      "Semanas com registos; aprovada é um subconjunto de submetida"
                    )}
                  </p>
                </div>
              </header>
              {series.length ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart
                    data={series}
                    margin={{ top: 12, right: 12, bottom: 12, left: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="week"
                      tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                      tickFormatter={value => String(value).split("-")[1]}
                      tickMargin={10}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                      width={36}
                    />
                    <Tooltip
                      content={<ReadableChartTooltip locale={locale} />}
                    />
                    <Legend
                      verticalAlign="top"
                      height={48}
                      wrapperStyle={{ fontSize: 14 }}
                    />
                    <Bar
                      dataKey="submitted"
                      name={t("Submetidas")}
                      fill="var(--chart-2)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="approved"
                      name={t("Aprovadas")}
                      fill="var(--chart-1)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="decision-empty">
                  {props.submissionsReady
                    ? t(
                        "Sem fichas submetidas no âmbito e período selecionados."
                      )
                    : t("Fonte de fichas indisponível ou em carregamento.")}
                </p>
              )}
              <p className="decision-caption">
                {summary.total} {t("fichas registadas")} · {summary.approved}{" "}
                {t("aprovadas")} · {t("Taxa de aprovação")}:{" "}
                {summary.approvalPercent === null
                  ? "—"
                  : `${summary.approvalPercent}%`}
                . {t("Não mede conformidade ambiental.")}
              </p>
            </article>
          )}
          {!isAllProjects &&
            (paths.includes("/mirr") || paths.includes("/residuos")) && (
              <article className="decision-panel">
                <header>
                  <Recycle size={21} />
                  <div>
                    <h3>{t("Destino dos resíduos registados")}</h3>
                    <p>
                      {year} ·{" "}
                      {t("Quantidade corrigida prevalece sobre original")}
                    </p>
                  </div>
                </header>
                <div className="decision-review-state">
                  <strong>
                    {props.wasteReady ? format(waste.total, 3) : "—"}
                    <small> t</small>
                  </strong>
                  <p>
                    {waste.records} e-GARs · {t("total registado")}
                  </p>
                </div>
                {waste.total > 0 ? (
                  <>
                    <div
                      className="decision-stacked-bar"
                      aria-label={t("Distribuição exata por destino")}
                    >
                      {Object.entries(waste.destinations)
                        .filter(([, value]) => value > 0)
                        .map(([key, value]) => (
                          <span
                            key={key}
                            style={{
                              width: `${(value / waste.total) * 100}%`,
                              background: DESTINATION_COLORS[key],
                            }}
                          />
                        ))}
                    </div>
                    <div className="decision-legend">
                      {Object.entries(waste.destinations).map(
                        ([key, value]) => (
                          <div key={key}>
                            <i
                              style={{ background: DESTINATION_COLORS[key] }}
                            />
                            <span>{t(DESTINATIONS[key])}</span>
                            <b>{format(value, 3)} t</b>
                          </div>
                        )
                      )}
                    </div>
                  </>
                ) : (
                  <p className="decision-empty">
                    {props.wasteReady
                      ? t("Sem quantidades válidas no período.")
                      : t("Resíduos indisponíveis ou em carregamento.")}
                  </p>
                )}
                {waste.invalid > 0 && (
                  <p className="decision-source-note">
                    {waste.invalid}{" "}
                    {t("registos com quantidade inválida excluídos do total.")}
                  </p>
                )}
                <button
                  type="button"
                  className="decision-link"
                  onClick={() =>
                    navigate(props.isOperationOnly ? "/mirr" : "/residuos")
                  }
                >
                  {t("Ver e-GARs e evidências")}
                  <ArrowUpRight size={16} />
                </button>
              </article>
            )}
          {props.isOperationOnly && paths.includes("/operacao") && (
            <article className="decision-panel">
              <header>
                <Activity size={21} />
                <div>
                  <h3>{t("Desempenho e qualidade das leituras")}</h3>
                  <p>{t("PUE · rácio · leituras reais do ano selecionado")}</p>
                </div>
              </header>
              {pueSeries.length ? (
                <>
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart
                      data={pueSeries}
                      margin={{ top: 10, right: 16, left: 4, bottom: 10 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        vertical={false}
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="measuredAt"
                        tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                        tickFormatter={value =>
                          new Date(Number(value)).toLocaleDateString(locale, {
                            day: "2-digit",
                            month: "short",
                          })
                        }
                        minTickGap={32}
                      />
                      <YAxis
                        tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                        width={46}
                        domain={[0, "auto"]}
                      />
                      <Tooltip
                        content={<ReadableChartTooltip locale={locale} />}
                        labelFormatter={value =>
                          new Date(Number(value)).toLocaleString(locale)
                        }
                      />
                      <Legend
                        verticalAlign="top"
                        height={40}
                        wrapperStyle={{ fontSize: 14 }}
                      />
                      <Line
                        dataKey="value"
                        name="PUE"
                        type="linear"
                        stroke="var(--chart-1)"
                        strokeWidth={3}
                        dot={pueSeries.length < 20}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                  <p className="decision-caption">
                    {pueSeries.length} {t("leituras disponíveis")} ·{" "}
                    {pueSeries.filter(row => row.isDemo).length}{" "}
                    {t("demonstrativas")} ·{" "}
                    {t(
                      "A linha liga apenas leituras registadas; não cria observações nos intervalos. Valores inválidos excluídos."
                    )}
                  </p>
                </>
              ) : (
                <p className="decision-empty">
                  {props.operationReady
                    ? t("Sem leituras PUE válidas no ano selecionado.")
                    : t("Fonte operacional indisponível ou em carregamento.")}
                </p>
              )}
              <button
                type="button"
                className="decision-link"
                onClick={() => navigate("/operacao")}
              >
                {t("Analisar evolução operacional")}
                <ArrowUpRight size={16} />
              </button>
            </article>
          )}
        </div>
      </section>
      <section aria-labelledby="dashboard-modules">
        <div className="decision-section-heading">
          <div>
            <h2 id="dashboard-modules">{t("Acessos no âmbito ativo")}</h2>
            <p>
              {t(
                "Só são apresentados módulos permitidos ao seu papel e projeto."
              )}
            </p>
          </div>
        </div>
        <div className="decision-module-grid">
          {modules.map(module => (
            <button
              type="button"
              key={module.path}
              className="decision-module"
              onClick={() => navigate(module.path)}
            >
              <module.icon size={22} />
              <span>
                <strong>{t(module.label)}</strong>
                <span className="decision-caption">{t(module.detail)}</span>
              </span>
              <ArrowUpRight size={18} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProjectDecisionCard({
  project,
  role,
  submissions,
  events,
  eventsReady,
  submissionsReady,
  progress,
  open,
}: {
  project: Project;
  role: string;
  submissions: DashboardSubmission[];
  events: DecisionEvent[];
  eventsReady: boolean;
  submissionsReady: boolean;
  progress?: {
    phases: { total: number; concluido: number; endDate?: string | null }[];
  };
  open: (path: string) => void;
}) {
  const { t, language } = useLanguage();
  const operation = project.code === "SIN01";
  const paths = getVisibleNavigationPaths({
    role,
    isAllProjects: false,
    isOperationOnly: operation,
    enabledModules: project.enabledModules,
    pmAccessModules: project.pmAccessModules,
  });
  const phasePath = operation ? "/fases" : "/timeline";
  const canTimeline = paths.includes(phasePath);
  const report = trpc.phaseMeasures.transitionReport.useQuery(
    { projectId: project.id },
    { enabled: canTimeline, staleTime: 30000, retry: 1 }
  );
  const totals = phaseTotals(report.data?.phases || progress?.phases || []);
  const forms = submissionSummary(submissions);
  const calendar = calendarSummary(events, Date.now());
  const current = report.data?.current;
  const unassigned =
    current?.pending.filter(item => !item.ownerName).length || 0;
  const blocked =
    current?.pending.filter(item => item.status === "bloqueado").length || 0;
  const phaseDeadline = progress?.phases.find(
    phase => phase.total > phase.concluido
  )?.endDate;
  const hasAttention =
    blocked > 0 || calendar.overdue.length > 0 || forms.rejected > 0;
  return (
    <article
      className={`decision-project-card ${hasAttention ? "decision-project-attention" : ""}`}
    >
      <header>
        <span className="decision-project-code">{project.code}</span>
        <span className="decision-tag">
          {operation ? t("Operação") : t("Projeto / construção")}
        </span>
      </header>
      <h3>{project.name}</h3>
      <div className="decision-project-stats">
        {canTimeline && (
          <div>
            <strong>
              {(report.isSuccess || progress) && totals.total > 0
                ? totals.pending
                : "—"}
            </strong>
            <span>{t("obrigações por concluir")}</span>
          </div>
        )}
        {!operation && (
          <div>
            <strong>{submissionsReady ? forms.review : "—"}</strong>
            <span>{t("fichas para revisão")}</span>
          </div>
        )}
        {paths.includes("/calendario") && (
          <div>
            <strong>{eventsReady ? calendar.overdue.length : "—"}</strong>
            <span>{t("prazos ultrapassados")}</span>
          </div>
        )}
      </div>
      {canTimeline && (
        <>
          <div className="decision-project-progress">
            <span>
              {current
                ? language === "en"
                  ? current.nameEn
                  : current.name
                : totals.total
                  ? totals.pending === 0
                    ? t("Inventário concluído")
                    : t("Detalhe de fase a carregar")
                  : t("Sem inventário disponível")}
            </span>
            <b>
              {totals.percent === null
                ? "—"
                : `${totals.completed}/${totals.total}`}
            </b>
          </div>
          <div className="decision-progress-track">
            <span style={{ width: `${totals.percent || 0}%` }} />
          </div>
          <p className="decision-caption">
            {!report.isSuccess
              ? t("Detalhe de pendências indisponível ou em carregamento")
              : `${blocked} ${t("bloqueadas")} · ${unassigned} ${t("sem responsável na fase atual")}`}
          </p>
          {current?.pending[0] && (
            <p className="decision-project-next">
              <CircleAlert size={16} />
              <span>
                {t("N.º")} {current.pending[0].number} ·{" "}
                {current.pending[0].ownerName || t("Responsável por definir")}
              </span>
            </p>
          )}
        </>
      )}
      {canTimeline && (
        <p className="decision-caption">
          {t("Prazo da fase")}:{" "}
          {phaseDeadline
            ? new Date(phaseDeadline).toLocaleDateString(
                language === "en" ? "en-GB" : "pt-PT"
              )
            : t("Sem prazo registado")}
        </p>
      )}
      {current?.pending[0]?.latestUpdate && (
        <p className="decision-update">
          {current.pending[0].latestUpdate.updateText}
        </p>
      )}
      {calendar.upcoming[0] && (
        <p className="decision-project-next">
          <CalendarDays size={16} />
          <span>
            {calendar.upcoming[0].name} ·{" "}
            {new Date(Number(calendar.upcoming[0].nextDate)).toLocaleDateString(
              language === "en" ? "en-GB" : "pt-PT"
            )}
          </span>
        </p>
      )}
      <div className="decision-project-actions">
        {canTimeline && (
          <button type="button" onClick={() => open(phasePath)}>
            {t("Rever fases")}
            <ArrowUpRight size={16} />
          </button>
        )}
        {paths.includes("/ficha") && (
          <button type="button" onClick={() => open("/ficha")}>
            {t("Rever fichas")}
            <ArrowUpRight size={16} />
          </button>
        )}
        {paths.includes("/calendario") && (
          <button type="button" onClick={() => open("/calendario")}>
            {t("Agenda")}
            <ArrowUpRight size={16} />
          </button>
        )}
      </div>
    </article>
  );
}

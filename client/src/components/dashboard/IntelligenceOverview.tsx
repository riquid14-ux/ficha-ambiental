import { ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import {
  readable,
  phaseSummary,
  priorities,
  agenda,
  taskPath,
  STATUS_LABELS,
} from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
} from "./IntelligenceCharts";

import { Source, Badge, Table, KINDS, type Open } from "./IntelligenceCommon";
import {
  decisionText,
  humanDeliverable,
  decisionMonth,
} from "./decision-overview-text";
export function ProjectMatrix({
  projects,
  open,
  year,
}: {
  projects: DashboardProjectSnapshot[];
  open: Open;
  year: number;
}) {
  const { t, language } = useLanguage();
  const fmt = (value: number) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
      maximumFractionDigits: 1,
    }).format(value);
  return (
    <Panel
      title={t("Mapa comparativo dos projetos")}
      note={t(
        "Cada célula pertence à sua fonte. Não aplicável e acesso restrito não entram em taxas."
      )}
    >
      <Table caption={t("Projetos × fontes ambientais")}>
        <thead>
          <tr>
            {[
              "Projeto",
              "Fases",
              "Entregas",
              "Fiscalização mensal",
              "KPI's",
              "Resíduos",
              "LEED",
            ].map(label => (
              <th key={label} scope="col">
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {projects.map(p => {
            const phase = phaseSummary(p),
              reporting = readable(p.reporting),
              monthly = readable(p.monthly),
              kpi = readable(p.kpi),
              waste = readable(p.waste),
              leed = readable(p.leed);
            return (
              <tr key={p.id}>
                <td>
                  <button
                    className="di-project-link"
                    onClick={() => open(p.id, "/dashboard")}
                  >
                    {p.code}
                    <span>{p.name}</span>
                  </button>
                </td>
                <td>
                  {phase ? (
                    <>
                      {phase.completed}/{phase.total}
                      <small>{t("medidas concluídas")}</small>
                    </>
                  ) : (
                    <Source source={p.phases} />
                  )}
                  {p.phases.state === "limited" && (
                    <small>{t("Âmbito limitado")}</small>
                  )}
                </td>
                <td>
                  {reporting ? (
                    <>
                      {reporting.delivered}/{reporting.expected}
                      <small>
                        {reporting.late} {t("prazos ultrapassados")}
                      </small>
                    </>
                  ) : (
                    <Source source={p.reporting} />
                  )}
                </td>
                <td>
                  {monthly ? (
                    <>
                      {
                        monthly.reports.filter(r => r.status === "finalized")
                          .length
                      }{" "}
                      {t("finalizados")}
                      <small>
                        {
                          monthly.reports.filter(r => r.status === "draft")
                            .length
                        }{" "}
                        {t("rascunhos")}
                      </small>
                    </>
                  ) : (
                    <Source source={p.monthly} />
                  )}
                </td>
                <td>
                  {kpi ? (
                    <>
                      {kpi.submittedWeeks} {t("semanas")}
                      <small>
                        {kpi.contributionCount} {t("contribuições")}
                      </small>
                    </>
                  ) : (
                    <Source source={p.kpi} />
                  )}
                </td>
                <td>
                  {waste ? (
                    <>
                      {fmt(waste.tonnes)} t
                      <small>
                        {waste.records} {t("registos")} · {year}
                      </small>
                    </>
                  ) : (
                    <Source source={p.waste} />
                  )}
                </td>
                <td>
                  {leed ? (
                    <>
                      {leed.confirmedPoints} / {leed.plannedPoints}
                      <small>
                        {t("confirmados / planeados")} · {leed.version}
                      </small>
                    </>
                  ) : (
                    <Source source={p.leed} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {!projects.length && (
        <Empty text={t("Nenhum projeto corresponde ao filtro.")} />
      )}
    </Panel>
  );
}
export function PriorityList({
  projects,
  year,
  month,
  asOf,
  open,
}: {
  projects: DashboardProjectSnapshot[];
  year: number;
  month: number;
  asOf: number;
  open: Open;
}) {
  const { t, language } = useLanguage();
  const rows = priorities(projects, year, month, asOf)
    .filter(row => {
      if (!row.id.includes(":task:")) return true;
      return (
        row.status !== "upcoming" &&
        !(
          row.date !== null &&
          row.date > asOf &&
          !["review", "pending_review", "submitted", "rejected"].includes(
            row.status
          )
        )
      );
    })
    .map(row => {
      const project = projects.find(project => project.id === row.projectId);
      const task = readable(project!.reporting)?.tasks.find(
        task => row.id === `${project!.id}:task:${task.id}`
      );
      return {
        ...row,
        label: task
          ? humanDeliverable(task.label, task.kind, language)
          : row.label,
      };
    });
  for (const project of projects) {
    for (const report of readable(project.monthly)?.reports ?? []) {
      if (report.month !== month || report.nc <= 0) continue;
      rows.push({
        id: `${project.id}:monthly:${report.id}`,
        projectId: project.id,
        project: project.code,
        label: `${decisionText(language, "monthly")} · ${decisionMonth(year, month, language)}`,
        detail: `${report.nc} ${decisionText(language, "nc")} · ${report.evaluated}/${report.total} ${decisionText(language, "assessed")}`,
        owner: null,
        date: report.updatedAt,
        status: report.status,
        path: `/relatorio-mensal?year=${year}&month=${month}`,
        rank: 2,
      });
    }
  }
  rows.sort(
    (a, b) => a.rank - b.rank || (a.date ?? Infinity) - (b.date ?? Infinity)
  );
  return (
    <Panel
      title={decisionText(language, "actNow")}
      note={decisionText(language, "actNote")}
    >
      <ol className="di-priorities">
        {rows.slice(0, 5).map((row, index) => (
          <li key={row.id}>
            <button
              className="di-priority"
              onClick={() => open(row.projectId, row.path)}
            >
              <span className="di-priority-number">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <strong>
                  {row.project} · {row.label}
                </strong>
                {row.detail && <p>{row.detail}</p>}
                <div className="di-priority-foot">
                  <Badge status={row.status} />
                  <span>{row.owner ?? t("Sem responsável")}</span>
                  <span>
                    {t(
                      row.id.includes(":phase:")
                        ? "Última atualização"
                        : "Data na fonte"
                    )}
                    :{" "}
                    {row.date === null
                      ? t("Sem data")
                      : new Date(row.date).toLocaleDateString(
                          language === "en" ? "en-GB" : "pt-PT"
                        )}
                  </span>
                </div>
              </div>
              <ArrowUpRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      {!rows.length && <Empty text={decisionText(language, "actEmpty")} />}
      {rows.length > 5 && (
        <p className="di-note">
          {t("Mostradas as primeiras cinco prioridades.")} {rows.length}{" "}
          {t("ações identificadas nas fontes legíveis")}
        </p>
      )}
    </Panel>
  );
}
export function Agenda({
  workspace,
  projects,
  open,
}: {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  open: Open;
}) {
  const { t, language } = useLanguage();
  const rows = agenda(workspace, projects);
  for (const project of projects) {
    for (const task of readable(project.reporting)?.tasks ?? []) {
      if (
        task.dueAt === null ||
        task.dueAt < workspace.asOf ||
        task.dueAt > workspace.asOf + 30 * 86400000 ||
        [
          "approved",
          "delivered",
          "finalized",
          "completed",
          "not_expected",
          "not_configured",
        ].includes(task.status)
      )
        continue;
      const path = taskPath(task, workspace.year, workspace.month);
      if (
        !path ||
        rows.some(
          row =>
            row.projectId === project.id &&
            row.date === task.dueAt &&
            row.name === task.label
        )
      )
        continue;
      rows.push({
        id: -(rows.length + 1),
        projectId: project.id,
        project: project.code,
        name: humanDeliverable(task.label, task.kind, language),
        date: task.dueAt,
        owner: task.owner,
        status: task.status,
        sourceType: task.kind,
        corporate: false,
        path,
      });
    }
  }
  rows.sort((a, b) => a.date! - b.date!);
  return (
    <Panel
      title={t("Agenda · próximos 30 dias")}
      note={t(
        "Datas do calendário a partir da atualização. Eventos corporativos apresentados uma única vez."
      )}
    >
      <ol className="di-timeline">
        {rows.slice(0, 6).map(row => (
          <li key={`${row.projectId}:${row.id}`}>
            <time dateTime={new Date(row.date!).toISOString()}>
              {new Date(row.date!).toLocaleDateString(
                language === "en" ? "en-GB" : "pt-PT",
                { day: "2-digit", month: "short" }
              )}
            </time>
            {row.corporate ? (
              <p>
                {t("Corporativo")} · {row.name}
              </p>
            ) : (
              <button onClick={() => open(row.projectId, row.path)}>
                <p>
                  {row.project} · {row.name}
                </p>
              </button>
            )}
            <small>
              {row.owner ?? t("Sem responsável")} ·{" "}
              {t(STATUS_LABELS[row.status] ?? "Estado por confirmar")}
            </small>
          </li>
        ))}
      </ol>
      {!rows.length && (
        <Empty
          text={t(
            "Sem eventos datados nas fontes legíveis para os próximos 30 dias."
          )}
        />
      )}
      {rows.length > 6 && (
        <p className="di-note">
          {t("Consulte o calendário para os restantes eventos.")}
        </p>
      )}
    </Panel>
  );
}
export function SiteReports({
  project,
  open,
}: {
  project: DashboardProjectSnapshot;
  open: Open;
}) {
  const { t } = useLanguage();
  const data = readable(project.siteReports);
  return (
    <Panel
      title={t("ESQ / IAQ · âmbito de leitura")}
      note={t(
        "Relatórios visíveis nesta conta. Não representam a totalidade nem aprovação de certificação."
      )}
    >
      {data ? (
        <>
          <p>
            <strong>{data.total}</strong> {t("relatórios")} ·{" "}
            <strong>{data.finalized}</strong> {t("finalizados")} ·{" "}
            <strong>{data.draft}</strong> {t("rascunhos")}
          </p>
          <ul className="di-waste-streams">
            {data.reports.slice(0, 3).map(report => (
              <li key={report.id}>
                <span>
                  {report.kind.toUpperCase()} · {report.companyName}
                  <small className="di-note">
                    {" "}
                    {report.assessed}/{report.items} {t("itens avaliados")} ·{" "}
                    {report.nc} {t("registos NC")} · {report.photos}{" "}
                    {t("referências fotográficas")}
                  </small>
                </span>
                <Badge status={report.status} />
              </li>
            ))}
          </ul>
          <button
            className="di-inline-link"
            onClick={() => open(project.id, "/leed?tab=reports")}
          >
            {t("Abrir Reports ESQ / IAQ")} ↗
          </button>
        </>
      ) : (
        <Source source={project.siteReports} />
      )}
    </Panel>
  );
}

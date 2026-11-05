import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import {
  readable,
  STATUS_LABELS,
  monthlyStrip,
  taskPath,
} from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
  IntelligenceStacks,
} from "./IntelligenceCharts";

import { Source, Badge, Table, KINDS, type Open } from "./IntelligenceCommon";
export function Reporting({
  workspace,
  projects,
  open,
}: {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  open: Open;
}) {
  const { t, language } = useLanguage();
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const all = projects.flatMap(project =>
    (readable(project.reporting)?.tasks ?? []).map(task => ({ project, task }))
  );
  const rows = all.filter(
    ({ task }) =>
      (kind === "all" || task.kind === kind) &&
      (status === "all" || task.status === status)
  );
  const periods = Array.from(
    new Set(rows.map(({ task }) => task.period))
  ).sort();
  const companyRows = Array.from(
    new Set(
      rows.map(({ project, task }) =>
        JSON.stringify([project.id, task.company ?? "", task.kind])
      )
    )
  ).map(key => {
    const [projectId, company, taskKind] = JSON.parse(key) as [
      number,
      string,
      string,
    ];
    return {
      key,
      project: projects.find(p => p.id === projectId)!,
      company,
      kind: taskKind,
    };
  });
  const visibleKinds = Array.from(new Set(all.map(({ task }) => task.kind)));
  const visibleStates = Array.from(new Set(all.map(({ task }) => task.status)));
  return (
    <>
      <div className="di-section-intro">
        <div>
          <h2>{t("Entregas, empresas e períodos")}</h2>
          <p>
            {t(
              "Matriz de obrigações existentes no mês. Sem relatório não significa atraso sem prazo na fonte."
            )}
          </p>
        </div>
        <div className="di-filter">
          <label>
            {t("Tipo de reporting")}{" "}
            <select
              value={kind}
              onChange={event => setKind(event.target.value)}
            >
              <option value="all">{t("Todos")}</option>
              {visibleKinds.map(k => (
                <option key={k} value={k}>
                  {t(KINDS[k] ?? "Outros entregáveis")}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Estado")}{" "}
            <select
              value={status}
              onChange={event => setStatus(event.target.value)}
            >
              <option value="all">{t("Todos os estados")}</option>
              {visibleStates.map(s => (
                <option key={s} value={s}>
                  {t(STATUS_LABELS[s] ?? "Estado por confirmar")}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <Panel
        title={t("Matriz de reporting")}
        note={t(
          "Cada célula contém tarefas da fonte; células vazias significam ausência de tarefa, não incumprimento."
        )}
      >
        <Table caption={t("Empresas e reporting por período")}>
          <thead>
            <tr>
              <th scope="col">{t("Projeto / Empresa")}</th>
              {periods.map(period => (
                <th key={period} scope="col">
                  {period}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {companyRows.map(row => (
              <tr key={row.key}>
                <td>
                  <strong>
                    {row.project.code} · {row.company || t("Sem empresa")}
                  </strong>
                  <small>{t(KINDS[row.kind] ?? "Outros entregáveis")}</small>
                </td>
                {periods.map(period => {
                  const tasks = rows.filter(
                    ({ project, task }) =>
                      project.id === row.project.id &&
                      (task.company ?? "") === row.company &&
                      task.kind === row.kind &&
                      task.period === period
                  );
                  return (
                    <td key={period}>
                      {tasks.length
                        ? tasks.map(({ task }) => {
                            const path = taskPath(
                              task,
                              workspace.year,
                              workspace.month
                            );
                            return (
                              <div key={task.id}>
                                {path ? (
                                  <button
                                    className="di-inline-link"
                                    aria-label={`${t("Abrir")}: ${task.label} · ${period}`}
                                    onClick={() => open(row.project.id, path)}
                                  >
                                    <Badge status={task.status} />
                                  </button>
                                ) : (
                                  <Badge status={task.status} />
                                )}
                                <small>
                                  {task.owner ?? t("Sem responsável")} ·{" "}
                                  {task.dueAt === null
                                    ? t("Sem data")
                                    : new Date(task.dueAt).toLocaleDateString(
                                        language === "en" ? "en-GB" : "pt-PT"
                                      )}
                                </small>
                              </div>
                            );
                          })
                        : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </Table>
        {!rows.length && (
          <Empty
            text={t(
              "Sem tarefas de reporting nas fontes legíveis para estes filtros."
            )}
          />
        )}
      </Panel>
      {workspace.scope === "project" && projects[0] && (
        <Monthly project={projects[0]} workspace={workspace} open={open} />
      )}
      <div className="di-grid">
        <Panel
          title={t("Fichas semanais · estados registados")}
          note={t(
            "Fichas existentes no período, sem inferir entregas em falta."
          )}
        >
          <IntelligenceStacks
            label={t("Fichas semanais")}
            rows={projects
              .filter(p => readable(p.weekly))
              .map(p => ({ label: p.code, ...readable(p.weekly)! }))}
            keys={[
              { key: "approved", label: t("Aprovadas") },
              { key: "review", label: t("Em revisão") },
              { key: "draft", label: t("Rascunhos") },
              { key: "rejected", label: t("Rejeitadas") },
            ]}
          />
        </Panel>
        <Panel
          title={t("Cobertura de fontes")}
          note={t(
            "Acesso e disponibilidade são estados de dados, não resultados de negócio."
          )}
        >
          <Table caption={t("Fontes de reporting por projeto")}>
            <thead>
              <tr>
                <th>{t("Projeto")}</th>
                <th>{t("Reporting")}</th>
                <th>{t("Ficha Semanal")}</th>
                <th>{t("Fiscalização mensal")}</th>
              </tr>
            </thead>
            <tbody>
              {projects.map(p => (
                <tr key={p.id}>
                  <td>{p.code}</td>
                  <td>
                    <Source source={p.reporting} />
                  </td>
                  <td>
                    <Source source={p.weekly} />
                  </td>
                  <td>
                    <Source source={p.monthly} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
function Monthly({
  project,
  workspace,
  open,
}: {
  project: DashboardProjectSnapshot;
  workspace: DashboardIntelligenceWorkspace;
  open: Open;
}) {
  const { t, language } = useLanguage();
  const rows = monthlyStrip(
    project,
    workspace.year,
    workspace.month,
    workspace.asOf
  );
  return (
    <Panel
      title={t("Fiscalização mensal · ano selecionado")}
      note={t(
        "Finalizado, rascunho ou sem relatório. Só há atraso quando existe um prazo explícito vencido."
      )}
    >
      {readable(project.monthly) ? (
        <>
          <div className="di-months">
            {rows.map(row => (
              <button
                key={row.month}
                data-status={row.status}
                aria-pressed={row.selected}
                onClick={() => open(project.id, row.path)}
                aria-label={`${t("Relatório Mensal")} ${workspace.year}-${String(row.month).padStart(2, "0")}: ${t(row.status === "uncreated" ? "Sem relatório" : (STATUS_LABELS[row.status] ?? "Estado por confirmar"))}`}
              >
                <strong>
                  {new Date(
                    workspace.year,
                    row.month - 1,
                    1
                  ).toLocaleDateString(language === "en" ? "en-GB" : "pt-PT", {
                    month: "short",
                  })}
                </strong>
                <span>
                  {t(
                    row.status === "uncreated"
                      ? "Sem relatório"
                      : (STATUS_LABELS[row.status] ?? "Estado por confirmar")
                  )}
                </span>
                {row.overdue && <span>{t("Prazo vencido na fonte")}</span>}
              </button>
            ))}
          </div>
          <p className="di-note">
            {t(
              "A avaliação é interna; relatório finalizado não equivale a certificação."
            )}
          </p>
        </>
      ) : (
        <Source source={project.monthly} />
      )}
    </Panel>
  );
}

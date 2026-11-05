import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import { readable, phaseChart } from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
  IntelligenceStacks,
} from "./IntelligenceCharts";

import { Source, Badge, Table, KINDS, type Open } from "./IntelligenceCommon";
export function Phases({
  workspace,
  projects,
  open,
}: {
  workspace: DashboardIntelligenceWorkspace;
  projects: DashboardProjectSnapshot[];
  open: Open;
}) {
  const { t, language } = useLanguage();
  const [phaseKey, setPhaseKey] = useState("all");
  const all = phaseChart(projects);
  const phaseOptions = Array.from(
    new Map(all.map(row => [row.key, row.name])).entries()
  );
  const rows = all.filter(row => phaseKey === "all" || row.key === phaseKey);
  const corporate = readable(workspace.corporate);
  return (
    <>
      <div className="di-section-intro">
        <div>
          <h2>{t("Evidências antes de conclusões")}</h2>
          <p>
            {t(
              "Progresso de medidas, plano LEED e verificação ISO mantêm denominadores e âmbitos separados."
            )}
          </p>
        </div>
      </div>
      <Panel
        title={t("Progresso por fase e projeto")}
        note={t(
          "Percentagem das medidas de cada fase. O denominador é visível na tabela; não mede certificação."
        )}
        action={
          <label className="di-filter">
            {t("Fase")}
            <select
              value={phaseKey}
              onChange={event => setPhaseKey(event.target.value)}
            >
              <option value="all">{t("Todas as fases")}</option>
              {phaseOptions.map(([key, label]) => (
                <option key={key} value={key}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <IntelligenceStacks
          label={t("Progresso por fase")}
          percent
          rows={rows
            .slice(0, 8)
            .map(row => ({ ...row, label: `${row.project} · ${t(row.name)}` }))}
          keys={[
            { key: "completePct", label: t("Concluídas") },
            { key: "pendingPct", label: t("Por concluir") },
            { key: "otherPct", label: t("Outras medidas") },
          ]}
        />
        {rows.length > 8 && (
          <p className="di-note">
            {t(
              "Gráfico limitado às primeiras oito linhas; consulte todos os denominadores abaixo."
            )}
          </p>
        )}
        <details className="di-data-details">
          <summary>
            {t("Denominadores por fase")} · {rows.length}
          </summary>
          <Table caption={t("Denominadores por fase")}>
            <thead>
              <tr>
                <th>{t("Projeto / Fase")}</th>
                <th>{t("Concluídas")}</th>
                <th>{t("Por concluir")}</th>
                <th>{t("Total de medidas")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={`${row.projectId}:${row.key}`}>
                  <td>
                    <button
                      className="di-project-link"
                      onClick={() =>
                        open(
                          row.projectId,
                          projects.find(p => p.id === row.projectId)?.code ===
                            "SIN01"
                            ? "/fases"
                            : "/timeline"
                        )
                      }
                    >
                      {row.project} · {t(row.name)}
                    </button>
                  </td>
                  <td>{row.completed}</td>
                  <td>{row.pending}</td>
                  <td>{row.total}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </details>
      </Panel>
      {workspace.scope === "project" && projects[0] && (
        <Panel
          title={t("Medidas pendentes e responsáveis")}
          note={t(
            "Última atualização da fonte. Sem atribuição ou data não significa prazo vencido."
          )}
        >
          <Table caption={t("Bloqueios e acompanhamento de medidas")}>
            <thead>
              <tr>
                <th>{t("Medida")}</th>
                <th>{t("Estado")}</th>
                <th>{t("Responsável")}</th>
                <th>{t("Última atualização")}</th>
              </tr>
            </thead>
            <tbody>
              {(readable(projects[0].phases)?.pending ?? []).map(item => (
                <tr key={item.id}>
                  <td>
                    {item.number} · {item.label}
                  </td>
                  <td>
                    <Badge status={item.status} />
                  </td>
                  <td>{item.owner ?? t("Sem responsável")}</td>
                  <td>
                    {item.update ?? t("Sem atualização registada")}
                    <small>
                      {item.updatedAt === null
                        ? t("Sem data")
                        : new Date(item.updatedAt).toLocaleDateString(
                            language === "en" ? "en-GB" : "pt-PT"
                          )}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}
      <Panel
        title={t("LEED · plano e confirmação")}
        note={t(
          "Pontos por projeto e versão. Planeado não significa confirmado; não somamos certificações entre projetos."
        )}
      >
        <Table caption={t("Comparação dos scorecards LEED")}>
          <thead>
            <tr>
              {[
                "Projeto",
                "Versão / objetivo",
                "Planeados",
                "Confirmados",
                "Por confirmar",
                "Máximo",
              ].map(label => (
                <th key={label}>{t(label)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {projects.map(project => {
              const data = readable(project.leed);
              return (
                <tr key={project.id}>
                  <td>
                    {data ? (
                      <button
                        className="di-project-link"
                        onClick={() => open(project.id, "/leed")}
                      >
                        {project.code}
                      </button>
                    ) : (
                      project.code
                    )}
                  </td>
                  {data ? (
                    <>
                      <td>
                        {data.version}
                        <small>
                          {data.targetLevel ?? t("Objetivo por definir")}
                        </small>
                      </td>
                      <td>{data.plannedPoints}</td>
                      <td>{data.confirmedPoints}</td>
                      <td>
                        {Math.max(0, data.plannedPoints - data.confirmedPoints)}
                      </td>
                      <td>{data.maxPoints}</td>
                    </>
                  ) : (
                    <td colSpan={5}>
                      <Source source={project.leed} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </Table>
        {workspace.scope === "project" &&
          readable(projects[0]?.leed ?? { state: "disabled", data: null }) && (
            <IntelligenceStacks
              label={t("Pontos LEED por área")}
              rows={readable(projects[0].leed)!.areas.map(area => ({
                label: t(area.name),
                confirmed: area.confirmed,
                gap: Math.max(0, area.planned - area.confirmed),
                total: area.max,
              }))}
              keys={[
                { key: "confirmed", label: t("Confirmados") },
                { key: "gap", label: t("Planeados por confirmar") },
              ]}
            />
          )}
      </Panel>
      {workspace.scope === "portfolio" && (
        <Panel
          title={t("ISO · fonte corporativa única")}
          note={t(
            "Registo corporativo, apresentado uma vez. Não é replicado nem multiplicado pelos projetos."
          )}
        >
          {corporate ? (
            <Table caption={t("Avaliação corporativa ISO")}>
              <thead>
                <tr>
                  <th>{t("Referência")}</th>
                  <th>{t("Avaliados")}</th>
                  <th>{t("Verificados")}</th>
                  <th>{t("Pendentes")}</th>
                </tr>
              </thead>
              <tbody>
                {corporate.iso.map(row => (
                  <tr key={row.code}>
                    <td>
                      {row.code}
                      <small>{row.title}</small>
                    </td>
                    <td>{row.assessed}</td>
                    <td>{row.verified}</td>
                    <td>{row.pending}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <Source source={workspace.corporate} />
          )}
        </Panel>
      )}
    </>
  );
}

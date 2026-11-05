import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
} from "@shared/dashboard-intelligence";
import { readable, phaseChart, percent } from "./dashboard-intelligence-model";
import {
  IntelligencePanel as Panel,
  IntelligenceEmpty as Empty,
  IntelligenceStacks,
} from "./IntelligenceCharts";
import { Source, Badge, Table, type Open } from "./IntelligenceCommon";
import "./dashboard-phases-visual.css";

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="di-pv-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span style={{ width: `${value}%` }} />
    </div>
  );
}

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
  const [projectId, setProjectId] = useState<number | null>(null);
  // A stale selection after filtering/pagination never leaves an empty view.
  const project =
    projects.find(item => item.id === projectId) ??
    projects.find(item => readable(item.phases) || readable(item.leed)) ??
    projects[0];
  const phases = project ? readable(project.phases) : null;
  const leed = project ? readable(project.leed) : null;
  const corporate = readable(workspace.corporate);
  const rows = phaseChart(projects);
  const selectedRows = rows.filter(row => row.projectId === project?.id);
  const phaseName = (row: { name: string; nameEn: string }) =>
    language === "en" && row.nameEn ? row.nameEn : t(row.name);
  const current = phases?.rows.find(row => row.key === phases.current);
  const next = phases?.rows.find(row => row.key === phases.next);
  const phasePath = (item: DashboardProjectSnapshot) =>
    item.code === "SIN01" ? "/fases" : "/timeline";
  const fmt = (value: number) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
      maximumFractionDigits: 1,
    }).format(value);

  return (
    <div className="di-phases-visual">
      {workspace.scope === "portfolio" && projects.length > 1 && (
        <div className="di-pv-selector">
          <label className="di-filter">
            {t("Projeto em análise")}
            <select
              value={project?.id ?? ""}
              onChange={event => setProjectId(Number(event.target.value))}
            >
              {projects.map(item => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <details className="di-data-details">
            <summary>
              {t("Fontes por projeto")} · {projects.length}
            </summary>
            <Table caption={t("Fontes por projeto")}>
              <thead>
                <tr>
                  <th>{t("Projeto")}</th>
                  <th>{t("Fases")}</th>
                  <th>{t("LEED")}</th>
                </tr>
              </thead>
              <tbody>
                {projects.map(item => (
                  <tr key={item.id}>
                    <td>{item.code}</td>
                    <td>
                      <Source source={item.phases} />
                    </td>
                    <td>
                      <Source source={item.leed} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </details>
        </div>
      )}
      <Panel
        title={t("Fases")}
        action={
          project && (
            <button
              className="di-inline-link"
              onClick={() => open(project.id, phasePath(project))}
            >
              {t("Abrir fases")} ↗
            </button>
          )
        }
      >
        {project ? (
          <>
            <div className="di-pv-current">
              <div>
                <span className="di-pv-label">
                  {t("Fase atual")} · {project.code}
                </span>
                <strong>
                  {current
                    ? phaseName(current)
                    : phases?.current
                      ? t(phases.current)
                      : "—"}
                </strong>
              </div>
              <Source source={project.phases} />
            </div>
            {phases ? (
              selectedRows.length ? (
                <div
                  className="di-pv-cards"
                  aria-label={t("Progresso por fase")}
                >
                  {selectedRows.map(row => (
                    <article
                      className="di-pv-card"
                      key={row.key}
                      data-current={row.key === phases.current}
                    >
                      <div className="di-pv-card-heading">
                        <h4>{phaseName(row)}</h4>
                        {row.total > 0 ? (
                          <Badge
                            status={
                              row.completed >= row.total
                                ? "concluido"
                                : row.completed > 0 ||
                                    row.key === phases.current
                                  ? "em_curso"
                                  : "nao_iniciado"
                            }
                          />
                        ) : (
                          <span className="di-state">{t("Sem registos")}</span>
                        )}
                      </div>
                      <div className="di-pv-value">
                        <strong>
                          {row.completePct === null
                            ? "—"
                            : `${fmt(row.completePct)}%`}
                        </strong>
                        {row.total > 0 && (
                          <span>
                            {row.completed}/{row.total} {t("concluídas")}
                          </span>
                        )}
                      </div>
                      {row.completePct !== null && (
                        <Progress
                          value={row.completePct}
                          label={`${phaseName(row)} · ${t("medidas concluídas")}`}
                        />
                      )}
                      {row.total > 0 && (
                        <small>
                          {row.pending} {t("Por concluir")}
                        </small>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <Empty text={t("Sem registos")} />
              )
            ) : null}
            <p className="di-pv-footnote">{t("Progresso não é aprovação.")}</p>
            <details className="di-data-details">
              <summary>
                {t("Denominadores por fase")} · {rows.length}
              </summary>
              <p className="di-note">
                {t(
                  "Percentagem das medidas de cada fase. O denominador é visível na tabela; não mede certificação."
                )}
              </p>
              {phases && (
                <p className="di-note">
                  {t("Próxima fase")}:{" "}
                  {next ? phaseName(next) : phases.next ? t(phases.next) : "—"}
                </p>
              )}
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
                              phasePath(
                                projects.find(
                                  item => item.id === row.projectId
                                )!
                              )
                            )
                          }
                        >
                          {row.project} · {phaseName(row)}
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
            {phases && (
              <details className="di-data-details">
                <summary>
                  {t("Medidas pendentes e responsáveis")} ·{" "}
                  {phases.pending.length}
                </summary>
                <p className="di-note">
                  {t(
                    "Última atualização da fonte. Sem atribuição ou data não significa prazo vencido."
                  )}
                </p>
                {phases.pending.length ? (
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
                      {phases.pending.map(item => (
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
                ) : (
                  <Empty text={t("Sem registos")} />
                )}
              </details>
            )}
          </>
        ) : (
          <Empty />
        )}
      </Panel>
      <Panel
        title={t("LEED")}
        action={
          project && (
            <button
              className="di-inline-link"
              onClick={() => open(project.id, "/leed")}
            >
              {t("Abrir LEED")} ↗
            </button>
          )
        }
      >
        {project ? (
          <>
            <div className="di-pv-current di-pv-leed-meta">
              <div>
                <span className="di-pv-label">{project.code}</span>
                <strong>{leed?.version ?? "—"}</strong>
              </div>
              {leed && (
                <span className="di-pv-target">
                  {t("Objetivo")}:{" "}
                  <b>{leed.targetLevel ?? t("Objetivo por definir")}</b>
                </span>
              )}
              <Source source={project.leed} />
            </div>
            {leed && (
              <>
                <div
                  className="di-pv-cards di-pv-leed-cards"
                  aria-label={t("Pontos LEED")}
                >
                  {[
                    {
                      label: t("Planeados"),
                      value: leed.plannedPoints,
                      tone: "cyan",
                    },
                    {
                      label: t("Confirmados"),
                      value: leed.confirmedPoints,
                      tone: "green",
                    },
                    {
                      label: t("Por confirmar"),
                      value: Math.max(
                        0,
                        leed.plannedPoints - leed.confirmedPoints
                      ),
                      tone: "amber",
                    },
                  ].map(item => (
                    <article
                      className="di-pv-card"
                      key={item.tone}
                      data-tone={item.tone}
                    >
                      <h4>{item.label}</h4>
                      <div className="di-pv-value">
                        <strong>{fmt(item.value)}</strong>
                        <span>{t("pontos")}</span>
                      </div>
                    </article>
                  ))}
                </div>
                <p className="di-pv-footnote">
                  {t("Planeado não é confirmado.")} · {t("Máximo")}:{" "}
                  {fmt(leed.maxPoints)}
                </p>
                <div className="di-pv-area-chart">
                  <h4>{t("Pontos LEED por área")}</h4>
                  <div className="di-pv-legend">
                    <span data-tone="green">{t("Confirmados")}</span>
                    <span data-tone="cyan">{t("Planeados por confirmar")}</span>
                  </div>
                  <IntelligenceStacks
                    label={t("Pontos LEED por área")}
                    rows={leed.areas.map(area => ({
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
                </div>
              </>
            )}
            <details className="di-data-details">
              <summary>
                {t("Comparação dos scorecards LEED")} · {projects.length}
              </summary>
              <p className="di-note">
                {t(
                  "Pontos por projeto e versão. Planeado não significa confirmado; não somamos certificações entre projetos."
                )}
              </p>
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
                  {projects.map(item => {
                    const data = readable(item.leed);
                    return (
                      <tr key={item.id}>
                        <td>
                          <button
                            className="di-project-link"
                            onClick={() => open(item.id, "/leed")}
                          >
                            {item.code}
                          </button>
                        </td>
                        {data ? (
                          <>
                            <td>
                              {data.version}
                              <small>
                                {data.targetLevel ?? t("Objetivo por definir")}
                              </small>
                              {item.leed.state === "limited" && (
                                <Source source={item.leed} />
                              )}
                            </td>
                            <td>{data.plannedPoints}</td>
                            <td>{data.confirmedPoints}</td>
                            <td>
                              {Math.max(
                                0,
                                data.plannedPoints - data.confirmedPoints
                              )}
                            </td>
                            <td>{data.maxPoints}</td>
                          </>
                        ) : (
                          <td colSpan={5}>
                            <Source source={item.leed} />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              {leed && (
                <Table caption={t("Pontos LEED por área")}>
                  <thead>
                    <tr>
                      <th>{t("Área")}</th>
                      <th>{t("Planeados")}</th>
                      <th>{t("Confirmados")}</th>
                      <th>{t("Máximo")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leed.areas.map(area => (
                      <tr key={area.key}>
                        <td>{t(area.name)}</td>
                        <td>{area.planned}</td>
                        <td>{area.confirmed}</td>
                        <td>{area.max}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </details>
          </>
        ) : (
          <Empty />
        )}
      </Panel>
      {workspace.scope === "portfolio" && (
        <Panel
          title={t("ISO · corporativo")}
          action={
            <a className="di-inline-link" href="/standards">
              {t("Abrir ISO")} ↗
            </a>
          }
        >
          <Source source={workspace.corporate} />
          {corporate &&
            (corporate.iso.length ? (
              <div
                className="di-pv-cards di-pv-iso-cards"
                aria-label={t("Avaliação corporativa ISO")}
              >
                {corporate.iso.map(row => {
                  const progress = percent(row.verified, row.assessed);
                  return (
                    <article className="di-pv-card" key={row.code}>
                      <h4>{row.code}</h4>
                      <div className="di-pv-value">
                        <strong>
                          {row.verified}
                          <small>/{row.assessed}</small>
                        </strong>
                        <span>{t("Verificados / avaliados")}</span>
                      </div>
                      {progress !== null ? (
                        <Progress
                          value={progress}
                          label={`${row.code} · ${t("Verificados / avaliados")}`}
                        />
                      ) : (
                        <span className="di-state">{t("Sem avaliações")}</span>
                      )}
                      <small className="di-pv-pending">
                        {row.pending} {t("Pendentes")}
                      </small>
                      <details className="di-data-details">
                        <summary>{t("Detalhes da avaliação")}</summary>
                        <p className="di-note">{t(row.title)}</p>
                        <dl className="di-pv-assessment">
                          <div>
                            <dt>{t("Avaliados")}</dt>
                            <dd>{row.assessed}</dd>
                          </div>
                          <div>
                            <dt>{t("Verificados")}</dt>
                            <dd>{row.verified}</dd>
                          </div>
                          <div>
                            <dt>{t("Pendentes")}</dt>
                            <dd>{row.pending}</dd>
                          </div>
                        </dl>
                      </details>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty text={t("Sem registos")} />
            ))}
          <p className="di-pv-footnote">
            {t("Verificação não é certificação.")}
          </p>
          <details className="di-data-details">
            <summary>{t("Âmbito ISO")}</summary>
            <p className="di-note">
              {t(
                "Registo corporativo, apresentado uma vez. Não é replicado nem multiplicado pelos projetos."
              )}
            </p>
            <p className="di-note">
              {t(
                "A barra mostra verificados sobre avaliados; não mede aprovação nem cobertura de todos os requisitos."
              )}
            </p>
          </details>
        </Panel>
      )}
    </div>
  );
}

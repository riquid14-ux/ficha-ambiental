import React, { useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  controlDate,
  controlKindText,
  controlNextStep,
  controlStatusText,
  controlText,
} from "@/lib/reporting-control-text";
import type {
  ControlMetric,
  ControlTask,
  ControlWorkspace,
} from "@shared/reporting-control";
import { numericValue } from "@shared/kpi-forecast";
import {
  buildControlDiagnostics,
  buildMetricPoints,
  compareMetricPoints,
  diagnosticsMetrics,
  metricOptions,
  DELIVERY_MEASURES,
  type DeliveryMeasure,
  type DiagnosticsMetric,
  type DiagnosticsScope,
} from "./control-room-diagnostics-model";
import {
  diagnosticsText,
  type DiagnosticsTextKey,
} from "./control-room-diagnostics-text";
import "./control-room-diagnostics.css";

export interface ControlRoomDiagnosticsProps {
  workspace: ControlWorkspace;
  scope: DiagnosticsScope;
  language: "pt" | "en";
  catalog: DiagnosticsMetric[];
  catalogUnavailable: boolean;
  expanded: boolean;
  onExpanded: (expanded: boolean) => void;
  onWeek: (
    weekKey: string,
    measure?: DeliveryMeasure,
    company?: { projectId: number; companyId: number | null }
  ) => void;
  onResetWeek: () => void;
  onTask: (task: ControlTask) => void;
  onSource: (task: ControlTask) => void;
  onMetricSource: (metric: ControlMetric) => void;
}
export function ControlRoomDiagnostics({
  workspace,
  scope,
  language,
  catalog,
  catalogUnavailable,
  expanded,
  onExpanded,
  onWeek,
  onResetWeek,
  onTask,
  onSource,
  onMetricSource,
}: ControlRoomDiagnosticsProps) {
  const t = (key: DiagnosticsTextKey) => diagnosticsText(language, key);
  const number = (value: number) =>
    new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
      maximumFractionDigits: 2,
    }).format(value);
  const diagnostics = useMemo(
    () => buildControlDiagnostics(workspace, scope),
    [workspace, scope]
  );
  const rows = useMemo(
    () => diagnosticsMetrics(workspace, scope),
    [workspace, scope]
  );
  const options = useMemo(
    () =>
      scope.kind === "all" || scope.kind === "weekly_kpi"
        ? metricOptions(rows, catalog)
        : [],
    [rows, catalog, scope.kind]
  );
  const [metricKey, setMetricKey] = useState("");
  // Derive a valid selection on data/project changes; never retain another project's stale metric.
  const option = options.find(item => item.key === metricKey) ?? options[0];
  const points = useMemo(
    () => (option ? buildMetricPoints(workspace, scope, option) : []),
    [workspace, scope, option]
  );
  const comparison = option
    ? compareMetricPoints(points, option, scope.period)
    : null;
  const valueScale = Math.max(
    1,
    ...points.map(point => Math.abs(point.value ?? 0))
  );
  const hasNegativeValues = points.some(
    point => point.value !== null && point.value < 0
  );
  const deliveryScale = Math.max(
    1,
    ...diagnostics.weeks.flatMap(week =>
      DELIVERY_MEASURES.map(measure => week[measure])
    )
  );
  const periodLabel = (start: number, end: number) =>
    `${controlDate(start, language)} — ${controlDate(end, language)}`;
  const selectedRows = points
    .filter(point => scope.period === "all" || point.key === scope.period)
    .flatMap(point => point.rows);
  return (
    <section className="crd rc-panel" aria-labelledby="crd-title">
      <div className="crd-header">
        <div>
          <p className="crd-eyebrow">
            {controlDate(workspace.asOf, language)} · UTC
          </p>
          <h2 id="crd-title">{t("title")}</h2>
          <p>{t("subtitle")}</p>
        </div>
        <Button
          variant="outline"
          aria-expanded={expanded}
          aria-controls="crd-body"
          onClick={() => onExpanded(!expanded)}
        >
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          {t(expanded ? "collapse" : "expand")}
        </Button>
      </div>
      {expanded && (
        <div id="crd-body" className="crd-body">
          <div className="crd-selection" role="status">
            <span>
              {scope.period === "all"
                ? t("allWeeks")
                : `${t("selected")}: ${scope.period}`}
            </span>
            {scope.period !== "all" && (
              <Button variant="ghost" onClick={onResetWeek}>
                {t("reset")}
              </Button>
            )}
          </div>
          <div className="crd-charts">
            <section
              className="crd-chart-panel"
              aria-labelledby="crd-delivery-title"
            >
              <h3 id="crd-delivery-title">{t("weekly")}</h3>
              <p className="crd-hint">{t("weeklyHint")}</p>
              <div className="crd-legend">
                {DELIVERY_MEASURES.map(measure => (
                  <span key={measure}>
                    <i className={`crd-swatch crd-${measure}`} />
                    {t(measure)}
                  </span>
                ))}
              </div>
              <div className="crd-week-bars">
                {diagnostics.weeks.map(week => (
                  <div
                    key={week.key}
                    className={`crd-week-group ${scope.period === week.key ? "crd-selected" : ""}`}
                  >
                    <button
                      className="crd-week-label"
                      type="button"
                      aria-pressed={scope.period === week.key}
                      onClick={() => onWeek(week.key)}
                      title={periodLabel(week.startAt, week.endAt)}
                    >
                      <strong>{week.key}</strong>
                      <span>{periodLabel(week.startAt, week.endAt)}</span>
                    </button>
                    <div className="crd-measures">
                      {DELIVERY_MEASURES.map(measure => (
                        <button
                          type="button"
                          className="crd-measure"
                          key={measure}
                          disabled={week[measure] === 0}
                          aria-label={`${week.key} · ${t(measure)}: ${week[measure]}`}
                          title={`${periodLabel(week.startAt, week.endAt)} · ${t(measure)}: ${week[measure]} · ${t("expected")}: ${week.expected}`}
                          onClick={() => onWeek(week.key, measure)}
                        >
                          <span className="crd-measure-name">{t(measure)}</span>
                          <span className="crd-measure-track">
                            <i
                              className={`crd-bar crd-${measure}`}
                              style={{
                                width: `${(week[measure] / deliveryScale) * 100}%`,
                              }}
                            />
                          </span>
                          <strong>{week[measure]}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="crd-hint crd-scale">
                {t("scale")}: 0 — {deliveryScale} · {t("approved")} ⊆{" "}
                {t("delivered")}
              </p>
            </section>
            <section
              className="crd-chart-panel"
              aria-labelledby="crd-values-title"
            >
              <h3 id="crd-values-title">{t("values")}</h3>
              {!option ? (
                <p className="crd-empty">{t("noMetric")}</p>
              ) : (
                <>
                  <label className="crd-metric-select">
                    <span>{t("metric")}</span>
                    <select
                      value={option.key}
                      onChange={event => setMetricKey(event.target.value)}
                    >
                      {options.map(item => (
                        <option value={item.key} key={item.key}>
                          {language === "en"
                            ? item.nameEn || item.name
                            : item.name}{" "}
                          · {item.unit || t("missingUnit")} · #{item.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="crd-hint">
                    {t(option.aggregation)} · {option.unit || t("missingUnit")}
                  </p>
                  {hasNegativeValues && (
                    <p className="crd-hint" role="note">
                      {t("magnitude")}
                    </p>
                  )}
                  <div
                    className="crd-metric-chart"
                    aria-label={`${language === "en" ? option.nameEn || option.name : option.name} · ${option.unit}`}
                  >
                    <div className="crd-metric-axis">
                      <span>
                        {number(valueScale)} {option.unit}
                      </span>
                      <span>0 {option.unit}</span>
                    </div>
                    <div className="crd-metric-columns">
                      {points.map(point => (
                        <button
                          type="button"
                          key={point.key}
                          className={`crd-metric-point ${point.future ? "crd-point-future" : ""} ${scope.period === point.key ? "crd-selected" : ""}`}
                          aria-pressed={scope.period === point.key}
                          onClick={() => onWeek(point.key)}
                          title={`${point.key} · ${periodLabel(point.startAt, point.endAt)} · ${point.value === null ? t(point.future ? "future" : "noValue") : `${number(point.value)} ${option.unit}`} · ${point.contributors} ${t("samples")}${point.expected === null ? ` · ${t("coverageUnknown")}` : ` / ${point.expected}`} `}
                        >
                          <strong>
                            {point.value === null ? "—" : number(point.value)}
                          </strong>
                          <span className="crd-metric-track">
                            <i
                              className={`crd-metric-bar ${point.value !== null && point.value < 0 ? "crd-negative" : ""}`}
                              style={{
                                height:
                                  point.value === null
                                    ? "0%"
                                    : `${(Math.abs(point.value) / valueScale) * 100}%`,
                              }}
                            />
                            {point.value === null && (
                              <span className="crd-value-gap">
                                {t(point.future ? "future" : "noValue")}
                              </span>
                            )}
                          </span>
                          <span className="crd-point-week">{point.key}</span>
                          <span className="crd-point-sample">
                            {point.contributors}
                            {point.expected === null
                              ? " / ?"
                              : ` / ${point.expected}`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="crd-hint">
                    {t("samples")} / {t("expected")}.{" "}
                    {points.some(point => point.invalid > 0) &&
                      `${points.reduce((sum, point) => sum + point.invalid, 0)} ${t("invalid")}.`}
                  </p>
                  <div className="crd-comparison">
                    <h4>{t("comparison")}</h4>
                    {comparison ? (
                      <>
                        <strong>
                          {comparison.delta > 0 ? "+" : ""}
                          {number(comparison.delta)} {option.unit}
                        </strong>
                        <p>
                          {comparison.previous.key} (
                          {number(comparison.previousValue)}) →{" "}
                          {comparison.current.key} (
                          {number(comparison.currentValue)}) ·{" "}
                          {comparison.contributors} {t("samples")}
                        </p>
                        <p>
                          {comparison.percent === null
                            ? t("zeroBase")
                            : `${comparison.percent > 0 ? "+" : ""}${number(comparison.percent)}%`}
                        </p>
                        <p>{t("comparisonHint")}</p>
                      </>
                    ) : (
                      <p>{t("noComparison")}</p>
                    )}
                  </div>
                  <p className="crd-hint">{t("latestOnly")}</p>
                  {catalogUnavailable && (
                    <p className="crd-hint" role="status">
                      {t("catalogUnavailable")}
                    </p>
                  )}
                  <details className="crd-source-data">
                    <summary>
                      {t("sources")} · {selectedRows.length}
                    </summary>
                    {!selectedRows.length ? (
                      <p className="crd-empty">{t("noValue")}</p>
                    ) : (
                      <div className="rc-table-scroll">
                        <table className="rc-table">
                          <thead>
                            <tr>
                              <th>{t("company")}</th>
                              <th>{t("week")}</th>
                              <th>{t("value")}</th>
                              <th>{t("recorded")}</th>
                              <th>{t("source")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedRows.map(row => (
                              <tr
                                key={`${row.projectId}:${row.submissionId}:${row.metricId}`}
                              >
                                <th scope="row">
                                  {row.companyName}
                                  <small>{row.projectCode}</small>
                                </th>
                                <td>{row.weekKey}</td>
                                <td>
                                  {numericValue(row.value) === null
                                    ? row.value?.trim() || "—"
                                    : number(numericValue(row.value)!)}{" "}
                                  {row.unit || t("missingUnit")}
                                </td>
                                <td>
                                  {controlDate(row.recordedAt, language)}
                                  <small>
                                    {t(
                                      row.historicalSnapshot
                                        ? "snapshot"
                                        : "currentRecord"
                                    )}
                                  </small>
                                </td>
                                <td>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => onMetricSource(row)}
                                  >
                                    #{row.submissionId}
                                    <ArrowUpRight size={16} />
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </details>
                </>
              )}
            </section>
          </div>
          <section
            className="crd-matrix-panel"
            aria-labelledby="crd-matrix-title"
          >
            <h3 id="crd-matrix-title">{t("matrix")}</h3>
            <p className="crd-hint">{t("matrixHint")}</p>
            <div
              className="crd-matrix-scroll"
              tabIndex={0}
              aria-label={t("matrix")}
            >
              <table className="crd-matrix">
                <thead>
                  <tr>
                    <th>{t("company")}</th>
                    {diagnostics.weeks.map(week => (
                      <th key={week.key}>
                        <button
                          type="button"
                          className="crd-week-label"
                          onClick={() => onWeek(week.key)}
                          aria-pressed={scope.period === week.key}
                          title={periodLabel(week.startAt, week.endAt)}
                        >
                          {week.key}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {diagnostics.companies.map(company => (
                    <tr key={company.key}>
                      <th scope="row">
                        {company.name || t("projectWide")}
                        <span>{company.projectCode}</span>
                      </th>
                      {company.weeks.map(week => (
                        <td key={week.key}>
                          {!week.tasks.length ? (
                            <span title={t("noTasks")}>—</span>
                          ) : (
                            <button
                              type="button"
                              className={`crd-matrix-cell ${week.overdue ? "crd-cell-overdue" : week.actions ? "crd-cell-action" : week.future ? "crd-cell-future" : week.expected ? "crd-cell-delivered" : ""} ${scope.period === week.key ? "crd-selected" : ""}`}
                              title={`${company.name || t("projectWide")} · ${periodLabel(week.startAt, week.endAt)} · ${week.actions} ${t("actions")}`}
                              onClick={() =>
                                onWeek(week.key, undefined, {
                                  projectId: company.projectId,
                                  companyId: company.companyId,
                                })
                              }
                            >
                              {week.future && !week.expected ? (
                                <>
                                  <strong>{week.future}</strong>
                                  <span>{t("future")}</span>
                                </>
                              ) : !week.expected ? (
                                <>
                                  <strong>—</strong>
                                  <span>{t("unknown")}</span>
                                </>
                              ) : (
                                <>
                                  <strong>
                                    {week.delivered} / {week.expected}
                                  </strong>
                                  <span>
                                    {week.actions} {t("actions")}
                                  </span>
                                  {week.approved > 0 && (
                                    <span>
                                      {week.approved} {t("approved")}
                                    </span>
                                  )}
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!diagnostics.companies.length && (
              <p className="crd-empty">{t("noTasks")}</p>
            )}
          </section>
          <section className="crd-priorities" aria-labelledby="crd-queue-title">
            <h3 id="crd-queue-title">
              {t("queue")}{" "}
              <span className="rc-count">{diagnostics.priorities.length}</span>
            </h3>
            {!diagnostics.priorities.length ? (
              <p className="crd-empty">{t("noActions")}</p>
            ) : (
              <div className="crd-priority-grid">
                {diagnostics.priorities.slice(0, 3).map(task => (
                  <article
                    className={`crd-priority crd-priority-${task.status}`}
                    key={task.id}
                  >
                    <span className={`rc-status rc-status-${task.status}`}>
                      {controlStatusText(language, task.status)}
                    </span>
                    <h4>
                      {task.label === task.kind
                        ? controlKindText(language, task.kind)
                        : task.label}
                    </h4>
                    <p>
                      {task.projectCode} ·{" "}
                      {task.companyName || t("projectWide")} · {task.period}
                    </p>
                    <dl>
                      <div>
                        <dt>{t("owner")}</dt>
                        <dd>{task.ownerName || t("noOwner")}</dd>
                      </div>
                      <div>
                        <dt>{t("deadline")}</dt>
                        <dd>
                          {task.dueAt === null
                            ? t("noDeadline")
                            : controlDate(task.dueAt, language)}
                        </dd>
                      </div>
                    </dl>
                    <p className="crd-next-step">
                      {controlText(language, controlNextStep(task))}
                    </p>
                    <div className="crd-priority-actions">
                      <Button variant="outline" onClick={() => onTask(task)}>
                        {t("details")}
                      </Button>
                      <Button onClick={() => onSource(task)}>
                        {t("source")}
                        <ArrowUpRight size={16} />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <p className="crd-hint crd-source-limits">
            {t("sourceLimits")} · {workspace.totalProjectsInPage} ·{" "}
            {workspace.sourceLimit}
          </p>
        </div>
      )}
    </section>
  );
}

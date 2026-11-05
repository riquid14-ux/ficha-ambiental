import React from "react";
import type { ForecastResult, ForecastWorkspace } from "@shared/kpi-forecast";
import { kpiForecastText } from "@/lib/kpi-forecast-text";
import { exactNumber } from "./data";
import { Table2, CalendarDays, Database, ArrowUpRight } from "lucide-react";

const utcDate = (value: number) => new Date(value).toISOString().slice(0, 10);
export function ForecastEvidence({
  result,
  workspace,
  language,
  view = "all",
}: {
  result: ForecastResult;
  workspace: ForecastWorkspace;
  language: "pt" | "en";
  view?: "all" | "summary" | "detail";
}) {
  const pt = language === "pt";
  const text = kpiForecastText[language];
  const format = (n: number | null | undefined) =>
    pt
      ? exactNumber(n)
      : n == null
        ? "—"
        : new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(
            n
          );
  const next = result.forecast[0];
  const observed = result.history.filter(point => point.value !== null);
  const incomplete = result.history.filter(
    point => point.value === null && point.observedValue != null
  );
  const gaps = result.history.filter(
    point => point.value === null && point.observedValue == null
  );
  const eventsFor = (ids: number[]) =>
    ids
      .map(
        id => workspace.events.find(event => event.id === id)?.name || `#${id}`
      )
      .join(" · ") || "—";
  return (
    <>
      {view !== "detail" && (
        <section
          className="kpf-decision-grid"
          aria-label={
            pt
              ? "Leitura operacional da previsão"
              : "Forecast decision evidence"
          }
        >
          <article className="kpf-card kpf-decision-main">
            <div className="kpf-decision-label">
              <ArrowUpRight size={19} aria-hidden />
              <span>
                {pt ? "Próxima semana prevista" : "Next forecast week"}
              </span>
            </div>
            <strong>
              {next ? format(next.expected) : "—"}{" "}
              <small>{result.metric.unit}</small>
            </strong>
            <p>
              {next
                ? `${utcDate(next.date)} · ${next.scenario ? text.manual : text.methods[result.method]}`
                : text.noForecast}
            </p>
            <div className="kpf-range">
              <span>{pt ? "Intervalo indicativo" : "Indicative range"}</span>
              <b>
                {next
                  ? `${format(next.lower)} – ${format(next.upper)} ${result.metric.unit}`
                  : "—"}
              </b>
            </div>
            <p className="kpf-muted">
              {pt
                ? "Não é um intervalo de confiança: a cobertura probabilística não está calibrada. A estimativa não constitui um compromisso de consumo nem certeza de incidente."
                : "Not a confidence interval: probability coverage is uncalibrated. The estimate is not a consumption commitment or certainty of an incident."}
            </p>
            {next && (
              <p className="kpf-muted">
                {pt ? "Datas-chave nesta semana" : "Events this week"}:{" "}
                {eventsFor(next.eventIds)}
              </p>
            )}
          </article>
          <article className="kpf-card kpf-history-quality">
            <div className="kpf-decision-label">
              <Database size={19} aria-hidden />
              <h2>
                {pt
                  ? "Que histórico suporta esta leitura?"
                  : "What history supports this view?"}
              </h2>
            </div>
            <div className="kpf-quality-grid">
              <div>
                <strong>{observed.length}</strong>
                <span>{pt ? "Semanas completas" : "Complete weeks"}</span>
              </div>
              <div>
                <strong>{incomplete.length}</strong>
                <span>{pt ? "Semanas parciais" : "Partial weeks"}</span>
              </div>
              <div>
                <strong>{gaps.length}</strong>
                <span>{pt ? "Semanas sem valor" : "Weeks without values"}</span>
              </div>
              <div>
                <strong>{result.skipped}</strong>
                <span>{pt ? "Valores excluídos" : "Skipped values"}</span>
              </div>
            </div>
            <p className="kpf-muted">
              {result.history.length
                ? `${utcDate(result.history[0].date)} — ${utcDate(result.history.at(-1)!.date)} · ${result.history.length} ${pt ? "semanas no histórico" : "weeks in history"}`
                : text.noData}
            </p>
            <p className="kpf-muted">
              {pt
                ? "Só semanas completas válidas ajustam o modelo. A cobertura mede contributos esperados, não aprovação, cumprimento ou certificação."
                : "Only valid complete weeks fit the model. Coverage measures expected contributions, not approval, compliance or certification."}
            </p>
            <p className="kpf-muted">
              {pt ? "Consulta calculada em" : "Query calculated at"}:{" "}
              {new Date(workspace.asOf).toLocaleString(pt ? "pt-PT" : "en-GB")}
            </p>
          </article>
        </section>
      )}
      {view !== "summary" && (
        <>
          <details className="kpf-card kpf-evidence-table">
            <summary>
              <Table2 size={18} aria-hidden />
              {pt
                ? "Consultar histórico autorizado e cobertura semanal"
                : "Inspect authorised history and weekly coverage"}
            </summary>
            <p className="kpf-muted">
              {pt
                ? "O valor observado mantém contributos incompletos visíveis; o valor elegível para ajuste fica ausente nessas semanas; ter valor elegível não garante amostras suficientes para um modelo. «—» é ausência de informação; 0 é um zero declarado."
                : "Observed values retain incomplete contributions; the eligible fitting value is absent for those weeks; eligibility does not guarantee sufficient samples for a model. — means missing information; 0 is a reported zero."}
            </p>
            <div
              className="kpf-table-scroll"
              role="region"
              tabIndex={0}
              aria-label={text.history}
            >
              <table>
                <caption>
                  {result.metric.name} · {result.metric.unit} ·{" "}
                  {pt ? "Datas em segunda-feira UTC" : "Dates are UTC Mondays"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{text.start}</th>
                    <th scope="col">
                      {pt ? "Valor observado" : "Observed value"} (
                      {result.metric.unit})
                    </th>
                    <th scope="col">
                      {pt ? "Valor elegível" : "Eligible value"} (
                      {result.metric.unit})
                    </th>
                    <th scope="col">{text.coverage}</th>
                    <th scope="col">{text.contributions}</th>
                    <th scope="col">{pt ? "Esperados" : "Expected"}</th>
                    <th scope="col">{pt ? "Excluídos" : "Skipped"}</th>
                    <th scope="col">{text.events}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.history.map(point => (
                    <tr key={point.date}>
                      <th scope="row">{utcDate(point.date)}</th>
                      <td>{format(point.observedValue ?? point.value)}</td>
                      <td>{format(point.value)}</td>
                      <td>
                        {point.coverage == null
                          ? pt
                            ? "Desconhecida"
                            : "Unknown"
                          : `${format(point.coverage * 100)}%`}
                      </td>
                      <td>{point.contributions}</td>
                      <td>{point.expectedContributors ?? "—"}</td>
                      <td>{point.skipped}</td>
                      <td>{eventsFor(point.eventIds)}</td>
                    </tr>
                  ))}
                  {!result.history.length && (
                    <tr>
                      <td colSpan={8}>{text.noData}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>
          <details className="kpf-card kpf-evidence-table">
            <summary>
              <CalendarDays size={18} aria-hidden />
              {pt
                ? "Abrir estimativas, limites e pressupostos por semana"
                : "Open weekly estimates, limits and assumptions"}
            </summary>
            <p className="kpf-muted">
              {pt
                ? "Saída atual do modelo, sem recálculo na interface. Multiplicadores são associações ou ajustamentos do cenário; não demonstram causalidade."
                : "Current model output, with no UI recalculation. Multipliers are associations or scenario adjustments, not causal effects."}
            </p>
            <div
              className="kpf-table-scroll"
              role="region"
              tabIndex={0}
              aria-label={text.forecast}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">{text.start}</th>
                    <th scope="col">
                      {text.forecast} ({result.metric.unit})
                    </th>
                    <th scope="col">
                      {pt ? "Limite inferior" : "Lower limit"}
                    </th>
                    <th scope="col">
                      {pt ? "Limite superior" : "Upper limit"}
                    </th>
                    <th scope="col">{text.multiplier}</th>
                    <th scope="col">{pt ? "Origem" : "Source"}</th>
                    <th scope="col">{text.events}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.forecast.map(point => (
                    <tr key={point.date}>
                      <th scope="row">{utcDate(point.date)}</th>
                      <td>{format(point.expected)}</td>
                      <td>{format(point.lower)}</td>
                      <td>{format(point.upper)}</td>
                      <td>{format(point.multiplier)}×</td>
                      <td>
                        {point.scenario
                          ? text.manual
                          : text.methods[result.method]}
                      </td>
                      <td>{eventsFor(point.eventIds)}</td>
                    </tr>
                  ))}
                  {!result.forecast.length && (
                    <tr>
                      <td colSpan={7}>{text.noForecast}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>
          <section className="kpf-card kpf-backtest">
            <div className="kpf-section-title">
              <h2>
                {pt
                  ? "Validação histórica · o que o erro mede"
                  : "Historical validation · what the error measures"}
              </h2>
              <span>
                {result.backtest
                  ? `${result.backtest.samples} ${text.holdouts}`
                  : text.insufficient}
              </span>
            </div>
            {result.backtest ? (
              <div className="kpf-backtest-grid">
                <div>
                  <span>{text.accuracy}</span>
                  <strong>
                    {format(result.backtest.mae)}{" "}
                    <small>{result.metric.unit}</small>
                  </strong>
                </div>
                <div>
                  <span>{text.baselineMae}</span>
                  <strong>
                    {format(result.backtest.baselineMae)}{" "}
                    <small>{result.metric.unit}</small>
                  </strong>
                </div>
                <div>
                  <span>{text.trendMae}</span>
                  <strong>
                    {format(result.backtest.trendMae)}{" "}
                    <small>{result.metric.unit}</small>
                  </strong>
                </div>
              </div>
            ) : (
              <p className="kpf-muted">{text.noAccuracy}</p>
            )}
            <p className="kpf-muted">
              {pt
                ? "MAE é erro absoluto médio, na unidade da métrica — não uma percentagem de precisão. Avalia a base em previsões de uma semana sobre histórico reservado; não valida ajustamentos de eventos, cenários, probabilidades nem todo o horizonte futuro."
                : "MAE is mean absolute error in the metric unit, not an accuracy percentage. It evaluates the baseline on one-week historical holdouts; it does not validate event adjustments, scenarios, probabilities or the full forecast horizon."}
            </p>
          </section>
        </>
      )}
    </>
  );
}

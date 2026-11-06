import type {
  DashboardProjectSnapshot,
  DashboardSource,
  DashboardKpiData,
} from "@shared/dashboard-intelligence";
import type { DashboardCertificationSummary } from "@shared/dashboard-certification-summary";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  IntelligencePanel as Panel,
  IntelligenceLine,
  IntelligenceBars,
} from "./IntelligenceCharts";
import { Source, Badge, Table, type Open } from "./IntelligenceCommon";
import { readable, phaseSummary } from "./dashboard-intelligence-model";
import { operationSeries } from "./dashboard-performance-model";
import { operationMetricLabel } from "./operation-metric-labels";
import {
  decisionText,
  decisionDate,
  decisionNumber,
  decisionMonth,
} from "./decision-overview-text";

type ProjectWithCertification = DashboardProjectSnapshot & {
  certifications?: DashboardSource<DashboardCertificationSummary>;
};
type Metric = DashboardKpiData["metrics"][number];
export function certificationSource(project: DashboardProjectSnapshot) {
  return (project as ProjectWithCertification).certifications;
}
const observed = (value: number | null) =>
  value !== null && Number.isFinite(value);
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** Pick actual, semantically named metrics. Never manufacture an incident/worker metric from an arbitrary category. */
export function overviewMetrics(project: DashboardProjectSnapshot): Metric[] {
  if (project.code === "SIN01") return [];
  const metrics = readable(project.kpi)?.metrics ?? [];
  const patterns = [
    (item: Metric) =>
      /agua|water/.test(normalize(`${item.name} ${item.nameEn}`)) &&
      /^(m[³3]|l|litros?|litres?|liters?|m[³3]\/(semana|week))$/i.test(
        item.unit.trim()
      ) &&
      !/qualidade|quality|ph|ratio|intensidade|intensity/.test(
        normalize(item.name)
      ),
    (item: Metric) =>
      /eletricidade|electricity|consumo.*energia|energy.*consumption/.test(
        normalize(`${item.name} ${item.nameEn}`)
      ) &&
      /^(kwh|mwh|wh)(\/(semana|week))?$/i.test(item.unit.trim()) &&
      !/veicul|vehicle|ratio|intensidade|intensity/.test(
        normalize(`${item.name} ${item.nameEn}`)
      ),
    (item: Metric) =>
      /trabalhador|worker|workforce/.test(
        normalize(`${item.name} ${item.nameEn}`)
      ),
    (item: Metric) =>
      /incident|acident|accident/.test(
        normalize(`${item.name} ${item.nameEn}`)
      ),
  ];
  const chosen = new Set<number>();
  return patterns.flatMap(pattern => {
    const metric = metrics.find(
      item =>
        !chosen.has(item.id) &&
        pattern(item) &&
        item.series.some(point => observed(point.value))
    );
    if (!metric) return [];
    chosen.add(metric.id);
    return [metric];
  });
}
/** Keep gaps and zero observations. No sums of ratios, headcount or sequential weeks. */
export function recentMetricPoints(metric: Metric) {
  const ordered = metric.series.slice().sort((a, b) => a.week - b.week);
  if (!ordered.length) return [];
  const last = ordered[ordered.length - 1].week;
  const first = Math.max(ordered[0].week, last - 5);
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const week = first + index;
    const point = ordered.find(item => item.week === week);
    return {
      week,
      value:
        point?.value != null && Number.isFinite(point.value)
          ? point.value
          : null,
      contributors: point?.contributors ?? 0,
    };
  });
}
export function MiniTrend({
  metric,
  year,
  compact = false,
}: {
  metric: Metric;
  year: number;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  const name = language === "en" ? metric.nameEn || metric.name : metric.name;
  const rows = recentMetricPoints(metric);
  const latest = rows
    .slice()
    .reverse()
    .find(point => observed(point.value));
  return (
    <div className={`do-trend ${compact ? "do-trend-compact" : ""}`}>
      <p className="do-trend-title">{name}</p>
      <p className="do-value">
        {decisionNumber(latest?.value, language)} <small>{metric.unit}</small>
      </p>
      <p className="do-meta">
        {tx("lastObserved")} ·{" "}
        {latest ? `${year} · ${tx("week")} ${latest.week}` : "—"}
      </p>
      {rows.some(point => observed(point.value)) && (
        <div className="do-mini-chart">
          <IntelligenceLine
            label={name}
            unit={metric.unit}
            rows={rows.map(point => ({
              ...point,
              week: `${tx("week")} ${point.week}`,
            }))}
          />
        </div>
      )}
      {!compact && (
        <details className="do-details">
          <summary>{tx("sourceDetails")}</summary>
          <p>{tx("noSum")}</p>
          <p>{`${year} · ${tx("week")} ${rows[0]?.week}–${rows[rows.length - 1]?.week}`}</p>
          <ul>
            {rows.map(point => (
              <li key={point.week}>
                {tx("week")} {point.week}:{" "}
                {decisionNumber(point.value, language)} {metric.unit} ·{" "}
                {point.contributors} {tx("contributions")}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
export function RecentTrends({
  project,
  year,
  open,
}: {
  project: DashboardProjectSnapshot;
  year: number;
  open: Open;
}) {
  const { language } = useLanguage();
  const metrics = overviewMetrics(project);
  if (project.kpi.state === "disabled" || project.code === "SIN01") return null;
  return (
    <Panel
      title={decisionText(language, "trends")}
      note={decisionText(language, "trendNote")}
      action={
        <button
          className="di-inline-link"
          disabled={project.kpi.state === "restricted"}
          onClick={() => open(project.id, "/kpi")}
        >
          {decisionText(language, "drill")} ↗
        </button>
      }
    >
      {metrics.length ? (
        <div className="do-trend-grid">
          {metrics.map(metric => (
            <MiniTrend key={metric.id} metric={metric} year={year} />
          ))}
        </div>
      ) : (
        <p className="do-inline-empty">
          {readable(project.kpi) ? (
            decisionText(language, "noTrend")
          ) : (
            <Source source={project.kpi} />
          )}
        </p>
      )}
    </Panel>
  );
}
export function PhaseSnapshot({
  project,
  open,
}: {
  project: DashboardProjectSnapshot;
  open: Open;
}) {
  const { t, language } = useLanguage();
  const data = readable(project.phases);
  const total = phaseSummary(project);
  const current = data?.rows.find(row => row.key === data.current);
  if (project.phases.state === "disabled") return null;
  const label = current
    ? language === "en"
      ? current.nameEn || current.name
      : current.name
    : decisionText(language, "phaseUnknown");
  const blocks =
    data?.pending.filter(item => item.status === "bloqueado") ?? [];
  const items =
    data?.pending
      .slice()
      .sort(
        (a, b) =>
          Number(b.status === "bloqueado") - Number(a.status === "bloqueado") ||
          (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
      )
      .slice(0, 3) ?? [];
  return (
    <Panel
      title={decisionText(language, "phaseDocumentary")}
      action={
        <button
          className="di-inline-link"
          disabled={project.phases.state === "restricted"}
          onClick={() =>
            open(project.id, project.code === "SIN01" ? "/fases" : "/timeline")
          }
        >
          {decisionText(language, "drill")} ↗
        </button>
      }
    >
      {data && total ? (
        <>
          <div className="do-phase-heading">
            <div>
              <p className="do-meta">
                {decisionText(language, "firstPendingPhase")}
              </p>
              <h3>{label}</h3>
            </div>
            <div>
              <p className="do-value">
                {total.completed}
                <small> / {total.total}</small>
              </p>
              <p className="do-meta">
                {decisionText(language, "globalProgress")}
              </p>
            </div>
          </div>
          <p className="do-meta">
            {total.completed} / {total.total}{" "}
            {decisionText(language, "complete")} · {blocks.length}{" "}
            {decisionText(language, "blockers")}
          </p>
          {total.total > 0 && (
            <div
              className="do-meter"
              role="meter"
              aria-label={decisionText(language, "globalProgress")}
              aria-valuemin={0}
              aria-valuemax={total.total}
              aria-valuenow={total.completed}
            >
              <span
                style={{
                  width: `${Math.min(100, (total.completed / total.total) * 100)}%`,
                }}
              />
            </div>
          )}
          <ul className="do-measures">
            {items.map(item => (
              <li key={item.id}>
                <strong>
                  {item.number} · {item.label}
                </strong>
                <Badge status={item.status} />
                {item.update && <p className="do-clamp">{item.update}</p>}
                <p className="do-meta">
                  {item.owner || decisionText(language, "noOwner")} ·{" "}
                  {decisionText(language, "updated")}:{" "}
                  {decisionDate(item.updatedAt, language)}
                </p>
              </li>
            ))}
          </ul>
          {!items.length && (
            <p className="do-meta">{decisionText(language, "phaseEmpty")}</p>
          )}
          <details className="do-details">
            <summary>{decisionText(language, "sourceDetails")}</summary>
            <Source source={project.phases} />
            <p>{decisionText(language, "phaseCaveat")}</p>
            <ul>
              {items.map(item => (
                <li key={item.id}>
                  {item.number} · {item.label}
                  {item.update && <p>{item.update}</p>}
                </li>
              ))}
            </ul>
            {data.next && (
              <p>
                {t("Próxima fase")}:{" "}
                {data.rows.find(row => row.key === data.next)?.[
                  language === "en" ? "nameEn" : "name"
                ] || data.next}
              </p>
            )}
          </details>
        </>
      ) : (
        <Source source={project.phases} />
      )}
    </Panel>
  );
}
export function ReportingSummary({
  project,
  year,
  month,
  open,
}: {
  project: DashboardProjectSnapshot;
  year: number;
  month: number;
  open: Open;
}) {
  const { language } = useLanguage();
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  const data = readable(project.reporting);
  const weekly = readable(project.weekly);
  const monthly =
    readable(project.monthly)?.reports.filter(
      report => report.month === month
    ) ?? [];
  const hasMonthly = project.monthly.state !== "disabled";
  if (
    project.code === "SIN01" &&
    !weekly &&
    !hasMonthly &&
    (!data || (data.expected === 0 && data.tasks.length === 0))
  )
    return null;
  if (
    project.reporting.state === "disabled" &&
    project.weekly.state === "disabled" &&
    !hasMonthly
  )
    return null;
  const bars =
    data && (data.expected > 0 || data.tasks.length > 0)
      ? [
          { name: tx("expected"), value: data.expected },
          { name: tx("delivered"), value: data.delivered },
          { name: tx("approved"), value: data.approved },
          { name: tx("pendingReview"), value: data.pendingReview },
          { name: tx("late"), value: data.late },
        ]
      : [];
  return (
    <Panel
      title={tx("reporting")}
      note={`${tx("monthlyPeriod")}: ${decisionMonth(year, month, language)}`}
    >
      {data && bars.length ? (
        <>
          <div className="do-bar-chart">
            <IntelligenceBars label={tx("records")} rows={bars} />
          </div>
          <p className="do-meta">{tx("reportingNote")}</p>
        </>
      ) : (
        project.reporting.state !== "disabled" && (
          <p className="do-meta">
            <Source source={project.reporting} />
          </p>
        )
      )}
      {weekly && (
        <div className="do-weekly-approval">
          <button
            className="di-inline-link"
            onClick={() => open(project.id, "/ficha")}
          >
            {tx("weekly")} · {year} ↗
          </button>
          <div className="do-bar-chart">
            <IntelligenceBars
              label={tx("records")}
              rows={[
                { name: tx("approved"), value: weekly.approved },
                { name: tx("pendingReview"), value: weekly.review },
                { name: tx("rejected"), value: weekly.rejected },
                { name: tx("draft"), value: weekly.draft },
              ]}
            />
          </div>
          <p className="do-meta">
            {weekly.total} {tx("records")} · {tx("week")}{" "}
            {weekly.series.length
              ? `${Math.min(...weekly.series.map(row => row.week))}–${Math.max(...weekly.series.map(row => row.week))}`
              : "—"}
          </p>
        </div>
      )}
      {hasMonthly && (
        <div className="do-monthly-evaluation">
          <button
            className="di-inline-link"
            disabled={project.monthly.state === "restricted"}
            onClick={() =>
              open(project.id, `/relatorio-mensal?year=${year}&month=${month}`)
            }
          >
            {tx("monthly")} · {decisionMonth(year, month, language)} ↗
          </button>
          {monthly.length ? (
            monthly.map(report => (
              <div key={report.id}>
                <p>
                  <strong>
                    {report.evaluated} / {report.total}
                  </strong>{" "}
                  {tx("assessed")} · <Badge status={report.status} />
                </p>
                {report.total > 0 && (
                  <div
                    className="do-meter"
                    role="meter"
                    aria-label={tx("assessed")}
                    aria-valuemin={0}
                    aria-valuemax={report.total}
                    aria-valuenow={report.evaluated}
                  >
                    <span
                      style={{
                        width: `${Math.min(100, (report.evaluated / report.total) * 100)}%`,
                      }}
                    />
                  </div>
                )}
                <p className="do-meta">
                  {tx("updated")}: {decisionDate(report.updatedAt, language)}
                </p>
              </div>
            ))
          ) : (
            <p className="do-meta">
              {readable(project.monthly) ? (
                tx("noReport")
              ) : (
                <Source source={project.monthly} />
              )}
            </p>
          )}
        </div>
      )}
      <details className="do-details">
        <summary>{tx("sourceDetails")}</summary>
        <p>{tx("reportingNote")}</p>
        {project.reporting.state !== "disabled" && (
          <Source source={project.reporting} />
        )}
        {project.weekly.state !== "disabled" && (
          <p>
            <Source source={project.weekly} /> · {year}
          </p>
        )}
      </details>
    </Panel>
  );
}
export function InspectionSummary({
  project,
  year,
  month,
  open,
}: {
  project: DashboardProjectSnapshot;
  year: number;
  month: number;
  open: Open;
}) {
  const { language } = useLanguage();
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  const monthly = readable(project.monthly);
  const site = readable(project.siteReports);
  const leed = readable(project.leed);
  if (
    [project.monthly, project.siteReports, project.leed].every(
      source => source.state === "disabled"
    )
  )
    return null;
  return (
    <Panel title={tx("ncTitle")}>
      {project.monthly.state !== "disabled" && (
        <div className="do-inspection">
          <button
            className="di-inline-link"
            disabled={project.monthly.state === "restricted"}
            onClick={() =>
              open(project.id, `/relatorio-mensal?year=${year}&month=${month}`)
            }
          >
            {tx("monthly")} · {decisionMonth(year, month, language)} ↗
          </button>
          {monthly ? (
            monthly.reports
              .filter(report => report.month === month)
              .map(report => (
                <p key={report.id}>
                  <strong>{report.nc}</strong> {tx("nc")} · {report.evaluated}/
                  {report.total} {tx("assessed")}
                  <span className="do-meta">
                    {tx("updated")}: {decisionDate(report.updatedAt, language)}
                  </span>
                </p>
              ))
          ) : (
            <Source source={project.monthly} />
          )}
          {monthly &&
            !monthly.reports.some(report => report.month === month) && (
              <p className="do-meta">{tx("noReport")}</p>
            )}
        </div>
      )}
      {project.siteReports.state !== "disabled" && (
        <div className="do-inspection">
          <button
            className="di-inline-link"
            disabled={project.siteReports.state === "restricted"}
            onClick={() => open(project.id, "/leed?tab=reports")}
          >
            {tx("siteReports")} ↗
          </button>
          {site ? (
            <>
              <p>
                {site.finalized}/{site.total} {tx("finalized")}
              </p>
              {site.reports
                .slice()
                .sort((a, b) => b.end - a.end)
                .slice(0, 3)
                .map(report => (
                  <p key={report.id}>
                    <strong>
                      {report.kind.toUpperCase()} · {report.companyName}
                    </strong>
                    <span className="do-meta">
                      {decisionDate(report.start, language)} –{" "}
                      {decisionDate(report.end, language)}
                    </span>
                    {report.nc} {tx("nc")} · {report.assessed}/{report.items}{" "}
                    {tx("assessed")} · <Badge status={report.status} />
                  </p>
                ))}
            </>
          ) : (
            <Source source={project.siteReports} />
          )}
        </div>
      )}
      {project.leed.state !== "disabled" && (
        <div className="do-inspection">
          <button
            className="di-inline-link"
            disabled={project.leed.state === "restricted"}
            onClick={() => open(project.id, "/leed")}
          >
            LEED ↗
          </button>
          {leed ? (
            <>
              <p className="do-value">
                {leed.confirmedPoints}
                <small> / {leed.plannedPoints}</small>
              </p>
              <p className="do-meta">
                {tx("confirmedPlanned")} · {leed.version} · {tx("target")}:{" "}
                {leed.targetLevel || "—"}
              </p>
            </>
          ) : (
            <Source source={project.leed} />
          )}
        </div>
      )}
      <details className="do-details">
        <summary>{tx("sourceDetails")}</summary>
        <p>{tx("ncNote")}</p>
        <p>{tx("scopeNote")}</p>
      </details>
    </Panel>
  );
}
export function CertificationPanel({
  project,
  year,
  open,
}: {
  project: DashboardProjectSnapshot;
  year: number;
  open: Open;
}) {
  const { language } = useLanguage();
  if (project.code !== "SIN01") return null;
  const source = certificationSource(project);
  if (source?.state === "disabled") return null;
  const data = source ? readable(source) : null;
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  return (
    <Panel
      title={tx("eed")}
      note={`${tx("annual")} ${data?.year ?? year}`}
      action={
        <button
          className="di-inline-link"
          disabled={certificationSource(project)?.state === "restricted"}
          onClick={() => open(project.id, "/certificacoes")}
        >
          {tx("cert")} ↗
        </button>
      }
    >
      <p className="do-guide-note">{tx("guide")}</p>
      <div className="do-efficiency-grid">
        {(["pue", "wue"] as const).map(key => {
          const reading = data?.[key];
          const guideClass =
            reading?.value != null &&
            reading.guideClass &&
            /^[A-G]$/.test(reading.guideClass)
              ? reading.guideClass
              : null;
          return (
            <div className="do-efficiency" key={key}>
              <p className="di-metric-label">{key.toUpperCase()}</p>
              <p className="do-value di-metric-value">
                {decisionNumber(reading?.value, language)}
                <small>{key === "wue" ? "L/kWh" : ""}</small>
              </p>
              <p className="do-meta">
                {reading?.coverageMonths ?? "—"}/12 {tx("coverage")}
              </p>
              {guideClass ? (
                <>
                  <div
                    className="do-eed-strip"
                    role="img"
                    aria-label={`${key.toUpperCase()} · ${tx("class")} ${guideClass} · ${tx("guide")}`}
                  >
                    {"ABCDEFG".split("").map(letter => (
                      <span
                        key={letter}
                        data-class={letter}
                        data-selected={guideClass === letter}
                      >
                        {letter}
                        {guideClass === letter && <b aria-hidden="true">▼</b>}
                      </span>
                    ))}
                  </div>
                  <p className="do-meta">
                    {tx("class")}: <strong>{guideClass}</strong>
                  </p>
                </>
              ) : (
                <p className="do-unclassified">{tx("noClass")}</p>
              )}
            </div>
          );
        })}
      </div>
      {data && (
        <>
          <div className="do-cert-facts">
            <p>
              {tx("renewable")}:{" "}
              <strong>
                {decisionNumber(
                  data.renewableFraction == null
                    ? null
                    : data.renewableFraction * 100,
                  language,
                  1
                )}
                %
              </strong>
            </p>
            <p>
              {tx("heat")}:{" "}
              <strong>
                {decisionNumber(
                  data.reusedHeatFraction == null
                    ? null
                    : data.reusedHeatFraction * 100,
                  language,
                  1
                )}
                %
              </strong>
            </p>
            <p>
              {tx("checks")}:{" "}
              <strong>
                {data.checks.validated}/{data.checks.total}
              </strong>{" "}
              · {data.checks.pending} {tx("pendingReview")}
            </p>
            <p>
              {data.evidenceCount} {tx("evidence")} · {tx("updated")}:{" "}
              {decisionDate(data.updatedAt, language)}
            </p>
          </div>
          <button
            className="di-inline-link"
            disabled={certificationSource(project)?.state === "restricted"}
            onClick={() => open(project.id, "/certificacoes")}
          >
            {tx("leedPoints")}: {decisionNumber(data.leed.points, language, 0)}{" "}
            · {tx("target")}: {data.leed.target} {tx("points")}{" "}
            {data.leed.complete && data.leed.level
              ? `· ${tx("level")}: ${data.leed.level}`
              : ""}{" "}
            ↗
          </button>
        </>
      )}
      <details className="do-details">
        <summary>{tx("sourceDetails")}</summary>
        <p>{tx("certNote")}</p>
        {source && <Source source={source} />}
        {data && (
          <>
            <p>
              {tx("revision")}: {data.revision} · {data.year}
            </p>
            {(["pue", "wue"] as const).map(key => (
              <p key={key}>
                {key.toUpperCase()} · {tx("threshold")}:{" "}
                {decisionNumber(data[key].nextThreshold, language)} ·{" "}
                {tx("gap")}: {decisionNumber(data[key].gap, language)}
              </p>
            ))}
            <p>
              LEED · {tx("source")}: {data.leed.source} · {tx("gap")}:{" "}
              {decisionNumber(data.leed.gap, language, 0)}
            </p>
            <p>
              CELE · {decisionNumber(data.cele.thermalKw, language)} kW ·{" "}
              {decisionNumber(data.cele.emissionsTonnes, language)} t CO₂
            </p>
            <p>
              {tx("unknownUnits")}: {data.cele.unknownUnits} ·{" "}
              {decisionNumber(data.cele.unquantifiedLitres, language)} L
            </p>
          </>
        )}
      </details>
    </Panel>
  );
}
export function OperationTrends({
  project,
  open,
}: {
  project: DashboardProjectSnapshot;
  open: Open;
}) {
  const { language } = useLanguage();
  if (project.code !== "SIN01" || project.operation.state === "disabled")
    return null;
  const data = readable(project.operation);
  const series = data
    ? operationSeries(data)
        .filter(series =>
          ["pue", "wue_reportado", "site_energy_kwh_daily"].includes(
            series.code.toLowerCase()
          )
        )
        .slice(0, 3)
    : [];
  return (
    <Panel
      title={decisionText(language, "telemetry")}
      note={decisionText(language, "telemetryNote")}
      action={
        <button
          className="di-inline-link"
          disabled={project.operation.state === "restricted"}
          onClick={() => open(project.id, "/operacao")}
        >
          {decisionText(language, "drill")} ↗
        </button>
      }
    >
      <div className="do-operation-grid">
        {series.map(series => {
          const sorted = series.points.slice().sort((a, b) => a.date - b.date);
          const lastDate = sorted[sorted.length - 1]?.date;
          const points = sorted
            .filter(point => point.date >= lastDate - 42 * 86400000)
            .slice(-42);
          const last = points
            .slice()
            .reverse()
            .find(point => observed(point.value));
          return (
            <div
              className="do-trend"
              key={`${series.code}:${series.unit}:${series.granularity}`}
            >
              <p className="di-metric-label">
                {operationMetricLabel(series.code, language)}
              </p>
              <p className="do-value di-metric-value">
                {decisionNumber(last?.value, language)}{" "}
                <small>{series.unit}</small>
              </p>
              <p className="do-meta">
                {decisionText(language, "lastReading")}:{" "}
                {decisionDate(last?.date, language)}
              </p>
              {points.some(point => point.isDemo) && (
                <p className="di-demo">{decisionText(language, "demo")}</p>
              )}
              {points.some(point => observed(point.value)) && (
                <div className="do-mini-chart">
                  <IntelligenceLine
                    rows={points.map(point => ({
                      ...point,
                      date: decisionDate(point.date, language),
                    }))}
                    xKey="date"
                    label={operationMetricLabel(series.code, language)}
                    unit={series.unit}
                  />
                </div>
              )}
              <p className="do-meta">
                {decisionDate(points[0]?.date, language)} –{" "}
                {decisionDate(points[points.length - 1]?.date, language)} ·{" "}
                {series.granularity}
              </p>
            </div>
          );
        })}
      </div>
      {!series.length && (
        <p className="do-inline-empty">
          {data ? (
            decisionText(language, "noTelemetry")
          ) : (
            <Source source={project.operation} />
          )}
        </p>
      )}
      <details className="do-details">
        <summary>{decisionText(language, "sourceDetails")}</summary>
        <Source source={project.operation} />
        <p>{decisionText(language, "telemetryNote")}</p>
        {data?.hasDemo && (
          <p className="di-demo">{decisionText(language, "demo")}</p>
        )}
      </details>
    </Panel>
  );
}
const MODULES = [
  { key: "phases", label: "phases", path: "/timeline" },
  { key: "reporting", label: "reporting", path: "/dashboard" },
  { key: "weekly", label: "weekly", path: "/ficha" },
  { key: "monthly", label: "monthly", path: "/relatorio-mensal" },
  { key: "kpi", label: "kpi", path: "/kpi" },
  { key: "waste", label: "waste", path: "/residuos" },
  { key: "leed", label: "leedPoints", path: "/leed" },
  { key: "siteReports", label: "siteReports", path: "/leed?tab=reports" },
  { key: "operation", label: "telemetry", path: "/operacao" },
  { key: "certifications", label: "cert", path: "/certificacoes" },
  { key: "calendar", label: "calendar", path: "/calendario" },
] as const;
function moduleFact(
  project: ProjectWithCertification,
  key: (typeof MODULES)[number]["key"],
  language: string,
  year: number,
  month: number
): string | null {
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  if (key === "phases") {
    const total = phaseSummary(project);
    return total && `${total.completed}/${total.total} ${tx("complete")}`;
  }
  if (key === "reporting") {
    const data = readable(project.reporting);
    return (
      data &&
      (data.expected === 0 && data.tasks.length === 0
        ? tx("noDeliveries")
        : `${data.delivered}/${data.expected} ${tx("delivered")} · ${data.approved} ${tx("approved")}`)
    );
  }
  if (key === "weekly") {
    const data = readable(project.weekly);
    return data && `${data.approved}/${data.total} ${tx("approved")}`;
  }
  if (key === "monthly") {
    const data = readable(project.monthly);
    const reports = data?.reports.filter(report => report.month === month);
    return (
      data &&
      (reports?.length
        ? reports
            .map(
              report =>
                `${report.evaluated}/${report.total} ${tx("assessed")} · ${report.nc} ${tx("nc")}`
            )
            .join("; ")
        : tx("noReport"))
    );
  }
  if (key === "kpi") {
    const data = readable(project.kpi);
    return (
      data &&
      `${data.submittedWeeks} ${tx("submittedWeeks")} · ${data.contributionCount} ${tx("contributions")}`
    );
  }
  if (key === "waste") {
    const data = readable(project.waste);
    return (
      data &&
      `${decisionNumber(data.tonnes, language)} t · ${data.records} ${tx("records")}`
    );
  }
  if (key === "leed") {
    const data = readable(project.leed);
    return (
      data &&
      `${data.confirmedPoints}/${data.plannedPoints} ${tx("confirmedPlanned")}`
    );
  }
  if (key === "siteReports") {
    const data = readable(project.siteReports);
    return data && `${data.finalized}/${data.total} ${tx("finalized")}`;
  }
  if (key === "operation") {
    const data = readable(project.operation);
    return data && `${data.metrics.length} ${tx("records")}`;
  }
  if (key === "certifications") {
    const data = project.certifications && readable(project.certifications);
    return data
      ? `${data.checks.validated}/${data.checks.total} ${tx("checks")} · ${data.year}`
      : null;
  }
  const data = readable(project.calendar);
  return data && `${data.events.length} ${tx("records")}`;
}
export function ModuleMap({
  project,
  year,
  month,
  open,
}: {
  project: DashboardProjectSnapshot;
  year: number;
  month: number;
  open: Open;
}) {
  const { language } = useLanguage();
  const p = project as ProjectWithCertification;
  const modules = MODULES.filter(module => {
    if (
      ["operation", "certifications"].includes(module.key) &&
      project.code !== "SIN01"
    )
      return false;
    const source = p[module.key];
    return source && source.state !== "disabled";
  });
  return (
    <Panel
      title={decisionText(language, "moduleMap")}
      note={decisionText(language, "moduleNote")}
    >
      <div className="do-modules">
        {modules.map(module => {
          const source = p[module.key]!;
          const fact = moduleFact(p, module.key, language, year, month);
          const period = ["monthly", "reporting"].includes(module.key)
            ? decisionMonth(year, month, language)
            : String(year);
          const path =
            module.key === "monthly"
              ? `${module.path}?year=${year}&month=${month}`
              : module.key === "phases" && project.code === "SIN01"
                ? "/fases"
                : module.path;
          return (
            <div
              className="do-module"
              key={module.key}
              data-source-state={source.state}
            >
              <button
                className="di-inline-link"
                disabled={source.state === "restricted"}
                onClick={() => open(project.id, path)}
              >
                {decisionText(language, module.label)} ↗
              </button>
              <p>{fact || <Source source={source} />}</p>
              <p className="do-meta">
                {period}
                {fact && (
                  <>
                    {" "}
                    · <Source source={source} />
                  </>
                )}
              </p>
            </div>
          );
        })}
      </div>
      {!modules.length && (
        <p className="do-meta">{decisionText(language, "noSources")}</p>
      )}
      <details className="do-details">
        <summary>{decisionText(language, "sourceDetails")}</summary>
        <p>{decisionText(language, "scopeNote")}</p>
        {modules.some(module => p[module.key]?.state === "limited") && (
          <p>{decisionText(language, "limitedNote")}</p>
        )}
      </details>
    </Panel>
  );
}
export function PortfolioComparison({
  projects,
  year,
  month,
  open,
}: {
  projects: DashboardProjectSnapshot[];
  year: number;
  month: number;
  open: Open;
}) {
  const { language } = useLanguage();
  const tx = (key: Parameters<typeof decisionText>[1]) =>
    decisionText(language, key);
  return (
    <Panel title={tx("portfolioTitle")} note={tx("portfolioNote")}>
      <Table caption={tx("portfolioTitle")}>
        <thead>
          <tr>
            {[
              "comparison",
              "reporting",
              "latestIndicators",
              "inspectionCert",
            ].map(key => (
              <th key={key} scope="col">
                {tx(key as Parameters<typeof decisionText>[1])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {projects.map(project => {
            const report = readable(project.reporting),
              weekly = readable(project.weekly),
              phases = readable(project.phases);
            const phase = phases?.rows.find(row => row.key === phases.current);
            const monthly = readable(project.monthly)?.reports.filter(
              report => report.month === month
            );
            const certSource = certificationSource(project),
              cert = certSource && readable(certSource);
            const leed = readable(project.leed);
            const metrics = overviewMetrics(project);
            return (
              <tr key={project.id}>
                <td>
                  <button
                    className="di-project-link"
                    onClick={() => open(project.id, "/dashboard")}
                  >
                    {project.code}
                    <span>{project.name}</span>
                  </button>
                  <p className="do-project-mode">
                    {project.code === "SIN01"
                      ? tx("operation")
                      : tx("constructionScope")}
                  </p>
                  {phase && (
                    <small>
                      {tx("firstPendingPhase")}:{" "}
                      {language === "en"
                        ? phase.nameEn || phase.name
                        : phase.name}
                    </small>
                  )}
                  {project.phases.state !== "disabled" && (
                    <button
                      className="di-inline-link"
                      disabled={project.phases.state === "restricted"}
                      onClick={() =>
                        open(
                          project.id,
                          project.code === "SIN01" ? "/fases" : "/timeline"
                        )
                      }
                    >
                      {tx("phases")} ↗
                    </button>
                  )}
                </td>
                <td>
                  <p className="do-meta">
                    {decisionMonth(year, month, language)}
                  </p>
                  {project.reporting.state !== "disabled" && (
                    <>
                      <p>
                        {report ? (
                          `${report.delivered}/${report.expected} ${tx("delivered")} · ${report.approved} ${tx("approved")}`
                        ) : (
                          <Source source={project.reporting} />
                        )}
                      </p>
                      {report && (
                        <p>
                          {report.late} {tx("late")}
                        </p>
                      )}
                    </>
                  )}
                  {weekly && (
                    <button
                      className="di-inline-link"
                      onClick={() => open(project.id, "/ficha")}
                    >
                      {tx("weekly")}: {weekly.approved}/{weekly.total}{" "}
                      {tx("approved")} · {year} ↗
                    </button>
                  )}
                  {project.monthly.state !== "disabled" && (
                    <button
                      className="di-inline-link"
                      disabled={project.monthly.state === "restricted"}
                      onClick={() =>
                        open(
                          project.id,
                          `/relatorio-mensal?year=${year}&month=${month}`
                        )
                      }
                    >
                      {tx("monthly")}:{" "}
                      {monthly?.length ? (
                        monthly
                          .map(
                            row =>
                              `${row.evaluated}/${row.total} ${tx("assessed")}`
                          )
                          .join("; ")
                      ) : readable(project.monthly) ? (
                        tx("noReport")
                      ) : (
                        <Source source={project.monthly} />
                      )}{" "}
                      ↗
                    </button>
                  )}
                </td>
                <td>
                  {project.code === "SIN01" ? (
                    <>
                      {["pue", "wue"].map(key => (
                        <p key={key}>
                          {key.toUpperCase()}:{" "}
                          {decisionNumber(
                            cert?.[key as "pue" | "wue"].value,
                            language
                          )}{" "}
                          {key === "wue" ? "L/kWh" : ""}
                          <small>
                            {cert
                              ? `${cert[key as "pue" | "wue"].coverageMonths}/12 ${tx("coverage")} · ${cert.year} · ${cert[key as "pue" | "wue"].guideClass || tx("noClass")}`
                              : tx("noClass")}
                          </small>
                        </p>
                      ))}
                      <p className="do-guide-note">{tx("guide")}</p>
                      <button
                        className="di-inline-link"
                        disabled={
                          certificationSource(project)?.state === "restricted"
                        }
                        onClick={() => open(project.id, "/certificacoes")}
                      >
                        {tx("cert")} ↗
                      </button>
                      {project.operation.state !== "disabled" && (
                        <button
                          className="di-inline-link"
                          disabled={project.operation.state === "restricted"}
                          onClick={() => open(project.id, "/operacao")}
                        >
                          {tx("telemetry")} ↗
                        </button>
                      )}
                    </>
                  ) : metrics.length ? (
                    <div className="do-comparison-trends">
                      {metrics.slice(0, 2).map(metric => (
                        <MiniTrend
                          key={metric.id}
                          metric={metric}
                          year={year}
                          compact
                        />
                      ))}
                      <button
                        className="di-inline-link"
                        disabled={project.kpi.state === "restricted"}
                        onClick={() => open(project.id, "/kpi")}
                      >
                        {tx("kpi")} ↗
                      </button>
                    </div>
                  ) : (
                    project.kpi.state !== "disabled" && (
                      <Source source={project.kpi} />
                    )
                  )}
                </td>
                <td>
                  {monthly?.map(row => (
                    <p key={row.id}>
                      {row.nc} {tx("nc")}
                      <small>
                        {decisionMonth(year, row.month, language)} ·{" "}
                        {decisionDate(row.updatedAt, language)}
                      </small>
                    </p>
                  ))}
                  {project.leed.state !== "disabled" && (
                    <button
                      className="di-inline-link"
                      disabled={project.leed.state === "restricted"}
                      onClick={() => open(project.id, "/leed")}
                    >
                      LEED:{" "}
                      {leed ? (
                        `${leed.confirmedPoints}/${leed.plannedPoints} · ${leed.version}`
                      ) : (
                        <Source source={project.leed} />
                      )}{" "}
                      ↗
                    </button>
                  )}
                  {project.siteReports.state !== "disabled" && (
                    <button
                      className="di-inline-link"
                      disabled={project.siteReports.state === "restricted"}
                      onClick={() => open(project.id, "/leed?tab=reports")}
                    >
                      {tx("siteReports")}:{" "}
                      {readable(project.siteReports) ? (
                        `${readable(project.siteReports)!.finalized}/${readable(project.siteReports)!.total} ${tx("finalized")}`
                      ) : (
                        <Source source={project.siteReports} />
                      )}{" "}
                      ↗
                    </button>
                  )}
                  {project.code === "SIN01" && cert && (
                    <p>
                      {tx("leedPoints")}:{" "}
                      {decisionNumber(cert.leed.points, language, 0)}/
                      {cert.leed.target}
                      <small>
                        {tx("updated")}:{" "}
                        {decisionDate(cert.updatedAt, language)}
                      </small>
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {!projects.length && <p className="do-inline-empty">{tx("noSources")}</p>}
    </Panel>
  );
}

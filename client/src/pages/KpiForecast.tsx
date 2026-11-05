import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import AppLayout from "@/components/AppLayout";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { Button } from "@/components/ui/button";
import {
  Download,
  Plus,
  Save,
  Trash2,
  Pencil,
  AlertTriangle,
  TrendingUp,
} from "lucide-react";
import {
  ComposedChart,
  LineChart,
  Line,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { DATA_SERIES_PALETTE } from "@shared/chart-palette";
import {
  FORECAST_EVENT_KINDS,
  WEEK_MS,
  forecastCsv,
  utcMonday,
  type ForecastEvent,
  type ForecastSettings,
  type MetricForecastConfig,
  type ForecastWorkspace,
} from "@shared/kpi-forecast";
import { kpiForecastText } from "@/lib/kpi-forecast-text";
import { toast } from "sonner";
import "./KpiForecast.css";
import { ForecastEvidence } from "@/components/kpi-decision/ForecastEvidence";
const api = trpc;
type Labels = typeof kpiForecastText.pt | typeof kpiForecastText.en;
const utcDate = (n: number) => new Date(n).toISOString().slice(0, 10);
const timestamp = (s: string) => Date.parse(`${s}T00:00:00Z`);
const blankEvent = () => ({
  name: "",
  kind: "other" as ForecastEvent["kind"],
  notes: "",
  firstDate: utcDate(Date.now()),
  endDate: utcDate(Date.now()),
  confirmed: false,
  owner: "",
  metricOnly: false,
  id: undefined as number | undefined,
});
function Warning({ code, text }: { code: string; text: Labels }) {
  const label = text.warnings[code as keyof typeof text.warnings];
  return label ? (
    <p className="kpf-warning">
      <AlertTriangle size={14} aria-hidden />
      {label}
    </p>
  ) : null;
}
function numberFormat(value: number | null | undefined, language: string) {
  return value === null || value === undefined
    ? "—"
    : new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
        maximumFractionDigits: 2,
      }).format(value);
}
function ForecastPanel({ projectId }: { projectId: number }) {
  const { language } = useLanguage(),
    text = kpiForecastText[language];
  const [metricId, setMetricId] = useState<number | undefined>();
  const [horizon, setHorizon] = useState(6),
    [comparisonIds, setComparisonIds] = useState<number[]>([]);
  const [settings, setSettings] = useState<ForecastSettings>({
    version: 1,
    metricConfigs: [],
  });
  const [editor, setEditor] = useState<ReturnType<typeof blankEvent> | null>(
    null
  );
  const input = useMemo(
    () => ({
      projectId,
      metricId,
      horizonWeeks: horizon,
      comparisonProjectIds: comparisonIds,
    }),
    [projectId, metricId, horizon, comparisonIds]
  );
  const query = api.kpiForecast.workspace.useQuery(input, { retry: false });
  const workspace = query.data,
    result = workspace?.result;
  useEffect(() => {
    if (workspace?.settings) setSettings(workspace.settings);
  }, [workspace?.settings]);
  const saveSettings = api.kpiForecast.saveSettings.useMutation({
    onSuccess: () => {
      toast.success(text.saved);
      void query.refetch();
    },
    onError: e => toast.error(e.message),
  });
  const saveEvent = api.kpiForecast.saveEvent.useMutation({
    onSuccess: () => {
      setEditor(null);
      toast.success(text.saved);
      void query.refetch();
    },
    onError: e => toast.error(e.message),
  });
  const deleteEvent = api.kpiForecast.deleteEvent.useMutation({
    onSuccess: () => void query.refetch(),
    onError: e => toast.error(e.message),
  });
  const selectedId = metricId ?? result?.metric.id;
  const config = settings.metricConfigs.find(c => c.metricId === selectedId);
  const updateConfig = (patch: Partial<MetricForecastConfig>) => {
    if (!selectedId) return;
    setSettings(s => ({
      ...s,
      metricConfigs: [
        ...s.metricConfigs.filter(c => c.metricId !== selectedId),
        {
          metricId: selectedId,
          ...s.metricConfigs.find(c => c.metricId === selectedId),
          ...patch,
        },
      ],
    }));
  };
  const chart = useMemo(() => {
    if (!result) return [];
    const history = result.history.map(p => ({
      date: utcDate(p.date),
      actual: p.value,
      partial: p.value === null ? p.observedValue : null,
      estimate: null as number | null,
      band: undefined as [number, number] | undefined,
    }));
    const last = history.at(-1);
    if (last && last.actual !== null && result.forecast.length)
      last.estimate = last.actual;
    return [
      ...history,
      ...result.forecast.map(p => ({
        date: utcDate(p.date),
        actual: null,
        partial: null,
        estimate: p.expected,
        band:
          p.lower === null || p.upper === null
            ? undefined
            : ([p.lower, p.upper] as [number, number]),
      })),
    ];
  }, [result]);
  const relativeChart = useMemo(() => {
    if (!result || !workspace) return [];
    const valid = result.history.filter(p => p.value !== null),
      values = valid.map(p => p.value!).sort((a, b) => a - b),
      n = values.length;
    const scale = n
      ? n % 2
        ? values[(n - 1) / 2]
        : (values[n / 2 - 1] + values[n / 2]) / 2
      : 0;
    const entries = new Map<number, Record<string, number | null>>();
    if (scale > 0 && valid.length)
      for (const p of result.history) {
        const week = Math.round((p.date - valid[0].date) / WEEK_MS) + 1;
        if (week < 1) continue;
        entries.set(week, {
          week,
          own: p.value === null ? null : p.value / scale,
        });
      }
    for (const comparator of workspace.comparators)
      for (const p of comparator.points) {
        const row = entries.get(p.relativeWeek) ?? { week: p.relativeWeek };
        row[`c${comparator.projectId}`] = p.normalized;
        entries.set(p.relativeWeek, row);
      }
    return Array.from(entries.values()).sort((a, b) => a.week! - b.week!);
  }, [workspace, result]);
  if (query.isLoading)
    return (
      <section className="kpf-card" role="status">
        {text.loading}
      </section>
    );
  if (query.error)
    return (
      <section className="kpf-card" role="alert">
        <p>{query.error.message}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {text.retry}
        </Button>
      </section>
    );
  if (!workspace) return null;
  const format = (n: number | null | undefined) => numberFormat(n, language);
  const allWarnings = Array.from(
    new Set([...(result?.warnings ?? []), ...workspace.warnings])
  );
  const download = () => {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", forecastCsv(result)], {
        type: "text/csv;charset=utf-8",
      })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `kpi-${projectId}-${result.metric.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const editEvent = (event: ForecastEvent) =>
    setEditor({
      name: event.name,
      kind: event.kind,
      notes: event.notes,
      firstDate: utcDate(event.firstDate),
      endDate: utcDate(event.endDate),
      confirmed: event.confirmed,
      owner: event.ownerId ? String(event.ownerId) : "",
      metricOnly: !!event.metricIds?.length,
      id: event.id,
    });
  const saveEditedEvent = () => {
    if (!editor || !editor.name.trim()) return;
    const prior = editor.id
      ? workspace.events.find(e => e.id === editor.id)
      : undefined;
    saveEvent.mutate({
      projectId,
      id: editor.id,
      name: editor.name,
      kind: editor.kind,
      notes: editor.notes,
      firstDate: timestamp(editor.firstDate),
      endDate: timestamp(editor.endDate),
      confirmed: editor.confirmed,
      ownerId: editor.owner ? Number(editor.owner) : null,
      metricIds: editor.metricOnly
        ? prior?.metricIds?.length
          ? prior.metricIds
          : selectedId
            ? [selectedId]
            : undefined
        : undefined,
    });
  };
  return (
    <div className="kpf-stack">
      <section className="kpf-toolbar kpf-card">
        <label>
          {text.metric}
          <select
            value={selectedId ?? ""}
            onChange={e => setMetricId(Number(e.target.value))}
            disabled={!workspace.metrics.length}
          >
            {!workspace.metrics.length && <option value="">—</option>}
            {workspace.metrics.map(m => (
              <option key={m.id} value={m.id}>
                {language === "en" ? m.nameEn || m.name : m.name} · {m.unit}
              </option>
            ))}
          </select>
        </label>
        <label>
          {text.horizon}
          <select
            value={horizon}
            onChange={e => setHorizon(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={download} variant="outline" disabled={!result}>
          <Download size={16} />
          {text.export}
        </Button>
      </section>
      {!result ? (
        <section className="kpf-card">
          <TrendingUp aria-hidden />
          <p>{text.noData}</p>
        </section>
      ) : (
        <>
          <ForecastEvidence
            result={result}
            workspace={workspace}
            language={language}
            view="summary"
          />
          <section className="kpf-stats" aria-label={text.method}>
            <article className="kpf-card">
              <span>{text.samples}</span>
              <strong>{result.samples}</strong>
              <small>
                {text.trainingEnd}:{" "}
                {result.trainingEnd ? utcDate(result.trainingEnd) : "—"}
              </small>
            </article>
            <article className="kpf-card">
              <span>{text.accuracy}</span>
              <strong>
                {result.backtest
                  ? `${format(result.backtest.mae)} ${result.metric.unit}`
                  : "—"}
              </strong>
              <small>
                {result.backtest
                  ? `${result.backtest.samples} ${text.holdouts}`
                  : text.noAccuracy}
              </small>
            </article>
            <article className="kpf-card">
              <span>{text.method}</span>
              <strong className="kpf-method">
                {text.methods[result.method]}
              </strong>
              <small>
                {text.lastObservation}:{" "}
                {result.lastObservation ? utcDate(result.lastObservation) : "—"}
              </small>
            </article>
          </section>
          <section className="kpf-card kpf-chart-card">
            <div className="kpf-section-title">
              <h2>
                {language === "en"
                  ? result.metric.nameEn || result.metric.name
                  : result.metric.name}
              </h2>
              <span>{result.metric.unit}</span>
            </div>
            <div className="kpf-legend">
              <span className="kpf-actual">{text.history}</span>
              <span className="kpf-predicted">{text.forecast}</span>
              <span className="kpf-band">{text.band}</span>
              <span className="kpf-partial">{text.partial}</span>
            </div>
            {chart.length ? (
              <div
                className="kpf-chart"
                role="img"
                aria-label={`${text.title}: ${result.metric.name}. ${text.chartHelp}`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chart}
                    margin={{ top: 28, right: 18, bottom: 12, left: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="date"
                      minTickGap={38}
                      tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                    />
                    <YAxis
                      width={85}
                      tick={{ fontSize: 14, fill: "var(--muted-foreground)" }}
                      tickFormatter={n => format(Number(n))}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--card)",
                        borderColor: "var(--border)",
                        color: "var(--foreground)",
                      }}
                      formatter={(value: any, name: any) => [
                        Array.isArray(value)
                          ? `${value.map(format).join(" – ")} ${result.metric.unit}`
                          : `${format(Number(value))} ${result.metric.unit}`,
                        name,
                      ]}
                    />
                    <Area
                      dataKey="band"
                      name={text.band}
                      stroke="none"
                      fill="var(--kpf-forecast)"
                      fillOpacity={0.15}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="actual"
                      name={text.history}
                      stroke="var(--kpf-actual)"
                      strokeWidth={2.5}
                      dot={{ r: 2 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="partial"
                      name={text.partial}
                      stroke="none"
                      dot={{ fill: "#b7791f", r: 4 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="estimate"
                      name={text.forecast}
                      stroke="var(--kpf-forecast)"
                      strokeWidth={2.5}
                      strokeDasharray="7 5"
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    {workspace.events
                      .filter(
                        e =>
                          (!e.metricIds?.length ||
                            e.metricIds.includes(result.metric.id)) &&
                          chart.some(
                            p => p.date === utcDate(utcMonday(e.firstDate))
                          )
                      )
                      .map(e => (
                        <ReferenceLine
                          key={e.id}
                          x={utcDate(utcMonday(e.firstDate))}
                          stroke="#a16b16"
                          strokeDasharray="2 4"
                          label={{
                            value: e.name.slice(0, 22),
                            position: "insideTopRight",
                            fontSize: 14,
                            fill: "var(--muted-foreground)",
                          }}
                        />
                      ))}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p>{text.noData}</p>
            )}
            <p className="kpf-muted">{text.chartHelp}</p>
            {!result.forecast.length && (
              <p className="kpf-notice">{text.noForecast}</p>
            )}
            {result.forecast.some(p => p.scenario) && (
              <p className="kpf-notice">{text.manual}</p>
            )}
          </section>
          <ForecastEvidence
            result={result}
            workspace={workspace}
            language={language}
            view="detail"
          />
          <div className="kpf-warning-list">
            {allWarnings.slice(0, 4).map(code => (
              <Warning key={code} code={code} text={text} />
            ))}
          </div>
          <details className="kpf-card">
            <summary>{text.details}</summary>
            <div className="kpf-help">
              <p>{text.methodHelp}</p>
              <p>{text.eventHelp}</p>
              {result.domain === "incident" && <p>{text.poissonHelp}</p>}
              {result.backtest && (
                <p>
                  {text.baselineMae}: {format(result.backtest.baselineMae)} ·{" "}
                  {text.trendMae}: {format(result.backtest.trendMae)} ·{" "}
                  {text.holdouts}: {result.backtest.samples}
                </p>
              )}
              {allWarnings.slice(4).map(code => (
                <Warning key={code} code={code} text={text} />
              ))}
              <h3>{text.association}</h3>
              {!result.associations.length && <p>{text.insufficient}</p>}
              <div className="kpf-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{text.kind}</th>
                      <th>{text.taggedWeeks}</th>
                      <th>{text.occurrences}</th>
                      <th>{text.reference}</th>
                      <th>{text.multiplier}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.associations.map(a => (
                      <tr key={a.kind}>
                        <td>{text.kinds[a.kind]}</td>
                        <td>{a.weeks}</td>
                        <td>{a.occurrences}</td>
                        <td>{a.referenceWeeks}</td>
                        <td>
                          {a.multiplier === null
                            ? text.insufficient
                            : `${format(a.multiplier)}×`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>{text.noJobs}</p>
            </div>
          </details>
          {result.domain === "incident" && result.forecast.length > 0 && (
            <section className="kpf-card">
              <h2>{text.expectedFrequency}</h2>
              <p className="kpf-muted">{text.poissonHelp}</p>
              <div className="kpf-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{text.start}</th>
                      <th>{text.expectedFrequency}</th>
                      <th>{text.probability}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.forecast.map(p => (
                      <tr key={p.date}>
                        <td>{utcDate(p.date)}</td>
                        <td>{format(p.expected)}</td>
                        <td>
                          {p.probabilityAtLeastOne === null
                            ? "—"
                            : `${format(100 * p.probabilityAtLeastOne)}%`}
                          {p.scenario && <small> · {text.manual}</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      <section className="kpf-card">
        <h2>{text.compare}</h2>
        <p className="kpf-muted">{text.compareHelp}</p>
        <div className="kpf-comparator-options">
          {workspace.comparatorOptions.map(p => (
            <label key={p.id} className="kpf-check">
              <input
                type="checkbox"
                checked={comparisonIds.includes(p.id)}
                disabled={
                  !comparisonIds.includes(p.id) && comparisonIds.length >= 6
                }
                onChange={e =>
                  setComparisonIds(ids =>
                    e.target.checked
                      ? [...ids, p.id]
                      : ids.filter(id => id !== p.id)
                  )
                }
              />
              {p.name}
            </label>
          ))}
        </div>
        {!workspace.comparatorOptions.length && (
          <p className="kpf-muted">
            {language === "pt"
              ? "Não existem outros projetos autorizados disponíveis para comparação neste âmbito."
              : "No other authorised projects are available for comparison in this scope."}
          </p>
        )}
        {comparisonIds.length > 0 && !workspace.comparators.length && (
          <p className="kpf-notice">
            {language === "pt"
              ? "Não há séries comparáveis disponíveis. Consulte os avisos e a compatibilidade de unidade/fase; a seleção não cria dados."
              : "No comparable series are available. Check warnings and unit/phase compatibility; selection does not create data."}
          </p>
        )}
        {workspace.comparators.length > 0 && (
          <>
            <div
              className="kpf-legend"
              aria-label={
                language === "pt"
                  ? "Legenda dos projetos comparados"
                  : "Compared project legend"
              }
            >
              <span>
                <i style={{ background: "var(--kpf-actual)" }} />
                {workspace.project.name}
              </span>
              {workspace.comparators.map((comparator, index) => (
                <span key={comparator.projectId}>
                  <i
                    style={{
                      background:
                        DATA_SERIES_PALETTE[
                          (index + 1) % DATA_SERIES_PALETTE.length
                        ],
                    }}
                  />
                  {comparator.projectName}
                </span>
              ))}
            </div>
            <ResponsiveContainer width="100%" height={340}>
              <LineChart data={relativeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="week"
                  name={text.relativeWeek}
                  tick={{ fontSize: 14 }}
                />
                <YAxis tick={{ fontSize: 14 }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    borderColor: "var(--border)",
                    color: "var(--foreground)",
                  }}
                />
                <ReferenceLine
                  y={1}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="2 4"
                />
                <Line
                  dataKey="own"
                  name={workspace.project.name}
                  stroke="var(--kpf-actual)"
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                {workspace.comparators.map((c, i) => (
                  <Line
                    key={c.projectId}
                    dataKey={`c${c.projectId}`}
                    name={c.projectName}
                    stroke={
                      DATA_SERIES_PALETTE[(i + 1) % DATA_SERIES_PALETTE.length]
                    }
                    dot={false}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
            <div className="kpf-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{text.compare}</th>
                    <th>{text.scale}</th>
                    <th>{text.weight}</th>
                  </tr>
                </thead>
                <tbody>
                  {workspace.comparators.map(c => (
                    <tr key={c.projectId}>
                      <td>
                        {c.projectName}
                        {c.warning && <Warning code={c.warning} text={text} />}
                      </td>
                      <td>
                        {format(c.scale)} {c.unit}
                      </td>
                      <td>{format(c.weight * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      <section className="kpf-card">
        <div className="kpf-section-title">
          <h2>{text.events}</h2>
          {workspace.canManage && (
            <Button variant="outline" onClick={() => setEditor(blankEvent())}>
              <Plus size={16} />
              {text.addEvent}
            </Button>
          )}
        </div>
        {!workspace.events.length && (
          <p className="kpf-muted">{text.noEvents}</p>
        )}
        <div className="kpf-events">
          {workspace.events.map(event => (
            <article key={event.id}>
              <div className="kpf-event-date">
                {utcDate(event.firstDate)}
                {event.endDate !== event.firstDate && (
                  <> — {utcDate(event.endDate)}</>
                )}
              </div>
              <div>
                <strong>{event.name}</strong>
                <small>
                  {text.kinds[event.kind]} ·{" "}
                  {event.confirmed
                    ? language === "pt"
                      ? "Confirmado"
                      : "Confirmed"
                    : language === "pt"
                      ? "Não confirmado"
                      : "Unconfirmed"}
                  {` · ${event.ownerName || (event.ownerId ? `ID ${event.ownerId}` : language === "pt" ? "Sem responsável atribuído" : "No owner assigned")}`}
                  {` · ${event.metricIds?.length ? (language === "pt" ? "Métricas específicas" : "Specific metrics") : language === "pt" ? "Todas as métricas" : "All metrics"}`}
                </small>
                <p>{event.notes}</p>
              </div>
              {workspace.canManage && (
                <div className="kpf-event-actions">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`${text.edit} ${event.name}`}
                    onClick={() => editEvent(event)}
                  >
                    <Pencil size={16} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={deleteEvent.isPending}
                    aria-label={`${text.remove} ${event.name}`}
                    onClick={() => {
                      if (window.confirm(text.deleteConfirm))
                        deleteEvent.mutate({ projectId, id: event.id });
                    }}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
        {workspace.canManage && editor && (
          <form
            className="kpf-form"
            onSubmit={e => {
              e.preventDefault();
              saveEditedEvent();
            }}
          >
            <label>
              {text.name}
              <input
                required
                maxLength={240}
                value={editor.name}
                onChange={e =>
                  setEditor(v => v && { ...v, name: e.target.value })
                }
              />
            </label>
            <label>
              {text.kind}
              <select
                value={editor.kind}
                onChange={e =>
                  setEditor(
                    v =>
                      v && {
                        ...v,
                        kind: e.target.value as ForecastEvent["kind"],
                      }
                  )
                }
              >
                {FORECAST_EVENT_KINDS.map(k => (
                  <option key={k} value={k}>
                    {text.kinds[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text.start}
              <input
                required
                type="date"
                min="2000-01-01"
                max="2100-01-01"
                value={editor.firstDate}
                onChange={e =>
                  setEditor(v => v && { ...v, firstDate: e.target.value })
                }
              />
            </label>
            <label>
              {text.end}
              <input
                required
                type="date"
                min={editor.firstDate}
                max="2100-01-01"
                value={editor.endDate}
                onChange={e =>
                  setEditor(v => v && { ...v, endDate: e.target.value })
                }
              />
            </label>
            <label className="kpf-wide">
              {text.notes}
              <textarea
                maxLength={2000}
                value={editor.notes}
                onChange={e =>
                  setEditor(v => v && { ...v, notes: e.target.value })
                }
              />
            </label>
            <label>
              {text.owner}
              <input
                type="number"
                min={1}
                step={1}
                value={editor.owner}
                onChange={e =>
                  setEditor(v => v && { ...v, owner: e.target.value })
                }
              />
            </label>
            <label className="kpf-check">
              <input
                type="checkbox"
                checked={editor.confirmed}
                onChange={e =>
                  setEditor(v => v && { ...v, confirmed: e.target.checked })
                }
              />
              {text.confirmed}
            </label>
            <label className="kpf-check">
              <input
                type="checkbox"
                disabled={!selectedId}
                checked={editor.metricOnly}
                onChange={e =>
                  setEditor(v => v && { ...v, metricOnly: e.target.checked })
                }
              />
              {text.metricOnly}
            </label>
            <div className="kpf-wide kpf-buttons">
              <Button type="submit" disabled={saveEvent.isPending}>
                <Save size={16} />
                {text.save}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditor(null)}
              >
                {text.cancel}
              </Button>
            </div>
          </form>
        )}
      </section>
      {workspace.canManage && selectedId && (
        <details className="kpf-card">
          <summary>{text.settings}</summary>
          <div className="kpf-help">
            <p>{text.scenarioHelp}</p>
            <div className="kpf-form">
              <label>
                {text.domain}
                <select
                  value={config?.domain ?? "auto"}
                  onChange={e =>
                    updateConfig({
                      domain:
                        e.target.value === "auto"
                          ? undefined
                          : (e.target.value as MetricForecastConfig["domain"]),
                    })
                  }
                >
                  <option value="auto">{text.defaultDomain}</option>
                  <option value="incident">{text.incidentDomain}</option>
                  <option value="consumption">{text.consumptionDomain}</option>
                  <option value="other">{text.otherDomain}</option>
                </select>
              </label>
              <label>
                {text.baseline}
                <input
                  type="number"
                  min={0}
                  max={1e12}
                  step="any"
                  value={config?.scenarioBaseline ?? ""}
                  onChange={e =>
                    updateConfig({
                      scenarioBaseline:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    })
                  }
                />
              </label>
              {FORECAST_EVENT_KINDS.map(kind => (
                <label key={kind}>
                  {text.kinds[kind]} · {text.adjustment}
                  <input
                    type="number"
                    min={-90}
                    max={200}
                    step="any"
                    value={
                      config?.eventAdjustments?.find(a => a.kind === kind)
                        ?.percent ?? ""
                    }
                    onChange={e =>
                      updateConfig({
                        eventAdjustments: [
                          ...(config?.eventAdjustments ?? []).filter(
                            a => a.kind !== kind
                          ),
                          ...(e.target.value !== ""
                            ? [{ kind, percent: Number(e.target.value) }]
                            : []),
                        ],
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <h3>{text.compare}</h3>
            {workspace.comparatorOptions
              .filter(p => comparisonIds.includes(p.id))
              .map(p => {
                const mapping = config?.comparables?.find(
                  c => c.projectId === p.id
                );
                const updateMapping = (
                  patch: Partial<
                    NonNullable<MetricForecastConfig["comparables"]>[number]
                  >
                ) =>
                  updateConfig({
                    comparables: [
                      ...(config?.comparables ?? []).filter(
                        c => c.projectId !== p.id
                      ),
                      {
                        projectId: p.id,
                        metricId: selectedId,
                        weight: 1,
                        compatiblePhase: false,
                        ...mapping,
                        ...patch,
                      },
                    ],
                  });
                return (
                  <div key={p.id} className="kpf-mapping">
                    <strong>{p.name}</strong>
                    <label>
                      {text.comparatorMetric}
                      <select
                        value={mapping?.metricId ?? selectedId}
                        onChange={e =>
                          updateMapping({ metricId: Number(e.target.value) })
                        }
                      >
                        {workspace.metrics.map(m => (
                          <option key={m.id} value={m.id}>
                            {language === "en" ? m.nameEn || m.name : m.name} ·{" "}
                            {m.unit}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {text.weight}
                      <input
                        type="number"
                        min={0.01}
                        max={1}
                        step={0.01}
                        value={mapping?.weight ?? 1}
                        onChange={e =>
                          updateMapping({ weight: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="kpf-check kpf-wide">
                      <input
                        type="checkbox"
                        checked={mapping?.compatiblePhase ?? false}
                        onChange={e =>
                          updateMapping({ compatiblePhase: e.target.checked })
                        }
                      />
                      {text.phases}
                    </label>
                  </div>
                );
              })}
            <Button
              disabled={saveSettings.isPending}
              onClick={() => saveSettings.mutate({ projectId, settings })}
            >
              <Save size={16} />
              {text.save}
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
export default function KpiForecast() {
  const { user } = useAuth(),
    { activeProject, projects, setActiveProjectId } = useProject(),
    { language } = useLanguage(),
    text = kpiForecastText[language];
  const allowed = !!user && ["admin", "dono_obra", "pm"].includes(user.role);
  return (
    <AppLayout>
      <main className="kpf-page">
        <StandPageHeader
          eyebrow={text.eyebrow}
          title={text.title}
          description={text.intro}
          context={activeProject?.name}
        />
        {!allowed ? (
          <section className="kpf-card" role="alert">
            {text.denied}
          </section>
        ) : !activeProject ? (
          <section className="kpf-card">
            <p>{text.selectProject}</p>
            <label>
              {text.compare}
              <select
                value=""
                onChange={e => setActiveProjectId(Number(e.target.value))}
              >
                <option value="">—</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </section>
        ) : (
          <ForecastPanel key={activeProject.id} projectId={activeProject.id} />
        )}
      </main>
    </AppLayout>
  );
}

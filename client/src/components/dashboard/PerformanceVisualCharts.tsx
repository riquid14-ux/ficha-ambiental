import { useLanguage } from "@/contexts/LanguageContext";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { IntelligenceEmpty } from "./IntelligenceCharts";
import { hasObservations } from "./dashboard-performance-model";

export interface PerformancePlotRow {
  week?: number;
  date?: number;
  name?: string;
  value: number | null;
  contributors?: number;
  isDemo?: boolean;
  id?: number;
}
const tick = { fontSize: 14, fill: "var(--muted-foreground)" };
export function performanceNumber(
  value: number | null | undefined,
  language: string
) {
  return value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
        maximumFractionDigits: 20,
      }).format(value);
}
export function performanceLineDomain(
  rows: readonly PerformancePlotRow[]
): [number | string, number | string] {
  const values = rows
    .map(row => row.value)
    .filter(
      (value): value is number => value !== null && Number.isFinite(value)
    );
  if (!values.length || values.some(value => value !== values[0]))
    return ["auto", "auto"];
  const value = values[0];
  // A zero baseline avoids a degenerate axis with identical rounded labels.
  return value === 0 ? [0, 1] : value > 0 ? [0, "auto"] : ["auto", 0];
}
function PlotTooltip({
  active,
  payload,
  label,
  unit,
  dateAxis = false,
  weekAxis = false,
}: {
  active?: boolean;
  payload?: readonly {
    payload: PerformancePlotRow;
    value?: number | null;
    name?: string;
  }[];
  label?: string | number;
  unit: string;
  dateAxis?: boolean;
  weekAxis?: boolean;
}) {
  const { t, language } = useLanguage();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="di-tooltip">
      <strong>
        {dateAxis && row.date !== undefined
          ? new Date(row.date).toLocaleString(
              language === "en" ? "en-GB" : "pt-PT"
            )
          : weekAxis
            ? `${t("Semana")} ${row.week ?? label}`
            : (row.name ?? label)}
      </strong>
      <div>
        <span>{payload[0].name}</span>
        <b>
          {performanceNumber(row.value, language)} {unit}
        </b>
      </div>
      {row.contributors !== undefined && (
        <p>
          {t("Contribuições")}: {row.contributors}
        </p>
      )}
      {row.isDemo && <p className="di-demo">{t("Dados de demonstração")}</p>}
    </div>
  );
}
export function PerformanceLine({
  rows,
  title,
  unit,
  dateAxis = false,
  color = "var(--di-cyan)",
}: {
  rows: PerformancePlotRow[];
  title: string;
  unit: string;
  dateAxis?: boolean;
  color?: string;
}) {
  const { t, language } = useLanguage();
  if (!hasObservations(rows))
    return (
      <div className="dp-empty">
        <IntelligenceEmpty text={t("Sem observações nesta série")} />
      </div>
    );
  const observations = rows.filter(
    row => row.value !== null && Number.isFinite(row.value)
  );
  const last = observations.at(-1)!;
  return (
    <div
      className="dp-chart"
      role="img"
      aria-label={`${title} · ${unit} · ${observations.length} ${t("observações na janela")} · ${t("Último valor disponível")}: ${performanceNumber(last.value, language)}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 12, right: 16, bottom: 14, left: 0 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 5"
            vertical={false}
          />
          <XAxis
            dataKey={dateAxis ? "date" : "week"}
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={tick}
            axisLine={false}
            tickLine={false}
            minTickGap={36}
            tickFormatter={value =>
              dateAxis
                ? new Date(Number(value)).toLocaleDateString(
                    language === "en" ? "en-GB" : "pt-PT",
                    { day: "2-digit", month: "short" }
                  )
                : `${t("S")} ${value}`
            }
          />
          <YAxis
            width={68}
            tick={tick}
            axisLine={false}
            tickLine={false}
            domain={performanceLineDomain(rows)}
            tickFormatter={value =>
              new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
                notation: "compact",
                maximumFractionDigits: 2,
              }).format(Number(value))
            }
          />
          <Tooltip
            content={
              <PlotTooltip
                unit={unit}
                dateAxis={dateAxis}
                weekAxis={!dateAxis}
              />
            }
          />
          <Line
            type="linear"
            dataKey="value"
            name={title}
            stroke={color}
            strokeWidth={2.5}
            connectNulls={false}
            dot={observations.length < 55 ? { r: 3 } : false}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function PerformanceBars({
  rows,
  title,
  unit,
  color = "var(--di-green)",
  onOpen,
}: {
  rows: PerformancePlotRow[];
  title: string;
  unit: string;
  color?: string;
  onOpen?: (id: number) => void;
}) {
  const { t } = useLanguage();
  if (!hasObservations(rows))
    return (
      <div className="dp-empty">
        <IntelligenceEmpty text={t("Sem valores no período selecionado")} />
      </div>
    );
  return (
    <div
      className="dp-chart"
      role="img"
      aria-label={`${title} · ${unit} · ${rows.filter(row => row.value !== null).length} ${t("valores disponíveis; consulte os dados exatos")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 12, right: 20, bottom: 12, left: 0 }}
          onClick={event => {
            const id = event?.activePayload?.[0]?.payload?.id;
            if (typeof id === "number") onOpen?.(id);
          }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 5"
            horizontal={false}
          />
          <XAxis type="number" tick={tick} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tick={tick}
            axisLine={false}
            tickLine={false}
            tickFormatter={value =>
              String(value).length > 17
                ? `${String(value).slice(0, 16)}…`
                : String(value)
            }
          />
          <Tooltip
            content={<PlotTooltip unit={unit} />}
            cursor={{ fill: "var(--di-hover)" }}
          />
          <Bar
            dataKey="value"
            name={title}
            fill={color}
            radius={[0, 4, 4, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

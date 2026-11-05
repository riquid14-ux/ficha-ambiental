import type { ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export const INTELLIGENCE_COLORS = [
  "var(--di-green)",
  "var(--di-cyan)",
  "var(--di-amber)",
  "var(--di-muted)",
  "var(--di-red)",
];
const tick = { fontSize: 14, fill: "var(--muted-foreground)" };
export function IntelligencePanel({
  title,
  note,
  children,
  action,
  className = "",
}: {
  title: string;
  note?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`di-panel ${className}`}>
      <header className="di-panel-heading">
        <div>
          <h3>{title}</h3>
          {note && <p>{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
export function IntelligenceEmpty({ text }: { text?: string }) {
  const { t } = useLanguage();
  return <div className="di-empty">{text ?? t("Sem dados disponíveis")}</div>;
}
export function IntelligenceTooltip({
  active,
  payload,
  label,
  unit = "",
}: {
  active?: boolean;
  payload?: readonly any[];
  label?: string | number;
  unit?: string;
}) {
  const { t, language } = useLanguage();
  if (!active || !payload?.length) return null;
  const format = (n: number) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "pt-PT", {
      maximumFractionDigits: 2,
    }).format(n);
  const row = payload[0]?.payload;
  return (
    <div className="di-tooltip">
      <strong>{label ?? row?.name ?? row?.label}</strong>
      {payload.map((entry, i) => (
        <div key={i}>
          <span style={{ color: entry.color }}>{entry.name}</span>
          <b>
            {entry.value == null ? "—" : format(Number(entry.value))} {unit}
          </b>
        </div>
      ))}
      {row?.contributors !== undefined && (
        <p>
          {t("Contribuições")}: {row.contributors}
        </p>
      )}
      {row?.total !== undefined && (
        <p>
          {t("Total de medidas")}: {row.total}
        </p>
      )}
    </div>
  );
}
export function IntelligenceBars({
  rows,
  unit = "",
  label,
  onOpen,
  color = INTELLIGENCE_COLORS[0],
}: {
  rows: { name: string; value: number | null; id?: number }[];
  unit?: string;
  label: string;
  onOpen?: (id: number) => void;
  color?: string;
}) {
  const { t } = useLanguage();
  if (!rows.some(row => row.value !== null)) return <IntelligenceEmpty />;
  const activate = (event: any) => {
    const id = event?.activePayload?.[0]?.payload?.id;
    if (typeof id === "number") onOpen?.(id);
  };
  return (
    <div
      className="di-chart"
      role="img"
      aria-label={`${label}: ${rows.map(row => `${row.name}: ${row.value ?? t("Sem dados disponíveis")} ${unit}`).join("; ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 12, right: 32, bottom: 12, left: 8 }}
          onClick={onOpen ? activate : undefined}
        >
          <CartesianGrid
            stroke="var(--border)"
            horizontal={false}
            strokeDasharray="3 5"
          />
          <XAxis
            type="number"
            tick={tick}
            axisLine={false}
            tickLine={false}
            unit={unit ? ` ${unit}` : undefined}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={100}
            tick={tick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<IntelligenceTooltip unit={unit} />}
            cursor={{ fill: "var(--di-hover)" }}
          />
          <Bar
            dataKey="value"
            name={label}
            fill={color}
            radius={[0, 5, 5, 0]}
            maxBarSize={32}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function IntelligenceLine({
  rows,
  xKey = "week",
  label,
  unit = "",
}: {
  rows: any[];
  xKey?: string;
  label: string;
  unit?: string;
}) {
  if (!rows.some(row => row.value !== null)) return <IntelligenceEmpty />;
  return (
    <div
      className="di-chart"
      role="img"
      aria-label={`${label}: ${rows.map(row => `${row[xKey]}: ${row.value ?? "—"} ${unit}`).join("; ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 16, right: 24, bottom: 12, left: 12 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 5"
            vertical={false}
          />
          <XAxis
            dataKey={xKey}
            tick={tick}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis tick={tick} axisLine={false} tickLine={false} width={70} />
          <Tooltip content={<IntelligenceTooltip unit={unit} />} />
          <Line
            dataKey="value"
            name={label}
            stroke={INTELLIGENCE_COLORS[1]}
            strokeWidth={3}
            dot={{ r: 3 }}
            activeDot={{ r: 6 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function IntelligenceDonut({
  rows,
  unit,
  label,
}: {
  rows: { name: string; value: number }[];
  unit: string;
  label: string;
}) {
  if (!rows.some(row => row.value > 0)) return <IntelligenceEmpty />;
  return (
    <div className="di-donut-layout">
      <div
        className="di-chart"
        role="img"
        aria-label={`${label}: ${rows.map(row => `${row.name}: ${row.value} ${unit}`).join("; ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<IntelligenceTooltip unit={unit} />} />
            <Pie
              data={rows}
              dataKey="value"
              nameKey="name"
              innerRadius="58%"
              outerRadius="84%"
              paddingAngle={3}
              stroke="var(--card)"
            >
              {rows.map((row, index) => (
                <Cell
                  key={row.name}
                  fill={INTELLIGENCE_COLORS[index % INTELLIGENCE_COLORS.length]}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="di-chart-key">
        {rows.map((row, index) => (
          <li key={row.name}>
            <i
              style={{
                background:
                  INTELLIGENCE_COLORS[index % INTELLIGENCE_COLORS.length],
              }}
            />
            <span>{row.name}</span>
            <b>
              {new Intl.NumberFormat(undefined, {
                maximumFractionDigits: 1,
              }).format(row.value)}{" "}
              {unit}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function IntelligenceStacks({
  rows,
  label,
  keys,
  percent = false,
}: {
  rows: any[];
  label: string;
  keys: { key: string; label: string }[];
  percent?: boolean;
}) {
  if (!rows.length) return <IntelligenceEmpty />;
  return (
    <div
      className="di-chart"
      role="img"
      aria-label={`${label}: ${rows.map(row => `${row.label}: ${keys.map(key => `${key.label} ${row[key.key] ?? "—"}`).join(", ")}${row.total !== undefined ? ` / ${row.total}` : ""}`).join("; ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 10, bottom: 12, right: 20, left: 8 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            horizontal={false}
            strokeDasharray="3 5"
          />
          <XAxis
            type="number"
            domain={percent ? [0, 100] : undefined}
            unit={percent ? "%" : undefined}
            tick={tick}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={150}
            tick={tick}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<IntelligenceTooltip unit={percent ? "%" : ""} />}
          />
          {keys.map((key, i) => (
            <Bar
              key={key.key}
              dataKey={key.key}
              name={key.label}
              fill={INTELLIGENCE_COLORS[i % INTELLIGENCE_COLORS.length]}
              stackId="progress"
              maxBarSize={28}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

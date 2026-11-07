import React, { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  buildOperationTemporalSeries,
  operationSettingsHref,
  type PerformanceSettings,
  type TemporalField,
  type TemporalRow,
} from "@/lib/operation-performance";
import {
  type OperationGrouping,
  type OperationReading,
} from "@/lib/operation-time-series";
import {
  operationPerformanceText,
  type PerformanceCopyKey,
} from "@/lib/operation-performance-copy";

type Props = {
  readings: OperationReading[];
  grouping: OperationGrouping;
  settings?: PerformanceSettings | null;
  canConfigure?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
};
type Series = { key: TemporalField; label: string; color: string };
export function OperationTemporalCharts({
  readings,
  grouping,
  settings,
  canConfigure = false,
  loading = false,
  error,
  onRetry,
}: Props) {
  const { language } = useLanguage();
  const copy = (key: PerformanceCopyKey) =>
    operationPerformanceText(key, language);
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const real = useMemo(
    () =>
      buildOperationTemporalSeries(
        readings.filter(row => !row.isDemo),
        grouping,
        settings,
        locale
      ),
    [readings, grouping, settings, locale]
  );
  const demo = useMemo(
    () =>
      buildOperationTemporalSeries(
        readings.filter(row => row.isDemo),
        grouping,
        settings,
        locale
      ),
    [readings, grouping, settings, locale]
  );
  const hourly = grouping === "hora";
  const fmt = (value: number | null) =>
    value === null
      ? "—"
      : new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(
          value
        );
  const energySeries: Series[] = [
    {
      key: hourly ? "sitePower" : "siteEnergy",
      label: "Site",
      color: "var(--chart-1)",
    },
    {
      key: hourly ? "itPower" : "itEnergy",
      label: language === "en" ? "IT" : "TI",
      color: "var(--chart-2)",
    },
  ];
  const waterSeries: Series[] = [
    { key: "waterM3", label: copy("measuredWater"), color: "var(--chart-1)" },
    {
      key: "potableWaterM3",
      label: copy("potableWater"),
      color: "var(--chart-2)",
    },
    {
      key: "industrialWaterM3",
      label: copy("industrialWater"),
      color: "var(--chart-3)",
    },
  ];
  const carbonSeries: Series[] = [
    { key: "carbonKg", label: copy("carbon"), color: "var(--chart-3)" },
  ];
  const chartGroups = [
    {
      id: "energy",
      title: copy(hourly ? "power" : "energy"),
      unit: hourly ? "kW" : "kWh",
      series: energySeries,
      note: copy("gaps"),
      empty: copy("empty"),
    },
    {
      id: "water",
      title: copy("water"),
      unit: "m³",
      series: waterSeries,
      note: copy("waterNote"),
      empty: copy(hourly ? "hourlyDaily" : "empty"),
    },
    {
      id: "carbon",
      title: copy("carbon"),
      unit: "kg CO₂e",
      series: carbonSeries,
      note: copy("carbonNote"),
      empty: copy(hourly ? "hourlyDaily" : "factorMissing"),
    },
  ];
  function plot(
    points: TemporalRow[],
    series: Series[],
    unit: string,
    demoPlot: boolean
  ) {
    return (
      <div
        className="h-64 w-full min-w-0"
        data-testid={
          demoPlot ? "operation-demo-timeline" : "operation-measured-timeline"
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            accessibilityLayer
            data={points}
            margin={{ top: 10, right: 12, bottom: 20, left: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              minTickGap={36}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={value => String(value).replace(/\/(\d{4})$/, "")}
            />
            <YAxis
              width={65}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={value =>
                new Intl.NumberFormat(locale, {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(value)
              }
              label={{
                value: unit,
                angle: -90,
                position: "insideLeft",
                fill: "var(--muted-foreground)",
                fontSize: 11,
              }}
            />
            <Tooltip
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg">
                    <strong>{label}</strong>
                    {payload
                      .filter(
                        item => item.value !== null && item.value !== undefined
                      )
                      .map(item => (
                        <p key={String(item.dataKey)} className="mt-1">
                          {item.name}: {fmt(Number(item.value))} {unit}
                        </p>
                      ))}
                  </div>
                ) : null
              }
            />
            <Legend
              wrapperStyle={{ fontSize: 12, color: "var(--foreground)" }}
            />
            {series.map(item => (
              <Line
                key={item.key}
                type="linear"
                dataKey={item.key}
                name={item.label}
                stroke={item.color}
                strokeWidth={2.5}
                strokeDasharray={demoPlot ? "5 4" : undefined}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }
  return (
    <section
      className="space-y-4"
      aria-label={copy("timeline")}
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="stand-kicker text-primary">{copy("measured")}</p>
          <h2 className="mt-1 text-lg font-semibold text-foreground">
            {copy("timeline")}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {copy("timelineNote")}
          </p>
        </div>
        {canConfigure && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={operationSettingsHref("eficiencia")}>
                <Settings2 size={16} />
                {copy("settings")}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={operationSettingsHref("fontes")}>{copy("sources")}</a>
            </Button>
          </div>
        )}
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/35 bg-destructive/5 p-4 text-sm"
        >
          <p>{copy("error")}</p>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={onRetry}
            >
              {copy("retry")}
            </Button>
          )}
        </div>
      )}
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {copy("loading")}
        </p>
      )}
      {(real.truncated || demo.truncated) && (
        <p role="alert" className="text-sm text-muted-foreground">
          {copy("limited")}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-3">
        {chartGroups.map(group => {
          const realSeries = group.series.filter(series =>
            real.points.some(point => point[series.key] !== null)
          );
          const demoSeries = group.series.filter(series =>
            demo.points.some(point => point[series.key] !== null)
          );
          const available = realSeries.length > 0 || demoSeries.length > 0;
          const populated = real.points.filter(point =>
            realSeries.some(series => point[series.key] !== null)
          ).length;
          return (
            <Card
              key={group.id}
              className="min-w-0 overflow-hidden border-border bg-card text-card-foreground"
            >
              <CardHeader className="border-b border-border bg-muted/15">
                <CardTitle className="text-base">{group.title}</CardTitle>
                <p className="text-xs leading-5 text-muted-foreground">
                  {group.note}
                </p>
                {group.id === "carbon" && real.factor !== null && (
                  <p className="text-xs text-muted-foreground">
                    {copy("factor")}: {fmt(real.factor)} kg CO₂e/kWh ·{" "}
                    {copy(real.illustrative ? "illustrative" : "configured")}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-3 p-3 sm:p-4">
                {realSeries.length > 0 && (
                  <>
                    <p className="text-xs text-muted-foreground">
                      {copy("measured")} · {copy("count")}: {populated}
                    </p>
                    {plot(real.points, realSeries, group.unit, false)}
                  </>
                )}
                {demoSeries.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-dashed border-border p-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {copy("demoNote")}
                    </p>
                    {plot(demo.points, demoSeries, group.unit, true)}
                  </div>
                )}
                {!available && (
                  <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-5 text-center">
                    <Activity className="size-6 text-muted-foreground" />
                    <p role="status" className="text-sm text-muted-foreground">
                      {loading ? copy("loading") : group.empty}
                    </p>
                  </div>
                )}
                {available && (
                  <details className="rounded-lg border border-border p-3">
                    <summary className="cursor-pointer text-sm font-medium">
                      {copy("dataTable")}
                    </summary>
                    <div className="mt-3 max-h-64 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <caption className="sr-only">
                          {copy("valueTable")}
                        </caption>
                        <thead>
                          <tr>
                            <th className="p-2">{copy("period")}</th>
                            {group.series.map(series => (
                              <th className="p-2" key={series.key}>
                                {series.label} · {group.unit}
                              </th>
                            ))}
                            <th className="p-2">{copy("sources")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            { data: real.points, label: copy("measured") },
                            { data: demo.points, label: copy("demo") },
                          ].flatMap(source =>
                            source.data.map(point => (
                              <tr
                                className="border-t border-border"
                                key={`${source.label}:${point.at}`}
                              >
                                <td className="whitespace-nowrap p-2">
                                  {point.date}
                                </td>
                                {group.series.map(series => (
                                  <td className="p-2" key={series.key}>
                                    {point[series.key] === null
                                      ? "—"
                                      : fmt(point[series.key])}
                                  </td>
                                ))}
                                <td className="p-2">{source.label}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{copy("gaps")}</p>
    </section>
  );
}

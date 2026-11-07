import React, { useMemo, useState } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Droplets, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  buildPueWuePairs,
  operationSettingsHref,
  type PerformanceSettings,
} from "@/lib/operation-performance";
import {
  operationReadingNumber,
  type OperationReading,
} from "@/lib/operation-time-series";
import {
  operationPerformanceText,
  type PerformanceCopyKey,
} from "@/lib/operation-performance-copy";

type Props = {
  readings: OperationReading[];
  settings?: PerformanceSettings | null;
  canConfigure?: boolean;
  onWater?: () => void;
  allowDetailed?: boolean;
  loading?: boolean;
};
export function OperationPueWueChart({
  readings,
  settings,
  canConfigure = false,
  onWater,
  allowDetailed = false,
  loading = false,
}: Props) {
  const { language } = useLanguage();
  const copy = (key: PerformanceCopyKey) =>
    operationPerformanceText(key, language);
  const locale = language === "en" ? "en-GB" : "pt-PT";
  const wueUnit = language === "en" ? "L/kWh IT" : "L/kWh TI";
  const [resolution, setResolution] = useState<"diario" | "quinze_minutos">(
    "diario"
  );
  const granularity = allowDetailed ? resolution : "diario";
  const pairs = useMemo(
    () => buildPueWuePairs(readings, granularity),
    [readings, granularity]
  );
  const real = pairs.filter(point => !point.isDemo);
  const demo = pairs.filter(point => point.isDemo);
  const targetPueValue = operationReadingNumber(
    settings?.targetPue ?? settings?.maxPue
  );
  const targetPue =
    targetPueValue !== null && targetPueValue > 0 ? targetPueValue : null;
  const targetWueValue = operationReadingNumber(settings?.targetWueLkwh);
  const targetWue =
    targetWueValue !== null && targetWueValue >= 0 ? targetWueValue : null;
  const fmt = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value);
  const date = (at: number) =>
    new Intl.DateTimeFormat(
      locale,
      granularity === "diario"
        ? { dateStyle: "medium", timeZone: "UTC" }
        : { dateStyle: "medium", timeStyle: "short" }
    ).format(at);
  return (
    <article
      className="od-panel od-wue-panel min-w-0"
      aria-label={copy("pueTitle")}
      aria-busy={loading}
    >
      <div className="od-panel-heading">
        <p className="od-eyebrow">{copy("pueEyebrow")}</p>
        <h3>{copy("pueTitle")}</h3>
        <p>{copy("pueNote")}</p>
        {allowDetailed && (
          <div
            className="mt-3 flex flex-wrap gap-2"
            role="group"
            aria-label={copy("period")}
          >
            <Button
              size="sm"
              variant={granularity === "diario" ? "default" : "outline"}
              aria-pressed={granularity === "diario"}
              onClick={() => setResolution("diario")}
            >
              {copy("daily")}
            </Button>
            <Button
              size="sm"
              variant={granularity === "quinze_minutos" ? "default" : "outline"}
              aria-pressed={granularity === "quinze_minutos"}
              onClick={() => setResolution("quinze_minutos")}
            >
              {copy("detailed")}
            </Button>
          </div>
        )}
      </div>
      {allowDetailed && granularity === "quinze_minutos" && (
        <p className="px-4 pb-3 text-xs text-muted-foreground">
          {copy("detailWindow")}
        </p>
      )}
      {pairs.length > 0 ? (
        <>
          <div className="od-chart" data-testid="operation-pue-wue-plot">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                accessibilityLayer
                margin={{ top: 18, right: 18, bottom: 36, left: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="PUE"
                  domain={["auto", "auto"]}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={fmt}
                  label={{
                    value: "PUE",
                    position: "bottom",
                    offset: 12,
                    fill: "var(--foreground)",
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="WUE"
                  domain={["auto", "auto"]}
                  width={70}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={fmt}
                  label={{
                    value: `WUE · ${wueUnit}`,
                    angle: -90,
                    position: "insideLeft",
                    fill: "var(--foreground)",
                    fontSize: 12,
                  }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    const point = payload?.[0]?.payload;
                    return active && point ? (
                      <div className="od-tooltip">
                        <strong>{date(point.at)}</strong>
                        <p>PUE: {fmt(point.x)}</p>
                        <p>
                          WUE: {fmt(point.y)} {wueUnit}
                        </p>
                        <p>
                          {point.isDemo ? copy("demo") : copy("measured")} ·{" "}
                          {point.wueSource === "calculated"
                            ? copy("calculated")
                            : copy("reported")}
                        </p>
                      </div>
                    ) : null;
                  }}
                />
                {real.length > 0 && (
                  <Scatter
                    name={copy("measured")}
                    data={real}
                    fill="var(--chart-1)"
                    isAnimationActive={false}
                  />
                )}
                {demo.length > 0 && (
                  <Scatter
                    name={copy("demo")}
                    data={demo}
                    fill="var(--chart-4)"
                    shape="diamond"
                    isAnimationActive={false}
                  />
                )}
                {targetPue !== null && (
                  <ReferenceLine
                    ifOverflow="extendDomain"
                    x={targetPue}
                    stroke="var(--chart-3)"
                    strokeDasharray="5 4"
                  />
                )}
                {targetWue !== null && (
                  <ReferenceLine
                    ifOverflow="extendDomain"
                    y={targetWue}
                    stroke="var(--chart-4)"
                    strokeDasharray="5 4"
                  />
                )}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="od-legend">
            <span>
              {real.length} {copy("measured")} · {demo.length} {copy("demo")} ·{" "}
              {copy(granularity === "diario" ? "dailyPairs" : "detailedPairs")}
            </span>
            <span>
              {targetPue !== null || targetWue !== null
                ? `${copy("goals")}: PUE ${targetPue === null ? "—" : fmt(targetPue)} · WUE ${targetWue === null ? "—" : fmt(targetWue)} ${wueUnit}`
                : copy("noGoals")}
            </span>
          </div>
          <details className="mx-4 mb-4 rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">
              {copy("dataTable")}
            </summary>
            <div className="mt-3 max-h-64 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th className="p-2">{copy("period")}</th>
                    <th className="p-2">PUE</th>
                    <th className="p-2">WUE · {wueUnit}</th>
                    <th className="p-2">{copy("sources")}</th>
                  </tr>
                </thead>
                <tbody>
                  {pairs.map(point => (
                    <tr
                      key={`${point.at}:${point.isDemo}`}
                      className="border-t border-border"
                    >
                      <td className="p-2">{date(point.at)}</td>
                      <td className="p-2">{fmt(point.x)}</td>
                      <td className="p-2">{fmt(point.y)}</td>
                      <td className="p-2">
                        {point.isDemo ? copy("demo") : copy("measured")} ·{" "}
                        {copy(
                          point.wueSource === "calculated"
                            ? "calculated"
                            : "reported"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <div className="od-empty">
          <Droplets size={32} />
          <p role="status">{loading ? copy("loading") : copy("pueEmpty")}</p>
          {onWater && (
            <Button variant="outline" onClick={onWater}>
              {copy("recorded")}
            </Button>
          )}
        </div>
      )}
      <div className="od-panel-footer">
        <span>
          {settings?.configurationMode === "illustrative"
            ? copy("illustrativeGoals")
            : language === "en"
              ? "PUE = kWh site / kWh IT · WUE = L / kWh IT"
              : "PUE = kWh site / kWh TI · WUE = L / kWh TI"}
        </span>
        {canConfigure && (
          <Button asChild size="sm" variant="ghost">
            <a href={operationSettingsHref("eficiencia")}>
              <Settings2 size={16} />
              {copy("settings")}
            </a>
          </Button>
        )}
      </div>
    </article>
  );
}

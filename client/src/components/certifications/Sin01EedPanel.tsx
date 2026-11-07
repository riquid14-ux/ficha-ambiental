import React from "react";
import { useState } from "react";
import {
  emptySin01Month,
  type Sin01MonthlyField,
  type Sin01State,
} from "@shared/sin01-certifications";
import { monthlySin01Metrics } from "@shared/sin01-certification-calculations";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  sin01T,
  sin01Number,
  sin01Months,
  sin01FieldLabels,
  type Sin01TextKey,
} from "@/lib/sin01-certifications-text";
import {
  Sin01Panel,
  Sin01Notice,
  Sin01Metric,
  Sin01Field,
  Sin01Select,
  Sin01Notes,
  sin01NumericInput,
  sin01AnnualDisplay,
  Sin01CsvExport,
  type Sin01PanelProps,
} from "./Sin01Common";
import { Sin01CheckPanel } from "./Sin01CheckPanel";
import { Sin01EedGuideBar } from "./Sin01EedGuideBar";
const groups: { title: Sin01TextKey; fields: Sin01MonthlyField[] }[] = [
  {
    title: "energy",
    fields: [
      "totalKwh",
      "itKwh",
      "gridKwh",
      "onSiteRenewableKwh",
      "generatorKwh",
      "renewableKwh",
      "reusedHeatKwh",
    ],
  },
  {
    title: "water",
    fields: [
      "waterM3",
      "freshWaterM3",
      "potableWaterM3",
      "seawaterM3",
      "reusedWaterM3",
    ],
  },
  {
    title: "itCapacity",
    fields: [
      "networkTb",
      "storagePb",
      "installedServers",
      "installedRacks",
      "floorAreaM2",
      "itPowerKw",
    ],
  },
  {
    title: "cooling",
    fields: [
      "temperatureC",
      "humidityPercent",
      "coolingInC",
      "coolingOutC",
      "co2Ppm",
      "tvocUgM3",
    ],
  },
  { title: "waste", fields: ["wasteKg", "divertedWasteKg"] },
];
export function Sin01EedPanel({
  state,
  language,
  disabled,
  onChange,
  year,
}: Sin01PanelProps & { year: number }) {
  const t = sin01T(language);
  const labels = sin01Months(language);
  const [selectedMonth, setSelectedMonth] = useState(1);
  const [chartMetric, setChartMetric] = useState<"pue" | "freshWaterWue">(
    "pue"
  );
  const a = sin01AnnualDisplay(state);
  const month =
    state.months.find(m => m.month === selectedMonth) ??
    emptySin01Month(selectedMonth);
  const updateMonth = (patch: Partial<typeof month>) =>
    onChange({
      ...state,
      months: state.months.some(m => m.month === selectedMonth)
        ? state.months.map(m =>
            m.month === selectedMonth ? { ...m, ...patch } : m
          )
        : [...state.months, { ...month, ...patch }].sort(
            (a, b) => a.month - b.month
          ),
    });
  const chartData = Array.from({ length: 12 }, (_, i) => {
    const m =
      state.months.find(m => m.month === i + 1) ?? emptySin01Month(i + 1);
    return { name: labels[i], ...monthlySin01Metrics(m) };
  });
  const chartHasData = chartData.some(d => d[chartMetric] !== null);
  const monthly = monthlySin01Metrics(month);
  const setInstallation = (patch: Partial<Sin01State["installation"]>) =>
    onChange({ ...state, installation: { ...state.installation, ...patch } });
  const selectMissingMonth = (value: number) => {
    setSelectedMonth(value);
    requestAnimationFrame(() => {
      const editor = document.getElementById("sin01-month-editor");
      editor?.scrollIntoView?.({ block: "start" });
      editor?.focus({ preventScroll: true });
    });
  };
  return (
    <div className="sin01-stack" data-testid="sin01-eed-panel">
      <Sin01Panel
        title={t("metrics")}
        description={t("annualNote")}
        actions={
          <Sin01CsvExport state={state} year={year} language={language} />
        }
      >
        <div className="sin01-kpi-grid">
          <Sin01Metric
            label="PUE"
            value={sin01Number(a.pue, language, 3)}
            detail={`${a.completeEnergyMonths}/12 ${t("energyCoverage")}`}
          />
          <Sin01Metric
            label={t("freshwaterWue")}
            value={sin01Number(a.freshWaterWue, language, 3)}
            unit="L/kWh"
            detail={`${a.completeFreshWaterMonths}/12 ${t("waterCoverage")}`}
          />
          <Sin01Metric
            label={`REF · ${t("renewable")}`}
            value={sin01Number(
              a.ref === null ? null : a.ref * 100,
              language,
              1
            )}
            unit="%"
            detail={`${a.completeRenewableMonths}/12`}
          />
          <Sin01Metric
            label={`ERF · ${t("reusedHeat")}`}
            value={sin01Number(
              a.erf === null ? null : a.erf * 100,
              language,
              1
            )}
            unit="%"
            detail={`${a.completeReuseMonths}/12`}
          />
        </div>
        <p className="sin01-muted">{t("exportHelp")}</p>
        <Sin01Notice>
          <strong>{t("guideSimulation")}</strong>
          <p>{t("guidePending")}</p>
        </Sin01Notice>
        <div className="sin01-guide-bars">
          {(["pue", "wue"] as const).map(metric => (
            <Sin01EedGuideBar
              key={metric}
              state={state}
              metric={metric}
              language={language}
              onSelectMonth={selectMissingMonth}
            />
          ))}
        </div>
      </Sin01Panel>
      <Sin01Panel title={t("coverage")} description={t("coverageHelp")}>
        <div className="sin01-month-slots">
          {chartData.map((m, i) => {
            const record = state.months.find(r => r.month === i + 1);
            const hasAny =
              !!record &&
              groups.some(g => g.fields.some(k => record[k] !== null));
            const filled = m.pue !== null;
            return (
              <button
                key={i}
                type="button"
                className={`${selectedMonth === i + 1 ? "is-selected" : ""} ${filled ? "is-filled" : hasAny ? "is-partial" : "is-empty"}`}
                onClick={() => setSelectedMonth(i + 1)}
                aria-label={`${labels[i]} · ${t(filled ? "complete" : hasAny ? "partial" : "noData")}`}
                aria-pressed={selectedMonth === i + 1}
              >
                <span>{labels[i]}</span>
                <i aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </Sin01Panel>
      <Sin01Panel
        title={t("monthlyTrend")}
        actions={
          <Sin01Select
            label={t("measured")}
            value={chartMetric}
            onChange={v => setChartMetric(v as typeof chartMetric)}
            options={[
              { value: "pue", label: "PUE" },
              { value: "freshWaterWue", label: "WUE (L/kWh)" },
            ]}
          />
        }
      >
        <div className="sin01-chart" role="img" aria-label={t("monthlyTrend")}>
          {chartHasData ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart
                data={chartData}
                margin={{ top: 12, right: 20, bottom: 8, left: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 13 }} />
                <YAxis
                  domain={chartMetric === "pue" ? [1, "auto"] : [0, "auto"]}
                  tick={{ fontSize: 13 }}
                  width={45}
                />
                <Tooltip
                  formatter={(value: number) => sin01Number(value, language, 3)}
                  contentStyle={{
                    background: "var(--card)",
                    color: "var(--card-foreground)",
                    borderColor: "var(--border)",
                  }}
                />
                <Legend />
                <Line
                  type="linear"
                  dataKey={chartMetric}
                  name={chartMetric === "pue" ? "PUE" : "WUE (L/kWh)"}
                  stroke="var(--sin01-deep)"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="sin01-chart-empty">{t("chartEmpty")}</p>
          )}
        </div>
      </Sin01Panel>
      <div id="sin01-month-editor" tabIndex={-1}>
        <Sin01Panel
          title={`${t("monthEditor")} · ${labels[selectedMonth - 1]} ${year}`}
        >
          <div className="sin01-inline-metrics">
            PUE: {sin01Number(monthly.pue, language, 3)} · WUE:{" "}
            {sin01Number(monthly.freshWaterWue, language, 3)} L/kWh ·{" "}
            {t("totalWaterWue")}: {sin01Number(monthly.wue, language, 3)} L/kWh
          </div>
          <fieldset disabled={disabled} className="sin01-stack">
            {groups.map((group, index) => (
              <details
                className="sin01-details"
                key={group.title}
                open={index === 0 || undefined}
              >
                <summary>
                  {t(group.title)}{" "}
                  <small>
                    {group.fields.filter(k => month[k] !== null).length}/
                    {group.fields.length}
                  </small>
                </summary>
                <div className="sin01-form-grid">
                  {group.fields.map(field => {
                    const info = sin01FieldLabels[field];
                    const temperature = [
                      "temperatureC",
                      "coolingInC",
                      "coolingOutC",
                    ].includes(field);
                    return (
                      <Sin01Field
                        key={field}
                        label={`${info[language === "en" ? 1 : 0]}${info[2] ? ` (${info[2]})` : ""}`}
                        numeric
                        min={temperature ? -50 : 0}
                        max={
                          temperature
                            ? 100
                            : field === "humidityPercent"
                              ? 100
                              : undefined
                        }
                        value={month[field]}
                        onChange={v =>
                          updateMonth({ [field]: sin01NumericInput(v) })
                        }
                      />
                    );
                  })}
                </div>
              </details>
            ))}
            <Sin01Notes
              label={t("monthNote")}
              value={month.note}
              onChange={note => updateMonth({ note })}
            />
          </fieldset>
        </Sin01Panel>
      </div>
      <Sin01Panel title={t("installation")}>
        <details className="sin01-details">
          <summary>{t("installation")}</summary>
          <fieldset disabled={disabled} className="sin01-form-grid">
            {(
              [
                "name",
                "operator",
                "location",
                "contact",
                "operationStart",
                "dcType",
                "tier",
                "redundancy",
              ] as const
            ).map(key => (
              <Sin01Field
                key={key}
                label={t(key)}
                value={state.installation[key]}
                onChange={value => setInstallation({ [key]: value })}
              />
            ))}
            {(["installedItKw", "floorAreaM2"] as const).map(key => (
              <Sin01Field
                key={key}
                label={t(key)}
                numeric
                value={state.installation[key]}
                onChange={v => setInstallation({ [key]: sin01NumericInput(v) })}
              />
            ))}
            <Sin01Notes
              label={t("notes")}
              value={state.installation.note}
              onChange={note => setInstallation({ note })}
            />
          </fieldset>
        </details>
        <details className="sin01-details">
          <summary>{t("moreFields")}</summary>
          <p className="sin01-muted">{t("moreFieldsHelp")}</p>
        </details>
      </Sin01Panel>
      <Sin01CheckPanel
        state={state}
        language={language}
        disabled={disabled}
        onChange={onChange}
        regime="eed"
        title={t("eedReport")}
      />
    </div>
  );
}

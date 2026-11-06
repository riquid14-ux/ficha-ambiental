import React from "react";
import type { ReactNode } from "react";
import {
  sin01MonthlyFields,
  type Sin01State,
  type Sin01Check,
  type Sin01Evidence,
} from "@shared/sin01-certifications";
import {
  annualSin01Metrics,
  deadlinesSin01,
} from "@shared/sin01-certification-calculations";
import {
  sin01T,
  sin01Number,
  sin01FieldLabels,
  type Sin01Language,
} from "@/lib/sin01-certifications-text";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Download, CalendarDays } from "lucide-react";
export type Sin01PanelProps = {
  state: Sin01State;
  language: Sin01Language;
  disabled: boolean;
  onChange: (state: Sin01State) => void;
};
export function Sin01Panel({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="sin01-panel">
      <div className="sin01-panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p className="sin01-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
export function Sin01Notice({
  children,
  danger = false,
}: {
  children?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className={`sin01-notice ${danger ? "sin01-danger" : ""}`}>
      {children}
    </div>
  );
}
export function Sin01Field({
  label,
  value,
  onChange,
  numeric = false,
  min = 0,
  max,
  step = "any",
  type,
  disabled = false,
}: {
  label: string;
  value: string | number | null;
  onChange: (value: string) => void;
  numeric?: boolean;
  min?: number;
  max?: number;
  step?: string;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <label className="sin01-field">
      <span>{label}</span>
      <Input
        type={numeric ? "number" : (type ?? "text")}
        min={numeric ? min : undefined}
        max={max}
        step={numeric ? step : undefined}
        value={value ?? ""}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
      />
    </label>
  );
}
export function Sin01Select({
  label,
  value,
  onChange,
  options,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string; disabled?: boolean }[];
  disabled?: boolean;
}) {
  return (
    <label className="sin01-field">
      <span>{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
      >
        {options.map(o => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Sin01Notes({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="sin01-field sin01-wide">
      <span>{label}</span>
      <Textarea
        rows={3}
        maxLength={2000}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
    </label>
  );
}
export const sin01NumericInput = (value: string): number | null =>
  value.trim() === "" ? null : Number(value);
export function sin01AnnualDisplay(state: Sin01State) {
  const values = annualSin01Metrics(state);
  return {
    ...values,
    pue: values.completeEnergyMonths === 12 ? values.pue : null,
    wue: values.completeWaterMonths === 12 ? values.wue : null,
    freshWaterWue:
      values.completeFreshWaterMonths === 12 ? values.freshWaterWue : null,
    ref: values.completeRenewableMonths === 12 ? values.ref : null,
    erf: values.completeReuseMonths === 12 ? values.erf : null,
  };
}
export function Sin01Metric({
  label,
  value,
  unit,
  detail,
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
}) {
  return (
    <div className="sin01-metric">
      <p>{label}</p>
      <div>
        <strong>{value}</strong>
        {unit && <span>{unit}</span>}
      </div>
      {detail && <small>{detail}</small>}
    </div>
  );
}
export function Sin01EvidenceSelect({
  evidence,
  value,
  onChange,
  label,
  language,
}: {
  evidence: Sin01Evidence[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  language: Sin01Language;
}) {
  const t = sin01T(language);
  return (
    <Sin01Select
      label={label ?? t("proof")}
      value={value}
      onChange={onChange}
      options={[
        { value: "", label: t("none") },
        ...evidence.map(e => ({ value: e.id, label: e.title })),
      ]}
    />
  );
}
export function Sin01Calendar({
  year,
  language,
  now,
}: {
  year: number;
  language: Sin01Language;
  now?: number;
}) {
  const t = sin01T(language);
  const deadlines = deadlinesSin01(year, now);
  const labels: Record<string, string> = {
    "cele-rea": t("rea"),
    "eed-report": t("eedReport"),
    "cele-surrender": t("surrender"),
  };
  const next = deadlines.find(d => d.daysRemaining >= 0);
  return (
    <Sin01Panel title={t("calendar")} description={t("deadlinesHelp")}>
      <div className="sin01-calendar">
        {deadlines.map(d => (
          <article key={d.id} className={d.id === next?.id ? "is-next" : ""}>
            <div>
              <CalendarDays size={18} />
              <span>{d.regime}</span>
              {d.id === next?.id && <b>{t("nextDeadline")}</b>}
            </div>
            <h3>{labels[d.id]}</h3>
            <time dateTime={new Date(d.dueAt).toISOString()}>
              {new Intl.DateTimeFormat(language === "en" ? "en-GB" : "pt-PT", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(d.dueAt))}
            </time>
            <p>
              {sin01Number(Math.abs(d.daysRemaining), language, 0)}{" "}
              {t(d.daysRemaining < 0 ? "overdue" : "days")}
            </p>
          </article>
        ))}
      </div>
    </Sin01Panel>
  );
}
function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}
export function sin01WorkingCsv(state: Sin01State, year: number): string {
  const header = [
    "project",
    "dataYear",
    "month",
    ...sin01MonthlyFields.map(
      k => `${k}${sin01FieldLabels[k][2] ? ` (${sin01FieldLabels[k][2]})` : ""}`
    ),
    "note",
  ];
  const rows = Array.from({ length: 12 }, (_, i) => {
    const month = state.months.find(m => m.month === i + 1);
    return [
      "SIN01",
      year,
      i + 1,
      ...sin01MonthlyFields.map(k => month?.[k] ?? null),
      month?.note ?? "",
    ]
      .map(csvCell)
      .join(",");
  });
  return (
    "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n") + "\r\n"
  );
}
export function Sin01CsvExport({
  state,
  year,
  language,
}: {
  state: Sin01State;
  year: number;
  language: Sin01Language;
}) {
  const t = sin01T(language);
  return (
    <Button
      variant="outline"
      onClick={() => {
        const url = URL.createObjectURL(
          new Blob([sin01WorkingCsv(state, year)], {
            type: "text/csv;charset=utf-8",
          })
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = `SIN01-${year}-working.csv`;
        a.dataset.sin01Download = "true";
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      <Download size={16} />
      {t("exportCsv")}
    </Button>
  );
}
export function sin01CheckCanValidate(
  check: Sin01Check,
  evidence: Sin01Evidence[]
): boolean {
  return check.evidenceIds.some(id => evidence.some(e => e.id === id));
}

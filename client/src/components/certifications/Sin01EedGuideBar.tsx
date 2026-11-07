import React from "react";
import {
  eedGuideBands,
  eedGuideClass,
  monthlySin01Metrics,
} from "@shared/sin01-certification-calculations";
import { emptySin01Month, type Sin01State } from "@shared/sin01-certifications";
import {
  sin01T,
  sin01Number,
  sin01Months,
  type Sin01Language,
} from "@/lib/sin01-certifications-text";
import { sin01AnnualDisplay } from "./Sin01Common";

export function Sin01EedGuideBar({
  state,
  metric,
  language,
  compact = false,
  onSelectMonth,
}: {
  state: Sin01State;
  metric: "pue" | "wue";
  language: Sin01Language;
  compact?: boolean;
  onSelectMonth?: (month: number) => void;
}) {
  const t = sin01T(language);
  const annual = sin01AnnualDisplay(state);
  const value = metric === "pue" ? annual.pue : annual.freshWaterWue;
  const coverage =
    metric === "pue"
      ? annual.completeEnergyMonths
      : annual.completeFreshWaterMonths;
  const label = metric === "pue" ? "PUE" : t("freshwaterWue");
  const unit = metric === "pue" ? "" : " L/kWh";
  const guide = eedGuideClass(value, metric);
  const bands = eedGuideBands(metric);
  const months = sin01Months(language);
  const missingMonths = Array.from({ length: 12 }, (_, i) => i + 1).filter(
    month => {
      const record =
        state.months.find(m => m.month === month) ?? emptySin01Month(month);
      const measured = monthlySin01Metrics(record);
      return (
        (metric === "pue" ? measured.pue : measured.freshWaterWue) === null
      );
    }
  );
  const interval = (band: (typeof bands)[number]) =>
    band.upper === null
      ? `> ${sin01Number(band.lower, language, 3)}${unit}`
      : `${band.lowerInclusive ? "≥" : ">"} ${sin01Number(band.lower, language, 3)} · ≤ ${sin01Number(band.upper, language, 3)}${unit}`;
  return (
    <section
      className={`sin01-guide-bar ${compact ? "is-compact" : ""}`}
      aria-label={`${label} · ${t("guideBar")}`}
      data-testid={`sin01-guide-${metric}`}
    >
      <div className="sin01-guide-bar-head">
        <strong>{label}</strong>
        <span>
          {sin01Number(value, language, 3)}
          {unit} · {coverage}/12
        </span>
      </div>
      <ol
        className={`sin01-guide-scale ${guide ? "" : "is-unknown"}`}
        aria-label={t("guideSimulation")}
      >
        {bands.map((band, index) => (
          <li
            key={band.letter}
            className={guide?.letter === band.letter ? "is-current" : ""}
            style={
              {
                "--sin01-guide-band": `var(--sin01-guide-${index})`,
              } as React.CSSProperties
            }
            title={`${label} ${band.letter}: ${interval(band)}`}
            aria-current={guide?.letter === band.letter ? "true" : undefined}
          >
            <span>{band.letter}</span>
            {guide?.letter === band.letter && (
              <span className="sin01-guide-pointer" aria-hidden="true">
                ▲
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="sin01-guide-result">
        {guide ? `${t("guideClass")}: ${guide.letter}` : t("guideMissing")}
      </p>
      {!compact && (
        <details className="sin01-details">
          <summary>
            {t("guideThresholds")} · {label}
          </summary>
          <p className="sin01-muted">{t("guideBarHelp")}</p>
          <p className="sin01-muted">
            {t(metric === "pue" ? "guideFormulaPue" : "guideFormulaWue")}
          </p>
          <dl className="sin01-guide-band-list">
            {bands.map(band => (
              <div key={band.letter}>
                <dt>{band.letter}</dt>
                <dd>{interval(band)}</dd>
              </div>
            ))}
          </dl>
          {guide?.gap != null && (
            <p className="sin01-muted">
              {t("classDistance")}: {sin01Number(guide.gap, language, 3)}
              {unit} · ≤ {sin01Number(guide.nextThreshold, language, 3)}
              {unit}
            </p>
          )}
          {!!missingMonths.length && (
            <div className="sin01-guide-gaps">
              <p>
                {t("guideMonthGaps")} ({missingMonths.length})
              </p>
              <div className="sin01-actions">
                {missingMonths.map(month =>
                  onSelectMonth ? (
                    <button
                      type="button"
                      key={month}
                      onClick={() => onSelectMonth(month)}
                    >
                      {months[month - 1]}
                    </button>
                  ) : (
                    <span key={month}>{months[month - 1]}</span>
                  )
                )}
              </div>
            </div>
          )}
        </details>
      )}
    </section>
  );
}

import React from "react";
import { useState } from "react";
import { sin01LeedPoints, type Sin01State } from "@shared/sin01-certifications";
import { leedSin01Summary } from "@shared/sin01-certification-calculations";
import { sin01T, sin01Number } from "@/lib/sin01-certifications-text";
import { Button } from "@/components/ui/button";
import {
  Sin01Panel,
  Sin01Metric,
  Sin01Field,
  Sin01Select,
  Sin01Notice,
  Sin01EvidenceSelect,
  sin01NumericInput,
  type Sin01PanelProps,
} from "./Sin01Common";
import { Sin01CheckPanel } from "./Sin01CheckPanel";
export function Sin01LeedPanel({
  state,
  language,
  disabled,
  onChange,
}: Sin01PanelProps) {
  const t = sin01T(language);
  const summary = leedSin01Summary(state);
  const [scenario, setScenario] = useState<Partial<Sin01State["leedScores"]>>(
    {}
  );
  const scenarioSummary = leedSin01Summary({
    ...state,
    leedScores: { ...state.leedScores, ...scenario },
  });
  const setInstallation = (patch: Partial<Sin01State["installation"]>) =>
    onChange({ ...state, installation: { ...state.installation, ...patch } });
  const level = (value: string | null) =>
    value === "Uncertified" ? t("notCertified") : (value ?? t("pending"));
  return (
    <div className="sin01-stack" data-testid="sin01-leed-panel">
      <Sin01Panel title={t("leedTitle")} description={t("leedHelp")}>
        <fieldset disabled={disabled} className="sin01-form-grid">
          <Sin01Select
            label={t("version")}
            value={state.installation.leedVersion}
            onChange={v => setInstallation({ leedVersion: v as "v4.1" | "v5" })}
            options={[
              { value: "v4.1", label: "LEED O+M v4.1" },
              { value: "v5", label: "LEED O+M v5" },
            ]}
          />
          <Sin01Select
            label={t("target")}
            value={state.installation.leedTarget}
            onChange={v =>
              setInstallation({
                leedTarget: v as Sin01State["installation"]["leedTarget"],
              })
            }
            options={["Certified", "Silver", "Gold", "Platinum"].map(value => ({
              value,
              label: value,
            }))}
          />
          <Sin01Select
            label={t("scoreSource")}
            value={state.installation.leedScoreSource}
            onChange={v =>
              setInstallation({ leedScoreSource: v as "estimate" | "arc" })
            }
            options={[
              { value: "estimate", label: t("estimate") },
              { value: "arc", label: t("arc") },
            ]}
          />
          <Sin01Field
            label={t("scoreDate")}
            value={state.installation.leedScoreDate}
            type="date"
            onChange={leedScoreDate => setInstallation({ leedScoreDate })}
          />
          <Sin01Field
            label={t("arcProjectId")}
            value={state.installation.arcProjectId}
            onChange={arcProjectId => setInstallation({ arcProjectId })}
          />
          <Sin01EvidenceSelect
            label={t("certificate")}
            value={state.installation.officialCertificateEvidenceId}
            evidence={state.evidence}
            language={language}
            onChange={officialCertificateEvidenceId =>
              setInstallation({ officialCertificateEvidenceId })
            }
          />
        </fieldset>
      </Sin01Panel>
      {!summary.versionSupported ? (
        <Sin01Notice>{t("unsupported")}</Sin01Notice>
      ) : (
        <>
          <Sin01Panel title={summary.complete ? t("score") : t("scorePartial")}>
            <div className="sin01-score-header">
              <div>
                <strong>{sin01Number(summary.total, language, 1)}</strong>
                <span>/100</span>
                <p>{summary.complete ? level(summary.level) : t("partial")}</p>
              </div>
              <div>
                <p>
                  {t("target")} · {state.installation.leedTarget} (
                  {summary.target})
                </p>
                <p>
                  {t("gap")}: {sin01Number(summary.gap, language, 1)}{" "}
                  {t("points")}
                </p>
                <p className="sin01-muted">
                  {t(summary.isArc ? "arc" : "estimate")}
                </p>
              </div>
            </div>
            <div
              className="sin01-score-bar"
              role="meter"
              aria-label={t("score")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={summary.total ?? undefined}
            >
              {sin01LeedPoints.map((category, i) => (
                <span
                  key={category.id}
                  style={{
                    width: `${state.leedScores[category.id] ?? 0}%`,
                    background: `var(--sin01-category-${i})`,
                  }}
                />
              ))}
            </div>
            <div className="sin01-score-scale">
              <span>0</span>
              <span>40 Certified</span>
              <span>50 Silver</span>
              <span>60 Gold</span>
              <span>80 Platinum</span>
              <span>100</span>
            </div>
            <fieldset disabled={disabled}>
              <div className="sin01-table-scroll">
                <table className="sin01-table">
                  <thead>
                    <tr>
                      <th>{t("measured")}</th>
                      <th>{t("points")}</th>
                      <th>{t("max")}</th>
                      <th>{t("remaining")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.remaining.map((category, i) => (
                      <tr key={category.id}>
                        <th scope="row">
                          <span
                            className="sin01-dot"
                            style={{ background: `var(--sin01-category-${i})` }}
                          />
                          {t(category.id)}
                        </th>
                        <td>
                          <Sin01Field
                            label={t(category.id)}
                            numeric
                            max={category.max}
                            value={state.leedScores[category.id]}
                            onChange={v =>
                              onChange({
                                ...state,
                                leedScores: {
                                  ...state.leedScores,
                                  [category.id]: sin01NumericInput(v),
                                },
                              })
                            }
                          />
                        </td>
                        <td>{category.max}</td>
                        <td>{sin01Number(category.remaining, language, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
            <p className="sin01-muted">{t("missingCategory")}</p>
          </Sin01Panel>
          <Sin01Panel
            title={t("simulator")}
            description={t("simulatorHelp")}
            actions={
              <Button variant="outline" onClick={() => setScenario({})}>
                {t("reset")}
              </Button>
            }
          >
            <div className="sin01-form-grid">
              {sin01LeedPoints.map(c => (
                <Sin01Field
                  key={c.id}
                  label={`${t(c.id)} / ${c.max}`}
                  numeric
                  max={c.max}
                  value={
                    c.id in scenario
                      ? (scenario[c.id] ?? null)
                      : state.leedScores[c.id]
                  }
                  onChange={v => {
                    const next = sin01NumericInput(v);
                    if (
                      next === null ||
                      (Number.isFinite(next) && next >= 0 && next <= c.max)
                    )
                      setScenario({ ...scenario, [c.id]: next });
                  }}
                />
              ))}
            </div>
            <div className="sin01-kpi-grid">
              <Sin01Metric
                label={t("simulated")}
                value={sin01Number(scenarioSummary.total, language, 1)}
                unit="/100"
                detail={
                  scenarioSummary.complete
                    ? level(scenarioSummary.level)
                    : t("scorePartial")
                }
              />
              <Sin01Metric
                label={`${t("gap")} · ${state.installation.leedTarget}`}
                value={sin01Number(scenarioSummary.gap, language, 1)}
                unit={t("points")}
              />
            </div>
          </Sin01Panel>
        </>
      )}
      <Sin01CheckPanel
        state={state}
        language={language}
        disabled={disabled}
        onChange={onChange}
        regime="leed"
      />
    </div>
  );
}

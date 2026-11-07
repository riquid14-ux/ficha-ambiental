import React from "react";
import type { Sin01State } from "@shared/sin01-certifications";
import {
  celeSin01Summary,
  leedSin01Summary,
} from "@shared/sin01-certification-calculations";
import {
  sin01RegimeReadiness,
  type Sin01Regime,
} from "@shared/sin01-certification-readiness";
import {
  sin01T,
  sin01Number,
  sin01CheckLabels,
  type Sin01Language,
} from "@/lib/sin01-certifications-text";
import {
  ArrowUpRight,
  Droplets,
  Factory,
  FileText,
  Leaf,
  ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sin01EedGuideBar } from "./Sin01EedGuideBar";
import { Sin01ReadinessBadge } from "./Sin01ReadinessPanel";

export function Sin01OverviewCards({
  state,
  language,
  onSelect,
  year = new Date().getFullYear(),
  onInspect,
  onAction,
}: {
  state: Sin01State;
  language: Sin01Language;
  year?: number;
  onSelect: (tab: "overview" | Sin01Regime) => void;
  onInspect?: (regime: Sin01Regime, section: "actions" | "documents") => void;
  onAction?: (regime: Sin01Regime, id: string) => void;
}) {
  const t = sin01T(language);
  const leed = leedSin01Summary(state);
  const cele = celeSin01Summary(state);
  const icons = { eed: Droplets, leed: Leaf, cele: Factory };
  const names = {
    eed: "EED",
    leed: `LEED O+M ${state.installation.leedVersion}`,
    cele: "CELE · EU ETS",
  };
  return (
    <div className="sin01-overview-cards">
      {(["eed", "leed", "cele"] as const).map(regime => {
        const readiness = sin01RegimeReadiness(state, regime, year);
        const Icon = icons[regime];
        const next = readiness.nextAction;
        const actionLabel = next
          ? (sin01CheckLabels[next.id]?.[language === "en" ? 1 : 0] ?? next.id)
          : t("noPendingActions");
        return (
          <article
            key={regime}
            className={`sin01-overview-card is-${regime}`}
            aria-label={names[regime]}
          >
            <div className="sin01-card-eyebrow">
              <Icon size={20} />
              <span>{names[regime]}</span>
            </div>
            <Sin01ReadinessBadge
              status={readiness.status}
              language={language}
            />
            {regime === "eed" ? (
              <>
                <h2>{t("metrics")}</h2>
                <div className="sin01-card-guide-bars">
                  <Sin01EedGuideBar
                    state={state}
                    metric="pue"
                    language={language}
                    compact
                  />
                  <Sin01EedGuideBar
                    state={state}
                    metric="wue"
                    language={language}
                    compact
                  />
                </div>
              </>
            ) : regime === "leed" ? (
              <>
                <h2>{t(leed.complete ? "score" : "scorePartial")}</h2>
                <div className="sin01-card-big">
                  {sin01Number(leed.total, language, 1)}
                  <span>/100</span>
                </div>
                <p>
                  {t("target")}: {state.installation.leedTarget} ·{" "}
                  {t(leed.isArc ? "arc" : "estimate")}
                </p>
                {leed.complete && (
                  <p>
                    {t("estimate")}:{" "}
                    {leed.level === "Uncertified"
                      ? t("notCertified")
                      : leed.level}
                  </p>
                )}
                <p>
                  {t(
                    readiness.certificate
                      ? "certificateLinked"
                      : "certificateNotLinked"
                  )}
                </p>
                <p>
                  {t("scoreDate")}: {state.installation.leedScoreDate || "—"}
                </p>
              </>
            ) : (
              <>
                <h2>{t("emissions")}</h2>
                <div className="sin01-card-big">
                  {sin01Number(cele.emissionsTonnes, language, 3)}
                  <span>tCO₂</span>
                </div>
                <p>
                  {t("thermal")}:{" "}
                  {sin01Number(
                    cele.thermalKw === null ? null : cele.thermalKw / 1000,
                    language,
                    2
                  )}{" "}
                  MWt
                </p>
                <p>
                  {t("scopeDecision")}:{" "}
                  {t(
                    state.installation.ceaScope === "pending"
                      ? "pending"
                      : state.installation.ceaScope === "in_scope"
                        ? "inScope"
                        : "outScope"
                  )}
                </p>
                <p>
                  {t("tegeeExpiry")}: {state.installation.tegeeExpiry || "—"}
                </p>
                <p>
                  {t("hvoUnproven")}:{" "}
                  {state.fuelBatches.length
                    ? sin01Number(cele.unprovenHvoLitres, language, 1)
                    : "—"}{" "}
                  L
                </p>
              </>
            )}
            <div className="sin01-card-action-summary">
              <p>
                <strong>
                  {readiness.validated}/{readiness.total}
                </strong>{" "}
                {t("validated")}
                {readiness.overdue
                  ? ` · ${readiness.overdue} ${t("overdueActions")}`
                  : ""}
              </p>
              <span className="sin01-muted">
                {t(next ? "nextAction" : "noPendingActions")}
              </span>
              {next ? (
                <button
                  className="sin01-next-action"
                  type="button"
                  onClick={() =>
                    onAction ? onAction(regime, next.id) : onSelect(regime)
                  }
                >
                  {actionLabel}
                  <ArrowUpRight size={14} />
                </button>
              ) : null}
            </div>
            <div className="sin01-card-links">
              <Button
                variant="outline"
                onClick={() =>
                  onInspect ? onInspect(regime, "actions") : onSelect(regime)
                }
                aria-label={`${regime.toUpperCase()} · ${t("actions")}`}
              >
                <ListChecks size={16} />
                {t("actions")} ({readiness.pending})
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  onInspect ? onInspect(regime, "documents") : onSelect(regime)
                }
                aria-label={`${regime.toUpperCase()} · ${t("documents")}`}
              >
                <FileText size={16} />
                {t("documents")} ({readiness.documents.length})
              </Button>
              <Button
                variant="ghost"
                onClick={() => onSelect(regime)}
                aria-label={`${regime.toUpperCase()} · ${t("detailsAction")}`}
              >
                {t("detailsAction")}
                <ArrowUpRight size={16} />
              </Button>
            </div>
            <footer>
              {t(regime === "eed" ? "guideSimulation" : "readinessHelp")}
            </footer>
          </article>
        );
      })}
    </div>
  );
}

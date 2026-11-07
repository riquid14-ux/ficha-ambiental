import React from "react";
import {
  sin01RegimeReadiness,
  type Sin01Regime,
} from "@shared/sin01-certification-readiness";
import type { Sin01State } from "@shared/sin01-certifications";
import {
  sin01T,
  sin01CheckLabels,
  type Sin01Language,
} from "@/lib/sin01-certifications-text";
import { privateDocumentUrl } from "@/components/leed/leed-material-analysis-view";
import { Button } from "@/components/ui/button";
import { ArrowDownRight, ExternalLink, FileText } from "lucide-react";
import { Sin01Panel, Sin01Notice } from "./Sin01Common";

export function Sin01ReadinessBadge({
  status,
  language,
}: {
  status: ReturnType<typeof sin01RegimeReadiness>["status"];
  language: Sin01Language;
}) {
  return (
    <span className={`sin01-readiness-badge is-${status}`}>
      {sin01T(language)(status)}
    </span>
  );
}

export function Sin01ReadinessPanel({
  state,
  regime,
  year,
  language,
  onSelectAction,
}: {
  state: Sin01State;
  regime: Sin01Regime;
  year: number;
  language: Sin01Language;
  onSelectAction: (id: string) => void;
}) {
  const t = sin01T(language);
  const readiness = sin01RegimeReadiness(state, regime, year);
  const date = (at: number) =>
    new Intl.DateTimeFormat(language === "en" ? "en-GB" : "pt-PT", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(at);
  const checkLabel = (id: string) =>
    sin01CheckLabels[id]?.[language === "en" ? 1 : 0] ?? id;
  return (
    <div
      className="sin01-readiness-detail"
      data-testid={`sin01-readiness-${regime}`}
    >
      <Sin01Panel
        title={`${regime.toUpperCase()} · ${t("readiness")}`}
        description={t("readinessHelp")}
        actions={
          <Sin01ReadinessBadge status={readiness.status} language={language} />
        }
      >
        <div className="sin01-readiness-counts">
          <span>
            <strong>
              {readiness.validated}/{readiness.total}
            </strong>{" "}
            {t("validated")}
          </span>
          <span>
            <strong>{readiness.pending}</strong> {t("actions")}
          </span>
          <span>
            <strong>{readiness.documents.length}</strong> {t("documents")}
          </span>
          {!!readiness.overdue && (
            <span className="sin01-overdue">
              <strong>{readiness.overdue}</strong> {t("overdueActions")}
            </span>
          )}
        </div>
        {regime === "leed" && (
          <div className="sin01-readiness-metadata">
            <p>
              {t("version")}:{" "}
              <strong>LEED O+M {state.installation.leedVersion}</strong> ·{" "}
              {t("target")}: {state.installation.leedTarget}
            </p>
            <p>
              {t("scoreSource")}: {t(state.installation.leedScoreSource)} ·{" "}
              {t("scoreDate")}: {state.installation.leedScoreDate || "—"}
            </p>
            <p>
              {t(
                readiness.certificate
                  ? "certificateLinked"
                  : "certificateNotLinked"
              )}
            </p>
            <p className="sin01-muted">{t("leedValidityUnknown")}</p>
          </div>
        )}
        {regime === "cele" && (
          <div className="sin01-readiness-metadata">
            <p>
              {t("scopeDecision")}:{" "}
              <strong>
                {t(
                  state.installation.ceaScope === "in_scope"
                    ? "inScope"
                    : state.installation.ceaScope === "out_of_scope"
                      ? "outScope"
                      : "pending"
                )}
              </strong>
            </p>
            <p>
              {t("tegeeNumber")}: {state.installation.tegeeNumber || "—"} ·{" "}
              {t("tegeeExpiry")}: {state.installation.tegeeExpiry || "—"}
            </p>
            <p className="sin01-muted">
              {t(
                readiness.permit.status === "unknown"
                  ? "permitValidityMissing"
                  : readiness.permit.status === "expired"
                    ? "permitExpired"
                    : "permitDateRecorded"
              )}
            </p>
          </div>
        )}
        <details
          className="sin01-details"
          open={readiness.gaps.length > 0 || undefined}
        >
          <summary>
            {t("dataGaps")} ({readiness.gaps.length})
          </summary>
          {readiness.gaps.length ? (
            <ul className="sin01-gap-list">
              {readiness.gaps.map(gap => (
                <li key={gap.key}>
                  {t(gap.key)}
                  {gap.count !== undefined ? `: ${gap.count}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="sin01-muted">{t("noDataGaps")}</p>
          )}
        </details>
        <details className="sin01-details" id={`sin01-actions-${regime}`}>
          <summary>
            {t("actions")} ({readiness.pending}/{readiness.total})
          </summary>
          <div className="sin01-action-list">
            {readiness.actions.map(action => (
              <article key={action.id}>
                <div>
                  <strong>{checkLabel(action.id)}</strong>
                  <p className="sin01-muted">
                    {action.owner || t("ownerNotRecorded")} ·{" "}
                    {t(action.effectiveStatus)} · {action.linkedEvidence.length}{" "}
                    {t("documents")}
                  </p>
                  <p className="sin01-muted">
                    {t("dueDate")}: {action.dueDate || t("deadlineNotRecorded")}
                    {action.statutoryDueAt !== null
                      ? ` · ${t("annualDueDate")}: ${date(action.statutoryDueAt)}`
                      : ""}
                  </p>
                  {action.overdue && (
                    <span className="sin01-overdue">{t("overdueActions")}</span>
                  )}
                  {action.status === "validated" &&
                    action.effectiveStatus !== "validated" && (
                      <p className="sin01-muted">{t("evidenceMissing")}</p>
                    )}
                </div>
                <Button
                  variant="outline"
                  onClick={() => onSelectAction(action.id)}
                  aria-label={`${t("reviewActions")} · ${checkLabel(action.id)}`}
                >
                  <ArrowDownRight size={16} />
                  {t("reviewActions")}
                </Button>
              </article>
            ))}
          </div>
        </details>
        <details className="sin01-details" id={`sin01-documents-${regime}`}>
          <summary>
            {t("documents")} ({readiness.documents.length})
          </summary>
          <p className="sin01-muted">{t("linkedDocumentsHelp")}</p>
          {!readiness.documents.length && (
            <p className="sin01-muted">{t("noLinkedDocuments")}</p>
          )}
          {!!readiness.missingDocumentIds.length && (
            <Sin01Notice danger>
              {t("documentLinksMissing")}: {readiness.missingDocumentIds.length}
            </Sin01Notice>
          )}
          <div className="sin01-evidence-list">
            {readiness.documents.map(item => {
              const url = privateDocumentUrl(item.fileKey);
              return (
                <article key={item.id}>
                  <FileText size={20} aria-hidden="true" />
                  <div>
                    <strong>{item.title}</strong>
                    <p className="sin01-muted">
                      {item.filename} · {date(item.createdAt)}
                    </p>
                  </div>
                  {url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-sin01-download="true"
                      aria-label={`${t("openFile")} · ${item.title}`}
                    >
                      <ExternalLink size={16} />
                      {t("openFile")}
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        </details>
      </Sin01Panel>
    </div>
  );
}

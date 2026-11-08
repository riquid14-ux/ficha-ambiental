import React from "react";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryReference,
} from "@shared/project-standards-summary";
import { isMatrixNumericSourceUrl } from "@shared/project-standards-constraints";
import { MatrixNumericFinal } from "./MatrixNumericRequirements";
import { projectStandardsText } from "@/lib/project-standards-text";
import { elementWorkspaceText } from "./standards-element-workspace-text";

type Action = {
  reference: SummaryReference;
  reason:
    | "reviewConflict"
    | "confirmSource"
    | "resolveGap"
    | "reviewRequirement";
};
/** Select the same saved intersection that supplied the unresolved limit or gap. */
export function elementNextAction(summary: MatrixRowSummary): Action | null {
  const findSource = (source: { id: string; column: string }) =>
    summary.references.find(
      ref =>
        ref.column.label === source.column &&
        ref.cell.numericRequirements?.some(item => item.id === source.id)
    );
  const conflict = summary.numericConstraints.requirements.find(
    item => item.status === "conflict"
  );
  if (conflict) {
    const ref = conflict.sources.map(findSource).find(Boolean);
    if (ref) return { reference: ref, reason: "reviewConflict" };
  }
  for (const source of summary.numericConstraints.pending) {
    const ref = findSource(source);
    if (ref) return { reference: ref, reason: "confirmSource" };
  }
  const unresolved = summary.references.find(ref => ref.unresolved);
  if (unresolved) return { reference: unresolved, reason: "confirmSource" };
  const gap = summary.references.find(ref => ref.cell.gap.trim());
  if (gap) return { reference: gap, reason: "resolveGap" };
  const ref =
    summary.references.find(
      ref => ref.cell.status !== "verified" || !ref.cell.humanReviewed
    ) || summary.references[0];
  return ref ? { reference: ref, reason: "reviewRequirement" } : null;
}

export default function ElementWorkspaceSummary({
  summary,
  language,
  rowLabel,
  onOpen,
}: {
  summary: MatrixRowSummary;
  language: "pt" | "en";
  rowLabel: string;
  onOpen: (column: MatrixColumn, checkId?: string) => void;
}) {
  const tx = (key: Parameters<typeof elementWorkspaceText>[1]) =>
    elementWorkspaceText(language, key);
  const px = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const action = elementNextAction(summary);
  const entries = summary.references
    .flatMap(ref => [
      ...(ref.cell.requirement.trim() &&
      ref.cell.requirement.trim() !== ref.generatedRequirement.trim()
        ? [
            {
              ref,
              id: "recorded",
              title: tx("registered"),
              detail: ref.cell.requirement,
              reference: ref.cell.reference,
              recorded: true,
            },
          ]
        : []),
      ...ref.guidance.checks
        .filter(
          (check, index, all) =>
            all.findIndex(item => item.id === check.id) === index
        )
        .map(check => ({
          ref,
          id: check.id,
          title: check.title,
          detail: check.detail,
          reference: check.reference,
          recorded: false,
        })),
    ])
    .sort((a, b) => Number(b.recorded) - Number(a.recorded));
  const sourceLink = (url: string, label: string) =>
    isMatrixNumericSourceUrl(url) ? (
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    ) : null;
  const requirement = (entry: (typeof entries)[number]) => (
    <article
      className="nov8-element-requirement"
      key={`${entry.ref.column.id}:${entry.id}`}
    >
      <strong>{entry.title}</strong>
      <p className="nov8-element-metadata">
        {entry.ref.column.label} · {entry.reference || tx("checkSource")}
      </p>
      <p className="nov8-element-preserve">
        {entry.detail.length > 220
          ? `${entry.detail.slice(0, 220).trim()}…`
          : entry.detail}
      </p>
      <details className="nov8-element-disclosure">
        <summary>{tx("fullDetail")}</summary>
        {entry.detail.length > 220 && (
          <p className="nov8-element-preserve">{entry.detail}</p>
        )}
        <p className="nov8-element-metadata">
          {tx("scope")}: {entry.ref.guidance.scope || tx("unconfirmed")}
        </p>
        <p className="nov8-element-metadata">
          {tx("source")}:{" "}
          {entry.recorded
            ? sourceLink(
                entry.ref.cell.sourceUrl,
                entry.ref.cell.reference || entry.ref.cell.sourceUrl
              ) || tx("checkSource")
            : entry.ref.guidance.sources.length
              ? entry.ref.guidance.sources.map((source, index) => (
                  <React.Fragment key={`${source.url}:${index}`}>
                    {index > 0 ? " · " : ""}
                    {sourceLink(source.url, source.title) || tx("checkSource")}
                  </React.Fragment>
                ))
              : tx("checkSource")}
        </p>
      </details>
      <p className="nov8-element-metadata">
        {entry.recorded ? tx("registered") : tx("preparation")}
        {entry.ref.unresolved ? ` · ${tx("unconfirmed")}` : ""}
      </p>
      <button
        type="button"
        className="nov8-element-link"
        aria-haspopup="dialog"
        onClick={() =>
          onOpen(entry.ref.column, entry.recorded ? undefined : entry.id)
        }
        aria-label={`${rowLabel} · ${tx("openReference")} · ${entry.ref.column.label} · ${entry.title}`}
      >
        {tx("openReference")} · {entry.ref.column.label}
      </button>
    </article>
  );
  const documents = (items: MatrixRowSummary["documents"]) => (
    <ul className="nov8-element-items">
      {items.map(item => (
        <li key={item.text}>
          <span>{item.text}</span>
          <small>{item.columns.join(" · ")}</small>
        </li>
      ))}
    </ul>
  );
  const conflicts = summary.numericConstraints.requirements.filter(
    item => item.status === "conflict"
  );
  return (
    <div className="nov8-element-summary">
      <section className="nov8-element-section" aria-label={tx("comply")}>
        <h3>{tx("comply")}</h3>
        <MatrixNumericFinal
          result={summary.numericConstraints}
          language={language}
        />
        {summary.numericConstraints.requirements.map(item => (
          <div className="nov8-element-metadata" key={item.key}>
            <p>
              {tx("applicability")}: {tx("applies")}
            </p>
            <p>
              {tx("source")}:{" "}
              {item.sources
                .filter(source => source.role !== "superseded")
                .map((source, index) => (
                  <React.Fragment
                    key={`${source.column}:${source.id}:${index}`}
                  >
                    {index > 0 ? " · " : ""}
                    {source.column} —{" "}
                    {sourceLink(source.sourceUrl, source.reference) ||
                      source.reference}
                  </React.Fragment>
                ))}
            </p>
          </div>
        ))}
        {!summary.numericConstraints.requirements.length && (
          <p className="nov8-element-metadata">{tx("noLimit")}</p>
        )}
        {entries.slice(0, 3).map(requirement)}
        {entries.length > 3 && (
          <details className="nov8-element-disclosure">
            <summary>
              {tx("moreRequirements")} ({entries.length - 3})
            </summary>
            {entries.slice(3).map(requirement)}
          </details>
        )}
        {!entries.length && !summary.numericConstraints.requirements.length && (
          <p>{tx("noRequirements")}</p>
        )}
      </section>
      <section className="nov8-element-section" aria-label={tx("deliver")}>
        <h3>{tx("deliver")}</h3>
        <p className="nov8-element-metadata">{tx("documentsNote")}</p>
        {summary.documents.length ? (
          documents(summary.documents.slice(0, 5))
        ) : (
          <p>{tx("noDocuments")}</p>
        )}
        {summary.documents.length > 5 && (
          <details className="nov8-element-disclosure">
            <summary>
              {tx("moreDocuments")} ({summary.documents.length - 5})
            </summary>
            {documents(summary.documents.slice(5))}
          </details>
        )}
      </section>
      <section className="nov8-element-section" aria-label={tx("missing")}>
        <h3>{tx("missing")}</h3>
        {conflicts.length > 0 && (
          <p className="nov8-element-warning">{tx("conflict")}</p>
        )}
        {summary.numericConstraints.pending.length > 0 && (
          <p>
            {tx("pendingLimits")}:{" "}
            {summary.numericConstraints.pending
              .map(item => `${item.column} · ${item.label}`)
              .join("; ")}
          </p>
        )}
        {summary.numericConstraints.requirements.some(
          item => item.incompatibleWith.length
        ) && <p>{tx("notCompared")}</p>}
        {summary.unresolved.length > 0 && (
          <p>
            {tx("unconfirmed")}: {summary.unresolved.join(" · ")}
          </p>
        )}
        {summary.gaps.length > 0 && documents(summary.gaps)}
        {summary.reviewPending > 0 && (
          <p>
            {tx("pendingReview")}: {summary.reviewPending}
          </p>
        )}
        {!summary.gaps.length &&
          !summary.unresolved.length &&
          !summary.reviewPending &&
          !conflicts.length &&
          !summary.numericConstraints.pending.length && (
            <p>{tx("noRecordedGaps")}</p>
          )}
      </section>
      <section
        className="nov8-element-section nov8-element-next"
        aria-label={tx("next")}
      >
        <h3>{tx("next")}</h3>
        {action ? (
          <>
            <p>
              {tx(action.reason)} ·{" "}
              <strong>{action.reference.column.label}</strong>
            </p>
            <button
              type="button"
              className="nov8-element-action"
              aria-haspopup="dialog"
              onClick={() => onOpen(action.reference.column)}
            >
              {tx("openReference")} · {action.reference.column.label}
            </button>
          </>
        ) : (
          <p>{tx("noAction")}</p>
        )}
      </section>
      <details className="nov8-element-disclosure">
        <summary>{tx("technical")}</summary>
        {summary.references.map(ref => (
          <article className="nov8-element-requirement" key={ref.column.id}>
            <strong>
              {ref.column.label} · {px(ref.cell.status)}
            </strong>
            <p>
              {tx("reference")}:{" "}
              {ref.cell.reference ||
                ref.guidance.reference ||
                tx("checkSource")}
            </p>
            <p>
              {tx("scope")}: {ref.guidance.scope || tx("unconfirmed")}
            </p>
            {ref.cell.sourceUrl && (
              <p>
                {tx("source")}:{" "}
                {sourceLink(ref.cell.sourceUrl, ref.cell.sourceUrl)}
              </p>
            )}
            {ref.guidance.sources.map(source => (
              <p key={source.url}>{sourceLink(source.url, source.title)}</p>
            ))}
            <button
              type="button"
              className="nov8-element-link"
              aria-haspopup="dialog"
              onClick={() => onOpen(ref.column)}
            >
              {px("detail")} · {ref.column.label}
            </button>
          </article>
        ))}
        {summary.excluded.length > 0 && (
          <>
            <h4>{tx("excluded")}</h4>
            <ul>
              {summary.excluded.map(item => (
                <li key={item.column.id}>
                  {item.column.label}: {item.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
      {summary.evidence.length > 0 && (
        <details className="nov8-element-disclosure">
          <summary>{tx("recordedEvidence")}</summary>
          {documents(summary.evidence)}
        </details>
      )}
      <p className="nov8-element-metadata">{px("summaryScope")}</p>
    </div>
  );
}

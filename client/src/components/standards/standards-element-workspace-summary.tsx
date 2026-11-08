import React from "react";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryReference,
} from "@shared/project-standards-summary";
import {
  isMatrixNumericSourceUrl,
  type MatrixConsolidatedNumericRequirement,
} from "@shared/project-standards-constraints";
import {
  elementRequirementSheet,
  sheetPreparationDocuments,
  type ElementRequirementSheetRow,
} from "@shared/project-standards-sheet";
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
  const sheet = elementRequirementSheet(summary);
  const action = elementNextAction(summary);
  const number = (value: number) =>
    new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
      maximumSignificantDigits: 12,
    }).format(value);
  const origin = (column: MatrixColumn) =>
    tx(
      column.kind === "iso"
        ? "isoProcess"
        : column.kind === "leed"
          ? "leedOrigin"
          : column.kind === "client"
            ? "clientOrigin"
            : column.kind === "directive"
              ? "directiveOrigin"
              : "standardOrigin"
    );
  const sourceLink = (url: string, label: string) =>
    isMatrixNumericSourceUrl(url) ? (
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    ) : (
      label || tx("checkSource")
    );
  const openReference = (
    ref: SummaryReference,
    checkId?: string,
    title?: string
  ) => (
    <button
      type="button"
      className="nov8-element-link"
      aria-haspopup="dialog"
      aria-label={`${rowLabel} · ${tx("openReference")} · ${ref.column.label}${title ? ` · ${title}` : ""}`}
      onClick={() => onOpen(ref.column, checkId)}
    >
      {tx("sourceDetails")} · {ref.column.label}
    </button>
  );
  const scopeNotes = (ref: SummaryReference) =>
    ref.column.kind === "iso" ? (
      <p className="nov8-element-metadata">{tx("isoNote")}</p>
    ) : ref.column.kind === "leed" ? (
      <p className="nov8-element-metadata">{tx("leedNote")}</p>
    ) : null;
  const finalValue = (requirement: MatrixConsolidatedNumericRequirement) =>
    requirement.status === "conflict" ? (
      <strong className="nov8-element-warning">{px("numericConflict")}</strong>
    ) : (
      <p className="psm-final-number">
        {requirement.exact !== null ? (
          `${px("numericExact")} ${number(requirement.exact)} ${requirement.unit}`
        ) : (
          <>
            {requirement.min !== null && (
              <span>
                {px("numericMinimum")} {number(requirement.min)}{" "}
                {requirement.unit}
              </span>
            )}
            {requirement.max !== null && (
              <span>
                {px("numericMaximum")} {number(requirement.max)}{" "}
                {requirement.unit}
              </span>
            )}
          </>
        )}
      </p>
    );
  const documents = (references: SummaryReference[]) => {
    const items = sheetPreparationDocuments(references);
    return items.length ? (
      <>
        <ul className="nov8-sheet-documents">
          {items.slice(0, 2).map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {items.length > 2 && (
          <details className="nov8-sheet-more-documents">
            <summary>
              {tx("moreDocuments")} ({items.length - 2})
            </summary>
            <ul className="nov8-sheet-documents">
              {items.slice(2).map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
        )}
        <small className="nov8-element-metadata">
          {tx("documentsSuggested")}
        </small>
      </>
    ) : (
      <span className="nov8-element-metadata">{tx("documentUnspecified")}</span>
    );
  };
  const sourceStatus = (row: ElementRequirementSheetRow) => (
    <>
      {row.kind === "numeric" &&
        row.requirement.sources
          .filter(source => source.role !== "superseded")
          .map((source, index) => (
            <p
              className="nov8-element-metadata"
              key={`${source.column}:${source.id}:${index}`}
            >
              {source.column} · {sourceLink(source.sourceUrl, source.reference)}
            </p>
          ))}
      {row.references.map(ref => (
        <div key={ref.column.id}>
          <strong className="nov8-sheet-origin">{origin(ref.column)}</strong>
          {row.kind !== "numeric" && (
            <p className="nov8-element-metadata">
              {ref.column.label}
              {ref.cell.reference ? (
                <> · {sourceLink(ref.cell.sourceUrl, ref.cell.reference)}</>
              ) : null}
            </p>
          )}
          {ref.unresolved && (
            <p className="psm-source-pending">{tx("unresolvedShort")}</p>
          )}
          {scopeNotes(ref)}
          {openReference(ref)}
        </div>
      ))}
      <p className="nov8-element-metadata">
        {row.kind === "numeric"
          ? tx(
              row.requirement.status === "conflict"
                ? "reviewConflict"
                : "numericStatus"
            )
          : row.kind === "recorded"
            ? tx("recordedStatus")
            : row.kind === "pending"
              ? tx("pendingStatus")
              : tx("undefinedStatus")}
      </p>
    </>
  );
  const referenceDetail = (ref: SummaryReference) => (
    <article className="nov8-element-requirement" key={ref.column.id}>
      <h4>
        {ref.column.label} · {origin(ref.column)}
      </h4>
      {scopeNotes(ref)}
      <p className="nov8-element-metadata">
        {tx("scope")}: {ref.guidance.scope || tx("unconfirmed")}
      </p>
      <p className="nov8-element-metadata">
        {tx("reference")}:{" "}
        {ref.cell.reference || ref.guidance.reference || tx("checkSource")}
      </p>
      {ref.cell.sourceUrl && (
        <p className="nov8-element-metadata">
          {sourceLink(ref.cell.sourceUrl, ref.cell.sourceUrl)}
        </p>
      )}
      {ref.guidance.sources.map((source, index) => (
        <p className="nov8-element-metadata" key={`${source.url}:${index}`}>
          {sourceLink(source.url, source.title)}
        </p>
      ))}
      {openReference(ref)}
    </article>
  );
  const noFinalLimit = !summary.numericConstraints.requirements.some(
    item => item.status === "consolidated"
  );
  return (
    <div className="nov8-element-summary">
      <section className="nov8-element-section" aria-label={tx("sheet")}>
        <h3>{tx("sheet")}</h3>
        <p className="nov8-element-metadata">{tx("noApproval")}</p>
        {noFinalLimit && (
          <div className="nov8-sheet-unknown" role="status">
            <strong>{tx("noConfirmedLimit")}</strong>
            <p>{tx("noLimit")}</p>
          </div>
        )}
        <div
          className="nov8-sheet-scroll"
          tabIndex={0}
          role="region"
          aria-label={tx("sheet")}
        >
          <table className="nov8-requirement-sheet">
            <thead>
              <tr>
                {(
                  [
                    "parameter",
                    "finalRequirement",
                    "documentColumn",
                    "originStatus",
                  ] as const
                ).map(key => (
                  <th scope="col" key={key}>
                    {tx(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.map(row => (
                <tr key={row.key} data-requirement-kind={row.kind}>
                  <th scope="row">
                    {row.kind === "numeric" || row.kind === "pending"
                      ? row.requirement.label
                      : row.kind === "recorded"
                        ? tx("qualitative")
                        : row.references[0]?.column.label || tx("parameter")}
                  </th>
                  <td data-label={tx("finalRequirement")}>
                    {row.kind === "numeric" ? (
                      <>
                        {finalValue(row.requirement)}
                        <p className="psm-final-scope">
                          {row.requirement.scope} · {row.requirement.basis}
                        </p>
                        {row.requirement.incompatibleWith.length > 0 && (
                          <p className="psm-source-pending">
                            {tx("notCompared")}
                          </p>
                        )}
                      </>
                    ) : row.kind === "recorded" ? (
                      <p className="nov8-element-preserve">{row.text}</p>
                    ) : (
                      <>
                        <strong className="nov8-sheet-undefined">
                          {tx("limitUndefined")}
                        </strong>
                        <p className="nov8-element-metadata">
                          {tx(
                            row.kind === "pending"
                              ? "pendingLimits"
                              : "noSourceRequirement"
                          )}
                        </p>
                        {row.kind === "undefined" &&
                          row.references.some(
                            ref => ref.guidance.checks.length > 0
                          ) && (
                            <small className="nov8-element-metadata">
                              {tx("preparation")}
                            </small>
                          )}
                        {row.kind === "undefined" &&
                          row.references.flatMap(ref =>
                            ref.guidance.checks
                              .filter(
                                check => !/version|registration/.test(check.id)
                              )
                              .slice(0, 2)
                              .map(check => (
                                <button
                                  key={`${ref.column.id}:${check.id}`}
                                  type="button"
                                  className="nov8-element-link"
                                  aria-haspopup="dialog"
                                  aria-label={`${rowLabel} · ${check.title}`}
                                  onClick={() => onOpen(ref.column, check.id)}
                                >
                                  {check.title}
                                </button>
                              ))
                          )}
                      </>
                    )}
                  </td>
                  <td data-label={tx("documentColumn")}>
                    {documents(row.references)}
                  </td>
                  <td data-label={tx("originStatus")}>{sourceStatus(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nov8-element-metadata">{tx("documentsNote")}</p>
      </section>
      {action && (
        <div className="nov8-sheet-next">
          <span>
            {tx(action.reason)} ·{" "}
            <strong>{action.reference.column.label}</strong>
          </span>
          {openReference(action.reference)}
        </div>
      )}
      <details
        className="nov8-element-disclosure"
        data-testid="process-guidance"
      >
        <summary>{tx("processGuidance")}</summary>
        <p className="nov8-element-metadata">{tx("guidanceNote")}</p>
        {summary.references.map(ref => (
          <article className="nov8-element-requirement" key={ref.column.id}>
            <h4>
              {ref.column.label} · {origin(ref.column)}
            </h4>
            {scopeNotes(ref)}
            {ref.cell.requirement.trim() === ref.generatedRequirement.trim() &&
              ref.cell.requirement.trim() && (
                <p className="nov8-element-metadata">{tx("preparation")}</p>
              )}
            {ref.guidance.checks
              .filter(
                (check, index, all) =>
                  all.findIndex(item => item.id === check.id) === index
              )
              .map(check => (
                <details className="nov8-sheet-check" key={check.id}>
                  <summary>{check.title}</summary>
                  <p className="nov8-element-preserve">{check.detail}</p>
                  <p className="nov8-element-metadata">{check.reference}</p>
                  {check.documents.length > 0 && (
                    <ul className="nov8-sheet-documents">
                      {check.documents.map((item, index) => (
                        <li key={`${item}:${index}`}>{item}</li>
                      ))}
                    </ul>
                  )}
                  {openReference(ref, check.id, check.title)}
                </details>
              ))}
            {documents([ref])}
            {openReference(ref)}
          </article>
        ))}
        {!summary.references.length && <p>{tx("noAction")}</p>}
      </details>
      <details
        className="nov8-element-disclosure"
        data-testid="technical-details"
      >
        <summary>{tx("technical")}</summary>
        <MatrixNumericFinal
          result={summary.numericConstraints}
          language={language}
        />
        {summary.references.map(referenceDetail)}
        {summary.excluded.length > 0 && (
          <>
            <h4>{tx("excluded")}</h4>
            <ul className="nov8-sheet-documents">
              {summary.excluded.map(item => (
                <li key={item.column.id}>
                  {item.column.label}: {item.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
      {(summary.gaps.length > 0 || summary.evidence.length > 0) && (
        <details className="nov8-element-disclosure">
          <summary>
            {tx("savedGaps")} / {tx("recordedEvidence")}
          </summary>
          {summary.gaps.map(item => (
            <p className="nov8-element-preserve" key={`gap:${item.text}`}>
              {item.text} <small>{item.columns.join(" · ")}</small>
            </p>
          ))}
          {summary.evidence.map(item => (
            <p className="nov8-element-preserve" key={`evidence:${item.text}`}>
              {item.text} <small>{item.columns.join(" · ")}</small>
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

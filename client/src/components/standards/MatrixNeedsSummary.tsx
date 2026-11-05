import React from "react";
import { projectStandardsText } from "@/lib/project-standards-text";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryItem,
} from "@shared/project-standards-summary";
export default function MatrixNeedsSummary({
  summary,
  rowLabel,
  language,
  onOpen,
}: {
  summary: MatrixRowSummary;
  rowLabel: string;
  language: "pt" | "en";
  onOpen: (column: MatrixColumn) => void;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const list = (items: SummaryItem[]) => (
    <ul>
      {items.map(item => (
        <li key={item.text}>
          <span className="psm-preserve-lines">{item.text}</span>
          <small>{item.columns.join(" · ")}</small>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="psm-needs-content">
      <strong>{tx("deliverables")}</strong>
      {summary.documents.length ? (
        <ul className="psm-needs-preview">
          {summary.documents.slice(0, 2).map(item => (
            <li
              key={item.text}
              title={`${item.text}\n${item.columns.join(" · ")}`}
            >
              {item.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="psm-note">{tx("needsUndefined")}</p>
      )}
      <div className="psm-needs-counts">
        <span>
          {summary.checkCount} {tx("requirementsCount")}
        </span>
        <span>
          {summary.documents.length} {tx("documentsCount")}
        </span>
      </div>
      {(summary.reviewPending > 0 || summary.unresolved.length > 0) && (
        <p className="psm-needs-pending">
          {summary.reviewPending} {tx("reviewsPending")} ·{" "}
          {summary.unresolved.length} {tx("referencesPending")}
        </p>
      )}
      <details className="psm-needs-details">
        <summary aria-label={`${rowLabel} · ${tx("viewCompilation")}`}>
          {tx("viewCompilation")}
        </summary>
        <div className="psm-needs-expanded">
          <p className="psm-note">{tx("summaryScope")}</p>
          <h4>{tx("summaryGoals")}</h4>
          {summary.goals.length ? (
            list(summary.goals)
          ) : (
            <p>{tx("needsUndefined")}</p>
          )}
          <h4>{tx("deliverables")}</h4>
          {list(summary.documents)}
          {summary.gaps.length > 0 && (
            <>
              <h4>{tx("summaryGaps")}</h4>
              {list(summary.gaps)}
            </>
          )}
          {summary.evidence.length > 0 && (
            <>
              <h4>{tx("summaryEvidence")}</h4>
              {list(summary.evidence)}
            </>
          )}
          {summary.unresolved.length > 0 && (
            <>
              <h4>{tx("scopeToConfirm")}</h4>
              <p>{summary.unresolved.join(" · ")}</p>
            </>
          )}
          {summary.excluded.length > 0 && (
            <>
              <h4>{tx("excludedNeeds")}</h4>
              <ul>
                {summary.excluded.map(item => (
                  <li key={item.column.id}>
                    {item.column.label}: {item.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4>{tx("closingGoal")}</h4>
          <p>{tx("closingGoalHelp")}</p>
          <div className="psm-needs-references">
            {summary.references.map(item => (
              <button
                key={item.column.id}
                type="button"
                onClick={() => onOpen(item.column)}
              >
                {item.column.label} · {tx(item.cell.status)}
              </button>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}

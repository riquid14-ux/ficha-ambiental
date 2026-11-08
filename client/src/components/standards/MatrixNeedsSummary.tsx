import React from "react";
import { projectStandardsText } from "@/lib/project-standards-text";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryItem,
} from "@shared/project-standards-summary";
import { MatrixNumericFinal } from "./MatrixNumericRequirements";
import { compactMatrixGoal } from "./compact-matrix-goal";
import { compactMatrixText } from "./compact-matrix-text";
import ElementWorkspaceSummary from "./standards-element-workspace-summary";

export default function MatrixNeedsSummary({
  summary,
  rowLabel,
  language,
  onOpen,
  onDetails,
  detail = false,
  presentation,
}: {
  summary: MatrixRowSummary;
  rowLabel: string;
  language: "pt" | "en";
  onOpen: (column: MatrixColumn, checkId?: string) => void;
  onDetails?: () => void;
  expanded?: boolean;
  detail?: boolean;
  presentation?: "actionable";
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const cx = (key: Parameters<typeof compactMatrixText>[1]) =>
    compactMatrixText(language, key);
  if (presentation === "actionable") {
    return (
      <ElementWorkspaceSummary
        summary={summary}
        rowLabel={rowLabel}
        language={language}
        onOpen={onOpen}
      />
    );
  }
  if (!detail) {
    const goal = compactMatrixGoal(summary, language);
    const open =
      onDetails ||
      (() => {
        const first = summary.references[0] || summary.excluded[0];
        if (first) onOpen(first.column);
      });
    return (
      <button
        type="button"
        className="psm-goal-preview"
        aria-label={`${rowLabel} · ${cx("openElement")} · ${goal}`}
        aria-haspopup="dialog"
        title={goal}
        onClick={open}
      >
        {goal}
      </button>
    );
  }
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
    <div className="psm-needs-content psm-needs-expanded">
      <p className="psm-note">{cx("endGoalHelp")}</p>
      <MatrixNumericFinal
        result={summary.numericConstraints}
        language={language}
      />
      {!summary.numericConstraints.requirements.length && (
        <p>{cx("noComparableLimit")}</p>
      )}
      <p className="psm-note">{tx("summaryScope")}</p>
      <h4>{tx("deliverables")}</h4>
      {summary.documents.length ? (
        list(summary.documents)
      ) : (
        <p>{tx("needsUndefined")}</p>
      )}
      <details className="psm-original-goals">
        <summary>{tx("summaryGoals")}</summary>
        {summary.goals.length ? (
          list(summary.goals)
        ) : (
          <p>{tx("needsUndefined")}</p>
        )}
      </details>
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
      <p className="psm-needs-pending">
        {summary.reviewPending} {tx("reviewsPending")}
      </p>
      <div className="psm-needs-references">
        {summary.references.map(item => (
          <details key={item.column.id}>
            <summary>
              {item.column.label} · {tx(item.cell.status)}
            </summary>
            {item.guidance.checks
              .filter(
                (check, index, all) =>
                  all.findIndex(c => c.id === check.id) === index
              )
              .map(check => (
                <button
                  key={check.id}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => onOpen(item.column, check.id)}
                  aria-label={`${rowLabel} · ${item.column.label} · ${check.title} · ${check.reference}`}
                >
                  {check.title}
                  <small>{check.reference}</small>
                </button>
              ))}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(item.column)}
            >
              {tx("detail")} · {item.column.label}
            </button>
          </details>
        ))}
      </div>
    </div>
  );
}

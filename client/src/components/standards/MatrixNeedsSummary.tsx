import React, { useEffect, useState } from "react";
import { ClipboardList, FileText } from "lucide-react";
import { projectStandardsText } from "@/lib/project-standards-text";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryItem,
} from "@shared/project-standards-summary";
import { MatrixNumericFinal } from "./MatrixNumericRequirements";

export default function MatrixNeedsSummary({
  summary,
  rowLabel,
  language,
  onOpen,
  expanded = false,
}: {
  summary: MatrixRowSummary;
  rowLabel: string;
  language: "pt" | "en";
  onOpen: (column: MatrixColumn, checkId?: string) => void;
  expanded?: boolean;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const [locallyExpanded, setLocallyExpanded] = useState<boolean | null>(null);
  useEffect(() => setLocallyExpanded(null), [expanded]);
  const open = locallyExpanded ?? expanded;
  const numeric = summary.numericConstraints || {
    requirements: [],
    pending: [],
  };
  // Display concise exact titles only; every original ID, option and source remains in details.
  const titles = Array.from(
    new Set(
      summary.references.flatMap(reference =>
        reference.guidance.checks
          .map(check => check.title.trim())
          .filter(Boolean)
      )
    )
  );
  const recorded = summary.references.some(
    reference =>
      reference.cell.requirement.trim() &&
      reference.cell.requirement.trim() !==
        reference.generatedRequirement.trim()
  );
  if (recorded) titles.push(tx("recordedRequirement"));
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
      <MatrixNumericFinal result={numeric} language={language} />
      {!numeric.requirements.length &&
        !numeric.pending.length &&
        summary.unresolved.length > 0 && (
          <p className="psm-source-pending">{tx("numericPending")}</p>
        )}
      {titles.length > 0 && (
        <div className="psm-final-checklist">
          <strong>
            <ClipboardList size={18} aria-hidden="true" />
            {tx("finalChecklist")}
          </strong>
          <span className="psm-note">
            {titles.length} {tx("requirementsCount")}
          </span>
        </div>
      )}
      {!titles.length && !numeric.requirements.length && (
        <p className="psm-note">{tx("needsUndefined")}</p>
      )}
      <div className="psm-needs-counts">
        <span>
          <FileText size={14} aria-hidden="true" />
          {summary.documents.length} {tx("documentsCount")}
        </span>
      </div>
      {(summary.reviewPending > 0 || summary.unresolved.length > 0) && (
        <p className="psm-needs-pending">
          {summary.reviewPending} {tx("reviewsPending")} ·{" "}
          {summary.unresolved.length} {tx("referencesPending")}
        </p>
      )}
      <details className="psm-needs-details" open={open}>
        <summary
          aria-label={`${rowLabel} · ${tx("viewCompilation")}`}
          onClick={event => {
            event.preventDefault();
            setLocallyExpanded(!open);
          }}
        >
          {tx("viewCompilation")}
        </summary>
        <div className="psm-needs-expanded">
          <p className="psm-note">{tx("summaryScope")}</p>
          {titles.length > 0 && (
            <>
              <h4>{tx("finalChecklist")}</h4>
              <ul>
                {titles.map(title => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            </>
          )}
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
                      onClick={() => onOpen(item.column, check.id)}
                      aria-label={`${rowLabel} · ${item.column.label} · ${check.title} · ${check.reference}`}
                    >
                      {check.title}
                      <small>{check.reference}</small>
                    </button>
                  ))}
                <button type="button" onClick={() => onOpen(item.column)}>
                  {tx("detail")} · {item.column.label}
                </button>
              </details>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}

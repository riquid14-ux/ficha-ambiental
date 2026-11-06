import React, { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, FileText } from "lucide-react";
import type {
  MatrixCellInput,
  MatrixColumn,
} from "@shared/project-standards-matrix";
import type { SummaryReference } from "@shared/project-standards-summary";
import { matrixRequirementLabel } from "@shared/project-standards-summary";
import { projectStandardsText } from "@/lib/project-standards-text";

export default function MatrixRequirementLinks({
  rowId,
  rowLabel,
  column,
  cell,
  reference,
  language,
  onOpen,
  expanded = false,
}: {
  rowId: string;
  rowLabel: string;
  column: MatrixColumn;
  cell: MatrixCellInput;
  reference?: SummaryReference;
  language: "pt" | "en";
  onOpen: (checkId?: string) => void;
  expanded?: boolean;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const [locallyExpanded, setLocallyExpanded] = useState<boolean | null>(null);
  useEffect(() => setLocallyExpanded(null), [expanded]);
  const checks = (reference?.guidance.checks || []).filter(
    (check, index, all) => all.findIndex(item => item.id === check.id) === index
  );
  const recorded =
    !!cell.requirement.trim() &&
    (!checks.length ||
      cell.requirement.trim() !== reference?.generatedRequirement?.trim());
  const numericCount = cell.numericRequirements?.length || 0;
  const applicable = cell.status !== "not_applicable";
  const count = applicable
    ? checks.length + (recorded ? 1 : 0) + numericCount
    : 0;
  const matched = applicable && (count > 0 || !!cell.reference.trim());
  const open = locallyExpanded ?? expanded;
  const documents = Array.from(new Set(reference?.guidance.documents || []));
  return (
    <details
      className={`psm-requirement-links psm-state-${cell.status} ${matched ? "psm-matched" : "psm-unmatched"}`}
      open={open}
    >
      <summary
        className="psm-cross-summary"
        aria-label={`${rowLabel} · ${column.label} · ${tx("expandIntersection")} · ${count} ${tx("checksCaption")} · ${tx(cell.status)}`}
        onClick={event => {
          event.preventDefault();
          setLocallyExpanded(!open);
        }}
      >
        <span className="psm-cross-line">
          <span className="psm-cross" aria-hidden="true">
            {matched ? "×" : "—"}
          </span>
          {count > 0 && <span className="psm-cross-count">{count}</span>}
          <ChevronDown
            size={16}
            className="psm-expand-chevron"
            aria-hidden="true"
          />
        </span>
        <span className="psm-record-state">
          <i aria-hidden="true" />
          {tx(cell.status)}
        </span>
        {reference?.unresolved && applicable && (
          <span className="psm-source-pending">{tx("scopeToConfirm")}</span>
        )}
      </summary>
      <div className="psm-intersection-expanded">
        {applicable &&
          checks.map(check => (
            <button
              type="button"
              key={check.id}
              className="psm-requirement-link"
              onClick={() => onOpen(check.id)}
              aria-label={`${rowLabel} · ${column.label} · ${matrixRequirementLabel(rowId, check, language)} · ${check.reference}`}
            >
              <span className="psm-cross" aria-hidden="true">
                ×
              </span>
              <span>
                <strong>
                  {matrixRequirementLabel(rowId, check, language)}
                </strong>
                <small>{check.reference}</small>
              </span>
              <ExternalLink size={16} aria-hidden="true" />
            </button>
          ))}
        {(recorded || numericCount > 0) && applicable && (
          <button
            type="button"
            className="psm-requirement-link"
            onClick={() => onOpen()}
          >
            <FileText size={18} aria-hidden="true" />
            <span>
              <strong>{tx("recordedRequirement")}</strong>
              <small>{cell.reference}</small>
            </span>
          </button>
        )}
        {documents.length > 0 && applicable && (
          <div className="psm-intersection-documents">
            <h4>
              <FileText size={16} aria-hidden="true" />
              {tx("documentsToCollect")}
            </h4>
            <ul>
              {documents.map(document => (
                <li key={document}>{document}</li>
              ))}
            </ul>
          </div>
        )}
        <button
          type="button"
          className="psm-define-link"
          onClick={() => onOpen()}
          aria-label={`${rowLabel} · ${column.label} · ${tx(matched ? "detail" : applicable ? "defineReference" : "projectAssessment")}`}
        >
          {tx(
            matched
              ? "detail"
              : applicable
                ? "defineReference"
                : "projectAssessment"
          )}
        </button>
      </div>
    </details>
  );
}

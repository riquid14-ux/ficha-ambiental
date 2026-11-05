import React from "react";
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
}: {
  rowId: string;
  rowLabel: string;
  column: MatrixColumn;
  cell: MatrixCellInput;
  reference?: SummaryReference;
  language: "pt" | "en";
  onOpen: (checkId?: string) => void;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const checks = reference?.guidance.checks || [];
  const button = (check: (typeof checks)[number]) => {
    const label = matrixRequirementLabel(rowId, check, language);
    return (
      <button
        type="button"
        key={check.id}
        className="psm-requirement-link"
        onClick={() => onOpen(check.id)}
        aria-label={`${rowLabel} · ${column.label} · ${label} · ${check.reference}`}
        title={`${rowLabel} · ${check.reference}\n${check.detail}`}
      >
        <span className="psm-cross" aria-hidden="true">
          ×
        </span>
        <span>
          <strong>{label}</strong>
          <small>{check.reference}</small>
        </span>
      </button>
    );
  };
  return (
    <div className={`psm-requirement-links psm-state-${cell.status}`}>
      {cell.status === "not_applicable" ? (
        <button
          type="button"
          className="psm-define-link"
          onClick={() => onOpen()}
        >
          {tx("not_applicable")}
        </button>
      ) : (
        <>
          {checks.slice(0, 2).map(button)}
          {checks.length > 2 && (
            <details>
              <summary>
                +{checks.length - 2} {tx("moreRequirements")}
              </summary>
              {checks.slice(2).map(button)}
            </details>
          )}
          {cell.requirement &&
            (!checks.length ||
              cell.requirement.trim() !==
                reference?.generatedRequirement?.trim()) && (
              <button
                type="button"
                className="psm-requirement-link psm-project-requirement"
                onClick={() => onOpen()}
                aria-label={`${rowLabel} · ${column.label} · ${tx("recordedRequirement")}`}
              >
                <span className="psm-cross" aria-hidden="true">
                  ×
                </span>
                <span>
                  <strong>{tx("recordedRequirement")}</strong>
                  <small>
                    {cell.reference || cell.requirement.split("\n")[0]}
                  </small>
                </span>
              </button>
            )}
          {!checks.length && !cell.requirement && (
            <button
              type="button"
              className="psm-define-link"
              onClick={() => onOpen()}
              aria-label={`${rowLabel} · ${column.label} · ${tx("defineReference")}`}
            >
              <span aria-hidden="true">—</span> {tx("defineReference")}
            </button>
          )}
          {!!reference?.unresolved && checks.length > 0 && (
            <small className="psm-source-pending">{tx("scopeToConfirm")}</small>
          )}
          {cell.status !== "to_define" && (
            <small className="psm-record-state">
              {tx(cell.status)} · {tx("projectAssessment")}
            </small>
          )}
        </>
      )}
    </div>
  );
}

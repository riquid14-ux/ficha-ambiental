import React from "react";
import type {
  MatrixCellInput,
  MatrixColumn,
} from "@shared/project-standards-matrix";
import type { SummaryReference } from "@shared/project-standards-summary";
import { projectStandardsText } from "@/lib/project-standards-text";
import { compactMatrixText } from "./compact-matrix-text";
import { matrixNumericRequirementSchema } from "@shared/project-standards-constraints";

/** A single intersection trigger. Requirement prose and documents live in its dialog. */
export default function MatrixRequirementLinks({
  rowLabel,
  column,
  cell,
  reference,
  language,
  onOpen,
  excludedReason,
}: {
  rowId: string;
  rowLabel: string;
  column: MatrixColumn;
  cell: MatrixCellInput;
  reference?: SummaryReference;
  language: "pt" | "en";
  onOpen: (checkId?: string) => void;
  expanded?: boolean;
  excludedReason?: string;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const cx = (key: Parameters<typeof compactMatrixText>[1]) =>
    compactMatrixText(language, key);
  const checks = new Set(
    reference?.guidance.checks.map(check => check.id) || []
  );
  const recorded =
    !!cell.requirement.trim() &&
    (!checks.size ||
      cell.requirement.trim() !== reference?.generatedRequirement.trim());
  const excluded = cell.status === "not_applicable" || !!excludedReason;
  const count = excluded
    ? 0
    : checks.size +
      (recorded ? 1 : 0) +
      (cell.numericRequirements?.length || 0);
  const matched = !excluded && (count > 0 || !!cell.reference.trim());
  const pending =
    !excluded &&
    (!!reference?.unresolved ||
      (!matched && !!reference) ||
      !!cell.numericRequirements?.some(
        item =>
          !item.confirmed ||
          !matrixNumericRequirementSchema.safeParse(item).success
      ));
  const meaning = excluded
    ? cx("excluded")
    : pending
      ? cx("scopePending")
      : matched
        ? tx("match")
        : cx("notMapped");
  const label = `${rowLabel} · ${column.label} · ${tx("expandIntersection")} · ${count} ${tx("checksCaption")} · ${meaning} · ${tx(cell.status)}`;
  return (
    <button
      type="button"
      className={`psm-cell-indicator psm-state-${cell.status} ${excluded ? "psm-cell-excluded" : ""} ${matched ? "psm-matched" : "psm-unmatched"}`}
      aria-label={label}
      aria-haspopup="dialog"
      title={`${meaning} · ${tx(cell.status)}${excludedReason ? ` · ${excludedReason}` : ""}`}
      onClick={() => onOpen()}
    >
      <span className="psm-cross" aria-hidden="true">
        {excluded ? "N/A" : matched ? "×" : pending ? "?" : "—"}
      </span>
      {count > 0 && (
        <span className="psm-cross-count" aria-hidden="true">
          {count}
        </span>
      )}
      {pending && matched && (
        <span className="psm-cell-pending" aria-hidden="true">
          ?
        </span>
      )}
      <span className="psm-record-state" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

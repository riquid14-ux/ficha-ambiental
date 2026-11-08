import React from "react";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import type { MatrixRowSummary } from "@shared/project-standards-summary";
import MatrixNeedsSummary from "./MatrixNeedsSummary";

/** End-goal preview only: no prose requirement is treated as a comparable threshold. */
export default function ProjectStandardsConsolidated({
  rowId: _rowId,
  expanded: _expanded,
  ...props
}: {
  summary: MatrixRowSummary;
  language: "pt" | "en";
  rowId?: string;
  rowLabel: string;
  expanded?: boolean;
  presentation?: "actionable";
  onOpen: (column: MatrixColumn, checkId?: string) => void;
  onDetails?: () => void;
}) {
  return <MatrixNeedsSummary {...props} />;
}

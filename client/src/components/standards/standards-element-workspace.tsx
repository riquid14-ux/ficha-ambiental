import React from "react";
import {
  MATRIX_AREAS,
  matrixRowLabel,
  type MatrixColumn,
  type MatrixRow,
} from "@shared/project-standards-matrix";
import type { MatrixRowSummary } from "@shared/project-standards-summary";
import MatrixNeedsSummary from "./MatrixNeedsSummary";
import { compactMatrixGoal } from "./compact-matrix-goal";
import { elementWorkspaceText } from "./standards-element-workspace-text";

export default function StandardsElementWorkspace({
  rows,
  summaries,
  language,
  onOpen,
  selectedId,
  onSelect,
}: {
  rows: MatrixRow[];
  summaries: Map<string, MatrixRowSummary>;
  language: "pt" | "en";
  onOpen: (row: MatrixRow, column: MatrixColumn, checkId?: string) => void;
  selectedId: string | null;
  onSelect: (rowId: string) => void;
}) {
  const selected = rows.find(row => row.id === selectedId) || rows[0];
  const summary = selected && summaries.get(selected.id);
  const tx = (key: Parameters<typeof elementWorkspaceText>[1]) =>
    elementWorkspaceText(language, key);
  const preview = (item?: MatrixRowSummary) =>
    item?.numericConstraints.requirements.length
      ? compactMatrixGoal(item, language)
      : item?.goals.length
        ? tx("guidanceAvailable")
        : tx("unknown");
  return (
    <div className="nov8-element-workspace" data-testid="element-workspace">
      <nav className="nov8-element-selector" aria-label={tx("elements")}>
        <h2>
          {tx("elements")} <span>({rows.length})</span>
        </h2>
        <div className="nov8-element-list">
          {rows.map(row => (
            <button
              type="button"
              key={row.id}
              className="nov8-element-choice"
              aria-pressed={row.id === selected?.id}
              aria-label={`${tx("select")} · ${matrixRowLabel(row, language)}`}
              onClick={() => onSelect(row.id)}
            >
              <strong>{matrixRowLabel(row, language)}</strong>
              <small>{MATRIX_AREAS[row.area]?.[language] || row.area}</small>
              <span>{preview(summaries.get(row.id))}</span>
            </button>
          ))}
        </div>
      </nav>
      <section className="nov8-element-selected" aria-label={tx("selected")}>
        {selected && summary ? (
          <>
            <header className="nov8-element-heading">
              <p>{MATRIX_AREAS[selected.area]?.[language] || selected.area}</p>
              <h2>{matrixRowLabel(selected, language)}</h2>
            </header>
            <MatrixNeedsSummary
              summary={summary}
              rowLabel={matrixRowLabel(selected, language)}
              language={language}
              presentation="actionable"
              onOpen={(column, checkId) => onOpen(selected, column, checkId)}
            />
          </>
        ) : (
          <p>{tx("noRequirements")}</p>
        )}
      </section>
    </div>
  );
}

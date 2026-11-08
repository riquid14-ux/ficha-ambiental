import React from "react";
import {
  MATRIX_AREAS,
  matrixRowLabel,
  type MatrixColumn,
  type MatrixRow,
} from "@shared/project-standards-matrix";
import type { MatrixRowSummary } from "@shared/project-standards-summary";
import ElementWorkspaceSummary from "./standards-element-workspace-summary";
import { elementWorkspaceText } from "./standards-element-workspace-text";
import "./standards-element-workspace.css";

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
  // Filtering must never select the first result on the user's behalf.
  const selected = rows.find(row => row.id === selectedId);
  const summary = selected && summaries.get(selected.id);
  const tx = (key: Parameters<typeof elementWorkspaceText>[1]) =>
    elementWorkspaceText(language, key);
  return (
    <div className="nov8-element-workspace" data-testid="element-workspace">
      <div className="nov8-element-selector">
        <label className="nov8-element-select-label">
          <span>{tx("select")}</span>
          <select
            aria-label={tx("select")}
            value={selected?.id || ""}
            disabled={!rows.length}
            onChange={event => onSelect(event.target.value)}
          >
            <option value="">{tx("chooseMaterial")}</option>
            {Object.entries(MATRIX_AREAS).map(([area, title]) => {
              const options = rows.filter(row => row.area === area);
              return options.length ? (
                <optgroup key={area} label={title[language]}>
                  {options.map(row => (
                    <option key={row.id} value={row.id}>
                      {matrixRowLabel(row, language)}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
        <p className="nov8-element-metadata" role="status">
          {rows.length
            ? `${rows.length} ${tx("matchingMaterials")}`
            : tx("noMatches")}
        </p>
      </div>
      <section className="nov8-element-selected" aria-label={tx("selected")}>
        {selected && summary ? (
          <>
            <header className="nov8-element-heading">
              <p>{MATRIX_AREAS[selected.area]?.[language] || selected.area}</p>
              <h2>{matrixRowLabel(selected, language)}</h2>
            </header>
            <ElementWorkspaceSummary
              key={selected.id}
              summary={summary}
              rowLabel={matrixRowLabel(selected, language)}
              language={language}
              onOpen={(column, checkId) => onOpen(selected, column, checkId)}
            />
          </>
        ) : (
          <div className="nov8-element-empty">
            <h2>{tx("chooseMaterial")}</h2>
            <p>{tx(rows.length ? "emptySelection" : "noMatches")}</p>
          </div>
        )}
      </section>
    </div>
  );
}

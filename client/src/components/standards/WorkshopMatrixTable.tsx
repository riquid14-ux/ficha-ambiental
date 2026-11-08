import React from "react";
import {
  WORKSHOP_COLUMNS,
  WORKSHOP_ENUMS,
  WORKSHOP_THEMES,
  WORKSHOP_REFERENCES,
  type WorkshopColumn,
  type WorkshopRow,
} from "@shared/project-standards-workshop";
import {
  workshopColumnText,
  workshopStatusText,
  workshopThemeText,
  workshopText,
} from "./workshop-text";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
const compactColumns: WorkshopColumn[] = [
  "id",
  "attribute",
  "gapStatus",
  "stageFixed",
  "lead",
  "decisionNextStep",
];
export function WorkshopMatrixTable({
  rows,
  full,
  lang,
  onOpen,
}: {
  rows: WorkshopRow[];
  full: boolean;
  lang: "pt" | "en";
  onOpen: (row: WorkshopRow) => void;
}) {
  const cols = full ? WORKSHOP_COLUMNS : compactColumns;
  return (
    <div
      className={`workshop-table-wrap ${full ? "workshop-full" : ""}`}
      tabIndex={0}
      aria-label={workshopText(lang, full ? "full" : "compact")}
    >
      <table className="workshop-table">
        <thead>
          <tr>
            {cols.map(key => (
              <th scope="col" key={key}>
                {workshopColumnText(lang, key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WORKSHOP_THEMES.flatMap(theme => {
            const group = rows.filter(row => row.theme === theme);
            if (!group.length) return [];
            return [
              <tr className="workshop-theme-row" key={theme}>
                <th scope="rowgroup" colSpan={cols.length}>
                  {workshopThemeText(lang, theme)} <span>{group.length}</span>
                </th>
              </tr>,
              ...group.map(row => (
                <tr key={row.id}>
                  {cols.map(key => (
                    <td key={key}>
                      {key === "id" ? (
                        <button
                          className="workshop-id"
                          aria-label={`${workshopText(lang, "details")} ${row.id}`}
                          onClick={() => onOpen(row)}
                        >
                          {row.id}
                        </button>
                      ) : key === "gapStatus" ? (
                        <span
                          className={`workshop-status workshop-status-${row.gapStatus.toLowerCase().replace(/ /g, "-")}`}
                        >
                          {workshopStatusText(lang, row.gapStatus)}
                        </span>
                      ) : key === "theme" ? (
                        workshopThemeText(lang, row.theme)
                      ) : (
                        (row[key] ?? (
                          <span
                            className="workshop-blank"
                            title={workshopText(lang, "blank")}
                          >
                            —
                          </span>
                        ))
                      )}
                    </td>
                  ))}
                </tr>
              )),
            ];
          })}
          {!rows.length && (
            <tr>
              <td colSpan={cols.length}>{workshopText(lang, "empty")}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
export function WorkshopRowFields({
  row,
  lang,
  editable,
  busy,
  onChange,
}: {
  row: WorkshopRow;
  lang: "pt" | "en";
  editable: boolean;
  busy: boolean;
  onChange: (row: WorkshopRow) => void;
}) {
  const options: Partial<Record<WorkshopColumn, readonly string[]>> = {
    theme: WORKSHOP_THEMES,
    gapStatus: WORKSHOP_ENUMS.gapStatus,
    stageFixed: WORKSHOP_ENUMS.stageFixed,
    lead: WORKSHOP_ENUMS.lead,
    cluster: WORKSHOP_ENUMS.cluster,
    sin04: WORKSHOP_ENUMS.buildingState,
    sin05: WORKSHOP_ENUMS.buildingState,
    sin06: WORKSHOP_ENUMS.buildingState,
    sin07: WORKSHOP_ENUMS.buildingState,
  };
  return (
    <div className="workshop-row-fields">
      {WORKSHOP_COLUMNS.map(key => (
        <label
          key={key}
          className={
            [
              "attribute",
              "industryStandard",
              "leedRequirements",
              "regulatory",
              "clientRequisites",
              "sin04Basis",
              "decisionNextStep",
            ].includes(key)
              ? "workshop-wide"
              : ""
          }
        >
          <span>{workshopColumnText(lang, key)}</span>
          {key === "id" || !editable ? (
            <div className="workshop-field-value">
              {row[key] ?? workshopText(lang, "blank")}
            </div>
          ) : options[key] ? (
            <select
              disabled={busy}
              aria-label={workshopColumnText(lang, key)}
              value={row[key] ?? ""}
              onChange={e =>
                onChange({ ...row, [key]: e.target.value || null })
              }
            >
              {key !== "theme" && key !== "gapStatus" && (
                <option value="">{workshopText(lang, "blank")}</option>
              )}
              {options[key]!.map(value => (
                <option key={value} value={value}>
                  {key === "gapStatus"
                    ? workshopStatusText(lang, value)
                    : key === "theme"
                      ? workshopThemeText(lang, value)
                      : value}
                </option>
              ))}
            </select>
          ) : (
            <Textarea
              aria-label={workshopColumnText(lang, key)}
              disabled={busy}
              maxLength={5000}
              rows={3}
              value={row[key] || ""}
              onChange={e =>
                onChange({ ...row, [key]: e.target.value || null })
              }
            />
          )}
        </label>
      ))}
      <section className="workshop-wide">
        <h3>
          {workshopText(lang, "references")} ·{" "}
          {workshopThemeText(lang, row.theme)}
        </h3>
        {WORKSHOP_REFERENCES.filter(ref => ref.themes.includes(row.theme)).map(
          ref => (
            <details key={ref.reference}>
              <summary>{ref.reference}</summary>
              <p>{ref.whatMatters}</p>
              <small>{ref.matrixThemes}</small>
            </details>
          )
        )}
      </section>
    </div>
  );
}
export function WorkshopSummary({
  rows,
  lang,
}: {
  rows: WorkshopRow[];
  lang: "pt" | "en";
}) {
  // Deliberately count recorded states, never derive a status from narrative requirements.
  const groups = WORKSHOP_THEMES.map(theme => ({
    theme,
    rows: rows.filter(row => row.theme === theme),
  }));
  return (
    <div className="workshop-table-wrap">
      <table className="workshop-table workshop-summary">
        <thead>
          <tr>
            <th>{workshopText(lang, "theme")}</th>
            {WORKSHOP_ENUMS.gapStatus.map(status => (
              <th key={status}>{workshopStatusText(lang, status)}</th>
            ))}
            <th>{workshopText(lang, "total")}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(group => (
            <tr key={group.theme}>
              <th scope="row">{workshopThemeText(lang, group.theme)}</th>
              {WORKSHOP_ENUMS.gapStatus.map(status => (
                <td key={status}>
                  {group.rows.filter(row => row.gapStatus === status).length}
                </td>
              ))}
              <td>{group.rows.length}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th>{workshopText(lang, "total")}</th>
            {WORKSHOP_ENUMS.gapStatus.map(status => (
              <td key={status}>
                {rows.filter(row => row.gapStatus === status).length}
              </td>
            ))}
            <td>{rows.length}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

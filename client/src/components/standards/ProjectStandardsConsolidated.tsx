import React from "react";
import type { MatrixColumn } from "@shared/project-standards-matrix";
import {
  matrixRequirementLabel,
  type MatrixRowSummary,
} from "@shared/project-standards-summary";
import { projectDefinitionText } from "@shared/project-standards-definitions";
import { projectStandardsText } from "@/lib/project-standards-text";
import { isMatrixNumericSourceUrl } from "@shared/project-standards-constraints";
import MatrixNeedsSummary from "./MatrixNeedsSummary";

/** Compact titles come from the active-language catalogue; original prose stays in detail. */
export default function ProjectStandardsConsolidated({
  summary,
  language,
  rowId,
  ...props
}: {
  summary: MatrixRowSummary;
  language: "pt" | "en";
  rowId?: string;
  rowLabel: string;
  expanded?: boolean;
  onOpen: (column: MatrixColumn, checkId?: string) => void;
}) {
  const tx = (key: Parameters<typeof projectDefinitionText>[1]) =>
    projectDefinitionText(language, key);
  const grouped = new Map<
    string,
    { title: string; columns: string[]; open: () => void }
  >();
  for (const item of summary.references) {
    for (const check of item.guidance.checks) {
      const key = JSON.stringify([check.title, check.detail, check.reference]);
      const existing = grouped.get(key);
      if (existing) {
        if (!existing.columns.includes(item.column.label))
          existing.columns.push(item.column.label);
      } else
        grouped.set(key, {
          title: matrixRequirementLabel(rowId || "", check, language),
          columns: [item.column.label],
          open: () => props.onOpen(item.column, check.id),
        });
    }
  }
  // No parsing/translation of old saved prose (including copied PT guidance) into automatic EN summaries.
  for (const item of summary.references) {
    if (!item.guidance.checks.length && item.cell.requirement.trim())
      grouped.set(`recorded:${item.column.id}`, {
        title:
          language === "pt"
            ? "Consultar requisito do projeto"
            : "View project requirement",
        columns: [item.column.label],
        open: () => props.onOpen(item.column),
      });
  }
  const requirements = Array.from(grouped.values());
  return (
    <div>
      {requirements.length > 0 && (
        <div className="psm-compact-requirements mb-2">
          <h4 className="text-sm font-semibold">{tx("concrete")}</h4>
          <ul className="mt-1 space-y-1">
            {requirements.slice(0, 2).map((item, index) => (
              <li key={index}>
                <button
                  type="button"
                  className="block w-full text-left text-sm text-foreground hover:text-primary"
                  onClick={item.open}
                >
                  <span className="line-clamp-2 font-medium">{item.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {item.columns.join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {requirements.length > 2 && (
            <p className="mt-1 text-xs text-muted-foreground">
              +{requirements.length - 2} ·{" "}
              {projectStandardsText(language, "viewCompilation")}
            </p>
          )}
        </div>
      )}
      {summary.references.some(
        item =>
          item.guidance.sources.length > 0 ||
          isMatrixNumericSourceUrl(item.cell.sourceUrl)
      ) && (
        <details className="mb-2 text-xs">
          <summary className="cursor-pointer font-semibold">
            {tx("sources")}
          </summary>
          <ul className="mt-2 space-y-1">
            {summary.references.flatMap(item =>
              [
                ...(isMatrixNumericSourceUrl(item.cell.sourceUrl)
                  ? [
                      {
                        title: item.cell.reference || item.column.label,
                        url: item.cell.sourceUrl,
                      },
                    ]
                  : []),
                ...item.guidance.sources,
              ]
                .filter(source => isMatrixNumericSourceUrl(source.url))
                .map((source, index) => (
                  <li key={`${item.column.id}:${source.url}:${index}`}>
                    {item.column.label} ·{" "}
                    <a
                      className="text-primary underline break-all"
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {source.title}
                    </a>
                  </li>
                ))
            )}
          </ul>
        </details>
      )}
      <MatrixNeedsSummary
        summary={summary}
        language={language}
        {...props}
        expanded={false}
      />
    </div>
  );
}

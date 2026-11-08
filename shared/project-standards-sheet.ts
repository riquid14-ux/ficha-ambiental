import type {
  MatrixConsolidatedNumericRequirement,
  MatrixPendingNumericRequirement,
} from "./project-standards-constraints";
import type {
  MatrixRowSummary,
  SummaryReference,
} from "./project-standards-summary";

export type ElementRequirementSheetRow =
  | {
      kind: "numeric";
      key: string;
      requirement: MatrixConsolidatedNumericRequirement;
      references: SummaryReference[];
    }
  | {
      kind: "pending";
      key: string;
      requirement: MatrixPendingNumericRequirement;
      references: SummaryReference[];
    }
  | {
      kind: "recorded";
      key: string;
      text: string;
      references: SummaryReference[];
    }
  | { kind: "undefined"; key: string; references: SummaryReference[] };

/** Presentation only. The existing consolidation engine owns all values, conflicts,
 * units, scopes and certification/client exclusions. Never extract numbers from prose
 * or turn a generated preparation checklist into a final product requirement.
 */
export function elementRequirementSheet(
  summary: MatrixRowSummary
): ElementRequirementSheetRow[] {
  const rows: ElementRequirementSheetRow[] = [];
  const findReferences = (sources: { id: string; column: string }[]) =>
    summary.references.filter(ref =>
      sources.some(
        source =>
          ref.column.label === source.column &&
          ref.cell.numericRequirements?.some(item => item.id === source.id)
      )
    );
  for (const requirement of summary.numericConstraints.requirements) {
    rows.push({
      kind: "numeric",
      key: `numeric:${requirement.key}`,
      requirement,
      references: findReferences(requirement.sources),
    });
  }
  for (const requirement of summary.numericConstraints.pending) {
    rows.push({
      kind: "pending",
      key: `pending:${requirement.column}:${requirement.id}`,
      requirement,
      references: findReferences([requirement]),
    });
  }
  for (const ref of summary.references) {
    // ISO catalogue text belongs to process guidance. Explicit saved project text
    // remains visible, with its process origin identified by the renderer.
    if (ref.cell.status === "not_applicable") continue;
    const recorded =
      ref.cell.requirement.trim() &&
      ref.cell.requirement.trim() !== ref.generatedRequirement.trim();
    if (recorded) {
      rows.push({
        kind: "recorded",
        key: `recorded:${ref.column.id}`,
        text: ref.cell.requirement,
        references: [ref],
      });
    } else if (
      ref.column.kind !== "iso" &&
      !rows.some(row => row.references.includes(ref))
    ) {
      rows.push({
        kind: "undefined",
        key: `undefined:${ref.column.id}`,
        references: [ref],
      });
    }
  }
  if (!rows.length)
    rows.push({ kind: "undefined", key: "undefined:element", references: [] });
  return rows;
}

/** Documents are linked to a reference, not to an individual numeric parameter.
 * Keep them as suggested preparation, never imply an accepted submission.
 */
export function sheetPreparationDocuments(
  references: SummaryReference[]
): string[] {
  return Array.from(
    new Set(
      references
        .flatMap(ref => ref.guidance.documents)
        .filter(text => text.trim())
    )
  );
}

import {
  emptyMatrixCell,
  matrixCellKey,
  matrixHasMatch,
  matrixLeedColumnKey,
  knownMatrixColumnClients,
  projectMatrixClient,
  type MatrixCell,
  type MatrixCellInput,
  type MatrixColumn,
  type MatrixRow,
} from "./project-standards-matrix";
import type { ProjectReferenceDefinition } from "./project-standards-definitions";
import {
  matrixGuidance,
  matrixGuidanceDraft,
  type MatrixGuidance,
} from "./project-standards-guidance";
import {
  consolidateNumericRequirements,
  matrixNumericConstraintsText,
  type MatrixNumericRequirementEntry,
  type MatrixNumericConstraintsResult,
} from "./project-standards-constraints";

export type SummaryItem = { text: string; columns: string[] };
export type SummaryReference = {
  column: MatrixColumn;
  cell: MatrixCellInput;
  guidance: MatrixGuidance;
  generatedRequirement: string;
  unresolved: boolean;
};
export type MatrixRowSummary = {
  goals: SummaryItem[];
  documents: SummaryItem[];
  gaps: SummaryItem[];
  evidence: SummaryItem[];
  references: SummaryReference[];
  excluded: { column: MatrixColumn; reason: string }[];
  unresolved: string[];
  reviewPending: number;
  humanReviewed: number;
  checkCount: number;
  numericConstraints: MatrixNumericConstraintsResult;
};
function collect(items: SummaryItem[], text: string, label: string) {
  const value = text.trim();
  if (!value) return;
  // Exact text only: never merge different thresholds, options, versions or caveats.
  const existing = items.find(item => item.text === value);
  if (existing) {
    if (!existing.columns.includes(label)) existing.columns.push(label);
  } else items.push({ text: value, columns: [label] });
}
function safeSource(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function compileMatrixRowNeeds(input: {
  row: MatrixRow;
  columns: MatrixColumn[];
  cells: Record<string, MatrixCell | MatrixCellInput>;
  projectCode: string;
  leed: { id: number; leedSystem: string } | null;
  language: "pt" | "en";
  referenceDefinitions?: Record<string, ProjectReferenceDefinition>;
}): MatrixRowSummary {
  const { row, columns, cells, projectCode, leed, language } = input;
  const result: MatrixRowSummary = {
    goals: [],
    documents: [],
    gaps: [],
    evidence: [],
    references: [],
    excluded: [],
    unresolved: [],
    reviewPending: 0,
    humanReviewed: 0,
    checkCount: 0,
    numericConstraints: { requirements: [], pending: [] },
  };
  const numericEntries: MatrixNumericRequirementEntry[] = [];
  for (const column of columns) {
    if (column.kind !== "leed") {
      const clients = knownMatrixColumnClients(column);
      if (
        clients.length &&
        (clients.length !== 1 ||
          clients[0] !== projectMatrixClient(projectCode))
      ) {
        result.excluded.push({
          column,
          reason:
            language === "en"
              ? "Client does not belong to this project; legacy evidence retained separately."
              : "Cliente não pertence a este projeto; evidência legada preservada separadamente.",
        });
        continue;
      }
    }
    const key =
      column.kind === "leed"
        ? matrixLeedColumnKey(leed?.id ?? null, leed?.leedSystem ?? null)
        : column.id;
    const cell = cells[matrixCellKey(row.id, key)] || emptyMatrixCell();
    const definition = input.referenceDefinitions?.[matrixCellKey(row.id, key)];
    if (cell.status === "not_applicable" && cell.gap.trim()) {
      result.excluded.push({ column, reason: cell.gap });
      continue;
    }
    // Never collect an excluded cell or a LEED source from an absent certification.
    if (cell.status !== "not_applicable" && (column.kind !== "leed" || leed)) {
      numericEntries.push(
        ...(cell.numericRequirements || []).map(requirement => ({
          ...requirement,
          column: column.label,
        }))
      );
    }
    const guidance = matrixGuidance(
      row,
      column,
      cell,
      projectCode,
      leed?.leedSystem ?? null,
      language,
      definition
    );
    const matched = matrixHasMatch(row, column, cell, projectCode, !!leed);
    // A dash for an unmapped ISO does not introduce a new product obligation.
    if (
      column.kind === "iso" &&
      !matched &&
      cell.status !== "not_applicable" &&
      !cell.requirement.trim() &&
      !cell.gap.trim() &&
      !definition?.[language] &&
      !cell.numericRequirements?.length
    )
      continue;
    const recorded =
      (!!cell.requirement.trim() &&
        !!cell.reference.trim() &&
        safeSource(cell.sourceUrl)) ||
      (!!definition?.[language]?.checks.length &&
        !!definition[language]?.reference.trim() &&
        !!definition[language]?.sources.some(source =>
          safeSource(source.url)
        )) ||
      !!cell.numericRequirements?.some(
        requirement =>
          requirement.confirmed && safeSource(requirement.sourceUrl)
      );
    // Customer/technical/legal scopes need a project source; ISO/LEED guides remain preparation guidance.
    const unresolved =
      cell.status === "not_applicable" ||
      (column.kind === "leed" && !leed) ||
      (column.kind === "client" ||
      column.kind === "directive" ||
      column.kind === "standard"
        ? !recorded
        : !recorded && guidance.checks.length === 0);
    result.references.push({
      column,
      cell,
      guidance,
      unresolved,
      generatedRequirement: matrixGuidanceDraft(guidance).requirement,
    });
    if (unresolved) result.unresolved.push(column.label);
    result.checkCount += guidance.checks.length;
    const reviewed =
      cell.status === "verified" &&
      cell.humanReviewed &&
      !!cell.requirement.trim() &&
      !!cell.reference.trim() &&
      safeSource(cell.sourceUrl) &&
      !!cell.evidence.trim() &&
      !cell.gap.trim() &&
      !unresolved;
    if (reviewed) result.humanReviewed++;
    else result.reviewPending++;
    const generated = matrixGuidanceDraft(guidance).requirement;
    if (cell.requirement.trim() && cell.requirement.trim() !== generated.trim())
      collect(result.goals, cell.requirement, column.label);
    for (const check of guidance.checks) {
      // Keep the full specific instruction and every option/caveat in the compilation.
      collect(result.goals, `${check.title}\n${check.detail}`, column.label);
    }
    // Unauthenticated generic columns do not add their preparatory files as a legal/customer requirement.
    if (guidance.checks.length || recorded) {
      for (const document of guidance.documents)
        collect(result.documents, document, column.label);
    }
    collect(result.gaps, cell.gap, column.label);
    collect(result.evidence, cell.evidence, column.label);
  }
  result.numericConstraints = consolidateNumericRequirements(numericEntries);
  return result;
}
export function matrixRequirementLabel(
  rowId: string,
  check: { id: string; title: string },
  language: "pt" | "en"
) {
  const labels: Record<string, Record<string, [string, string]>> = {
    "interior-lighting": {
      "energy-design-criteria": [
        "Potência e zonas de iluminação",
        "Lighting power and zones",
      ],
      "procurement-energy-performance": [
        "Compra: desempenho da luminária",
        "Procurement: luminaire performance",
      ],
      "operational-controls-seus": [
        "Horários, controlos e testes",
        "Schedules, controls and tests",
      ],
    },
    bms: {
      "energy-baseline-enpis": [
        "Contadores BMS e linha de base",
        "BMS meters and energy baseline",
      ],
      "operational-controls-seus": [
        "Sequências e setpoints BMS",
        "BMS sequences and setpoints",
      ],
      "monitoring-measurement-analysis": [
        "Tendências, alarmes e EnPI",
        "Trends, alarms and EnPI",
      ],
    },
    concrete: {
      "identificar-aspectos-impactes-ciclo-vida": [
        "Lavagem, resíduos e aspetos",
        "Wash water, waste and aspects",
      ],
      "integrar-ambiente-no-desenho": [
        "Mix design e critérios ambientais",
        "Mix design and environmental criteria",
      ],
      "gerir-compras-fornecedores-cadeia": [
        "Fornecedor e rastreabilidade",
        "Supplier and traceability",
      ],
    },
  };
  return labels[rowId]?.[check.id]?.[language === "en" ? 1 : 0] || check.title;
}
export function matrixRowNeedsText(
  summary: MatrixRowSummary,
  language: "pt" | "en"
) {
  const en = language === "en";
  const section = (title: string, items: SummaryItem[]) =>
    items.length
      ? `${title}:\n${items.map(item => `- ${item.text} [${item.columns.join("; ")}]`).join("\n")}`
      : "";
  return [
    matrixNumericConstraintsText(summary.numericConstraints, language),
    section(
      en ? "Objectives / requirements" : "Objetivos / requisitos",
      summary.goals
    ),
    section(
      en ? "Documents to deliver" : "Documentos a entregar",
      summary.documents
    ),
    section(en ? "Recorded gaps" : "Pendências registadas", summary.gaps),
    section(
      en
        ? "Recorded evidence references (not automatic file validation)"
        : "Referências de evidência registadas (sem validação automática de ficheiros)",
      summary.evidence
    ),
    summary.unresolved.length
      ? `${en ? "References / scope to confirm" : "Referências / âmbito por confirmar"}: ${summary.unresolved.join("; ")}`
      : "",
    summary.excluded.length
      ? `${en ? "Excluded with recorded justification" : "Excluído com justificação registada"}:\n${summary.excluded.map(item => `${item.column.label}: ${item.reason}`).join("\n")}`
      : "",
    `${en ? "Project reviews pending" : "Revisões de projeto pendentes"}: ${summary.reviewPending}`,
    en
      ? "Compilation of selected references; not certification or automatic approval."
      : "Compilação dos referenciais selecionados; não é certificação nem aprovação automática.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

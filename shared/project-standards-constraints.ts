import { z } from "zod";

const boundedText = (max: number) => z.string().trim().min(1).max(max);
/** Browser-safe syntax check; the server also applies validateStandardsSourceUrl. */
export function isMatrixNumericSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !/[\x00-\x20\\]/.test(value)
    );
  } catch {
    return false;
  }
}
export const matrixNumericRequirementSchema = z.strictObject({
  id: boundedText(80),
  metric: boundedText(120),
  label: boundedText(200),
  operator: z.enum(["min", "max", "exact"]),
  value: z.number().finite(),
  unit: boundedText(80),
  scope: boundedText(500),
  basis: boundedText(500),
  reference: boundedText(1000),
  sourceUrl: boundedText(2048).refine(isMatrixNumericSourceUrl, {
    message:
      "Use uma fonte HTTPS válida sem credenciais / Use a valid HTTPS source without credentials.",
  }),
  /** Applicability of this source to this project, NOT compliance or humanReviewed. */
  confirmed: z.boolean(),
});
export type MatrixNumericRequirement = z.infer<
  typeof matrixNumericRequirementSchema
>;
export type MatrixNumericRequirementEntry = MatrixNumericRequirement & {
  column: string;
};
export type MatrixNumericProvenance = MatrixNumericRequirementEntry & {
  normalizedValue: number;
  normalizedUnit: string;
  role: "binding" | "superseded" | "conflicting";
};
export type MatrixNumericConflict =
  | "min_exceeds_max"
  | "different_exacts"
  | "exact_below_min"
  | "exact_above_max";
export type MatrixConsolidatedNumericRequirement = {
  key: string;
  metric: string;
  label: string;
  unit: string;
  scope: string;
  basis: string;
  status: "consolidated" | "conflict";
  /** Null on conflict: a contradictory interval is never presented as a final limit. */
  min: number | null;
  max: number | null;
  exact: number | null;
  conflicts: MatrixNumericConflict[];
  sources: MatrixNumericProvenance[];
  /** Other groups for this metric with incomparable unit, scope or measurement basis. */
  incompatibleWith: string[];
};
export type MatrixPendingNumericRequirement = MatrixNumericRequirementEntry & {
  reason:
    | "applicability_unconfirmed"
    | "invalid_source"
    | "invalid_requirement"
    | "conversion_overflow";
};
export type MatrixNumericConstraintsResult = {
  requirements: MatrixConsolidatedNumericRequirement[];
  pending: MatrixPendingNumericRequirement[];
};

/** Closed, explicit conversion list. Unknown units compare only to the identical unit.
 * No semantic metric, scope or basis matching; no percentage/baseline assumptions.
 * No affine units (e.g. temperatures), compound-unit parsing or numbers from prose.
 */
const UNIT_CONVERSIONS: Readonly<
  Record<string, { unit: string; factor: number }>
> = {
  m: { unit: "m", factor: 1 },
  cm: { unit: "m", factor: 0.01 },
  mm: { unit: "m", factor: 0.001 },
  kg: { unit: "kg", factor: 1 },
  g: { unit: "kg", factor: 0.001 },
  W: { unit: "W", factor: 1 },
  kW: { unit: "W", factor: 1000 },
  MW: { unit: "W", factor: 1000000 },
  Wh: { unit: "Wh", factor: 1 },
  kWh: { unit: "Wh", factor: 1000 },
  MWh: { unit: "Wh", factor: 1000000 },
  L: { unit: "L", factor: 1 },
  mL: { unit: "L", factor: 0.001 },
  "m³": { unit: "L", factor: 1000 },
  "L/s": { unit: "L/s", factor: 1 },
  "L/min": { unit: "L/s", factor: 1 / 60 },
  "m³/h": { unit: "L/s", factor: 1000 / 3600 },
};
const normalizedText = (value: string) =>
  value.trim().normalize("NFC").replace(/\s+/g, " ");

export function consolidateNumericRequirements(
  entries: MatrixNumericRequirementEntry[]
): MatrixNumericConstraintsResult {
  const pending: MatrixPendingNumericRequirement[] = [];
  const groups = new Map<string, MatrixConsolidatedNumericRequirement>();
  for (const entry of entries) {
    const { column, ...raw } = entry;
    const parsed = matrixNumericRequirementSchema.safeParse(raw);
    if (!parsed.success) {
      pending.push({
        ...entry,
        reason: isMatrixNumericSourceUrl(entry.sourceUrl)
          ? "invalid_requirement"
          : "invalid_source",
      });
      continue;
    }
    const requirement = parsed.data;
    if (!requirement.confirmed) {
      pending.push({ ...entry, reason: "applicability_unconfirmed" });
      continue;
    }
    const originalUnit = requirement.unit;
    const conversion = Object.hasOwn(UNIT_CONVERSIONS, originalUnit)
      ? UNIT_CONVERSIONS[originalUnit]
      : { unit: originalUnit, factor: 1 };
    const normalizedValue = requirement.value * conversion.factor;
    if (!Number.isFinite(normalizedValue)) {
      pending.push({ ...entry, reason: "conversion_overflow" });
      continue;
    }
    const metric = normalizedText(requirement.metric);
    const scope = normalizedText(requirement.scope);
    const basis = normalizedText(requirement.basis);
    const key = JSON.stringify([metric, conversion.unit, scope, basis]);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        metric,
        label: requirement.label,
        unit: conversion.unit,
        scope,
        basis,
        status: "consolidated",
        min: null,
        max: null,
        exact: null,
        conflicts: [],
        sources: [],
        incompatibleWith: [],
      };
      groups.set(key, group);
    }
    group.sources.push({
      ...entry,
      column,
      normalizedValue,
      normalizedUnit: conversion.unit,
      role: "binding",
    });
  }
  const requirements = Array.from(groups.values());
  for (const group of requirements) {
    const minima = group.sources
      .filter(source => source.operator === "min")
      .map(source => source.normalizedValue);
    const maxima = group.sources
      .filter(source => source.operator === "max")
      .map(source => source.normalizedValue);
    const exacts = Array.from(
      new Set(
        group.sources
          .filter(source => source.operator === "exact")
          .map(source => source.normalizedValue)
      )
    );
    const min = minima.length ? Math.max(...minima) : null;
    const max = maxima.length ? Math.min(...maxima) : null;
    const exact = exacts.length === 1 ? exacts[0] : null;
    if (min !== null && max !== null && min > max)
      group.conflicts.push("min_exceeds_max");
    if (exacts.length > 1) group.conflicts.push("different_exacts");
    if (exacts.some(value => min !== null && value < min))
      group.conflicts.push("exact_below_min");
    if (exacts.some(value => max !== null && value > max))
      group.conflicts.push("exact_above_max");
    if (group.conflicts.length) {
      group.status = "conflict";
      for (const source of group.sources) source.role = "conflicting";
    } else {
      group.min = min;
      group.max = max;
      group.exact = exact;
      for (const source of group.sources) {
        const binding =
          exact !== null
            ? source.operator === "exact" || source.normalizedValue === exact
            : source.normalizedValue ===
              (source.operator === "min" ? min : max);
        source.role = binding ? "binding" : "superseded";
      }
    }
    group.incompatibleWith = requirements
      .filter(other => other !== group && other.metric === group.metric)
      .map(other => other.key);
  }
  return { requirements, pending };
}

export function matrixNumericConstraintLabel(
  requirement: MatrixConsolidatedNumericRequirement,
  language: "pt" | "en"
): string {
  const en = language === "en";
  const bounds =
    requirement.status === "conflict"
      ? en
        ? "CONFLICT — no final limit"
        : "CONFLITO — sem limiar final"
      : requirement.exact !== null
        ? `${en ? "exactly" : "exatamente"} ${requirement.exact} ${requirement.unit}`
        : [
            requirement.min !== null
              ? `${en ? "minimum" : "mínimo"} ${requirement.min} ${requirement.unit}`
              : "",
            requirement.max !== null
              ? `${en ? "maximum" : "máximo"} ${requirement.max} ${requirement.unit}`
              : "",
          ]
            .filter(Boolean)
            .join("; ");
  return `${requirement.label}: ${bounds} [${en ? "scope" : "âmbito"}: ${requirement.scope}; ${en ? "basis" : "base"}: ${requirement.basis}]`;
}

/** Final bounds first; original/superseded source values belong only in the detail. */
export function matrixNumericConstraintsText(
  result: MatrixNumericConstraintsResult,
  language: "pt" | "en"
): string {
  const en = language === "en";
  const finals = result.requirements.map(requirement =>
    [
      `- ${matrixNumericConstraintLabel(requirement, language)}`,
      requirement.incompatibleWith.length
        ? `  ${en ? "Separate incomparable unit/scope/basis groups retained; do not merge." : "Grupos com unidades/âmbitos/bases incompatíveis preservados separadamente; não fundir."}`
        : "",
      requirement.conflicts.length
        ? `  ${en ? "Blocking conflicts" : "Conflitos bloqueantes"}: ${requirement.conflicts.join("; ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n")
  );
  const sources = result.requirements.flatMap(requirement =>
    requirement.sources.map(
      source =>
        `- ${requirement.label} — ${source.column}: ${source.operator} ${source.value} ${source.unit}; ${source.reference}; ${source.sourceUrl} [${source.role}]`
    )
  );
  const pending = result.pending.map(
    source =>
      `- ${source.label} — ${source.column}: ${source.operator} ${source.value} ${source.unit}; ${source.reference}; ${source.sourceUrl} [${source.reason}; ${en ? "does not contribute to the final requirement" : "não contribui para o requisito final"}]`
  );
  return [
    finals.length
      ? `${en ? "Final numeric requirements" : "Requisitos numéricos finais"}:\n${finals.join("\n")}`
      : "",
    sources.length
      ? `${en ? "Source detail (including superseded requirements)" : "Detalhe das fontes (inclui requisitos suplantados)"}:\n${sources.join("\n")}`
      : "",
    pending.length
      ? `${en ? "Pending numeric sources / applicability" : "Fontes numéricas / aplicabilidade pendentes"}:\n${pending.join("\n")}`
      : "",
    finals.length || pending.length
      ? en
        ? "Confirmed means source applicability to this project, not compliance, certification or human review."
        : "Confirmado significa aplicabilidade da fonte ao projeto, não conformidade, certificação ou revisão humana."
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

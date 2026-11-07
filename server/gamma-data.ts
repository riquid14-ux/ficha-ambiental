import { TRPCError } from "@trpc/server";
import {
  GAMMA_APPLICATION_PT_GUIDANCE,
  GAMMA_APPLICATION_PT_LABELS,
  gammaCatalogueLabel,
  gammaReferenceLabels,
} from "../shared/gamma-catalog";
import { gammaReferencePair } from "../shared/gamma-reference";
import {
  GAMMA_APPLICATION_FIELDS,
  GAMMA_ASSESSMENT_CRITERIA,
} from "../shared/gamma-workbook";
import type {
  GammaColumn,
  GammaRecord,
  GammaSection,
  GammaWorkbook,
} from "../shared/gamma-workbook";
import {
  GAMMA_FORBIDDEN_KEYS,
  GAMMA_MAX_DOCUMENT_BYTES,
  GAMMA_MAX_RECORDS,
  gammaDocumentSchema,
  gammaValuesSchema,
  type GammaDocument,
  type GammaStoredRecord,
  type GammaValues,
} from "../shared/gamma-state";

export interface GammaSourceAdapter {
  load: () => Promise<GammaWorkbook> | GammaWorkbook;
  /** Pure, allowlisted recomputation; never executes arbitrary Excel formulas. */
  derive?: (workbook: GammaWorkbook) => GammaWorkbook;
}

const programmeSections = new Set([
  "programme",
  "lists",
  "assessment-criteria",
  "assessment-eligibility",
]);
const readonlySections = new Set(["dashboard", "lessons", "sources"]);
const immutableMetadataKeys = new Set([
  "id",
  "source",
  "sourceSheets",
  "provenance",
  "cells",
  "computed",
  "score",
  "revision",
  "updatedAt",
  "updatedBy",
  "appliedAt",
  "archivedAt",
]);
function effectiveGammaColumn(
  section: GammaSection,
  column: GammaColumn
): GammaColumn {
  if (section.id === "programme" && column.key === "C")
    return { ...column, type: "text" };
  const numeric =
    (section.id === "portfolio" &&
      ["H", "I", "AB", "AG", ..."MNOPQRSTUVWXYZ".split("")].includes(
        column.key
      )) ||
    (section.id === "contracts-payments" && column.key === "D") ||
    (section.id === "timeline" && column.key === "O");
  const date =
    (section.id === "contracts-payments" &&
      ["E", "F", "J", "M", "P"].includes(column.key)) ||
    (section.id === "timeline" && ["M", "N"].includes(column.key));
  return numeric
    ? { ...column, type: "number" }
    : date
      ? { ...column, type: "date" }
      : column;
}
export function gammaSectionRequiresAdmin(section: GammaSection) {
  return (
    programmeSections.has(section.id) || section.id.startsWith("programme-")
  );
}
export function gammaSectionReadOnly(section: GammaSection) {
  return (
    readonlySections.has(section.id) ||
    !section.columns.some(column => column.editable && !column.computed)
  );
}
function bad(message = "Dados GAMMA inválidos."): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}
export function assertGammaPlainObject(
  value: unknown
): asserts value is Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    bad();
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || GAMMA_FORBIDDEN_KEYS.has(key))
      bad("Chave reservada.");
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor)) bad();
  }
}
function columnIsProtected(
  column: GammaColumn,
  section: GammaSection,
  record?: GammaRecord
) {
  if (section.id === "programme") {
    if (column.key === "C") return !record || !!record.cells?.C?.formula;
    if (["A", "B", "F"].includes(column.key)) return true;
  }
  return (
    !column.editable ||
    column.computed ||
    immutableMetadataKeys.has(column.key) ||
    !!record?.cells?.[column.key]?.formula
  );
}
function checkValue(column: GammaColumn, value: unknown, enforceType: boolean) {
  if (value === null || value === "") return;
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) || Math.abs(value) > 1e12)
  )
    bad("Valor numérico fora dos limites.");
  if (!enforceType) return;
  if (column.type === "number" && typeof value !== "number")
    bad("Use um valor numérico válido.");
  if (column.type !== "number" && typeof value !== "string")
    bad("Use texto no campo indicado.");
  if (column.type === "date" && typeof value === "string") {
    // No local/timezone dates: a calendar date is represented independently from audit timestamps.
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ||
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
    )
      bad("Data inválida; use AAAA-MM-DD.");
  }
  if (
    column.options?.length &&
    typeof value === "string" &&
    !column.options.includes(value)
  )
    bad("Opção não prevista no catálogo.");
}
export function gammaSourceDocument(source: GammaWorkbook): GammaDocument {
  const sections = Object.fromEntries(
    source.sections.map(section => [
      section.id,
      section.rows.map(row => ({
        id: row.id,
        values: { ...row.values },
        ...(row.provenance ? { provenance: { ...row.provenance } } : {}),
      })),
    ])
  );
  return validateGammaDocument({ schemaVersion: 1, sections }, source);
}
export function validateGammaDocument(
  value: unknown,
  source: GammaWorkbook
): GammaDocument {
  assertGammaPlainObject(value);
  assertGammaPlainObject(value.sections);
  for (const rows of Object.values(value.sections)) {
    if (!Array.isArray(rows)) bad();
    for (const row of rows) {
      assertGammaPlainObject(row);
      assertGammaPlainObject(row.values);
      if (row.provenance !== undefined) assertGammaPlainObject(row.provenance);
    }
  }
  const parsed = gammaDocumentSchema.safeParse(value);
  if (!parsed.success) bad("Snapshot GAMMA inválido.");
  const document = parsed.data;
  if (
    Object.values(document.sections).reduce(
      (sum, rows) => sum + rows.length,
      0
    ) > GAMMA_MAX_RECORDS
  )
    bad("Máximo de 5000 registos por edição.");
  if (Object.keys(document.sections).length !== source.sections.length)
    bad("Secções em falta ou desconhecidas.");
  for (const [sectionId, rows] of Object.entries(document.sections)) {
    const section = source.sections.find(item => item.id === sectionId);
    if (!section) bad("Secção desconhecida.");
    const seen = new Set<string>();
    const originals = new Map(section.rows.map(row => [row.id, row]));
    for (const row of rows) {
      if (seen.has(row.id)) bad("Identificador de registo duplicado.");
      seen.add(row.id);
      const original = originals.get(row.id);
      if (
        JSON.stringify(row.provenance) !== JSON.stringify(original?.provenance)
      )
        bad("A proveniência do registo é imutável.");
      for (const [key, value] of Object.entries(row.values)) {
        const column = section.columns.find(item => item.key === key);
        if (!column) bad("Coluna desconhecida.");
        if (
          columnIsProtected(column, section, original) &&
          value !== (original?.values[key] ?? null)
        )
          bad("Coluna calculada ou protegida.");
        const changed = !original || value !== original.values[key];
        checkValue(
          effectiveGammaColumn(section, column),
          value,
          changed && !(section.id === "programme" && key === "C")
        );
      }
      if (original) {
        for (const column of section.columns) {
          if (
            columnIsProtected(column, section, original) &&
            row.values[column.key] !== original.values[column.key]
          )
            bad("A coluna protegida não pode ser removida.");
        }
      }
    }
    // Source rows are never destroyed, including historical and planning records.
    if (section.rows.some(row => !seen.has(row.id)))
      bad("Registos fonte não podem ser removidos.");
  }
  if (
    Buffer.byteLength(JSON.stringify(document), "utf8") >=
    GAMMA_MAX_DOCUMENT_BYTES
  ) {
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "A edição deve ter menos de 2 MB.",
    });
  }
  return document;
}
export function parseGammaDocument(
  json: string,
  source: GammaWorkbook
): GammaDocument {
  if (Buffer.byteLength(json, "utf8") >= GAMMA_MAX_DOCUMENT_BYTES)
    bad("Snapshot excessivo.");
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    bad("Snapshot corrompido.");
  }
  return validateGammaDocument(value, source);
}
export function validateGammaRecordPatch(
  section: GammaSection,
  values: GammaValues,
  current?: GammaStoredRecord
) {
  assertGammaPlainObject(values);
  const parsed = gammaValuesSchema.safeParse(values);
  if (!parsed.success || !Object.keys(values).length)
    bad("Preencha pelo menos um campo válido.");
  const original = section.rows.find(row => row.id === current?.id);
  for (const [key, value] of Object.entries(parsed.data)) {
    const column = section.columns.find(item => item.key === key);
    if (!column) bad("Coluna desconhecida.");
    if (columnIsProtected(column, section, original))
      bad("Coluna calculada ou protegida.");
    checkValue(
      effectiveGammaColumn(section, column),
      value,
      !(section.id === "programme" && key === "C")
    );
  }
  return parsed.data;
}
export function gammaDocumentWorkbook(
  source: GammaWorkbook,
  document: GammaDocument
): GammaWorkbook {
  const workbook = structuredClone(source);
  workbook.sections = workbook.sections.map(section => ({
    ...section,
    rows: document.sections[section.id]
      .filter(row => row.archivedAt == null)
      .map(row => {
        const original = section.rows.find(item => item.id === row.id);
        return { ...original, ...row, values: { ...row.values } };
      }),
  }));
  return workbook;
}
export function gammaPublicWorkbook(workbook: GammaWorkbook): GammaWorkbook {
  // Keep the lossless import, private source cells and template caches strictly server-only.
  const { sourceSheets: _privateSourceSheets, ...safe } = workbook;
  const applicationFields = workbook.rules?.applicationFields?.map(field => ({
    ...field,
    label: {
      ...field.label,
      pt: GAMMA_APPLICATION_PT_LABELS[field.key] ?? field.label.pt,
    },
    ...(field.guidance && GAMMA_APPLICATION_PT_GUIDANCE[field.key]
      ? {
          guidance: {
            ...field.guidance,
            pt: GAMMA_APPLICATION_PT_GUIDANCE[field.key],
          },
        }
      : {}),
  }));
  // Only the public support catalogue B/C/E is recovered; no placeholder applications,
  // owners, contacts, source caches or payment slots are sent to the browser.
  const supportTemplates = workbook.sections
    .find(section => section.id === "support-plan")
    ?.templateRows?.flatMap(row => {
      const area = row.values.C,
        support = row.values.E,
        phase = row.values.B;
      if (
        typeof area !== "string" ||
        typeof support !== "string" ||
        typeof phase !== "string"
      )
        return [];
      return [
        {
          id: row.id,
          phase,
          label: gammaReferencePair(area) ?? { pt: area, en: area },
          support: gammaReferencePair(support) ?? { pt: support, en: support },
          ...(row.provenance?.row && row.provenance.row <= 21
            ? { criterionId: `C${row.provenance.row - 7}` }
            : {}),
        },
      ];
    });
  return {
    ...safe,
    ...(safe.rules
      ? { rules: { ...safe.rules, applicationFields, supportTemplates } }
      : {}),
    sections: safe.sections.map(section => {
      const { templateRows: _templates, ...metadata } = section;
      return {
        ...metadata,
        columns: section.columns.map(sourceColumn => {
          const column = effectiveGammaColumn(section, sourceColumn);
          const applicationField =
            section.id === "application"
              ? (applicationFields?.find(field => field.key === column.key) ??
                GAMMA_APPLICATION_FIELDS.find(
                  field => field.key === column.key
                ))
              : undefined;
          const criterion =
            section.id === "assessment" && /^C\d+$/.test(column.key)
              ? GAMMA_ASSESSMENT_CRITERIA.find(item => item.id === column.key)
              : undefined;
          return {
            ...column,
            label: applicationField?.label ?? criterion?.label ?? column.label,
          };
        }),
        rows: section.rows.map(row => {
          const { cells: privateCells, ...record } = row;
          const displayLabels = gammaReferenceLabels(
            row,
            row.recordKind === "reference" &&
              [
                "question-bank",
                "assessment-criteria",
                "assessment-eligibility",
              ].includes(section.id)
              ? section.columns
                  .map(column => column.key)
                  .filter(key => privateCells?.[key]?.value === row.values[key])
              : []
          );
          for (const column of section.columns) {
            const value = row.values[column.key];
            if (typeof value !== "string") continue;
            const isCatalogue =
              column.options?.includes(value) ||
              column.computed ||
              (section.id === "lists" &&
                ["list", "option"].includes(column.key)) ||
              (section.id === "question-bank" &&
                ["B", "C"].includes(column.key) &&
                privateCells?.[column.key]?.value === value);
            if (isCatalogue)
              displayLabels[column.key] = {
                pt: gammaCatalogueLabel(value, "pt"),
                en: gammaCatalogueLabel(value, "en"),
              };
            if (
              row.recordKind === "reference" &&
              ["assessment-criteria", "question-bank"].includes(section.id) &&
              privateCells?.[column.key]?.value === value
            ) {
              const criterion = GAMMA_ASSESSMENT_CRITERIA.find(
                item => item.label.en === value
              );
              if (criterion) displayLabels[column.key] = criterion.label;
            }
            if (section.id === "programme" && column.key === "A") {
              const parameter = Object.values(
                workbook.rules?.parameters ?? {}
              ).find(parameter => parameter.source.row === row.provenance?.row);
              if (parameter) displayLabels.A = parameter.label;
            }
            if (section.id === "dashboard" && column.key === "metric") {
              const labels: Record<string, string> = {
                "Dias até à abertura": "Days to opening",
                "Fundo proposto": "Proposed fund",
                "Decisões abertas": "Open decisions",
                "Tarefas concluídas": "Completed tasks",
                "Checklist pronto": "Checklist ready",
                "Comité confirmado": "Committee confirmed",
                "Riscos altos": "High risks",
                Candidaturas: "Applications",
                "Fim planeado": "Planned end",
                "Fim previsto": "Forecast end",
                "Desvio da edição": "Edition variance",
                Veredicto: "Verdict",
                "Tolerância em dias": "Tolerance in days",
              };
              if (labels[value])
                displayLabels.metric = { pt: value, en: labels[value] };
            }
          }
          const publicRecord = {
            ...record,
            ...(Object.keys(displayLabels).length ? { displayLabels } : {}),
          };
          const formulas = Object.fromEntries(
            Object.entries(privateCells ?? {})
              .filter(([, cell]) => !!cell.formula)
              .map(([key, cell]) => [
                key,
                {
                  sheet: cell.sheet,
                  address: cell.address,
                  value: row.values[key] ?? null,
                  formula: {
                    text: cell.formula!.text,
                    kind: cell.formula!.kind,
                    ...(cell.formula!.ref ? { ref: cell.formula!.ref } : {}),
                  },
                },
              ])
          );
          return Object.keys(formulas).length
            ? { ...publicRecord, cells: formulas }
            : publicRecord;
        }),
      };
    }),
  };
}

/** Sync edited parameter rows to rules by trusted source coordinates, not user-supplied metadata. */
export function syncGammaProgrammeRules(
  workbook: GammaWorkbook
): GammaWorkbook {
  if (!workbook.rules) return workbook;
  const programme = workbook.sections.find(
    section => section.id === "programme"
  );
  if (!programme) return workbook;
  for (const parameter of Object.values(workbook.rules.parameters)) {
    const row = programme.rows.find(
      item =>
        item.provenance?.sheet === parameter.source.sheet &&
        item.provenance.row === parameter.source.row
    );
    if (!row) continue;
    const columnKey = parameter.source.cell.replace(/\d+$/, "");
    if (!parameter.formula) parameter.value = row.values[columnKey] ?? null;
    parameter.sourceStatus =
      typeof row.values.E === "string" ? row.values.E : null;
  }
  return workbook;
}
const rateKeys = new Set([
  "reserveRate",
  "maximumFundingRate",
  "minimumCofundingRate",
  "tranche1Rate",
  "tranche2Rate",
  "tranche3Rate",
  "committeeWeight",
  "publicVoteWeight",
]);
const dayLimits: Record<string, number> = {
  contractDeadlineDays: 3650,
  maximumDurationMonths: 1200,
  projectsPerOrganisation: 1000,
  applicationPeriodDays: 3650,
};
function calendarDate(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.000)?Z?)?$/.test(value)
  )
    return null;
  const day = value.slice(0, 10);
  const timestamp = Date.parse(`${day}T00:00:00.000Z`);
  return Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === day
    ? timestamp
    : null;
}
export function validateGammaProgramme(workbook: GammaWorkbook) {
  const rules = workbook.rules;
  if (!rules) return;
  const parameters = rules.parameters;
  for (const parameter of Object.values(parameters)) {
    const value = parameter.value;
    if (["openingDate", "closingDate"].includes(parameter.key)) {
      if (calendarDate(value) === null) bad("Data de programa inválida.");
      continue;
    }
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1e12
    )
      bad("Parâmetro de programa fora dos limites.");
    if (rateKeys.has(parameter.key) && value > 1)
      bad("Percentagens e pesos devem estar entre 0 e 1.");
    if (parameter.key.endsWith("Threshold") && value > 100)
      bad("Limiares devem estar entre 0 e 100.");
    if (
      dayLimits[parameter.key] &&
      (!Number.isInteger(value) || value > dayLimits[parameter.key])
    )
      bad("Prazo, duração ou quantidade fora dos limites.");
  }
  const number = (key: keyof typeof parameters) =>
    parameters[key]?.value as number;
  if (number("tranche1Rate") + number("tranche2Rate") > 1 + 1e-9)
    bad("A soma das tranches não pode exceder 100%.");
  if (number("minimumGrant") > number("totalFund"))
    bad("O apoio mínimo excede o fundo.");
  if (
    !(
      number("priorityThreshold") >= number("conditionalThreshold") &&
      number("conditionalThreshold") >= number("reworkThreshold")
    )
  )
    bad("Limiares de classificação fora de ordem.");
  if (
    (calendarDate(parameters.closingDate?.value) ?? 0) <
    (calendarDate(parameters.openingDate?.value) ?? 0)
  )
    bad("As datas do programa estão fora de ordem.");
  if (rules.criteria.length) {
    if (
      rules.criteria.some(
        criterion =>
          !Number.isFinite(criterion.weight) ||
          criterion.weight < 0 ||
          criterion.weight > 1
      ) ||
      rules.criteria.reduce((sum, criterion) => sum + criterion.weight, 0) >
        1 + 1e-9
    )
      bad("Pesos dos critérios inválidos.");
  }
}
export function validateGammaOperationalRecord(
  section: GammaSection,
  values: GammaValues,
  patchKeys: string[]
) {
  const numeric = (key: string, max = 1e12) => {
    const value = values[key];
    if (value == null || value === "") return;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > max
    )
      bad("Valor operacional numérico fora dos limites.");
  };
  if (section.id === "assessment")
    for (const key of patchKeys)
      if (/^C(?:[1-9]|1[0-4])$/.test(key)) {
        numeric(key, 5);
        const score = values[key];
        if (
          score != null &&
          score !== "" &&
          (typeof score !== "number" || !Number.isInteger(score) || score < 1)
        )
          bad("Classifique de 1 a 5 ou deixe por avaliar.");
      }
  if (section.id === "portfolio") {
    for (const key of ["H", "I", "AB", "AG", ..."MNOPQRSTUVWXYZ".split("")]) {
      if (patchKeys.includes(key)) numeric(key, /^[M-Z]$/.test(key) ? 5 : 1e12);
    }
  }
  if (section.id === "contracts-payments" && patchKeys.includes("D"))
    numeric("D");
  if (section.id === "timeline" && patchKeys.includes("O")) numeric("O", 1);
  const orderedDates: string[][] =
    section.id === "timeline"
      ? [
          ["K", "L"],
          ["M", "N"],
        ]
      : section.id === "contracts-payments"
        ? [["E", "F", "J", "M", "P"]]
        : [];
  for (const sequence of orderedDates) {
    let previous: number | null = null;
    for (const key of sequence) {
      const value = values[key];
      if (value == null || value === "") continue;
      const date = calendarDate(value);
      if (date === null) {
        if (patchKeys.includes(key)) bad("Data inválida; use AAAA-MM-DD.");
        else continue;
      }
      if (previous !== null && date < previous)
        bad("Datas fora de ordem cronológica.");
      previous = date;
    }
  }
  // New affirmative decisions need both an explicit manual flag and a reason.
  // A mere recommendation, score, or source status is never an authorisation.
  const decisionKey =
    section.id === "portfolio"
      ? "AF"
      : section.id === "decisions"
        ? "H"
        : section.id === "programme"
          ? "E"
          : undefined;
  const amountKey =
    section.id === "portfolio"
      ? "AG"
      : section.id === "contracts-payments"
        ? "D"
        : undefined;
  const affirmative = (value: unknown) =>
    typeof value === "string" &&
    /^(approved|funded|fund|fund with conditions|awarded|aprovado|aprovada|financiado|financiada|decided|decidido|decidida)$/i.test(
      value.trim()
    );
  const editsProgrammeDecision =
    section.id === "programme" &&
    patchKeys.some(key => ["C", "D"].includes(key));
  const changesDecision =
    !!decisionKey &&
    (patchKeys.includes(decisionKey) ||
      editsProgrammeDecision ||
      patchKeys.includes("humanConfirmed") ||
      patchKeys.includes("decisionReason")) &&
    affirmative(values[decisionKey]);
  const changesAward =
    !!amountKey &&
    (patchKeys.includes(amountKey) ||
      patchKeys.includes("humanConfirmed") ||
      patchKeys.includes("decisionReason")) &&
    typeof values[amountKey] === "number" &&
    values[amountKey] > 0;
  if (changesDecision || changesAward) {
    const flag = values.humanConfirmed;
    const reason = values.decisionReason;
    const hasColumns =
      section.columns.some(
        column => column.key === "humanConfirmed" && column.editable
      ) &&
      section.columns.some(
        column => column.key === "decisionReason" && column.editable
      );
    const confirmed =
      flag === 1 ||
      (typeof flag === "string" &&
        ["yes", "sim", "confirmed"].includes(flag.trim().toLowerCase()));
    if (
      !hasColumns ||
      !confirmed ||
      typeof reason !== "string" ||
      reason.trim().length < 5
    ) {
      bad(
        "Uma decisão aprovada ou financiada exige confirmação humana explícita e justificação."
      );
    }
  }
}

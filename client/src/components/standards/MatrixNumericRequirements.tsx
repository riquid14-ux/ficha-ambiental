import React from "react";
import {
  AlertTriangle,
  ExternalLink,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { projectStandardsText } from "@/lib/project-standards-text";
import {
  isMatrixNumericSourceUrl,
  matrixNumericRequirementSchema,
  type MatrixNumericConstraintsResult,
  type MatrixNumericRequirement,
} from "@shared/project-standards-constraints";

type Language = "pt" | "en";
export const validNumericRequirement = (
  requirement: MatrixNumericRequirement
) => matrixNumericRequirementSchema.safeParse(requirement).success;

export default function MatrixNumericRequirements({
  requirements,
  language,
  canWrite,
  busy = false,
  onChange,
}: {
  requirements: MatrixNumericRequirement[];
  language: Language;
  canWrite: boolean;
  busy?: boolean;
  onChange: (requirements: MatrixNumericRequirement[]) => void;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  function patch(
    index: number,
    key: keyof MatrixNumericRequirement,
    value: string | number | boolean
  ) {
    if (!canWrite || busy) return;
    onChange(
      requirements.map((requirement, i) =>
        i === index
          ? {
              ...requirement,
              [key]: value,
              ...(key !== "confirmed" ? { confirmed: false } : {}),
            }
          : requirement
      )
    );
  }
  const textField = (
    requirement: MatrixNumericRequirement,
    index: number,
    key:
      | "metric"
      | "label"
      | "unit"
      | "scope"
      | "basis"
      | "reference"
      | "sourceUrl",
    title: Parameters<typeof projectStandardsText>[1],
    maxLength: number
  ) => (
    <label key={key}>
      {tx(title)}
      <Input
        type={key === "sourceUrl" ? "url" : "text"}
        value={requirement[key]}
        maxLength={maxLength}
        onChange={event => patch(index, key, event.target.value)}
      />
    </label>
  );
  return (
    <details className="psm-numeric-editor">
      <summary>
        <SlidersHorizontal size={18} aria-hidden="true" />
        {tx("numericLimits")} <span>({requirements.length})</span>
      </summary>
      <p className="psm-note">{tx("numericLimitsHelp")}</p>
      {!requirements.length && <p>{tx("noNumericLimits")}</p>}
      <fieldset disabled={!canWrite || busy}>
        {requirements.map((requirement, index) => (
          <section className="psm-numeric-record" key={requirement.id}>
            <div className="psm-numeric-record-header">
              <strong>
                {requirement.label || `${tx("numericLimits")} ${index + 1}`}
              </strong>
              {canWrite && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`${tx("removeNumericLimit")} ${requirement.label || index + 1}`}
                  onClick={() => {
                    if (canWrite && !busy)
                      onChange(requirements.filter((_, i) => i !== index));
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              )}
            </div>
            <div className="psm-numeric-fields">
              {textField(requirement, index, "metric", "numericMetric", 120)}
              {textField(requirement, index, "label", "numericLabel", 200)}
              <label>
                {tx("numericOperator")}
                <select
                  value={requirement.operator}
                  onChange={event =>
                    patch(index, "operator", event.target.value)
                  }
                >
                  <option value="min">{tx("numericMinimum")}</option>
                  <option value="max">{tx("numericMaximum")}</option>
                  <option value="exact">{tx("numericExact")}</option>
                </select>
              </label>
              <label>
                {tx("numericValue")}
                <Input
                  type="number"
                  step="any"
                  value={
                    Number.isFinite(requirement.value) ? requirement.value : ""
                  }
                  onChange={event =>
                    patch(
                      index,
                      "value",
                      event.target.value === ""
                        ? Number.NaN
                        : event.target.valueAsNumber
                    )
                  }
                />
              </label>
              {textField(requirement, index, "unit", "numericUnit", 80)}
              {textField(requirement, index, "scope", "numericScope", 500)}
              {textField(requirement, index, "basis", "numericBasis", 500)}
              {textField(requirement, index, "reference", "reference", 1000)}
              {textField(requirement, index, "sourceUrl", "source", 2048)}
            </div>
            <label className="psm-check">
              <input
                type="checkbox"
                checked={requirement.confirmed}
                disabled={!validNumericRequirement(requirement)}
                onChange={event =>
                  patch(index, "confirmed", event.target.checked)
                }
              />
              {tx("numericConfirmed")}
            </label>
            {!validNumericRequirement(requirement) && (
              <p className="psm-source-pending">{tx("numericMissingFields")}</p>
            )}
            {isMatrixNumericSourceUrl(requirement.sourceUrl) && (
              <a
                className="psm-numeric-source"
                href={requirement.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {tx("openRecordedSource")}{" "}
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            )}
          </section>
        ))}
        {canWrite && (
          <Button
            type="button"
            variant="outline"
            disabled={requirements.length >= 30}
            onClick={() => {
              if (!canWrite || busy) return;
              onChange([
                ...requirements,
                {
                  id: `limit-${crypto.randomUUID()}`,
                  metric: "",
                  label: "",
                  operator: "min",
                  value: Number.NaN,
                  unit: "",
                  scope: "",
                  basis: "",
                  reference: "",
                  sourceUrl: "",
                  confirmed: false,
                },
              ]);
            }}
          >
            <Plus size={18} aria-hidden="true" />
            {tx("addNumericLimit")}
          </Button>
        )}
      </fieldset>
      <p className="psm-note">{tx("numericConfirmationHelp")}</p>
    </details>
  );
}

/** Receives the shared engine's result; never recalculates or parses prose limits. */
export function MatrixNumericFinal({
  result,
  language,
}: {
  result: MatrixNumericConstraintsResult;
  language: Language;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const number = (value: number) =>
    new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
      maximumSignificantDigits: 12,
    }).format(value);
  const operator = (value: "min" | "max" | "exact") =>
    tx(
      value === "min"
        ? "numericMinimum"
        : value === "max"
          ? "numericMaximum"
          : "numericExact"
    );
  const sourceDetail = (
    source: MatrixNumericRequirement & {
      column: string;
      role?: "binding" | "superseded" | "conflicting";
      reason?:
        | "applicability_unconfirmed"
        | "invalid_source"
        | "invalid_requirement"
        | "conversion_overflow";
    },
    key: string
  ) => (
    <li key={key}>
      <strong>
        {source.column} · {source.label}
      </strong>
      <p>
        {operator(source.operator)} {number(source.value)} {source.unit}
      </p>
      {source.role && (
        <p className="psm-note">
          {tx(
            source.role === "binding"
              ? "numericBinding"
              : source.role === "superseded"
                ? "numericSuperseded"
                : "numericConflicting"
          )}
        </p>
      )}
      {source.reason && (
        <p className="psm-source-pending">
          {tx(
            source.reason === "applicability_unconfirmed"
              ? "numericApplicabilityPending"
              : source.reason === "invalid_source"
                ? "numericSourceInvalid"
                : source.reason === "conversion_overflow"
                  ? "numericConversionOverflow"
                  : "numericRequirementInvalid"
          )}
        </p>
      )}
      <p className="psm-note">
        {source.scope} · {source.basis}
      </p>
      <p>{source.reference}</p>
      {isMatrixNumericSourceUrl(source.sourceUrl) && (
        <a
          className="psm-numeric-source"
          href={source.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {tx("openRecordedSource")}{" "}
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      )}
    </li>
  );
  return (
    <div className="psm-numeric-final">
      {result.requirements.map(requirement => (
        <article
          key={requirement.key}
          className={`psm-final-limit ${requirement.status === "conflict" ? "psm-final-conflict" : ""}`}
        >
          <strong>{requirement.label}</strong>
          {requirement.status === "conflict" ? (
            <p className="psm-conflict-label">
              <AlertTriangle size={18} aria-hidden="true" />
              {tx("numericConflict")}
            </p>
          ) : (
            <p className="psm-final-number">
              {requirement.exact !== null ? (
                <>
                  {tx("numericExact")} {number(requirement.exact)}{" "}
                  {requirement.unit}
                </>
              ) : (
                <>
                  {requirement.min !== null && (
                    <span>
                      {tx("numericMinimum")} {number(requirement.min)}{" "}
                      {requirement.unit}
                    </span>
                  )}
                  {requirement.max !== null && (
                    <span>
                      {tx("numericMaximum")} {number(requirement.max)}{" "}
                      {requirement.unit}
                    </span>
                  )}
                </>
              )}
            </p>
          )}
          <p className="psm-final-scope">
            {requirement.scope} · {requirement.basis}
          </p>
          {requirement.incompatibleWith.length > 0 && (
            <p className="psm-source-pending">{tx("numericDistinctScopes")}</p>
          )}
        </article>
      ))}
      {result.pending.length > 0 && (
        <p className="psm-source-pending psm-numeric-pending">
          <AlertTriangle size={16} aria-hidden="true" />
          {tx("numericPending")} · {result.pending.length}
        </p>
      )}
      {(result.requirements.length > 0 || result.pending.length > 0) && (
        <details className="psm-numeric-trace">
          <summary>{tx("numericTrace")}</summary>
          <ul>
            {result.requirements.flatMap(requirement =>
              requirement.sources.map((source, index) =>
                sourceDetail(
                  source,
                  `${requirement.key}:${source.column}:${source.id}:${index}`
                )
              )
            )}
          </ul>
          {result.pending.length > 0 && (
            <>
              <h4>{tx("numericPending")}</h4>
              <ul>
                {result.pending.map((source, index) =>
                  sourceDetail(
                    source,
                    `pending:${source.column}:${source.id}:${index}`
                  )
                )}
              </ul>
            </>
          )}
          <p className="psm-note">{tx("numericConfirmationHelp")}</p>
        </details>
      )}
    </div>
  );
}

import React, { useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  readWasteTreatment,
  hasWasteTreatmentValues,
  WASTE_TREATMENT_KEYS,
} from "@shared/waste-treatment";
import { TREATMENT_LABELS } from "./WasteTreatmentEditor";
import {
  summarizeWasteTreatment,
  type WasteTreatmentRecord,
} from "./waste-treatment-model";

export function WasteTreatmentRecordSummary({
  record,
}: {
  record: WasteTreatmentRecord;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const copy = TREATMENT_LABELS[en ? "en" : "pt"];
  const stored = readWasteTreatment(record.treatmentBreakdown);
  if (!stored || !hasWasteTreatmentValues(stored.values)) {
    return (
      <p className="text-xs text-muted-foreground">
        {record.treatmentBreakdown != null && !stored
          ? en
            ? "Invalid saved breakdown · review required"
            : "Repartição guardada inválida · requer revisão"
          : copy.noValues}
      </p>
    );
  }
  const number = (value: number) =>
    new Intl.NumberFormat(en ? "en-GB" : "pt-PT", {
      maximumFractionDigits: 2,
    }).format(value);
  return (
    <div className="space-y-1 text-xs text-foreground">
      {WASTE_TREATMENT_KEYS.map(key => (
        <p key={key}>
          {copy[key].replace(" (%)", "")}:{" "}
          <span className="font-medium tabular-nums">
            {stored.values[key] === null
              ? "—"
              : `${number(stored.values[key])}%`}
          </span>
        </p>
      ))}
      <p className="text-muted-foreground">
        {stored.values.complete
          ? en
            ? "Complete"
            : "Completa"
          : en
            ? "Partial"
            : "Parcial"}
      </p>
      {(stored.values.incineration ?? 0) > 0 && (
        <p className="text-muted-foreground">
          {copy[stored.values.incinerationContext]}
        </p>
      )}
      {stored.values.evidenceReference && (
        <p className="max-w-60 break-words text-muted-foreground">
          {copy.evidence}: {stored.values.evidenceReference}
        </p>
      )}
    </div>
  );
}

export function WasteTreatmentSummary({
  records,
  loading,
  error,
}: {
  records: WasteTreatmentRecord[];
  loading?: boolean;
  error?: string;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const copy = TREATMENT_LABELS[en ? "en" : "pt"];
  const summary = useMemo(() => summarizeWasteTreatment(records), [records]);
  const number = (value: number, digits = 2) =>
    new Intl.NumberFormat(en ? "en-GB" : "pt-PT", {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
  return (
    <section
      className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm"
      aria-label={copy.title}
    >
      <div>
        <h2 className="text-base font-semibold">{copy.title}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {en
            ? "Same project, year, subproject and dashboard filters (including LER and entity) as the e-GAR list. Each database record is counted once. Percentages are weighted by final / corrected tonnes, not initial or original quantity."
            : "Mesmo projeto, ano, subprojecto e filtros do dashboard (incluindo LER e entidade) da lista e-GAR. Cada registo da BD conta uma vez. Percentagens ponderadas por toneladas finais / corrigidas, não pela quantidade inicial ou original."}
        </p>
      </div>
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          {en ? "Loading breakdowns…" : "A consultar repartições…"}
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {en
            ? "Could not load breakdowns. Refresh the records."
            : "Não foi possível consultar repartições. Atualize os registos."}
        </p>
      ) : !summary.records || !summary.withValues ? (
        <p className="text-sm text-muted-foreground">
          {en
            ? "No treatment percentages recorded for this scope. No rate is inferred from the declared destination."
            : "Sem percentagens de tratamento registadas neste âmbito. Não se deduzem taxas do destino declarado."}
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summary.categories.map(category => (
              <div
                key={category.key}
                className="rounded-lg border border-border bg-background p-3 text-foreground"
              >
                <p className="text-xs text-muted-foreground">
                  {copy[category.key].replace(" (%)", "")}
                </p>
                <p className="mt-2 text-xl font-semibold tabular-nums">
                  {category.weightedPercent === null
                    ? "—"
                    : `${number(category.weightedPercent)}%`}
                </p>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {category.records ? `${number(category.tonnes, 3)} t` : "—"} ·{" "}
                  {en
                    ? "weight with explicit share"
                    : "massa com percentagem explícita"}
                  :{" "}
                  {category.records
                    ? `${number(category.knownWeight, 3)} t`
                    : "—"}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            {en
              ? "Each rate uses only records with an explicit value for that category. Category rates may have different coverage; do not add them. Allocated masses and the unknown remainder use the same final-weight base."
              : "Cada taxa usa apenas registos com valor explícito nessa categoria. As taxas podem ter cobertura diferente; não as somar. Massas atribuídas e restante desconhecido usam a mesma base de peso final."}
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs tabular-nums">
            <span>
              {en ? "Final mass" : "Massa final"}:{" "}
              {summary.quantified ? `${number(summary.finalWeight, 3)} t` : "—"}
            </span>
            <span>
              {en ? "Allocated" : "Atribuída"}:{" "}
              {summary.quantified
                ? `${number(summary.allocatedWeight, 3)} t`
                : "—"}
            </span>
            <span>
              {en ? "Unallocated / unknown" : "Por atribuir / desconhecida"}:{" "}
              {summary.quantified
                ? `${number(summary.unknownWeight, 3)} t`
                : "—"}
            </span>
            <span>
              {summary.complete}/{summary.records}{" "}
              {en ? "complete records" : "registos completos"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {en
              ? "Incineration context (not added again to treatment totals)"
              : "Contexto da incineração (não somado novamente aos totais de tratamento)"}
            : {copy.energy_recovery} {summary.incinerationContextRecords.energyRecovery ? `${number(summary.energyRecoveryWeight, 3)} t` : "—"}
            · {copy.disposal} {summary.incinerationContextRecords.disposal ? `${number(summary.incinerationDisposalWeight, 3)} t` : "—"}
            · {en ? "mixed / unknown context" : "contexto misto / desconhecido"}{" "}
            {summary.incinerationContextRecords.unknown ? `${number(summary.incinerationContextUnknownWeight, 3)} t` : "—"}.
          </p>
        </>
      )}
      {!loading &&
        !error &&
        (summary.invalidWeight > 0 || summary.invalidBreakdown > 0) && (
          <p role="status" className="text-xs text-destructive">
            {en
              ? "Excluded invalid quantities"
              : "Quantidades inválidas excluídas"}
            : {summary.invalidWeight} ·{" "}
            {en
              ? "Invalid breakdowns (no rate inferred)"
              : "Repartições inválidas (sem taxa inferida)"}
            : {summary.invalidBreakdown}
          </p>
        )}
    </section>
  );
}

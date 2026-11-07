import React, { useId, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  EMPTY_WASTE_TREATMENT,
  WASTE_TREATMENT_KEYS,
  INCINERATION_CONTEXTS,
  parseWastePercentage,
  wasteTreatmentInputSchema,
  wasteTreatmentSum,
  type WasteTreatmentInput,
  type WasteTreatmentKey,
} from "@shared/waste-treatment";

export const TREATMENT_LABELS = {
  pt: {
    title: "Repartição do tratamento final",
    recycling: "Reciclagem (%)",
    landfillDisposal: "Aterro / eliminação, sem incineração (%)",
    incineration: "Incineração (%)",
    other: "Outro tratamento (%)",
    complete: "Repartição completa · soma 100%",
    evidence: "Referência de evidência (opcional)",
    context: "Contexto da incineração",
    unknown: "Não conhecido",
    energy_recovery: "Com recuperação de energia",
    disposal: "Sem recuperação de energia / eliminação",
    mixed: "Misto · sem sub-repartição comprovada",
    guidance:
      "Percentagens da quantidade final / corrigida desta e-GAR. Vazio = desconhecido, não 0. Aterro / eliminação exclui a incineração. Não deduzir valores a partir de R13, operação ou destino declarado.",
    invalid:
      "Use números finitos entre 0 e 100. A soma não pode exceder 100%; se completa, preencha todos os valores (incluindo zeros) e some 100%. O contexto exige incineração positiva.",
    allocated: "Percentagem atribuída",
    unallocated: "Por atribuir / desconhecido",
    save: "Guardar repartição",
    saving: "A guardar…",
    cancel: "Cancelar",
    saved: "Repartição guardada",
    failure: "Não foi possível guardar. Atualize o registo e tente novamente.",
    noValues: "Sem percentagens registadas",
    edit: "Editar repartição",
    finalWeight: "Quantidade final / corrigida",
  },
  en: {
    title: "Final treatment breakdown",
    recycling: "Recycling (%)",
    landfillDisposal: "Landfill / disposal, excluding incineration (%)",
    incineration: "Incineration (%)",
    other: "Other treatment (%)",
    complete: "Complete breakdown · total 100%",
    evidence: "Evidence reference (optional)",
    context: "Incineration context",
    unknown: "Unknown",
    energy_recovery: "With energy recovery",
    disposal: "Without energy recovery / disposal",
    mixed: "Mixed · no evidenced sub-breakdown",
    guidance:
      "Percentages of this e-GAR's final / corrected quantity. Blank = unknown, not 0. Landfill / disposal excludes incineration. Do not infer values from R13, operation or declared destination.",
    invalid:
      "Use finite numbers between 0 and 100. Total must not exceed 100%; if complete, enter every value (including zeros) totalling 100%. Context requires positive incineration.",
    allocated: "Allocated percentage",
    unallocated: "Unallocated / unknown",
    save: "Save breakdown",
    saving: "Saving…",
    cancel: "Cancel",
    saved: "Breakdown saved",
    failure: "Could not save. Refresh the record and try again.",
    noValues: "No percentages recorded",
    edit: "Edit breakdown",
    finalWeight: "Final / corrected quantity",
  },
};

export type WasteTreatmentDraft = Record<WasteTreatmentKey, string> & {
  complete: boolean;
  incinerationContext: WasteTreatmentInput["incinerationContext"];
  evidenceReference: string;
};
export function wasteTreatmentDraft(
  values: WasteTreatmentInput = EMPTY_WASTE_TREATMENT
): WasteTreatmentDraft {
  return {
    recycling: values.recycling === null ? "" : String(values.recycling),
    landfillDisposal:
      values.landfillDisposal === null ? "" : String(values.landfillDisposal),
    incineration:
      values.incineration === null ? "" : String(values.incineration),
    other: values.other === null ? "" : String(values.other),
    complete: values.complete,
    incinerationContext: values.incinerationContext,
    evidenceReference: values.evidenceReference ?? "",
  };
}
export function validateWasteTreatmentDraft(draft: WasteTreatmentDraft) {
  const values = {
    ...draft,
    ...Object.fromEntries(
      WASTE_TREATMENT_KEYS.map(key => [key, parseWastePercentage(draft[key])])
    ),
    evidenceReference: draft.evidenceReference.trim() || null,
  };
  return wasteTreatmentInputSchema.safeParse(values);
}
export function WasteTreatmentFields({
  draft,
  onChange,
  disabled = false,
}: {
  draft: WasteTreatmentDraft;
  onChange: (draft: WasteTreatmentDraft) => void;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const copy = TREATMENT_LABELS[language === "en" ? "en" : "pt"];
  const prefix = useId();
  const validation = validateWasteTreatmentDraft(draft);
  const sum = validation.success ? wasteTreatmentSum(validation.data) : null;
  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 space-y-3 rounded-lg border border-border bg-background p-3 text-foreground"
    >
      <legend className="px-1 text-sm font-semibold">{copy.title}</legend>
      <p
        id={`${prefix}-help`}
        className="text-xs leading-5 text-muted-foreground"
      >
        {copy.guidance}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {WASTE_TREATMENT_KEYS.map(key => (
          <div key={key}>
            <label
              htmlFor={`${prefix}-${key}`}
              className="mb-1 block text-xs font-medium"
            >
              {copy[key]}
            </label>
            <Input
              id={`${prefix}-${key}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="h-9 text-sm tabular-nums"
              value={draft[key]}
              aria-describedby={`${prefix}-help`}
              aria-invalid={parseWastePercentage(draft[key]) === "invalid"}
              onChange={event => {
                const text = event.target.value;
                const percentage = parseWastePercentage(text);
                onChange({
                  ...draft,
                  [key]: text,
                  ...(key === "incineration" &&
                  (percentage === null || percentage === 0)
                    ? { incinerationContext: "unknown" as const }
                    : {}),
                });
              }}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${prefix}-context`}
            className="mb-1 block text-xs font-medium"
          >
            {copy.context}
          </label>
          <select
            id={`${prefix}-context`}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={draft.incinerationContext}
            disabled={
              disabled ||
              !(
                typeof parseWastePercentage(draft.incineration) === "number" &&
                Number(draft.incineration.replace(",", ".")) > 0
              )
            }
            onChange={event =>
              onChange({
                ...draft,
                incinerationContext: event.target
                  .value as WasteTreatmentInput["incinerationContext"],
              })
            }
          >
            {INCINERATION_CONTEXTS.map(context => (
              <option key={context} value={context}>
                {copy[context]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${prefix}-evidence`}
            className="mb-1 block text-xs font-medium"
          >
            {copy.evidence}
          </label>
          <Input
            id={`${prefix}-evidence`}
            value={draft.evidenceReference}
            maxLength={500}
            className="h-9 text-sm"
            onChange={event =>
              onChange({ ...draft, evidenceReference: event.target.value })
            }
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={draft.complete}
          onChange={event =>
            onChange({ ...draft, complete: event.target.checked })
          }
          className="h-4 w-4 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {copy.complete}
      </label>
      {!validation.success ? (
        <p role="alert" className="text-xs text-destructive">
          {copy.invalid}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {copy.allocated}: {sum}% · {copy.unallocated}:{" "}
          {Math.max(0, 100 - sum!)}%
        </p>
      )}
    </fieldset>
  );
}

/** Own draft only for the lifetime of this editor; never writes to notes/localStorage. */
export function WasteTreatmentEditor({
  values,
  onSave,
  onCancel,
}: {
  values: WasteTreatmentInput | null;
  onSave: (values: WasteTreatmentInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { language } = useLanguage();
  const copy = TREATMENT_LABELS[language === "en" ? "en" : "pt"];
  const [draft, setDraft] = useState(() =>
    wasteTreatmentDraft(values ?? EMPTY_WASTE_TREATMENT)
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const validation = validateWasteTreatmentDraft(draft);
  return (
    <div className="space-y-3">
      <WasteTreatmentFields
        draft={draft}
        onChange={next => {
          setDraft(next);
          setError(null);
        }}
        disabled={pending}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending || !validation.success}
          onClick={async () => {
            if (!validation.success) return;
            setPending(true);
            setError(null);
            try {
              await onSave(validation.data);
            } catch {
              setError(copy.failure);
            } finally {
              setPending(false);
            }
          }}
        >
          {pending ? copy.saving : copy.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={onCancel}
        >
          {copy.cancel}
        </Button>
      </div>
    </div>
  );
}

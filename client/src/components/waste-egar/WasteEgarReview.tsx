import React, { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { EGAR_FIELD_KEYS, wasteEgarPrefill, type EgarBasis, type EgarFieldKey, type EgarStatus, type EgarWarning, type WasteEgarExtraction, type WasteEgarPrefill } from "@shared/waste-egar";

const labels: Record<EgarFieldKey, [string, string]> = {
  number: ["N.º e-GAR", "e-GAR number"], code: ["Código e-GAR (mascarado)", "e-GAR code (masked)"],
  issueDate: ["Data de emissão", "Issue date"], transportDate: ["Data de transporte · período de reporte", "Transport date · reporting period"],
  lerCode: ["Código LER", "Waste code (LER)"], designation: ["Designação", "Description"], quantity: ["Quantidade efetiva declarada (t)", "Effective declared quantity (t)"],
  producerName: ["Produtor / detentor", "Producer / holder"], producerNif: ["NIF do produtor", "Producer tax ID"], producerApa: ["APA do produtor", "Producer APA code"],
  transporterName: ["Transportador", "Transporter"], transporterNif: ["NIF do transportador", "Transporter tax ID"], transporterApa: ["APA do transportador", "Transporter APA code"],
  recipientName: ["Destinatário", "Recipient"], recipientNif: ["NIF do destinatário", "Recipient tax ID"], recipientApa: ["APA do destinatário", "Recipient APA code"],
};
const statuses: Record<EgarStatus, [string, string]> = {
  extracted: ["Extraído · por rever", "Extracted · to review"], missing: ["Não encontrado", "Not found"],
  invalid: ["Não interpretável", "Not interpretable"], conflict: ["Valores em conflito", "Conflicting values"], pending: ["Correção pendente", "Pending correction"],
};
const bases: Record<EgarBasis, [string, string]> = {
  document: ["Documento", "Document"], initial: ["Inicial", "Initial"], estimated: ["Estimado", "Estimated"],
  received: ["Recebido", "Received"], corrected: ["Corrigido", "Corrected"], proposed: ["Proposto · não aceite", "Proposed · not accepted"],
};
const warnings: Record<EgarWarning, [string, string]> = {
  not_egar: ["Não foi reconhecida uma guia e-GAR legível.", "No readable e-GAR guide was recognized."],
  missing_required: ["Faltam número da guia, data de transporte, LER ou quantidade.", "The guide number, transport date, waste code or quantity is missing."],
  invalid_value: ["Existem valores não interpretáveis; não foi usada a versão inicial em substituição.", "Some values cannot be interpreted; initial values were not substituted."],
  conflicting_values: ["Existem valores de igual precedência em conflito; não foi escolhido um arbitrariamente.", "Equally ranked values conflict; no arbitrary choice was made."],
  pending_correction: ["Existe uma proposta de correção sem aceitação explícita. Reveja o documento.", "A correction proposal has no explicit acceptance. Review the document."],
  unknown_unit: ["Unidade em falta, incompatível ou não mássica. Não foram inferidas toneladas.", "Missing, conflicting or non-mass unit. Tonnes were not inferred."],
  ambiguous_number: ["Separador decimal / de milhares ambíguo. Confirme a quantidade no PDF.", "Ambiguous decimal / thousands separator. Check the quantity in the PDF."],
  initial_designation_not_reused: ["O LER foi alterado; a designação inicial não foi reutilizada. Confirme a nova designação no editor.", "The waste code changed; the initial description was not reused. Confirm the new description in the editor."],
};

/** Transient, presentational review. onApply only fills the parent's editor; never creates a record. */
export function WasteEgarReview({ extraction, onApply, onCancel }: {
  extraction: WasteEgarExtraction;
  onApply: (draft: WasteEgarPrefill) => void;
  onCancel: () => void;
}) {
  const { language } = useLanguage();
  const index = language === "en" ? 1 : 0;
  const copy = (pt: string, en: string) => index ? en : pt;
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => { setConfirmed(false); }, [extraction]);
  const draft = wasteEgarPrefill(extraction);
  return (
    <section aria-label={copy("Revisão da extração e-GAR", "e-GAR extraction review")} className="space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">North Start · e-GAR</p>
        <h2 className="text-lg font-semibold">{copy("Rever antes de preencher", "Review before filling")}</h2>
        <p className="text-sm text-muted-foreground">{copy("Pré-visualização automática de texto PDF. Não valida a guia no SILIAMB, a pesagem ou o tratamento. Nada foi guardado.", "Automatic PDF text preview. Does not verify the guide in SILIAMB, weighing or treatment. Nothing has been saved.")}</p>
        <p className="text-sm text-muted-foreground">{copy("A data de transporte define o período. LER corrigido e quantidade corrigida / recebida prevalecem sobre valores iniciais / estimados apenas quando legíveis e sem conflitos.", "Transport date defines the period. Corrected waste code and corrected / received quantity override initial / estimated values only when readable and unambiguous.")}</p>
      </header>
      {extraction.warnings.length > 0 && (
        <ul role="status" className="space-y-1 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
          {extraction.warnings.map(warning => <li key={warning}>{warnings[warning][index]}</li>)}
        </ul>
      )}
      <dl className="grid gap-3 md:grid-cols-2">
        {EGAR_FIELD_KEYS.map(key => {
          const field = extraction.fields[key];
          const code = key === "code";
          const value = code ? field.value ? "••••••••" : "—" : field.value ?? "—";
          return (
            <div key={key} className="min-w-0 rounded-lg border border-border p-3">
              <dt className="text-xs font-medium text-muted-foreground">{labels[key][index]}</dt>
              <dd className="mt-1 break-words text-sm font-semibold">{value}</dd>
              <dd className={`mt-1 text-xs ${["invalid", "conflict", "pending"].includes(field.status) ? "text-destructive" : "text-muted-foreground"}`}>
                {statuses[field.status][index]}{field.basis ? ` · ${bases[field.basis][index]}` : ""}
              </dd>
              {field.candidates.length > 0 && (
                <dd className="mt-2">
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer rounded py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{copy("Ver proveniência e valores de origem", "View provenance and source values")}</summary>
                    <ul className="mt-2 space-y-2">
                      {field.candidates.map((candidate, position) => (
                        <li key={`${candidate.page}-${candidate.line}-${position}`} className="break-words">
                          <p>{copy("Página", "Page")} {candidate.page} · {copy("linha", "line")} {candidate.line} · {candidate.label} · {bases[candidate.basis][index]}</p>
                          <p>{code ? "••••••••" : candidate.raw || "—"}{!code && candidate.value !== null ? ` → ${candidate.value}${key === "quantity" ? " t" : ""}` : ""}</p>
                          {candidate.hazardous && <p>{copy("Asterisco de perigosidade no documento; não é validação do catálogo.", "Hazard asterisk in the document; not catalogue validation.")}</p>}
                        </li>
                      ))}
                    </ul>
                  </details>
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      <p className="text-xs text-muted-foreground">{copy("Produtor, transportador e destinatário são papéis documentais distintos. Não atribuem a entidade contributora ou o subprojecto e não definem o destino de tratamento.", "Producer, transporter and recipient are distinct document roles. They do not assign the contributing company or subproject or infer treatment destination.")}</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={!draft} className="mt-1 h-4 w-4 shrink-0 accent-primary focus-visible:ring-2 focus-visible:ring-ring" />
        {copy("Comparei os valores e correções com o PDF. Pretendo apenas preencher o editor para revisão, sem guardar.", "I compared the values and corrections with the PDF. I only want to fill the editor for review, without saving.")}
      </label>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel}>{copy("Cancelar", "Cancel")}</Button>
        <Button type="button" disabled={!confirmed || !draft} onClick={() => { if (confirmed && draft) onApply(draft); }}>{copy("Preencher editor · não guardar", "Fill editor · do not save")}</Button>
      </div>
      {!draft && <p className="text-sm text-destructive">{copy("Extração incompleta ou ambígua. Use o registo manual; não foi aplicado nenhum valor automaticamente.", "Incomplete or ambiguous extraction. Use manual entry; no value was applied automatically.")}</p>}
    </section>
  );
}

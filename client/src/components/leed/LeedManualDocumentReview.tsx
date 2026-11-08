import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { materialAnalysisContext } from "@shared/leed-as-built";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { privateDocumentUrl } from "./leed-material-analysis-view";
import type { WorkbenchLanguage } from "./leed-material-workbench-text";

type Entry = { page: string; quote: string; value: string; unit: string };
type Props = {
  material: any;
  document: any;
  certification: any;
  credits: any[];
  language: WorkbenchLanguage;
};
export function LeedManualDocumentReview(props: Props) {
  if (
    !readLeedMaterialMetadata(props.material.metadataJson)
      ?.elementRequirementsContext
  )
    return null;
  return <CitedReview {...props} />;
}
function CitedReview({
  material,
  document,
  certification,
  credits,
  language,
}: {
  material: any;
  document: any;
  certification: any;
  credits: any[];
  language: WorkbenchLanguage;
}) {
  const tx = (pt: string, en: string) => (language === "pt" ? pt : en);
  const metadata = readLeedMaterialMetadata(material.metadataJson);
  const requirements = metadata?.asBuiltRequirements ?? [];
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const context = useMemo(
    () =>
      materialAnalysisContext(
        material,
        certification?.leedSystem ?? "",
        credits,
        certification
      ),
    [material, certification, credits]
  );
  const utils = trpc.useUtils();
  const save = trpc.leed.manualMaterialDocumentAnalysis.useMutation({
    onSuccess: () => {
      setConfirmed(false);
      setError("");
      void utils.leed.workspace.invalidate();
      void utils.leed.materialHistory.invalidate({ materialId: material.id });
      toast.success(
        tx(
          "Leitura citada guardada. A decisão continua a ser humana.",
          "Cited reading saved. The decision remains human."
        )
      );
    },
    onError: cause => {
      setError(cause.message);
    },
  });
  const entry = (id: string): Entry =>
    entries[id] ?? { page: "", quote: "", value: "", unit: "" };
  const change = (id: string, key: keyof Entry, value: string) => {
    setEntries(current => ({
      ...current,
      [id]: { ...entry(id), [key]: value },
    }));
    setConfirmed(false);
    setError("");
  };
  const included = requirements.filter(r => entry(r.id).quote.trim());
  const valid =
    !!certification &&
    included.length > 0 &&
    included.every(r => {
      const e = entry(r.id);
      return (
        Number.isInteger(Number(e.page)) &&
        Number(e.page) >= 1 &&
        Number(e.page) <= 150 &&
        (r.operator === "documentary" ||
          (!!e.value.trim() &&
            Number.isFinite(Number(e.value)) &&
            !!e.unit.trim()))
      );
    });
  const url = privateDocumentUrl(document.fileKey);
  if (!metadata?.elementRequirementsContext) return null;
  return (
    <details className="leed-manual-review">
      <summary>
        {tx(
          "Ler manualmente: página + citação",
          "Read manually: page + quotation"
        )}
      </summary>
      <p className="lmw-muted">
        {tx(
          "Sem IA ativa, copie o texto literal do PDF e indique a página. O servidor verifica se a citação existe nessa página e compara apenas números com a mesma unidade. Campos sem prova ficam em falta; isto não aprova o material.",
          "Without active AI, copy literal PDF text and enter its page. The server verifies the quotation on that page and compares only numbers with the same unit. Unproven fields stay missing; this does not approve the material."
        )}
      </p>
      {!requirements.length ? (
        <p className="lmw-warning">
          {tx(
            "Confirme primeiro os requisitos do elemento.",
            "Confirm the component requirements first."
          )}
        </p>
      ) : (
        requirements.map(r => {
          const e = entry(r.id);
          return (
            <fieldset key={r.id} className="manual-check">
              <legend>{r.requirement}</legend>
              <p className="lmw-muted">
                {r.operator === "documentary"
                  ? tx("Evidência documental", "Documentary evidence")
                  : `${r.operator === "min" ? "≥" : r.operator === "max" ? "≤" : "="} ${r.value} ${r.unit}`}{" "}
                · {r.source} · {r.revision}
              </p>
              <div className="field-grid">
                <label>
                  {tx("Página", "Page")}
                  <Input
                    type="number"
                    min="1"
                    max="150"
                    step="1"
                    value={e.page}
                    onChange={event => change(r.id, "page", event.target.value)}
                  />
                </label>
                {url && (
                  <a
                    href={`${url}#page=${Number(e.page) || 1}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lmw-link"
                  >
                    {tx("Abrir o PDF nesta página", "Open PDF at this page")}
                  </a>
                )}
              </div>
              <label>
                {tx("Citação literal da ficha", "Literal datasheet quotation")}
                <Textarea
                  maxLength={1200}
                  value={e.quote}
                  onChange={event => change(r.id, "quote", event.target.value)}
                />
              </label>
              {r.operator !== "documentary" && (
                <div className="field-grid">
                  <label>
                    {tx("Valor escrito na ficha", "Value written in datasheet")}
                    <Input
                      type="number"
                      step="any"
                      value={e.value}
                      onChange={event =>
                        change(r.id, "value", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {tx(
                      "Unidade escrita na ficha",
                      "Unit written in datasheet"
                    )}
                    <Input
                      value={e.unit}
                      maxLength={100}
                      onChange={event =>
                        change(r.id, "unit", event.target.value)
                      }
                    />
                  </label>
                </div>
              )}
            </fieldset>
          );
        })
      )}
      <label className="confirm-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={event => setConfirmed(event.target.checked)}
        />
        <span>
          {tx(
            "Verifiquei que estas citações pertencem a este produto e ao âmbito do requisito. Valores ausentes não foram inferidos.",
            "I verified these quotations belong to this product and requirement scope. Missing values have not been inferred."
          )}
        </span>
      </label>
      {error && (
        <p role="alert" className="lmw-warning">
          {error}
        </p>
      )}
      <Button
        disabled={!valid || !confirmed || save.isPending}
        onClick={() =>
          save.mutate({
            documentId: document.id,
            language,
            version: certification.leedSystem,
            context,
            extractions: included.map(r => {
              const e = entry(r.id);
              return {
                checkId: `asbuilt:${r.id}`,
                extractedValue:
                  r.operator === "documentary" ? null : Number(e.value),
                extractedUnit:
                  r.operator === "documentary" ? null : e.unit.trim(),
                citations: [{ page: Number(e.page), quote: e.quote }],
              };
            }),
          })
        }
      >
        {tx(
          save.isPending
            ? "A validar e guardar…"
            : "Validar citações e comparar",
          save.isPending
            ? "Validating and saving…"
            : "Validate quotations and compare"
        )}
      </Button>
    </details>
  );
}

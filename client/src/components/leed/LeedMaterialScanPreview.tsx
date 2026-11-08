import React, { useState } from "react";
import { FileSearch, Info } from "lucide-react";
import { materialScanPreview } from "@shared/leed-material-scan-preview";
import type { ProcurementCredit } from "@shared/leed-material-procurement";
import { procurementDocumentLabel } from "./leed-material-procurement-text";
import { safeHttps } from "./leed-material-workbench-text";
const copy = {
  pt: {
    title: "O que vamos procurar na ficha",
    identity: "Produto, fabricante, classe e revisão",
    identityHelp:
      "Extração literal com página e citação. A equipa confirma a identidade; a categoria não identifica o produto real.",
    rules: "Critérios de comparação do projeto",
    preparatory: "Verificação documental por categoria",
    noRule:
      "Ainda não há um critério de projeto ligado. Podemos recolher os dados, mas não concluir cumprimento LEED até a equipa definir o requisito aplicável.",
    criterion: "Requisito registado",
    parameter: "Dado / verificação",
    document: "Documento a consultar",
    detail: "Ver explicação e fonte",
    source: "Fonte",
    more: "Ver todas as verificações",
    less: "Recolher verificações",
    distinction:
      "Os critérios do scorecard são comparados com a evidência. A biblioteca abaixo orienta a leitura — não define um limite LEED nem prova instalação. O resultado mostra apoio documental, lacunas e conflitos; a decisão é humana.",
    missing:
      "Dados não encontrados ficam em falta — nunca são assumidos como zero ou conformes.",
    sourceMissing: "Fonte oficial não associada; a equipa tem de a confirmar.",
  },
  en: {
    title: "What we will look for in the sheet",
    identity: "Product, manufacturer, grade and revision",
    identityHelp:
      "Literal extraction with page and quote. The team confirms identity; the category does not identify the actual product.",
    rules: "Project comparison criteria",
    preparatory: "Category documentary checks",
    noRule:
      "No project criterion is linked yet. We can collect data, but cannot conclude LEED compliance until the team defines the applicable requirement.",
    criterion: "Recorded requirement",
    parameter: "Data / check",
    document: "Document to consult",
    detail: "View explanation and source",
    source: "Source",
    more: "Show every check",
    less: "Collapse checks",
    distinction:
      "Scorecard criteria are compared with evidence. The library below guides reading — it does not define a LEED threshold or prove installation. Results show documentary support, gaps and conflicts; a human makes the decision.",
    missing: "Missing data remains missing — never assumed zero or compliant.",
    sourceMissing: "Official source not linked; the team must confirm it.",
  },
};
export function LeedMaterialScanPreview({
  categoryId,
  version,
  credits,
  certificationId,
  language,
}: {
  categoryId: string;
  version: string;
  credits: ProcurementCredit[];
  certificationId: number;
  language: "pt" | "en";
}) {
  const t = copy[language];
  const plan = materialScanPreview(
    categoryId,
    version,
    credits,
    certificationId,
    language
  );
  const [all, setAll] = useState(false);
  if (!plan.supportedVersion) return null;
  const checks = [...plan.preparatory].sort(
    (a, b) =>
      Number(a.id.startsWith("guide:epd-carbon:")) -
      Number(b.id.startsWith("guide:epd-carbon:"))
  );
  return (
    <section className="lmw-scan-preview" aria-label={t.title}>
      <h4>
        <FileSearch size={20} aria-hidden="true" />
        {t.title}
      </h4>
      <div className="lmw-scan-identity">
        <strong>{t.identity}</strong>
        <p>{t.identityHelp}</p>
      </div>
      <h5>
        {t.rules} <span>{plan.registered.length}</span>
      </h5>
      {!plan.registered.length ? (
        <p className="lmw-scan-gap">
          <Info size={16} aria-hidden="true" />
          {t.noRule}
        </p>
      ) : (
        <div className="lmw-scan-rules">
          {plan.registered.map(rule => (
            <article key={rule.id}>
              <strong>{rule.title}</strong>
              <p>
                {rule.requirement.length > 200
                  ? `${rule.requirement.slice(0, 200).trim()}…`
                  : rule.requirement}
              </p>
              <details>
                <summary>
                  {t.criterion} · {t.detail}
                </summary>
                <p className="lmw-preserve">{rule.requirement}</p>
                {safeHttps(rule.sourceUrl) ? (
                  <a
                    className="lmw-link"
                    href={safeHttps(rule.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.source}
                  </a>
                ) : (
                  <small>{t.sourceMissing}</small>
                )}
              </details>
            </article>
          ))}
        </div>
      )}
      {!!plan.preparatory.length && (
        <>
          <h5>
            {t.preparatory} <span>{plan.preparatory.length}</span>
          </h5>
          <div className="lmw-scan-checks">
            {(all ? checks : checks.slice(0, 4)).map(check => (
              <article key={check.id} data-check-id={check.id}>
                <strong>{check.title}</strong>
                <span>
                  {procurementDocumentLabel(
                    check.documents[0] || "PDF",
                    language
                  )}
                </span>
                <details>
                  <summary>{t.detail}</summary>
                  <p>{check.detail}</p>
                  <ul>
                    {check.documents.map(d => (
                      <li key={d}>{procurementDocumentLabel(d, language)}</li>
                    ))}
                  </ul>
                  {safeHttps(check.sourceUrl) && (
                    <a
                      className="lmw-link"
                      href={safeHttps(check.sourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t.source}
                    </a>
                  )}{" "}
                  · {check.revision}
                </details>
              </article>
            ))}
          </div>
          {plan.preparatory.length > 4 && (
            <button
              type="button"
              className="lmw-link"
              aria-expanded={all}
              onClick={() => setAll(v => !v)}
            >
              {all ? t.less : `${t.more} (${plan.preparatory.length})`}
            </button>
          )}
        </>
      )}
      <p className="lmw-muted lmw-scan-boundary">{t.distinction}</p>
      <small className="lmw-muted">{t.missing}</small>
    </section>
  );
}

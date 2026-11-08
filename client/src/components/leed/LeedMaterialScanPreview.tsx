import React from "react";
import { materialRequirementSheet } from "@shared/leed-material-requirement-sheet";
import type { ProcurementCredit } from "@shared/leed-material-procurement";
import { safeHttps } from "./leed-material-workbench-text";
import "./leed-material-simple.css";
const copy = {
  pt: {
    title: "O que este material precisa de demonstrar",
    parameter: "Parâmetro",
    expected: "Condição / limite a verificar",
    document: "Evidência necessária",
    project: "Requisito do projeto",
    projectRules: "Condições dos créditos ligados",
    projectScope:
      "Estas condições pertencem ao crédito do projeto: quotas de produtos/fabricantes/custos não são limites técnicos individuais deste material.",
    documentary: "Verificação documental",
    projectSpec: "Conforme especificação",
    detail: "Requisito completo e fonte",
    source: "Consultar fonte",
    noRule:
      "Sem limite de projeto registado para esta categoria. Podemos extrair os dados; a conformidade fica pendente da definição do requisito.",
    note: "A análise compara o PDF com estas verificações e indica comprovado, em falta ou conflito — a decisão final é humana.",
    library: "Biblioteca técnica completa · documentos e fontes",
    profiles: "Exemplos de limites de COV · confirmar categoria e edição",
    optional:
      "Referências opcionais, não limites ativos deste projeto. Não demonstram emissões interiores nem aprovam o produto.",
    identity: "Identificação do produto",
    identify:
      "Fabricante, modelo/formulação, revisão e uso previstos devem corresponder ao produto fornecido.",
    identityDoc: "Ficha técnica do fabricante",
    noSource: "Fonte do requisito ainda não associada.",
  },
  en: {
    title: "What this material needs to demonstrate",
    parameter: "Parameter",
    expected: "Condition / limit to check",
    document: "Required evidence",
    project: "Project requirement",
    projectRules: "Linked credit conditions",
    projectScope:
      "These conditions belong to the project credit: product/manufacturer/cost quotas are not individual technical limits for this material.",
    documentary: "Documentary check",
    projectSpec: "Per project specification",
    detail: "Full requirement and source",
    source: "Open source",
    noRule:
      "No project limit recorded for this category. Data can be extracted; compliance remains pending until the requirement is defined.",
    note: "Analysis compares the PDF with these checks and shows evidence, missing data or conflicts — a human makes the final decision.",
    library: "Complete technical library · evidence and sources",
    profiles: "VOC limit examples · confirm category and release",
    optional:
      "Optional references, not active project limits. They do not demonstrate indoor emissions or approve the product.",
    identity: "Product identification",
    identify:
      "Manufacturer, model/formulation, revision and intended use must match the supplied product.",
    identityDoc: "Manufacturer technical sheet",
    noSource: "Requirement source not yet linked.",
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
  const sheet = materialRequirementSheet(
    categoryId,
    version,
    credits,
    certificationId,
    language
  );
  if (!sheet.supportedVersion) return null;
  return (
    <section className="lmw-requirement-sheet" aria-label={t.title}>
      <h4>{t.title}</h4>
      <p className="lmw-sheet-note">{t.note}</p>
      {sheet.missing.noProjectRequirements && (
        <p className="lmw-sheet-gap">{t.noRule}</p>
      )}
      <table className="lmw-sheet-table">
        <thead>
          <tr>
            <th>{t.parameter}</th>
            <th>{t.expected}</th>
            <th>{t.document}</th>
          </tr>
        </thead>
        <tbody>
          <tr data-check-id="product-identity">
            <td data-label={t.parameter}>
              <strong>{t.identity}</strong>
            </td>
            <td data-label={t.expected}>{t.identify}</td>
            <td data-label={t.document}>{t.identityDoc}</td>
          </tr>
          {sheet.rows
            .filter(row => row.kind !== "project")
            .map(row => (
              <tr key={row.id} data-check-id={row.checkIds.join(" ")}>
                <td data-label={t.parameter}>
                  <strong>{row.parameter}</strong>
                  <small className="lmw-sheet-kind">
                    {row.kind === "project"
                      ? t.project
                      : row.kind === "project_spec"
                        ? t.projectSpec
                        : t.documentary}
                  </small>
                </td>
                <td data-label={t.expected}>
                  {row.expected}
                  <details>
                    <summary>{t.detail}</summary>
                    <p className="lmw-preserve">
                      {row.fullText || row.expected}
                    </p>
                    {safeHttps(row.sourceUrl) ? (
                      <a
                        href={safeHttps(row.sourceUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.source}
                      </a>
                    ) : row.kind === "project" ? (
                      <small>{t.noSource}</small>
                    ) : null}
                  </details>
                </td>
                <td data-label={t.document}>{row.document}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {sheet.hasProjectRequirements && (
        <details className="lmw-sheet-reference">
          <summary>
            {t.projectRules} (
            {sheet.rows.filter(row => row.kind === "project").length})
          </summary>
          <p>{t.projectScope}</p>
          {sheet.rows
            .filter(row => row.kind === "project")
            .map(row => (
              <article key={row.id}>
                <strong>{row.parameter}</strong>
                <p className="lmw-preserve">{row.expected}</p>
                {safeHttps(row.sourceUrl) ? (
                  <a
                    href={safeHttps(row.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.source}
                  </a>
                ) : (
                  <small>{t.noSource}</small>
                )}
              </article>
            ))}
        </details>
      )}
      {!!sheet.referenceProfiles.length && (
        <details className="lmw-sheet-reference">
          <summary>{t.profiles}</summary>
          <p>{t.optional}</p>
          {sheet.referenceProfiles.map(profile => (
            <article key={profile.id}>
              <strong>
                {profile.title}: {profile.value} {profile.unit}
              </strong>
              <p>{profile.scope}</p>
              {safeHttps(profile.sourceUrl) && (
                <a
                  href={safeHttps(profile.sourceUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.source}
                </a>
              )}
            </article>
          ))}
        </details>
      )}
      {!!sheet.allChecks.length && (
        <details className="lmw-sheet-reference">
          <summary>
            {t.library} ({sheet.allChecks.length})
          </summary>
          {sheet.allChecks.map(check => (
            <article key={check.id}>
              <strong>{check.title}</strong>
              <p className="lmw-preserve">{check.detail}</p>
              {!!check.documents.length && (
                <p>
                  <b>{t.document}:</b> {check.documents.join("; ")}
                </p>
              )}
              {safeHttps(check.sourceUrl) && (
                <a
                  href={safeHttps(check.sourceUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.source}
                </a>
              )}
            </article>
          ))}
        </details>
      )}
    </section>
  );
}

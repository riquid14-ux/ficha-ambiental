import React, { useMemo } from "react";
import { BookOpen, ExternalLink, FileText, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  matrixGuidance,
  matrixGuidanceDraft,
} from "@shared/project-standards-guidance";
import type {
  MatrixCellInput,
  MatrixColumn,
  MatrixRow,
} from "@shared/project-standards-matrix";
import { projectStandardsText } from "@/lib/project-standards-text";
import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";
import { matrixRowLabel } from "@shared/project-standards-matrix";
import {
  projectDefinitionText,
  type ProjectReferenceDefinition,
} from "@shared/project-standards-definitions";

const safeSource = (url: string) => {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
};
export default function MatrixRequirementDetail({
  projectId,
  projectCode,
  row,
  column,
  value,
  leedSystem,
  language,
  canWrite,
  onUseGuidance,
  focusCheckId,
  definition,
}: {
  projectId: number;
  projectCode: string;
  row: MatrixRow;
  column: MatrixColumn;
  value: MatrixCellInput;
  leedSystem: string | null;
  language: "pt" | "en";
  canWrite: boolean;
  focusCheckId?: string;
  definition?: ProjectReferenceDefinition;
  onUseGuidance: (input: {
    requirement: string;
    reference: string;
    sourceUrl: string;
    evidence: string;
  }) => void;
}) {
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const guidance = useMemo(
    () =>
      matrixGuidance(
        row,
        column,
        value,
        projectCode,
        leedSystem,
        language,
        definition
      ),
    [row, column, value, projectCode, leedSystem, language, definition]
  );
  const focused = guidance.checks.find(check => check.id === focusCheckId);
  const checks = focused
    ? [focused, ...guidance.checks.filter(check => check.id !== focusCheckId)]
    : guidance.checks;
  const requiredDocuments = focused?.documents || guidance.documents;
  const template = LEED_MATERIAL_LIBRARY.find(
    item => item.id === (row.templateId || row.id)
  );
  const documents = trpc.projectStandards.elementDocuments.useQuery(
    { projectId, rowId: row.id },
    { staleTime: 30_000, retry: 1 }
  );
  const register = trpc.standardsRegister.workspace.useQuery(
    { projectId },
    {
      enabled: ["standard", "directive", "client"].includes(column.kind),
      staleTime: 30_000,
      retry: 1,
    }
  );
  const relevantRecords = (register.data?.records || []).filter(record => {
    const words = [
      row.label,
      column.label,
      row.templateId?.replace(/-/g, " ") || "",
    ].filter(word => word.length > 2);
    const content =
      `${record.title} ${record.legalReference || ""} ${record.notes || ""}`.toLocaleLowerCase();
    return words.some(word => content.includes(word.toLocaleLowerCase()));
  });
  const actual = documents.data;
  return (
    <div className="psm-requirement-detail">
      <section className="psm-material-context">
        <h3>
          {tx("materialContext")} · {matrixRowLabel(row, language)}
        </h3>
        {template && (
          <>
            <p>
              {language === "en"
                ? template.descriptionEn || template.description
                : template.description}
            </p>
            <p>
              {language === "en"
                ? template.evidenceEn || template.evidence
                : template.evidence}
            </p>
          </>
        )}
        {focused && (
          <strong>
            {focused.title} · {focused.reference}
          </strong>
        )}
      </section>
      {value.requirement && (
        <details className="psm-recorded-requirement">
          <summary>
            <FileText size={18} />
            {tx("recordedRequirement")}
          </summary>
          {value.reference && <strong>{value.reference}</strong>}
          <p className="psm-preserve-lines">{value.requirement}</p>
          {safeSource(value.sourceUrl) && (
            <a href={value.sourceUrl} target="_blank" rel="noopener noreferrer">
              {tx("openRecordedSource")} <ExternalLink size={14} />
            </a>
          )}
        </details>
      )}
      <section className="psm-concrete-checks">
        <h3>
          <BookOpen size={18} />
          {tx("concreteRequirements")}
        </h3>
        <p className="psm-note">{guidance.scope}</p>
        {definition?.[language] && (
          <p className="psm-note">
            {projectDefinitionText(language, "projectOverride")}
          </p>
        )}
        {guidance.reference && (
          <p className="psm-preserve-lines">{guidance.reference}</p>
        )}
        {guidance.checks.length ? (
          checks.map((check, index) => (
            <details
              key={check.id}
              data-requirement-id={check.id}
              data-focused={focused?.id === check.id || undefined}
              className="psm-requirement-check"
            >
              <summary>
                <span className="psm-check-number">{index + 1}</span>
                <span>
                  <small>{check.reference}</small>
                  <strong>{check.title}</strong>
                </span>
              </summary>
              <p className="psm-preserve-lines">{check.detail}</p>
              <h4>{tx("documentsForRequirement")}</h4>
              <ul>
                {check.documents.map(document => (
                  <li key={document}>{document}</li>
                ))}
              </ul>
            </details>
          ))
        ) : (
          <p className="psm-note">{tx("noConcreteSource")}</p>
        )}
        {canWrite && guidance.checks.length > 0 && (
          <Button
            variant="outline"
            onClick={() => onUseGuidance(matrixGuidanceDraft(guidance))}
          >
            {tx("useConcreteDraft")}
          </Button>
        )}
      </section>
      <section className="psm-required-documents">
        <h3>
          <FileText size={18} />
          {tx("documentsToCollect")}
        </h3>
        <ul>
          {requiredDocuments.map(document => (
            <li key={document}>{document}</li>
          ))}
        </ul>
        {!requiredDocuments.length && <p>{tx("noConcreteSource")}</p>}
      </section>
      <section className="psm-existing-documents">
        <h3>
          <FileText size={18} />
          {tx("projectDocuments")}
        </h3>
        <p className="psm-note">{tx("documentsBoundary")}</p>
        {documents.isLoading ? (
          <p role="status">
            <Loader2 size={16} className="animate-spin" />
            {tx("loadingDocuments")}
          </p>
        ) : documents.error ? (
          <div className="psm-error" role="alert">
            <p>{tx("documentsError")}</p>
            <Button variant="outline" onClick={() => void documents.refetch()}>
              {tx("retry")}
            </Button>
          </div>
        ) : actual && !actual.canReadDocuments ? (
          <p>{tx("privateDocumentsRole")}</p>
        ) : (
          <>
            {actual?.materials.map(material => (
              <article key={material.id} className="psm-material-documents">
                <h4>
                  {material.elementName}
                  {material.productName ? ` · ${material.productName}` : ""}
                </h4>
                {material.manufacturer && <p>{material.manufacturer}</p>}
                <p className="psm-note">
                  {tx("materialStatus")} ·{" "}
                  {tx(
                    material.recordStatus === "installed"
                      ? "installed"
                      : material.recordStatus === "proposed"
                        ? "proposed"
                        : "toVerify"
                  )}
                </p>
                {material.requirementsSnapshot && (
                  <details>
                    <summary>{tx("materialRequirements")}</summary>
                    <p className="psm-preserve-lines">
                      {material.requirementsSnapshot}
                    </p>
                  </details>
                )}
                {actual.documents
                  .filter(document => document.materialId === material.id)
                  .map(document => (
                    <a
                      className="psm-document-link"
                      key={document.id}
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <FileText size={16} />
                      <span>{document.filename}</span>
                      <ExternalLink size={14} />
                    </a>
                  ))}
                {!actual.documents.some(
                  document => document.materialId === material.id
                ) && <p className="psm-note">{tx("materialNoFiles")}</p>}
              </article>
            ))}
            {!actual?.materials.length && <p>{tx("noProjectDocuments")}</p>}
            {(actual?.credits || []).length > 0 && (
              <div className="psm-linked-credits">
                <h4>{tx("linkedProjectCredits")}</h4>
                {actual?.credits.map(credit => (
                  <details key={credit.id}>
                    <summary>
                      {credit.category} · {credit.name}
                    </summary>
                    <p className="psm-preserve-lines">
                      {credit.requirements || tx("creditRequirementsMissing")}
                    </p>
                  </details>
                ))}
              </div>
            )}
            {actual?.truncated && (
              <p className="psm-note">{tx("documentsTruncated")}</p>
            )}
          </>
        )}
        {value.evidence && (
          <div className="psm-recorded-evidence">
            <h4>{tx("evidence")}</h4>
            <p className="psm-preserve-lines">{value.evidence}</p>
          </div>
        )}
      </section>
      {relevantRecords.length > 0 && (
        <section className="psm-register-links">
          <h3>{tx("projectReferences")}</h3>
          {relevantRecords.map(record => (
            <article key={record.id}>
              <h4>{record.title}</h4>
              <p>{record.legalReference}</p>
              <p>{record.decision || record.notes}</p>
              {record.sourceUrl && safeSource(record.sourceUrl) && (
                <a
                  href={record.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tx("openRecordedSource")} <ExternalLink size={14} />
                </a>
              )}
            </article>
          ))}
        </section>
      )}
      {guidance.sources.length > 0 && (
        <details className="psm-guidance-sources">
          <summary>
            {tx("referenceSources")} ({guidance.sources.length})
          </summary>
          {guidance.sources
            .filter(source => safeSource(source.url))
            .map(source => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {source.title} <ExternalLink size={14} />
              </a>
            ))}
        </details>
      )}
    </div>
  );
}

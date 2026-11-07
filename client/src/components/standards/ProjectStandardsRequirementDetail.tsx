import React from "react";
import MatrixRequirementDetail from "./MatrixRequirementDetail";
import {
  matrixGuidance,
  matrixGuidanceDraft,
} from "@shared/project-standards-guidance";
import type { ProjectReferenceDefinition } from "@shared/project-standards-definitions";
import { projectDefinitionText } from "@shared/project-standards-definitions";
import { isMatrixNumericSourceUrl } from "@shared/project-standards-constraints";
import { Button } from "@/components/ui/button";

type Props = React.ComponentProps<typeof MatrixRequirementDetail> & {
  definition?: ProjectReferenceDefinition;
};
export default function ProjectStandardsRequirementDetail({
  definition,
  ...props
}: Props) {
  if (!definition?.[props.language])
    return <MatrixRequirementDetail {...props} />;
  const guidance = matrixGuidance(
    props.row,
    props.column,
    props.value,
    props.projectCode,
    props.leedSystem,
    props.language,
    definition
  );
  return (
    <div className="psm-requirement-detail">
      <section>
        <h3>{projectDefinitionText(props.language, "projectOverride")}</h3>
        <p className="psm-note">{guidance.scope}</p>
        <strong>{guidance.reference}</strong>
        {guidance.checks.map(check => (
          <details
            key={check.id}
            open={!props.focusCheckId || props.focusCheckId === check.id}
            className="psm-requirement-check"
          >
            <summary>
              <strong>
                {check.title} · {check.reference}
              </strong>
            </summary>
            <p className="psm-preserve-lines">{check.detail}</p>
            <ul>
              {check.documents.map(document => (
                <li key={document}>{document}</li>
              ))}
            </ul>
          </details>
        ))}
        <h4>{projectDefinitionText(props.language, "documents")}</h4>
        <ul>
          {guidance.documents.map(document => (
            <li key={document}>{document}</li>
          ))}
        </ul>
        <h4>{projectDefinitionText(props.language, "sources")}</h4>
        {guidance.sources
          .filter(source => isMatrixNumericSourceUrl(source.url))
          .map(source => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {source.title}
            </a>
          ))}
        {props.canWrite && guidance.checks.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => props.onUseGuidance(matrixGuidanceDraft(guidance))}
          >
            {props.language === "pt"
              ? "Usar referência no rascunho"
              : "Use reference in draft"}
          </Button>
        )}
      </section>
      <details className="psm-assessment-panel">
        <summary>
          {props.language === "pt"
            ? "Documentos e catálogo original (não substitui a referência do projeto acima)"
            : "Documents and original catalogue (does not replace the project reference above)"}
        </summary>
        <MatrixRequirementDetail {...props} focusCheckId={undefined} />
      </details>
    </div>
  );
}

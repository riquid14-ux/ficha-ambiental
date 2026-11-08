import React, { useMemo } from "react";
import MatrixRequirementDetail from "./MatrixRequirementDetail";
import { matrixGuidance } from "@shared/project-standards-guidance";
import { elementWorkspaceText } from "./standards-element-workspace-text";

/** The active reference and private project documents share one contextual selection. */
export default function ProjectStandardsRequirementDetail(
  props: React.ComponentProps<typeof MatrixRequirementDetail>
) {
  const guidance = useMemo(
    () =>
      matrixGuidance(
        props.row,
        props.column,
        props.value,
        props.projectCode,
        props.leedSystem,
        props.language,
        props.definition
      ),
    [
      props.row,
      props.column,
      props.value,
      props.projectCode,
      props.leedSystem,
      props.language,
      props.definition,
    ]
  );
  const check =
    guidance.checks.find(item => item.id === props.focusCheckId) ||
    guidance.checks[0];
  const tx = (key: Parameters<typeof elementWorkspaceText>[1]) =>
    elementWorkspaceText(props.language, key);
  return (
    <>
      <section className="nov8-element-readonly" aria-label={tx("comply")}>
        <h3>{tx("comply")}</h3>
        <p>
          {props.focusCheckId && check
            ? check.detail
            : props.value.requirement || check?.detail || tx("noRequirements")}
        </p>
        <small className="nov8-element-metadata">
          {!props.focusCheckId && props.value.requirement
            ? tx("registered")
            : tx("preparation")}
        </small>
      </section>
      <MatrixRequirementDetail {...props} />
    </>
  );
}

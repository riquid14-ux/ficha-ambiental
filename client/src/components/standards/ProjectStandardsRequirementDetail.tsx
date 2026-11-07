import React from "react";
import MatrixRequirementDetail from "./MatrixRequirementDetail";

/** The active reference and private project documents share one contextual selection. */
export default function ProjectStandardsRequirementDetail(
  props: React.ComponentProps<typeof MatrixRequirementDetail>
) {
  return <MatrixRequirementDetail {...props} />;
}

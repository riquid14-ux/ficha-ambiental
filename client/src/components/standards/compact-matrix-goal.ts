import type { MatrixRowSummary } from "@shared/project-standards-summary";
import { projectStandardsText } from "@/lib/project-standards-text";
import { compactMatrixText } from "./compact-matrix-text";

/** Presentation only: comparison and conversion remain exclusively in the shared engine. */
export function compactMatrixGoal(
  summary: MatrixRowSummary,
  language: "pt" | "en"
) {
  const cx = (key: Parameters<typeof compactMatrixText>[1]) =>
    compactMatrixText(language, key);
  const tx = (key: Parameters<typeof projectStandardsText>[1]) =>
    projectStandardsText(language, key);
  const numeric = summary.numericConstraints;
  const comparable = numeric.requirements.filter(
    item => item.status === "consolidated" && !item.incompatibleWith.length
  );
  const number = (value: number) =>
    new Intl.NumberFormat(language === "pt" ? "pt-PT" : "en-GB", {
      maximumSignificantDigits: 12,
    }).format(value);
  // Keep the preview to one metric. Additional independent metrics stay in the element dialog.
  const first = comparable[0];
  const value = first
    ? `${first.label}: ${
        first.exact !== null
          ? `= ${number(first.exact)} ${first.unit}`
          : [
              first.min !== null ? `≥ ${number(first.min)} ${first.unit}` : "",
              first.max !== null ? `≤ ${number(first.max)} ${first.unit}` : "",
            ]
              .filter(Boolean)
              .join(" / ")
      }`
    : cx("noComparableLimit");
  const caveats = [
    comparable.length > 1
      ? `+${comparable.length - 1} ${cx("moreIndicators")}`
      : "",
    numeric.requirements.some(item => item.status === "conflict")
      ? tx("numericConflict")
      : "",
    numeric.requirements.some(item => item.incompatibleWith.length)
      ? cx("incomparable")
      : "",
    numeric.pending.length || summary.unresolved.length
      ? cx("scopePending")
      : "",
  ].filter(Boolean);
  return [value, ...caveats].join(" · ");
}

import { getDocumentReviewCopy } from "./standards-document-review-text";
import "./standards-document-review.css";

export function StandardsDocumentScore({
  value,
  label,
  language,
  total,
}: {
  value: number;
  label: string;
  language: string;
  total?: number;
}) {
  const copy = getDocumentReviewCopy(language);
  const bounded = Math.min(20, Math.max(0, value));
  return (
    <div className="document-review-score">
      <div
        className="document-review-gauge"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={20}
        aria-valuenow={bounded}
        aria-valuetext={`${bounded} / 20`}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r="40"
            className="document-review-gauge-track"
          />
          <circle
            cx="50"
            cy="50"
            r="40"
            className="document-review-gauge-fill"
            pathLength="20"
            strokeDasharray={`${bounded} 20`}
          />
        </svg>
        <strong>
          {bounded.toLocaleString(language, { maximumFractionDigits: 1 })}
          <small>/ 20</small>
        </strong>
      </div>
      <div>
        <h4 className="font-semibold text-sm">{label}</h4>
        {total !== undefined && (
          <p className="text-xs text-muted-foreground mt-1">
            {copy.checklistCount} {total}
          </p>
        )}
      </div>
    </div>
  );
}

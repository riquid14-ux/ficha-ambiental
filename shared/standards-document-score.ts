import type { DocumentGapResult } from "./standards-types";

export type DocumentFinding = DocumentGapResult["findings"][number];
export const DOCUMENT_SCORE_RUBRIC = "document-evidence-v1" as const;
export type DocumentScore = {
  value: number;
  maximum: 20;
  rubric: typeof DOCUMENT_SCORE_RUBRIC;
  supported: number;
  unclear: number;
  missing: number;
  total: number;
  credited: number;
};
/** Documentary adequacy only; not calibrated probability or an ISO approval. */
export function findingCredit(finding: DocumentFinding): number {
  if (!finding.quote.trim()) return 0;
  return finding.outcome === "supported"
    ? 1
    : finding.outcome === "unclear"
      ? 0.5
      : 0;
}
export function scoreDocumentFindings(
  findings: DocumentFinding[]
): DocumentScore {
  if (!findings.length) throw new Error("Cannot score an empty checklist");
  const credited = findings.reduce(
    (sum, finding) => sum + findingCredit(finding),
    0
  );
  return {
    value: Math.round(((20 * credited) / findings.length) * 10) / 10,
    maximum: 20,
    rubric: DOCUMENT_SCORE_RUBRIC,
    supported: findings.filter(finding => finding.outcome === "supported")
      .length,
    unclear: findings.filter(finding => finding.outcome === "unclear").length,
    missing: findings.filter(finding => finding.outcome === "missing").length,
    total: findings.length,
    credited,
  };
}
export type ScoredDocumentGapResult = DocumentGapResult & {
  score: DocumentScore;
};
export type StandardsDocumentTarget = {
  standardId: string;
  requirementId: string;
};
export type StandardsDocumentTargetResult = ScoredDocumentGapResult &
  StandardsDocumentTarget & {
    code: string;
    clause: string;
    title: string;
  };
export type StandardsCommonNeed = {
  firstEvidenceIndex: number;
  secondEvidenceIndex: number;
  reason: string;
  /** Worse of both findings; reuse suggestion never grants extra credit. */
  outcome: DocumentFinding["outcome"];
  credit: number;
};
export type StandardsJointDocumentResult = {
  targets: StandardsDocumentTargetResult[];
  commonNeeds: StandardsCommonNeed[];
  /** Unpaired expected evidence indices for each target, retaining all gaps. */
  extras: {
    standardId: string;
    requirementId: string;
    evidenceIndices: number[];
  }[];
  commonScore: number | null;
  /** Minimum of the individual scores and (if present) the common score. */
  jointScore: number;
  maximum: 20;
  rubric: typeof DOCUMENT_SCORE_RUBRIC;
  limitation: string;
};
export function weakestDocumentScore(
  scores: number[],
  commonScore: number | null
): number {
  if (!scores.length) throw new Error("Cannot score empty targets");
  return Math.min(...scores, ...(commonScore === null ? [] : [commonScore]));
}

export function hasReadableDocumentText(text: string): boolean {
  return text.replace(new RegExp("[^\\p{L}\\p{N}]", "gu"), "").length >= 30;
}

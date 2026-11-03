import {
  assessmentFor,
  isExcluded,
  requirementIsVerified,
} from "./standards-progress";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
} from "./standards-types";

export type StandardStepRow = {
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
  verified: boolean;
  excluded: boolean;
  reviewed: boolean;
  needsReview: boolean;
  overdue: boolean;
};
export type StandardStep = {
  key: string;
  reference: string;
  kind: "clause" | "parts" | "reference";
  rows: StandardStepRow[];
  verified: number;
  applicable: number;
  pending: number;
  notReviewed: number;
};

/** Never imports management-system clause titles into guidance or technical standards.
 * Cross-clause ranges and multipart references remain explicit, rather than being
 * misrepresented as a single numbered clause. Every row retains its source clause.
 */
export function stepReference(
  clause: string
): Pick<StandardStep, "key" | "reference" | "kind"> {
  const original = clause.trim();
  const part = original.match(
    /^Parts?\s+(\d+(?:(?:\s+and\s+Part\s+|\s*[/–-]\s*)\d+)*)/i
  );
  if (part)
    return { key: `parts:${part[1]}`, reference: part[1], kind: "parts" };
  const first = original.match(/^(?:Secções\s+|Sections\s+)?(\d+)(?:\.\d+)*/i);
  if (first && Number(first[1]) >= 4 && Number(first[1]) <= 10) {
    // Only inspect the leading numeric reference, not incidental numbers in prose.
    const prefix =
      original.match(
        /^(?:Secções\s+|Sections\s+)?([\d.]+(?:\s*[–\-/;,]\s*[\d.]+)*)/i
      )?.[1] || first[1];
    const roots = Array.from(
      prefix.matchAll(/(?:^|[–\-/;,]\s*)(\d+)/g),
      match => Number(match[1])
    );
    const crossClause = roots.some(root => root !== Number(first[1]));
    const reference = crossClause ? prefix : first[1];
    return { key: `clause:${reference}`, reference, kind: "clause" };
  }
  return {
    key: `reference:${original}`,
    reference: original,
    kind: "reference",
  };
}

export function standardStepRows(
  standard: StandardDefinition,
  assessments: StandardAssessment[],
  evidence: StandardEvidence[],
  now = Date.now()
): StandardStepRow[] {
  return standard.requirements.map(requirement => {
    const assessment = assessmentFor(
      assessments,
      null,
      standard.id,
      requirement.id
    );
    const verified = requirementIsVerified(
      requirement,
      assessment,
      evidence,
      now
    );
    const excluded = isExcluded(assessment);
    const reviewed =
      !!assessment?.reviewedBy &&
      !!assessment.reviewedAt &&
      assessment.reviewedAt > 0;
    return {
      requirement,
      assessment,
      verified,
      excluded,
      reviewed,
      needsReview: assessment?.status === "verified" && !verified,
      overdue:
        !verified && !excluded && !!assessment?.dueAt && assessment.dueAt < now,
    };
  });
}

export function groupStandardSteps(rows: StandardStepRow[]): StandardStep[] {
  const groups = new Map<string, StandardStep>();
  for (const row of rows) {
    const reference = stepReference(row.requirement.clause);
    let group = groups.get(reference.key);
    if (!group) {
      group = {
        ...reference,
        rows: [],
        verified: 0,
        applicable: 0,
        pending: 0,
        notReviewed: 0,
      };
      groups.set(reference.key, group);
    }
    group.rows.push(row);
    if (!row.excluded) {
      group.applicable++;
      if (row.verified) group.verified++;
      else group.pending++;
      if (!row.reviewed) group.notReviewed++;
    }
  }
  return Array.from(groups.values()).sort((a, b) => {
    if (a.kind === "clause" && b.kind === "clause")
      return a.reference.localeCompare(b.reference, "en", { numeric: true });
    if (a.kind === "parts" && b.kind === "parts")
      return a.reference.localeCompare(b.reference, "en", { numeric: true });
    // Descriptive sections preserve the catalogue's own sequence.
    return 0;
  });
}

export function latestStandardReview(
  rows: StandardStepRow[]
): StandardStepRow | undefined {
  return rows
    .filter(row => row.reviewed)
    .sort(
      (a, b) =>
        (b.assessment?.reviewedAt || 0) - (a.assessment?.reviewedAt || 0)
    )[0];
}

export function nextStandardAction(
  rows: StandardStepRow[]
): StandardStepRow | undefined {
  const rank = { high: 0, medium: 1, low: 2 };
  return rows
    .filter(row => !row.verified && !row.excluded)
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        Number(b.needsReview) - Number(a.needsReview) ||
        rank[a.requirement.priority] - rank[b.requirement.priority] ||
        (a.assessment?.dueAt || Infinity) - (b.assessment?.dueAt || Infinity)
    )[0];
}

import type {
  AssessmentInput,
  LocalText,
  StandardDefinition,
  StandardRequirement,
} from "./standards-types";

/** Includes the primary checkpoint; at most seven explicitly selected other standards. */
export const MAX_JOINT_ASSESSMENTS = 8;
export type JointAssessmentRecord = AssessmentInput & {
  humanConfirmed: boolean;
};
export type JointAssessmentInput = {
  projectId: null;
  /** First record is primary. Every following record must belong to a different standard. */
  assessments: JointAssessmentRecord[];
  /** Separate confirmation of the complete batch, never inferred from family or documents. */
  humanConfirmed: boolean;
};
export type StandardsSynergyCandidate = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  /** Exact normalized wording only, not a claim that evidence or clauses are equivalent. */
  matchingEvidence: { targetIndex: number; sourceIndex: number }[];
  extraEvidence: number[];
};

export function normalizeEvidenceText(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
function sameEvidenceWording(left: LocalText, right: LocalText): boolean {
  return (["pt", "en"] as const).every(language => {
    const normalized = normalizeEvidenceText(left[language]);
    return (
      normalized.length > 0 &&
      normalized === normalizeEvidenceText(right[language])
    );
  });
}

/** Family suggests a human review opportunity only. Never copies checks, notes or approval. */
export function standardsSynergyCandidates(
  catalog: StandardDefinition[],
  sourceStandardId: string,
  sourceRequirement: StandardRequirement
): StandardsSynergyCandidate[] {
  return catalog
    .filter(standard => standard.id !== sourceStandardId)
    .flatMap(standard =>
      standard.requirements
        .filter(
          requirement => requirement.familyKey === sourceRequirement.familyKey
        )
        .map(requirement => {
          const matchingEvidence: StandardsSynergyCandidate["matchingEvidence"] =
            [];
          const extraEvidence: number[] = [];
          requirement.evidence.forEach((item, targetIndex) => {
            const sourceIndex = sourceRequirement.evidence.findIndex(source =>
              sameEvidenceWording(item, source)
            );
            if (sourceIndex >= 0)
              matchingEvidence.push({ targetIndex, sourceIndex });
            else extraEvidence.push(targetIndex);
          });
          return { standard, requirement, matchingEvidence, extraEvidence };
        })
    );
}

export function synergyCandidateKey(
  standardId: string,
  requirementId: string
): string {
  return `${standardId}:${requirementId}`;
}

export type LocalText = { pt: string; en: string };
export const CORPORATE_STANDARD_SCOPE = "corporate" as const;
export const STANDARD_FAMILIES = ["context", "leadership", "risk", "objectives", "competence", "communication", "document-control", "operational-control", "procurement", "monitoring", "audit", "management-review", "improvement", "compliance", "emergency", "technical-design", "inventory"] as const;
export type StandardFamily = typeof STANDARD_FAMILIES[number];
export type StandardRequirement = {
  id: string; clause: string; familyKey: StandardFamily; title: LocalText; overview: LocalText;
  evidence: LocalText[]; guideline: LocalText; priority: "high" | "medium" | "low";
  phase: "strategy" | "design" | "construction" | "operation" | "audit";
};
export type StandardDefinition = {
  id: string; code: string; edition: string; title: LocalText; domain: LocalText;
  kind: "certifiable" | "guidance" | "verification" | "technical";
  summary: LocalText; scopeNote: LocalText; sources: {title: string; url: string}[];
  requirements: StandardRequirement[];
};
export const STANDARD_STATUSES = ["not_started", "in_progress", "under_review", "verified", "not_applicable"] as const;
export type StandardStatus = typeof STANDARD_STATUSES[number];
export type StandardAssessment = {
  /** null means the single corporate ISO system. Positive IDs are preserved legacy records only. */
  id?: number; projectId: number | null; scopeKey?: string; standardId: string; requirementId: string;
  status: StandardStatus; checkedEvidenceJson: string | null;
  evidenceIdsJson: string | null; notes: string | null; gap: string | null;
  responsible: string | null; dueAt: number | null; justification: string | null;
  reviewedBy: number | null; reviewedAt: number | null; updatedAt?: Date;
};
export type StandardEvidence = {
  id: number; projectId: number | null; scopeKey?: string; title: string; familyKey: StandardFamily;
  sourceUrl: string; sourceSystem: string; version: string | null;
  owner: string | null; validUntil: number | null; createdBy: number; updatedAt?: Date;
};
export type StandardWorkspace = {
  scope?: "corporate";
  canRead?: boolean;
  catalog: StandardDefinition[];
  /** Kept for compatibility with historical exports; corporate ISO has no per-project matrix. */
  projects: { id: number; code: string; name: string }[];
  assessments: StandardAssessment[];
  evidence: StandardEvidence[];
  canWrite: boolean;
};
export type AssessmentInput = Omit<StandardAssessment, "id" | "scopeKey" | "reviewedBy" | "reviewedAt" | "updatedAt" | "checkedEvidenceJson" | "evidenceIdsJson"> & { checkedEvidence: number[]; evidenceIds: number[] };
export type DocumentGapResult = { summary: string; findings: { item: string; outcome: "supported" | "missing" | "unclear"; quote: string; action: string }[]; limitation: string };

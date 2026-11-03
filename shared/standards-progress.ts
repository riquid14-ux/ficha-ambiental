import type { AssessmentInput, StandardAssessment, StandardDefinition, StandardEvidence, StandardRequirement } from "./standards-types";

export function safeIds(value: string | null | undefined): number[] {
  try { const ids = JSON.parse(value || "[]"); return Array.isArray(ids) ? Array.from(new Set(ids.filter((id: unknown): id is number => typeof id === "number" && Number.isInteger(id) && id >= 0))) : []; } catch { return []; }
}
/** Positive project IDs are retained for historical data only. Live ISO uses null. */
export function isStandardsScope(row: {projectId: number | null; scopeKey?: string}, projectId: number | null): boolean {
  return row.projectId === projectId && (projectId !== null || row.scopeKey === undefined || row.scopeKey === "corporate");
}
export function assessmentFor(rows: StandardAssessment[], projectId: number | null, standardId: string, requirementId: string) {
  return rows.find(r => isStandardsScope(r, projectId) && r.standardId === standardId && r.requirementId === requirementId);
}
function referenceIsCurrent(e: StandardEvidence, now: number) {
  if (e.validUntil !== null && e.validUntil <= now) return false;
  try { const url = new URL(e.sourceUrl); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
export function validateAssessment(requirement: StandardRequirement, input: AssessmentInput, evidence: StandardEvidence[], now = Date.now()): string | null {
  const checked = input.checkedEvidence;
  if (new Set(checked).size !== checked.length || checked.some(id => !Number.isInteger(id) || id < 0 || id >= requirement.evidence.length)) return "Checklist inválida / Invalid checklist";
  if (new Set(input.evidenceIds).size !== input.evidenceIds.length || input.evidenceIds.some(id => !evidence.some(e => e.id === id && isStandardsScope(e, input.projectId)))) return "Evidência fora do âmbito ou inexistente / Evidence outside the assessment scope";
  if (input.status === "not_applicable" && (input.justification || "").trim().length < 15) return "Justifique a não aplicabilidade / Explain non-applicability";
  if (input.status === "verified") {
    if (checked.length !== requirement.evidence.length) return "Confirme todas as evidências esperadas / Confirm every expected evidence item";
    if (!input.evidenceIds.length) return "Associe uma fonte documental / Link a document source";
    if (input.evidenceIds.some(id => !referenceIsCurrent(evidence.find(e => e.id === id)!, now))) return "Renove as referências expiradas / Renew expired references";
    if ((input.notes || "").trim().length < 15) return "Registe a conclusão da revisão / Record the review conclusion";
  }
  return null;
}
export function requirementIsVerified(requirement: StandardRequirement, row: StandardAssessment | undefined, evidence: StandardEvidence[], now = Date.now()): boolean {
  if (!row || !isStandardsScope(row, row.projectId) || row.status !== "verified" || !row.reviewedBy || !row.reviewedAt || row.reviewedAt <= 0) return false;
  return !validateAssessment(requirement, { ...row, checkedEvidence: safeIds(row.checkedEvidenceJson), evidenceIds: safeIds(row.evidenceIdsJson) }, evidence, now);
}
export function isExcluded(row?: StandardAssessment) { return row?.status === "not_applicable" && (row.justification || "").trim().length >= 15; }
export function readinessForStandard(standard: StandardDefinition, rows: StandardAssessment[], evidence: StandardEvidence[], projectId: number | null, now = Date.now()) {
  let verified = 0, excluded = 0, missingEvidence = 0, overdue = 0;
  for (const req of standard.requirements) {
    const row = assessmentFor(rows, projectId, standard.id, req.id);
    if (isExcluded(row)) { excluded++; continue; }
    if (requirementIsVerified(req, row, evidence, now)) { verified++; continue; }
    if (!safeIds(row?.evidenceIdsJson).some(id => evidence.some(e => e.id === id && isStandardsScope(e, projectId) && referenceIsCurrent(e, now)))) missingEvidence++;
    if (row?.dueAt && row.dueAt < now) overdue++;
  }
  const applicable = standard.requirements.length - excluded;
  return { total: standard.requirements.length, applicable, verified, excluded, percent: applicable ? Math.floor(verified * 100 / applicable) : 0, open: applicable - verified, missingEvidence, overdue };
}
/** Suggestions only; a shared reference never grants another standard a verified assessment. */
export function relatedRequirements(catalog: StandardDefinition[], familyKey: string) {
  return catalog.flatMap(standard => standard.requirements.filter(r => r.familyKey === familyKey).map(requirement => ({ standardId: standard.id, code: standard.code, requirement })));
}
export function safeCsvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
